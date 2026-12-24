//! Desktop shell: windows, tray, global shortcut and the commands the UI calls.

mod commands;
mod dictation;
mod providers;
mod shell;
mod state;

use state::AppState;
use tauri::{Manager, RunEvent, WindowEvent};

pub fn run() {
    let app = tauri::Builder::default()
        // A second launch shows the running app instead of fighting it for the shortcut.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| shell::show_main(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, Some(vec!["--hidden"])))
        .setup(|app| {
            let dir = match std::env::var_os("VOICEFLOW_DATA_DIR").filter(|d| !d.is_empty()) {
                Some(d) => d.into(),
                None => app.path().app_local_data_dir()?,
            };
            shell::start_logging(app, &dir);
            app.manage(AppState::open(dir)?);
            shell::fit_main_window(app.handle());
            shell::build_tray(app.handle())?;
            let state = app.state::<AppState>();
            state.purge_expired();
            shell::register_shortcut(app.handle(), &state.db.settings()?.shortcut);
            shell::restore_widget(app.handle());
            shell::refresh_widget(app.handle());
            if std::env::args().any(|a| a == "--hidden") {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.hide();
                }
            }
            dictation::preload_model(app.handle());
            shell::start_housekeeping(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| match (window.label(), event) {
            // Closing the window keeps the shortcut working. Quit is in the tray menu.
            ("main", WindowEvent::CloseRequested { api, .. }) => {
                api.prevent_close();
                let _ = window.hide();
                shell::main_focus_changed(window.app_handle());
            }
            ("main", WindowEvent::Focused(_)) => shell::main_focus_changed(window.app_handle()),
            ("widget", WindowEvent::Moved(p)) => shell::widget_moved(window.app_handle(), *p),
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::save_settings,
            commands::list_microphones,
            commands::mic_test_start,
            commands::mic_test_stop,
            commands::session_state,
            commands::session_start,
            commands::session_stop,
            commands::session_pause,
            commands::session_resume,
            commands::session_cancel,
            commands::session_retry,
            commands::session_insert,
            commands::session_copy,
            commands::copy_text,
            commands::transcribe_file,
            commands::cancel_file,
            commands::transform,
            commands::save_provider,
            commands::remove_provider,
            commands::test_provider,
            commands::download_model,
            commands::cancel_download,
            commands::delete_model,
            commands::list_transcriptions,
            commands::get_transcription,
            commands::update_transcription,
            commands::delete_transcription,
            commands::export_history,
            commands::list_documents,
            commands::save_document,
            commands::delete_document,
            commands::export_document,
            commands::list_templates,
            commands::save_template,
            commands::delete_template,
            commands::list_dictionary,
            commands::save_term,
            commands::delete_term,
            commands::analytics,
            commands::cloud_sign_in,
            commands::cloud_sign_out,
            commands::cloud_usage,
            commands::cloud_sync,
            commands::erase_everything,
            commands::show_main,
            commands::resize_widget,
            commands::drag_widget,
            commands::tint_frame,
        ])
        .build(tauri::generate_context!())
        .expect("the application could not start");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            // Dropping the recorder closes the microphone.
            app.state::<AppState>().recorder.lock().unwrap_or_else(|e| e.into_inner()).take();
        }
    });
}
