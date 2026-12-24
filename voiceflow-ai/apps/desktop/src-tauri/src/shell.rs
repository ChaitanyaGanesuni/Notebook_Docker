//! Windows, tray, shortcuts and logging.

use crate::dictation;
use crate::state::{lock, AppState};
use std::path::Path;
use std::sync::atomic::{AtomicI64, Ordering};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition};
use std::sync::mpsc::{channel, Sender};
use std::sync::OnceLock;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Shortcut, ShortcutState};
use vf_core::session::Phase;

pub fn start_logging(app: &App, dir: &Path) {
    let filter = tracing_subscriber::EnvFilter::try_from_env("VOICEFLOW_LOG").unwrap_or_else(|_| "info,whisper_rs=warn".into());
    // Logs hold error codes and timings. They never hold transcripts or keys.
    let file = tracing_appender::rolling::Builder::new()
        .rotation(tracing_appender::rolling::Rotation::DAILY)
        .max_log_files(7)
        .filename_prefix("voiceflow")
        .filename_suffix("log")
        .build(dir.join("logs"));
    if let Ok(file) = file {
        let (writer, guard) = tracing_appender::non_blocking(file);
        app.manage(guard);
        let _ = tracing_subscriber::fmt().with_env_filter(filter).with_ansi(false).with_writer(writer).try_init();
    }
}

pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open VoiceFlow AI", true, None::<&str>)?;
    let dictate = MenuItem::with_id(app, "dictate", "Start or stop dictation", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &dictate, &quit])?;
    let mut tray = TrayIconBuilder::with_id("tray").tooltip("VoiceFlow AI").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    let built = tray
        .on_menu_event(|app, e| match e.id.as_ref() {
            "open" => show_main(app),
            "dictate" => dictation::toggle_from_tray(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show_main(tray.app_handle());
            }
        })
        .build(app);
    // Some Linux desktops have no tray. The app works without one.
    if let Err(e) = built {
        tracing::warn!("tray: {e}");
    }
    Ok(())
}

/// Registers the dictation shortcut in place of the current one. The error is kept for the UI,
/// because this also runs at startup when no window is listening yet.
pub fn register_shortcut(app: &AppHandle, keys: &str) -> bool {
    let gs = app.global_shortcut();
    let state = app.state::<AppState>();
    // Not `unregister_all`: it keeps the plugin's lock while it waits for the thread that delivers key presses.
    if let Some(old) = lock(&state.shortcut).take() {
        let _ = gs.unregister(old);
    }
    let result = keys.parse::<Shortcut>().map_err(|_| format!("“{keys}” is not a valid shortcut.")).and_then(|s| {
        gs.on_shortcut(s, |app, _, e| {
            if e.state == ShortcutState::Pressed {
                on_key(app, dictation::toggle);
            }
        })
        .map(|()| s)
        .map_err(|e| {
            tracing::warn!("shortcut: {e}");
            format!("{keys} is already used by another app. Choose a different shortcut.")
        })
    });
    let ok = result.is_ok();
    *lock(&state.shortcut_error) = result.as_ref().err().cloned();
    *lock(&state.shortcut) = result.ok();
    ok
}

/// Runs what a key press asks for, one after another, on a thread of its own. The thread that delivers key
/// presses must stay free: the main thread waits for it when Escape is registered, and the action waits for
/// the main thread when it shows the widget.
fn on_key(app: &AppHandle, action: fn(&AppHandle)) {
    static QUEUE: OnceLock<Sender<fn(&AppHandle)>> = OnceLock::new();
    let queue = QUEUE.get_or_init(|| {
        let (tx, rx) = channel::<fn(&AppHandle)>();
        let app = app.clone();
        std::thread::spawn(move || rx.iter().for_each(|action| action(&app)));
        tx
    });
    let _ = queue.send(action);
}

/// Escape cancels, but only while recording, so other apps keep it the rest of the time.
pub fn grab_escape(app: &AppHandle, on: bool) {
    let app = app.clone();
    std::thread::spawn(move || {
        let esc = Shortcut::new(None, Code::Escape);
        let gs = app.global_shortcut();
        if on && !gs.is_registered(esc) {
            let r = gs.on_shortcut(esc, |app, _, e| {
                if e.state == ShortcutState::Pressed {
                    on_key(app, dictation::cancel);
                }
            });
            if let Err(e) = r {
                tracing::warn!("escape: {e}");
            }
            // The take may have ended while this thread was starting.
            if !lock(&app.state::<AppState>().session).is_capturing() {
                let _ = gs.unregister(esc);
            }
        } else if !on && gs.is_registered(esc) {
            let _ = gs.unregister(esc);
        }
    });
}

/// Restores the widget's position, or puts it at the bottom centre of the main screen.
pub fn place_widget(app: &AppHandle) {
    let Some(w) = app.get_webview_window("widget") else { return };
    let saved = app.state::<AppState>().db.settings().ok().and_then(|s| s.widget_position);
    let monitors = w.available_monitors().unwrap_or_default();
    let visible = |(x, y): (i32, i32)| {
        monitors.iter().any(|m| {
            let (p, s) = (m.position(), m.size());
            x >= p.x && y >= p.y && x + 40 < p.x + s.width as i32 && y + 20 < p.y + s.height as i32
        })
    };
    if let Some(p) = saved.filter(|p| visible(*p)) {
        let _ = w.set_position(PhysicalPosition::new(p.0, p.1));
        return;
    }
    if let (Ok(Some(m)), Ok(size)) = (w.primary_monitor(), w.outer_size()) {
        let margin = (72.0 * m.scale_factor()) as i32;
        let x = m.position().x + (m.size().width as i32 - size.width as i32) / 2;
        let y = m.position().y + m.size().height as i32 - size.height as i32 - margin;
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
}

static MOVE_STAMP: AtomicI64 = AtomicI64::new(0);

/// Saves the position once dragging has stopped, not on every pixel.
pub fn remember_widget_position(app: &AppHandle, p: PhysicalPosition<i32>) {
    let stamp = MOVE_STAMP.fetch_add(1, Ordering::Relaxed) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(600)).await;
        let Some(state) = app.try_state::<AppState>() else { return };
        if MOVE_STAMP.load(Ordering::Relaxed) != stamp {
            return;
        }
        if let Ok(mut s) = state.db.settings() {
            if s.widget_position != Some((p.x, p.y)) {
                s.widget_position = Some((p.x, p.y));
                let _ = state.db.save_settings(&s);
            }
        }
    });
}

/// Keeps the widget's bottom centre still while it grows and shrinks.
pub fn resize_widget(app: &AppHandle, width: f64, height: f64) {
    let Some(w) = app.get_webview_window("widget") else { return };
    let (Ok(pos), Ok(old), Ok(scale)) = (w.outer_position(), w.outer_size(), w.scale_factor()) else { return };
    let (nw, nh) = ((width * scale) as i32, (height * scale) as i32);
    if (nw, nh) == (old.width as i32, old.height as i32) {
        return;
    }
    let _ = w.set_size(LogicalSize::new(width, height));
    let _ = w.set_position(PhysicalPosition::new(pos.x + (old.width as i32 - nw) / 2, pos.y + old.height as i32 - nh));
}

/// Gives the main window's title bar the colour of the page below it.
pub fn tint_frame(app: &AppHandle, dark: bool) {
    let Some(w) = app.get_webview_window("main") else { return };
    let _ = w.set_theme(Some(if dark { tauri::Theme::Dark } else { tauri::Theme::Light }));
    #[cfg(windows)]
    if let Ok(hwnd) = w.hwnd() {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR};
        // The colours are 0x00BBGGRR. Windows 10 does not know these attributes and keeps its own title bar.
        let (caption, text): (u32, u32) = if dark { (0x0010_120a, 0x00e4_efec) } else { (0x00e1_f2f9, 0x0029_3a16) };
        for (attribute, colour) in [(DWMWA_CAPTION_COLOR, caption), (DWMWA_TEXT_COLOR, text)] {
            // SAFETY: the handle belongs to a live window of this app and the value is a COLORREF.
            let _ = unsafe { DwmSetWindowAttribute(HWND(hwnd.0), attribute, (&raw const colour).cast(), 4) };
        }
    }
}

/// The widget shows during dictation into other apps, and at rest if the user keeps it on screen.
pub fn refresh_widget(app: &AppHandle) {
    let state = app.state::<AppState>();
    let Ok(s) = state.db.settings() else { return };
    let phase = lock(&state.session).phase();
    let in_app = lock(&state.take).in_app;
    let show = s.onboarded && if phase == Phase::Idle { s.widget_at_rest } else { !in_app };
    if let Some(w) = app.get_webview_window("widget") {
        if show != w.is_visible().unwrap_or(false) {
            let _ = if show { w.show() } else { w.hide() };
            if show {
                let _ = w.set_always_on_top(true);
            }
        }
    }
}

/// Clears a delivered result after a moment. Text that still needs the user stays.
pub fn dismiss_later(app: &AppHandle, take: u64) {
    let state = app.state::<AppState>();
    let snap = lock(&state.session).snapshot();
    if !snap.outcome.is_some_and(|o| o.delivered) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(2200)).await;
        let state = app.state::<AppState>();
        let same = {
            let s = lock(&state.session).snapshot();
            s.take == take && s.phase == Phase::Completed
        };
        if same {
            dictation::cancel(&app);
        }
    });
}

/// Applies retention daily and syncs every few minutes while signed in.
pub fn start_housekeeping(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut minutes = 0u64;
        loop {
            tokio::time::sleep(Duration::from_secs(300)).await;
            minutes += 5;
            let state = app.state::<AppState>();
            if minutes % 1440 == 0 {
                state.purge_expired();
            }
            if state.db.settings().is_ok_and(|s| s.sync_enabled) {
                match crate::commands::sync(&state).await {
                    Ok(n) if n > 0 => {
                        let _ = app.emit("data-changed", "sync");
                    }
                    Ok(_) => {}
                    Err(e) => tracing::warn!("sync: {}", e.code()),
                }
            }
        }
    });
}
