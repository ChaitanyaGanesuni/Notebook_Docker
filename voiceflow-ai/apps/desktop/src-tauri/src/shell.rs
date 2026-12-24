//! Windows, tray, shortcuts and logging.

use crate::dictation;
use crate::state::{lock, AppState};
use std::path::Path;
use std::sync::atomic::{AtomicI64, Ordering};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize};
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

/// Creates the windows described in tauri.conf.json. `hidden` keeps VoiceFlow in the tray, as after starting with the system.
pub fn open_windows(app: &AppHandle, hidden: bool) -> tauri::Result<()> {
    for config in &app.config().app.windows {
        tauri::WebviewWindowBuilder::from_config(app, config)?.build()?;
        if config.label == "main" {
            fit_main_window(app);
            if !hidden {
                show_main(app);
            }
        }
    }
    Ok(())
}

/// Makes the main window fit on small screens, such as a 1080p laptop at 150% scaling, without lying under the taskbar.
fn fit_main_window(app: &AppHandle) {
    let Some(w) = app.get_webview_window("main") else { return };
    let (Ok(Some(monitor)), Ok(inner), Ok(outer)) = (w.current_monitor(), w.inner_size(), w.outer_size()) else { return };
    let area = monitor.work_area();
    let frame = (outer.width.saturating_sub(inner.width), outer.height.saturating_sub(inner.height));
    let size = (inner.width.min(area.size.width.saturating_sub(frame.0)), inner.height.min(area.size.height.saturating_sub(frame.1)));
    if size == (inner.width, inner.height) {
        return;
    }
    let smallest = LogicalSize::new(860.0, 600.0).to_physical::<u32>(monitor.scale_factor());
    let _ = w.set_min_size(Some(PhysicalSize::new(smallest.width.min(size.0), smallest.height.min(size.1))));
    let _ = w.set_size(PhysicalSize::new(size.0, size.1));
    let gap = |room: u32, used: u32| (room.saturating_sub(used) / 2) as i32;
    let x = area.position.x + gap(area.size.width, size.0 + frame.0);
    let y = area.position.y + gap(area.size.height, size.1 + frame.1);
    let _ = w.set_position(PhysicalPosition::new(x, y));
}

/// Where the widget stands. The app decides this itself, because a position read back from the system can be out of date.
#[derive(Debug, Default)]
pub struct WidgetPlace {
    /// The bottom centre of the widget in pixels, where the user left it. `None` means the usual place.
    anchor: Option<(i32, i32)>,
    size: (f64, f64),
    dragging: bool,
}

/// Puts the widget where the user left it last time, or at the bottom centre of the main screen.
pub fn restore_widget(app: &AppHandle) {
    let state = app.state::<AppState>();
    let saved = state.db.settings().ok().and_then(|s| s.widget_position);
    lock(&state.widget).anchor = saved;
    resize_widget(app, 236.0, 60.0);
}

/// Changes the widget's size and keeps its bottom centre still.
pub fn resize_widget(app: &AppHandle, width: f64, height: f64) {
    {
        let state = app.state::<AppState>();
        let mut place = lock(&state.widget);
        if place.size == (width, height) {
            return;
        }
        place.size = (width, height);
        place.dragging = false;
    }
    place_widget(app);
}

fn place_widget(app: &AppHandle) {
    let Some(w) = app.get_webview_window("widget") else { return };
    let (anchor, (width, height)) = {
        let state = app.state::<AppState>();
        let place = lock(&state.widget);
        (place.anchor, place.size)
    };
    let monitors = w.available_monitors().unwrap_or_default();
    let of = |m: &tauri::Monitor| Area { x: m.position().x, y: m.position().y, width: m.size().width as i32, height: m.size().height as i32 };
    let found = anchor.and_then(|a| monitors.iter().find(|m| of(m).contains(a)).map(|m| (of(m), m.scale_factor(), a)));
    let (screen, scale, anchor) = match found {
        Some(f) => f,
        None => {
            let Some(m) = w.primary_monitor().ok().flatten().or_else(|| monitors.first().cloned()) else { return };
            let free = m.work_area();
            let above = (24.0 * m.scale_factor()) as i32;
            (of(&m), m.scale_factor(), (free.position.x + free.size.width as i32 / 2, free.position.y + free.size.height as i32 - above))
        }
    };
    let size = ((width * scale) as i32, (height * scale) as i32);
    let (x, y) = screen.place(anchor, size);
    // In this order, because moving to a screen with another scale changes the size on Windows.
    let _ = w.set_position(PhysicalPosition::new(x, y));
    let size = PhysicalSize::new(size.0 as u32, size.1 as u32);
    // GTK takes the size of a window that cannot be resized from its content, so limits fix the size instead.
    #[cfg(target_os = "linux")]
    let _ = (w.set_resizable(true), w.set_min_size(Some(size)), w.set_max_size(Some(size)));
    let _ = w.set_size(size);
}

#[derive(Debug, Clone, Copy)]
struct Area {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

impl Area {
    fn contains(&self, (x, y): (i32, i32)) -> bool {
        // The bottom edge counts: a widget at the very bottom has its anchor there.
        x >= self.x && x < self.x + self.width && y > self.y && y <= self.y + self.height
    }

    /// The top left corner of something this large that stands on `anchor` and stays inside the area.
    fn place(&self, anchor: (i32, i32), (w, h): (i32, i32)) -> (i32, i32) {
        let x = (anchor.0 - w / 2).min(self.x + self.width - w).max(self.x);
        let y = (anchor.1 - h).min(self.y + self.height - h).max(self.y);
        (x, y)
    }
}

/// Lets the user move the widget with the mouse.
pub fn drag_widget(app: &AppHandle) {
    let Some(w) = app.get_webview_window("widget") else { return };
    lock(&app.state::<AppState>().widget).dragging = true;
    let _ = w.start_dragging();
}

static MOVE_STAMP: AtomicI64 = AtomicI64::new(0);

/// Remembers where the user drags the widget. It is saved once the dragging has stopped, not on every pixel.
pub fn widget_moved(app: &AppHandle, p: PhysicalPosition<i32>) {
    let Some(size) = app.get_webview_window("widget").and_then(|w| w.outer_size().ok()) else { return };
    let anchor = (p.x + size.width as i32 / 2, p.y + size.height as i32);
    {
        let state = app.state::<AppState>();
        let mut place = lock(&state.widget);
        if !place.dragging {
            return;
        }
        place.anchor = Some(anchor);
    }
    let stamp = MOVE_STAMP.fetch_add(1, Ordering::Relaxed) + 1;
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(600)).await;
        let Some(state) = app.try_state::<AppState>() else { return };
        if MOVE_STAMP.load(Ordering::Relaxed) != stamp {
            return;
        }
        if let Ok(mut s) = state.db.settings() {
            s.widget_position = Some(anchor);
            let _ = state.db.save_settings(&s);
        }
    });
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

/// Whether the user is looking at VoiceFlow itself. The widget never has the focus, so this is the main window or one of its dialogs.
pub fn app_in_front(app: &AppHandle) -> bool {
    match &app.state::<AppState>().inserter {
        Some(i) => vf_platform::Windows::foreground(&i.windows).is_some_and(|w| w.pid == std::process::id()),
        None => app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false)),
    }
}

/// The main window shows everything the widget shows, so the widget steps aside while it is in front.
/// Anywhere else a running recording is always visible.
fn widget_shown(phase: Phase, in_front: bool, in_app: bool, onboarded: bool, at_rest: bool) -> bool {
    !in_front
        && match phase {
            Phase::Idle => onboarded && at_rest,
            Phase::Recording | Phase::Paused | Phase::Processing => true,
            Phase::Completed | Phase::Error => onboarded && !in_app,
        }
}

/// The user went to VoiceFlow or left it. The system needs a moment to say which window is in front now.
pub fn main_focus_changed(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_millis(120)).await;
        refresh_widget(&app);
    });
}

/// The widget shows during dictation into other apps, and at rest if the user keeps it on screen.
pub fn refresh_widget(app: &AppHandle) {
    let state = app.state::<AppState>();
    let Ok(s) = state.db.settings() else { return };
    let phase = lock(&state.session).phase();
    let in_app = lock(&state.take).in_app;
    let show = widget_shown(phase, app_in_front(app), in_app, s.onboarded, s.widget_at_rest);
    if let Some(w) = app.get_webview_window("widget") {
        if show != w.is_visible().unwrap_or(false) {
            let _ = if show { w.show() } else { w.hide() };
            if show {
                let _ = w.set_always_on_top(true);
                place_widget(app);
                // On Linux, a window that has just appeared forgets where it was and how large it was.
                #[cfg(target_os = "linux")]
                {
                    let app = app.clone();
                    tauri::async_runtime::spawn(async move {
                        for wait in [60, 200] {
                            tokio::time::sleep(Duration::from_millis(wait)).await;
                            place_widget(&app);
                        }
                    });
                }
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

#[cfg(test)]
mod tests {
    use super::{widget_shown, Area};
    use vf_core::session::Phase;

    const SCREEN: Area = Area { x: 1920, y: 0, width: 1440, height: 900 };

    #[test]
    fn the_widget_is_there_when_it_is_needed() {
        // In another app: a recording always, the resting widget if the user wants it.
        for in_app in [false, true] {
            for onboarded in [false, true] {
                assert!(widget_shown(Phase::Recording, false, in_app, onboarded, false));
                assert!(widget_shown(Phase::Paused, false, in_app, onboarded, false));
            }
        }
        assert!(widget_shown(Phase::Idle, false, false, true, true));
        assert!(!widget_shown(Phase::Idle, false, false, true, false));
        assert!(!widget_shown(Phase::Idle, false, false, false, true));
        assert!(widget_shown(Phase::Completed, false, false, true, false));
        // The result of a dictation inside VoiceFlow waits there.
        assert!(!widget_shown(Phase::Completed, false, true, true, true));
        // VoiceFlow itself shows it all.
        for phase in [Phase::Idle, Phase::Recording, Phase::Processing, Phase::Completed, Phase::Error] {
            assert!(!widget_shown(phase, true, false, true, true));
        }
    }

    #[test]
    fn the_widget_keeps_its_bottom_centre() {
        assert_eq!(SCREEN.place((2640, 876), (236, 60)), (2522, 816));
        assert_eq!(SCREEN.place((2640, 876), (400, 220)), (2440, 656));
    }

    #[test]
    fn a_widget_at_the_edge_grows_into_the_screen() {
        assert_eq!(SCREEN.place((1930, 40), (400, 220)), (1920, 0));
        assert_eq!(SCREEN.place((3355, 900), (400, 220)), (2960, 680));
    }

    #[test]
    fn a_place_on_a_screen_that_is_gone_is_not_used() {
        assert!(SCREEN.contains((2640, 900)));
        assert!(!SCREEN.contains((900, 500)));
        assert!(!SCREEN.contains((2640, 1000)));
    }
}
