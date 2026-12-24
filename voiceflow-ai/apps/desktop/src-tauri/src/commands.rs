//! Everything the UI may ask for. Errors reach it as `{ code, message, transient }`.

use crate::state::{lock, AppState, TakeOptions};
use crate::{dictation, providers, shell};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_autostart::ManagerExt;
use vf_core::audio::capture::{input_devices, CaptureEvent, InputDevice, Recorder};
use vf_core::audio::{decode, display_level};
use vf_core::db::*;
use vf_core::session::Snapshot;
use vf_core::stt::{self, models};
use vf_core::transform::{self, Catalog, TransformOutput, TransformRequest};
use vf_core::{dictionary, export, http, llm, Result, VfError};

type S<'a> = State<'a, AppState>;

#[derive(Serialize)]
pub struct ModelStatus {
    #[serde(flatten)]
    info: models::ModelInfo,
    installed: bool,
}

#[derive(Serialize)]
pub struct ProviderStatus {
    config: ProviderConfig,
    label: String,
    has_key: bool,
}

#[derive(Serialize)]
pub struct Bootstrap {
    settings: Settings,
    catalog: &'static Catalog,
    models: Vec<ModelStatus>,
    presets: Vec<Value>,
    stt: Option<ProviderStatus>,
    llm: Option<ProviderStatus>,
    cloud_email: Option<String>,
    has_ai: bool,
    speech_goes_to: Option<String>,
    sends_text_away: bool,
    shortcut_error: Option<String>,
    can_insert: bool,
    os: &'static str,
    version: &'static str,
}

fn provider_status(state: &AppState, kind: ProviderKind) -> Result<Option<ProviderStatus>> {
    let Some(config) = state.db.provider(kind)? else { return Ok(None) };
    Ok(Some(ProviderStatus { label: providers::label(&config), has_key: state.secrets.get(kind.secret()).ok().flatten().is_some(), config }))
}

#[tauri::command]
pub fn bootstrap(state: S) -> Result<Bootstrap> {
    let settings = state.db.settings()?;
    let dir = state.models_dir();
    let shortcut_error = lock(&state.shortcut_error).clone();
    Ok(Bootstrap {
        catalog: transform::catalog(),
        models: models::MODELS.iter().map(|m| ModelStatus { info: *m, installed: models::is_installed(&dir, m) }).collect(),
        presets: providers::PRESETS.iter().map(|p| json!({ "id": p.0, "label": p.1, "base_url": p.2, "stt_model": p.3, "llm_model": p.4 })).collect(),
        stt: provider_status(&state, ProviderKind::Stt)?,
        llm: provider_status(&state, ProviderKind::Llm)?,
        // A locked credential store must not stop the app from opening.
        cloud_email: providers::cloud(&state, &settings).and_then(|c| c.email()).unwrap_or(None),
        has_ai: providers::has_ai(&state, &settings),
        speech_goes_to: providers::speech_destination(&state, &settings),
        sends_text_away: dictation::sends_text_away(&state, &settings),
        shortcut_error,
        can_insert: state.inserter.is_some(),
        os: std::env::consts::OS,
        version: env!("CARGO_PKG_VERSION"),
        settings,
    })
}

#[tauri::command]
pub fn save_settings(app: AppHandle, state: S, mut settings: Settings) -> Result<Settings> {
    let old = state.db.settings()?;
    // These two belong to the shell and would be stale in the UI's copy.
    settings.widget_position = old.widget_position;
    settings.sync_cursor = old.sync_cursor.clone();
    if settings.sync_transcripts && !old.sync_transcripts {
        // Transcripts from before this moment were passed over, so the next sync reads from the beginning.
        settings.sync_cursor = None;
    }
    settings.validate()?;
    if settings.shortcut != old.shortcut && !shell::register_shortcut(&app, &settings.shortcut) {
        let message = lock(&state.shortcut_error).clone().unwrap_or_default();
        shell::register_shortcut(&app, &old.shortcut);
        return Err(VfError::InvalidInput(message));
    }
    if settings.launch_at_login != old.launch_at_login {
        let a = app.autolaunch();
        let r = if settings.launch_at_login { a.enable() } else { a.disable() };
        r.map_err(|e| VfError::InvalidInput(format!("Starting with Windows could not be changed: {e}")))?;
    }
    state.db.save_settings(&settings)?;
    if settings.local_model != old.local_model || settings.stt_source != old.stt_source {
        dictation::preload_model(&app);
    }
    if settings.keep_history_days != old.keep_history_days {
        state.purge_expired();
    }
    shell::refresh_widget(&app);
    let _ = app.emit("settings-changed", ());
    Ok(settings)
}

// ── Microphone ──────────────────────────────────────────────────────────────

#[tauri::command(async)]
pub fn list_microphones() -> Result<Vec<InputDevice>> {
    input_devices()
}

/// Opens the microphone to show its level. Nothing is kept.
#[tauri::command(async)]
pub fn mic_test_start(app: AppHandle, state: S, device_id: Option<String>) -> Result<()> {
    if lock(&state.session).is_capturing() {
        return Err(VfError::MicrophoneBusy);
    }
    lock(&state.mic_test).take();
    let r = Recorder::start(device_id.as_deref(), Duration::from_secs(60), move |e| {
        if let CaptureEvent::Level(l) = e {
            let _ = app.emit("level", display_level(l));
        }
    })?;
    *lock(&state.mic_test) = Some(r);
    Ok(())
}

#[tauri::command(async)]
pub fn mic_test_stop(state: S) {
    lock(&state.mic_test).take();
}

// ── Dictation session ───────────────────────────────────────────────────────

#[tauri::command]
pub fn session_state(state: S) -> Snapshot {
    lock(&state.session).snapshot()
}

/// Starts a take from the main window or, with `from_widget`, for the app behind the widget.
#[tauri::command(async)]
pub fn session_start(app: AppHandle, state: S, meeting: bool, consent: bool, from_widget: bool) -> Result<()> {
    if meeting {
        require_consent(&state, consent, "recorded")?;
    }
    dictation::start(&app, TakeOptions { in_app: !from_widget, meeting })
}

fn require_consent(state: &AppState, consent: bool, what: &str) -> Result<()> {
    if !consent {
        return Err(VfError::InvalidInput("Confirm that everyone in the meeting has agreed to be recorded.".into()));
    }
    state.db.audit("meeting_consent_confirmed", Some(what))
}

#[tauri::command(async)]
pub fn session_stop(app: AppHandle) -> Result<()> {
    dictation::stop(&app)
}

#[tauri::command(async)]
pub fn session_pause(app: AppHandle, state: S) -> Result<()> {
    lock(&state.session).pause()?;
    if let Some(r) = lock(&state.recorder).as_ref() {
        r.pause();
    }
    dictation::publish(&app);
    Ok(())
}

#[tauri::command(async)]
pub fn session_resume(app: AppHandle, state: S) -> Result<()> {
    lock(&state.session).resume()?;
    if let Some(r) = lock(&state.recorder).as_ref() {
        r.resume();
    }
    dictation::publish(&app);
    Ok(())
}

#[tauri::command(async)]
pub fn session_cancel(app: AppHandle) {
    dictation::cancel(&app)
}

/// Runs the last recording again, optionally on this computer instead of the usual service.
#[tauri::command(async)]
pub fn session_retry(app: AppHandle, state: S, on_device: bool) -> Result<()> {
    if on_device {
        let mut s = state.db.settings()?;
        s.stt_source = SttSource::Local;
        providers::transcriber(&state, &s)?;
        state.db.save_settings(&s)?;
        let _ = app.emit("settings-changed", ());
    }
    dictation::retry(&app)
}

#[tauri::command]
pub async fn session_insert(app: AppHandle, state: S<'_>) -> Result<()> {
    let snap = lock(&state.session).snapshot();
    let outcome = snap.outcome.ok_or_else(|| VfError::InvalidState("there is no result yet".into()))?;
    let target = lock(&state.target).clone();
    let settings = state.db.settings()?;
    let (message, delivered) = dictation::deliver(&app, &dictation::full_text(&outcome), target, &settings).await;
    lock(&state.session).update_outcome(|o| {
        o.delivery = Some(message);
        o.delivered = delivered;
    })?;
    dictation::publish(&app);
    shell::dismiss_later(&app, snap.take);
    Ok(())
}

#[tauri::command(async)]
pub fn session_copy(app: AppHandle, state: S) -> Result<()> {
    let outcome = lock(&state.session).snapshot().outcome.ok_or_else(|| VfError::InvalidState("there is no result yet".into()))?;
    copy(&state, &dictation::full_text(&outcome))?;
    lock(&state.session).update_outcome(|o| o.delivery = Some("Copied".into()))?;
    dictation::publish(&app);
    Ok(())
}

fn copy(state: &AppState, text: &str) -> Result<()> {
    let i = state.inserter.as_ref().ok_or_else(|| VfError::InvalidState("the clipboard is not available".into()))?;
    i.copy(text).map_err(|e| VfError::InvalidState(e.to_string()))
}

#[tauri::command(async)]
pub fn copy_text(state: S, text: String) -> Result<()> {
    copy(&state, &text)
}

// ── Files ───────────────────────────────────────────────────────────────────

/// Transcribes a file the user chose. Progress arrives as `file-progress` events.
#[tauri::command]
pub async fn transcribe_file(app: AppHandle, state: S<'_>, path: PathBuf, meeting: bool, consent: bool) -> Result<Transcription> {
    if meeting {
        require_consent(&state, consent, "uploaded")?;
    }
    let job = state.file_job.fetch_add(1, Ordering::SeqCst) + 1;
    let settings = state.db.settings()?;
    let provider = providers::transcriber(&state, &settings)?;
    let clip = tauri::async_runtime::spawn_blocking(move || decode::decode_file(&path)).await.map_err(|e| VfError::InvalidAudio(e.to_string()))??;
    let options = dictation::stt_options(&state, &settings)?;
    let progress = |p: f32| {
        let _ = app.emit("file-progress", p);
    };
    let work = stt::transcribe(provider.as_ref(), &clip, &options, &progress);
    tokio::pin!(work);
    let mut t = loop {
        tokio::select! {
            r = &mut work => break r?,
            _ = tokio::time::sleep(Duration::from_millis(200)) => {
                if state.file_job.load(Ordering::SeqCst) != job {
                    return Err(VfError::Cancelled);
                }
            }
        }
    };
    t.text = dictionary::apply(&t.text, &state.db.terms()?);
    let out = TransformOutput { text: t.text.clone(), ..Default::default() };
    let id = dictation::save(&state, &settings, &clip, "upload", &t, &out, "raw", None)?;
    let _ = app.emit("data-changed", "history");
    match id {
        Some(id) => state.db.transcription(&id),
        // History is off: return the transcript without storing it.
        None => Ok(Transcription {
            raw_text: t.text.clone(),
            final_text: t.text.clone(),
            mode: "raw".into(),
            language: t.language,
            segments: t.segments,
            provider: t.provider,
            model: t.model,
            word_count: word_count(&t.text),
            duration_ms: clip.duration_ms(),
            ..Default::default()
        }),
    }
}

#[tauri::command]
pub fn cancel_file(state: S) {
    state.file_job.fetch_add(1, Ordering::SeqCst);
}

#[tauri::command]
pub async fn transform(state: S<'_>, request: TransformRequest, transcription_id: Option<String>) -> Result<TransformOutput> {
    dictation::transform(&state, request, transcription_id.as_deref()).await
}

// ── Providers and models ────────────────────────────────────────────────────

#[tauri::command(async)]
pub fn save_provider(app: AppHandle, state: S, kind: ProviderKind, mut config: ProviderConfig, api_key: Option<String>) -> Result<()> {
    config.base_url = http::validate_base_url(&config.base_url)?;
    config.model = config.model.trim().to_string();
    if config.model.is_empty() {
        return Err(VfError::InvalidInput("Enter a model name.".into()));
    }
    let moved = state.db.provider(kind)?.is_some_and(|old| old.base_url != config.base_url);
    match api_key.map(|k| k.trim().to_string()).filter(|k| !k.is_empty()) {
        Some(k) => state.secrets.set(kind.secret(), &k)?,
        // A key must never be sent to a service it was not entered for.
        None if moved => state.secrets.delete(kind.secret())?,
        None => {}
    }
    state.db.save_provider(kind, &config)?;
    let mut s = state.db.settings()?;
    match kind {
        ProviderKind::Stt => s.stt_source = SttSource::Api,
        ProviderKind::Llm => s.llm_source = LlmSource::Api,
    }
    state.db.save_settings(&s)?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

#[tauri::command(async)]
pub fn remove_provider(app: AppHandle, state: S, kind: ProviderKind) -> Result<()> {
    state.secrets.delete(kind.secret())?;
    state.db.delete_provider(kind)?;
    let mut s = state.db.settings()?;
    match kind {
        ProviderKind::Stt if s.stt_source == SttSource::Api => s.stt_source = SttSource::Local,
        ProviderKind::Llm if s.llm_source == LlmSource::Api => s.llm_source = LlmSource::None,
        _ => {}
    }
    state.db.save_settings(&s)?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

/// Contacts the service and returns the models it offers.
#[tauri::command]
pub async fn test_provider(state: S<'_>, kind: ProviderKind, config: ProviderConfig, api_key: Option<String>) -> Result<Vec<String>> {
    let typed = api_key.filter(|k| !k.trim().is_empty());
    let saved_for_this = state.db.provider(kind)?.is_some_and(|p| p.base_url == config.base_url.trim().trim_end_matches('/'));
    let key = match typed {
        Some(k) => Some(k.trim().to_string()),
        None if saved_for_this => state.secrets.get(kind.secret())?,
        None => None,
    };
    llm::list_models(&providers::label(&config), &config.base_url, key.as_deref()).await
}

#[tauri::command]
pub async fn download_model(app: AppHandle, state: S<'_>, id: String) -> Result<()> {
    #[cfg(feature = "local-whisper")]
    vf_core::stt::local::check_processor()?;
    let cancel = Arc::new(AtomicBool::new(false));
    {
        let mut slot = lock(&state.download_cancel);
        if slot.is_some() {
            return Err(VfError::InvalidState("another model is downloading".into()));
        }
        *slot = Some(cancel.clone());
    }
    let r = models::download(&state.models_dir(), &id, &cancel, |done, total| {
        let _ = app.emit("model-progress", json!({ "id": id, "done": done, "total": total }));
    })
    .await;
    *lock(&state.download_cancel) = None;
    r?;
    let _ = app.emit("settings-changed", ());
    dictation::preload_model(&app);
    Ok(())
}

#[tauri::command]
pub fn cancel_download(state: S) {
    if let Some(c) = lock(&state.download_cancel).as_ref() {
        c.store(true, Ordering::Relaxed);
    }
}

#[tauri::command(async)]
pub fn delete_model(app: AppHandle, state: S, id: String) -> Result<()> {
    let m = models::find(&id)?;
    #[cfg(feature = "local-whisper")]
    state.models.clear();
    std::fs::remove_file(models::path(&state.models_dir(), m.id)).map_err(|e| VfError::File(e.to_string()))?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

// ── Library ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn list_transcriptions(state: S, query: String, offset: u32) -> Result<Vec<Transcription>> {
    state.db.transcriptions(&query, 50, offset)
}

#[tauri::command]
pub fn get_transcription(state: S, id: String) -> Result<Transcription> {
    state.db.transcription(&id)
}

#[tauri::command]
pub fn update_transcription(state: S, id: String, text: String, mode: String) -> Result<Transcription> {
    state.db.update_transcription(&id, &text, &mode)
}

#[tauri::command]
pub fn delete_transcription(state: S, id: String) -> Result<()> {
    if let Some(p) = state.db.delete_transcription(&id)? {
        state.delete_audio(&p);
    }
    Ok(())
}

#[tauri::command(async)]
pub fn export_history(state: S, path: PathBuf) -> Result<usize> {
    let mut all = Vec::new();
    loop {
        let page = state.db.transcriptions("", 500, all.len() as u32)?;
        if page.is_empty() {
            break;
        }
        all.extend(page);
    }
    export::write_history(&path, &all)?;
    state.db.audit("history_exported", None)?;
    Ok(all.len())
}

#[tauri::command]
pub fn list_documents(state: S, query: String) -> Result<Vec<Document>> {
    state.db.documents(&query)
}

#[tauri::command]
pub fn save_document(state: S, id: Option<String>, title: String, content: String, kind: String) -> Result<Document> {
    state.db.save_document(id.as_deref(), &title, &content, &kind)
}

#[tauri::command]
pub fn delete_document(state: S, id: String) -> Result<()> {
    state.db.delete_document(&id)
}

#[tauri::command(async)]
pub fn export_document(path: PathBuf, title: String, content: String) -> Result<()> {
    export::write_document(&path, &title, &content)
}

#[tauri::command]
pub fn list_templates(state: S) -> Result<Vec<Template>> {
    state.db.templates()
}

#[derive(Deserialize)]
pub struct TemplateInput {
    id: Option<String>,
    name: String,
    mode: String,
    instructions: String,
}

#[tauri::command]
pub fn save_template(state: S, template: TemplateInput) -> Result<()> {
    state.db.save_template(template.id.as_deref(), &template.name, &template.mode, &template.instructions)
}

#[tauri::command]
pub fn delete_template(state: S, id: String) -> Result<()> {
    state.db.delete_template(&id)
}

#[tauri::command]
pub fn list_dictionary(state: S) -> Result<Vec<DictionaryEntry>> {
    state.db.dictionary()
}

#[tauri::command]
pub fn save_term(state: S, id: Option<String>, term: String, aliases: Vec<String>) -> Result<()> {
    state.db.save_term(id.as_deref(), &term, &aliases)
}

#[tauri::command]
pub fn delete_term(state: S, id: String) -> Result<()> {
    state.db.delete_term(&id)
}

#[tauri::command]
pub fn analytics(state: S) -> Result<Analytics> {
    state.db.analytics(state.db.settings()?.typing_wpm)
}

// ── Cloud ───────────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn cloud_sign_in(app: AppHandle, state: S<'_>, url: String, email: String, password: String, register: bool) -> Result<()> {
    let mut s = state.db.settings()?;
    s.cloud_url = http::validate_base_url(&url)?;
    providers::cloud(&state, &s)?.sign_in(email.trim(), &password, register).await?;
    // A different account or server starts from the beginning, in both directions.
    s.sync_cursor = None;
    state.db.resend_all()?;
    state.db.save_settings(&s)?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

#[tauri::command]
pub async fn cloud_sign_out(app: AppHandle, state: S<'_>) -> Result<()> {
    let mut s = state.db.settings()?;
    providers::cloud(&state, &s)?.sign_out().await?;
    s.sync_enabled = false;
    s.sync_cursor = None;
    if s.stt_source == SttSource::Cloud {
        s.stt_source = SttSource::Local;
    }
    if s.llm_source == LlmSource::Cloud {
        s.llm_source = LlmSource::None;
    }
    state.db.save_settings(&s)?;
    state.db.clear_subscription()?;
    let _ = app.emit("settings-changed", ());
    Ok(())
}

#[tauri::command]
pub async fn cloud_usage(state: S<'_>) -> Result<Value> {
    let s = state.db.settings()?;
    let u = providers::cloud(&state, &s)?.usage().await?;
    state.db.save_subscription(&u)?;
    Ok(u)
}

pub async fn sync(state: &AppState) -> Result<u32> {
    let s = state.db.settings()?;
    let (cursor, received) = providers::cloud(state, &s)?.sync(&state.db, s.sync_cursor.as_deref(), s.sync_transcripts).await?;
    let mut s = state.db.settings()?;
    s.sync_cursor = Some(cursor);
    state.db.save_settings(&s)?;
    Ok(received)
}

#[tauri::command]
pub async fn cloud_sync(app: AppHandle, state: S<'_>) -> Result<u32> {
    let n = sync(&state).await?;
    let _ = app.emit("data-changed", "sync");
    Ok(n)
}

#[tauri::command(async)]
pub fn erase_everything(app: AppHandle, state: S) -> Result<()> {
    for f in state.db.erase_content()? {
        state.delete_audio(&f);
    }
    let _ = app.emit("data-changed", "all");
    Ok(())
}

// ── Windows ─────────────────────────────────────────────────────────────────

#[tauri::command]
pub fn show_main(app: AppHandle) {
    shell::show_main(&app)
}

#[tauri::command]
pub fn tint_frame(app: AppHandle, dark: bool) {
    shell::tint_frame(&app, dark)
}

#[tauri::command]
pub fn resize_widget(app: AppHandle, width: f64, height: f64) {
    shell::resize_widget(&app, width.clamp(120.0, 520.0), height.clamp(40.0, 420.0))
}

#[tauri::command]
pub fn drag_widget(app: AppHandle) {
    shell::drag_widget(&app)
}
