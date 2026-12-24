//! Runs a dictation from shortcut to inserted text. `SessionMachine` decides what is allowed;
//! this module does the recording, network and insertion work around it.

use crate::providers;
use crate::shell;
use crate::state::{lock, AppState, TakeOptions};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use vf_core::audio::capture::{CaptureEvent, Recorder};
use vf_core::audio::{display_level, AudioClip};
use vf_core::db::{InsertMethod, InsertMode, LlmSource, NewTranscription, ProviderKind, Settings};
use vf_core::session::{Outcome, Phase, Stage, Target};
use vf_core::stt::{self, SttOptions, Transcript};
use vf_core::transform::{catalog, TransformOutput, TransformRequest};
use vf_core::{dictionary, http, Result, VfError};
use vf_platform::{Method, Options, WindowRef};

/// Shorter presses are accidents.
const MIN_TAKE: Duration = Duration::from_millis(250);

pub fn publish(app: &AppHandle) {
    let snap = lock(&app.state::<AppState>().session).snapshot();
    let _ = app.emit("session", &snap);
    shell::refresh_widget(app);
}

/// The tray menu. Opening the menu takes the focus away from the user's app, so there is no
/// window to insert into and a new take belongs to VoiceFlow itself.
pub fn toggle_from_tray(app: &AppHandle) {
    let phase = lock(&app.state::<AppState>().session).phase();
    if matches!(phase, Phase::Recording | Phase::Paused) {
        toggle(app);
    } else if phase != Phase::Processing {
        shell::show_main(app);
        if let Err(e) = start(app, TakeOptions { in_app: true, meeting: false }) {
            tracing::warn!("tray: {e}");
        }
    }
}

/// The global shortcut: start, stop, or start again from a finished result.
pub fn toggle(app: &AppHandle) {
    let state = app.state::<AppState>();
    let phase = lock(&state.session).phase();
    let r = match phase {
        Phase::Recording | Phase::Paused => stop(app),
        Phase::Processing => Ok(()),
        _ => start(app, TakeOptions::default()),
    };
    if let Err(e) = r {
        tracing::warn!("shortcut: {e}");
    }
}

pub fn start(app: &AppHandle, mut opts: TakeOptions) -> Result<()> {
    let state = app.state::<AppState>();
    let settings = state.db.settings()?;
    // Read the active window first, before anything of ours can appear.
    let front = state.inserter.as_ref().and_then(|i| vf_platform::Windows::foreground(&i.windows));
    let ours = front.as_ref().is_some_and(|w| w.pid == std::process::id());
    opts.in_app |= ours;
    let target = if opts.in_app { None } else { front };

    // The microphone test and a take would otherwise compete for the device.
    lock(&state.mic_test).take();
    let shown = target.as_ref().map(|w| Target { app: w.app_name(), title: w.title.clone() });
    let take = lock(&state.session).start(shown, providers::speech_destination(&state, &settings))?;
    let minutes = if opts.meeting { 180 } else { settings.max_recording_minutes };
    *lock(&state.target) = target;
    *lock(&state.take) = opts;
    *lock(&state.last_clip) = None;

    // Finding out after speaking that nothing can transcribe it would waste the user's words.
    let opened = providers::transcriber(&state, &settings).and_then(|_| {
        let events = app.clone();
        Recorder::start(settings.microphone_id.as_deref(), Duration::from_secs(minutes as u64 * 60), move |e| match e {
            CaptureEvent::Level(l) => {
                let _ = events.emit("level", display_level(l));
            }
            CaptureEvent::LimitReached | CaptureEvent::Failed(_) => {
                // Called from the capture thread, which `stop` waits for.
                let app = events.clone();
                std::thread::spawn(move || {
                    if let CaptureEvent::Failed(err) = &e {
                        tracing::warn!("capture: {err}");
                    }
                    let _ = stop(&app);
                });
            }
        })
    });
    match opened {
        Ok(r) => {
            // Escape may have been pressed while the device was opening.
            if lock(&state.session).is_capturing() {
                *lock(&state.recorder) = Some(r);
                shell::grab_escape(app, true);
            }
            publish(app);
            Ok(())
        }
        Err(e) => {
            lock(&state.session).fail(take, e.clone(), false);
            publish(app);
            Err(e)
        }
    }
}

pub fn stop(app: &AppHandle) -> Result<()> {
    let state = app.state::<AppState>();
    let elapsed = lock(&state.session).snapshot().elapsed_ms;
    let take = lock(&state.session).stop()?;
    // Whoever has left VoiceFlow in the meantime gets the result where they are now.
    if !shell::app_in_front(app) {
        lock(&state.take).in_app = false;
    }
    shell::grab_escape(app, false);
    publish(app);
    let recorder = lock(&state.recorder).take();
    let clip = recorder.ok_or_else(|| VfError::Microphone("recording had already ended".into())).and_then(Recorder::stop);
    match clip {
        Ok(clip) if elapsed >= MIN_TAKE.as_millis() as u64 => {
            let clip = Arc::new(clip);
            *lock(&state.last_clip) = Some(clip.clone());
            spawn_processing(app, take, clip);
            Ok(())
        }
        Ok(_) => {
            cancel(app);
            Ok(())
        }
        Err(e) => {
            lock(&state.session).fail(take, e.clone(), false);
            publish(app);
            Err(e)
        }
    }
}

/// Stops everything and discards the audio.
pub fn cancel(app: &AppHandle) {
    let state = app.state::<AppState>();
    shell::grab_escape(app, false);
    lock(&state.session).reset();
    let recorder = lock(&state.recorder).take();
    drop(recorder);
    *lock(&state.last_clip) = None;
    *lock(&state.target) = None;
    publish(app);
}

pub fn retry(app: &AppHandle) -> Result<()> {
    let state = app.state::<AppState>();
    let clip = lock(&state.last_clip).clone().ok_or_else(|| VfError::InvalidState("the recording is no longer available".into()))?;
    let take = lock(&state.session).retry()?;
    publish(app);
    spawn_processing(app, take, clip);
    Ok(())
}

fn spawn_processing(app: &AppHandle, take: u64, clip: Arc<AudioClip>) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        match process(&app, take, &clip).await {
            Ok(outcome) => {
                if lock(&state.session).complete(take, outcome) {
                    publish(&app);
                    let _ = app.emit("data-changed", "history");
                    shell::dismiss_later(&app, take);
                }
            }
            Err(e) => {
                if lock(&state.session).fail(take, e, true) {
                    publish(&app);
                }
            }
        }
    });
}

pub fn stt_options(state: &AppState, s: &Settings) -> Result<SttOptions> {
    Ok(SttOptions {
        language: (s.input_language != "auto").then(|| s.input_language.clone()),
        vocabulary: state.db.terms()?.into_iter().map(|t| t.term).collect(),
    })
}

async fn process(app: &AppHandle, take: u64, clip: &AudioClip) -> Result<Outcome> {
    let state = app.state::<AppState>();
    let settings = state.db.settings()?;
    let opts = lock(&state.take).clone();
    let target = lock(&state.target).clone();
    let advance = |stage, progress| {
        if lock(&state.session).advance(take, stage, progress) {
            publish(app);
            Ok(())
        } else {
            Err(VfError::Cancelled)
        }
    };

    let provider = providers::transcriber(&state, &settings)?;
    let mut transcript = stt::transcribe(provider.as_ref(), clip, &stt_options(&state, &settings)?, &|p| {
        let _ = advance(Stage::Transcribing, p);
    })
    .await?;
    transcript.text = dictionary::apply(&transcript.text, &state.db.terms()?);

    // Meeting notes are made by the Meetings page, which also saves them as a document.
    let (mode, instructions) = if opts.meeting { ("raw".into(), None) } else { dictation_mode(&state, &settings)? };
    advance(Stage::Transforming, 0.0)?;
    let transformed = providers::transform(&state, &settings, request(&settings, &mode, instructions, &transcript.text)).await;
    let (out, transform_error) = match transformed {
        Ok(o) => (o, None),
        // The words are safe even when the AI step fails.
        Err(e) => (TransformOutput { text: transcript.text.clone(), ..Default::default() }, Some(e)),
    };
    if !lock(&state.session).is_current(take) {
        return Err(VfError::Cancelled);
    }

    let used_mode = if transform_error.is_some() { "raw".to_string() } else { mode.clone() };
    let id = save(&state, &settings, clip, "microphone", &transcript, &out, &used_mode, target.as_ref())?;
    let mut outcome = Outcome {
        transcription_id: id,
        raw_text: transcript.text.clone(),
        text: out.text.clone(),
        subject: out.subject.clone(),
        mode: used_mode,
        language: transcript.language.clone(),
        duration_ms: clip.duration_ms(),
        provider: if out.used_ai { out.provider.clone() } else { transcript.provider.clone() },
        used_ai: out.used_ai,
        unsupported: out.unsupported.clone(),
        shortened: out.shortened,
        transform_error,
        delivery: None,
        delivered: false,
    };

    // Text the AI may have got wrong, or did not finish, is always shown before it is sent anywhere.
    let safe = outcome.transform_error.is_none() && outcome.unsupported.is_empty() && !outcome.shortened;
    if let (InsertMode::Auto, Some(t), true) = (settings.insert_mode, target, safe) {
        advance(Stage::Inserting, 0.0)?;
        let (message, delivered) = deliver(app, &full_text(&outcome), Some(t), &settings).await;
        outcome.delivery = Some(message);
        outcome.delivered = delivered;
    }
    Ok(outcome)
}

/// The mode and instructions for dictation: the chosen template if it still exists, else the settings.
fn dictation_mode(state: &AppState, s: &Settings) -> Result<(String, Option<String>)> {
    if let Some(id) = &s.template_id {
        if let Some(t) = state.db.templates()?.into_iter().find(|t| &t.id == id) {
            return Ok((t.mode, Some(t.instructions)));
        }
    }
    Ok((s.mode.clone(), (s.mode == "custom").then(|| s.custom_instructions.clone())))
}

fn request(s: &Settings, mode: &str, instructions: Option<String>, text: &str) -> TransformRequest {
    let opt = |v: &str| (!v.is_empty()).then(|| v.to_string());
    TransformRequest {
        mode: mode.into(),
        text: text.into(),
        tone: opt(&s.tone),
        length: opt(&s.length),
        target_language: opt(&s.target_language),
        instructions,
        vocabulary: Vec::new(),
    }
}

pub fn full_text(o: &Outcome) -> String {
    match &o.subject {
        Some(s) => format!("Subject: {s}\n\n{}", o.text),
        None => o.text.clone(),
    }
}

#[allow(clippy::too_many_arguments)]
pub fn save(
    state: &AppState,
    s: &Settings,
    clip: &AudioClip,
    source: &str,
    t: &Transcript,
    out: &TransformOutput,
    mode: &str,
    target: Option<&WindowRef>,
) -> Result<Option<String>> {
    state.db.add_usage("dictation", vf_core::db::word_count(&t.text), clip.duration_ms(), t.language.as_deref(), Some(mode))?;
    if !s.save_history {
        return Ok(None);
    }
    let file = if s.keep_audio_days > 0 {
        let path = state.recordings_dir().join(format!("{}.wav", vf_core::db::new_id()));
        let written = clip.to_wav().and_then(|wav| {
            std::fs::create_dir_all(state.recordings_dir()).and_then(|_| std::fs::write(&path, wav)).map_err(|e| VfError::File(e.to_string()))
        });
        match written {
            Ok(()) => Some(path),
            Err(e) => {
                tracing::warn!("could not keep the audio: {e}");
                None
            }
        }
    } else {
        None
    };
    let recording = state.db.add_recording(source, file.as_deref(), clip.duration_ms(), s.keep_audio_days)?;
    let final_text = match &out.subject {
        Some(sub) => format!("Subject: {sub}\n\n{}", out.text),
        None => out.text.clone(),
    };
    let saved = state.db.add_transcription(&NewTranscription {
        raw_text: t.text.clone(),
        final_text,
        mode: mode.into(),
        language: t.language.clone(),
        segments: t.segments.clone(),
        provider: t.provider.clone(),
        model: t.model.clone(),
        duration_ms: clip.duration_ms(),
        target_app: target.map(|w| w.app_name()),
        recording_id: Some(recording),
    })?;
    Ok(Some(saved.id))
}

/// Inserts text, and falls back to the clipboard with an explanation when it cannot.
/// Returns the message for the user and whether the text reached the app.
pub async fn deliver(app: &AppHandle, text: &str, target: Option<WindowRef>, s: &Settings) -> (String, bool) {
    let app = app.clone();
    let text = text.to_string();
    let (method, restore_clipboard) = (s.insert_method, s.restore_clipboard);
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let Some(inserter) = &state.inserter else {
            return ("Text insertion is not available on this system.".to_string(), false);
        };
        let copy = |reason: String| match inserter.copy(&text) {
            Ok(()) => (format!("{reason} The text is on your clipboard. Press Ctrl+V to paste it."), false),
            Err(e) => (format!("{reason} {e} Copy the text from the window."), false),
        };
        let Some(target) = target else { return copy(String::new()) };
        let opts = Options {
            method: match method {
                InsertMethod::Paste => Method::Paste,
                InsertMethod::Type => Method::Type,
                InsertMethod::Copy => Method::Copy,
            },
            restore_clipboard,
            ..Default::default()
        };
        match inserter.insert(&text, &target, &opts) {
            Ok(r) if r.method == Method::Copy => ("Copied. Press Ctrl+V to paste.".into(), false),
            Ok(r) if !r.clipboard_restored => (format!("Inserted into {}. Your previous clipboard could not be restored.", target.app_name()), true),
            Ok(_) => (format!("Inserted into {}", target.app_name()), true),
            Err(e) => {
                tracing::warn!("insert: {}", e.code());
                copy(e.to_string())
            }
        }
    })
    .await
    .unwrap_or_else(|e| (format!("The text could not be inserted: {e}"), false))
}

/// Transforms text for the editor and records the attempt.
pub async fn transform(state: &AppState, req: TransformRequest, transcription_id: Option<&str>) -> Result<TransformOutput> {
    let s = state.db.settings()?;
    let mode = req.mode.clone();
    let t0 = Instant::now();
    let r = providers::transform(state, &s, req).await;
    let ms = t0.elapsed().as_millis() as u64;
    match &r {
        Ok(o) => {
            state.db.add_job(transcription_id, &mode, ms, Ok((&o.provider, &o.model)))?;
            state.db.add_usage("transformation", vf_core::db::word_count(&o.text), 0, None, Some(&mode))?;
        }
        Err(e) => state.db.add_job(transcription_id, &mode, ms, Err(e.code()))?,
    }
    r
}

/// Loads the speech model in the background so the first dictation is quick.
pub fn preload_model(app: &AppHandle) {
    #[cfg(feature = "local-whisper")]
    {
        let app = app.clone();
        std::thread::spawn(move || {
            let state = app.state::<AppState>();
            let Ok(s) = state.db.settings() else { return };
            let Ok(m) = stt::models::find(&s.local_model) else { return };
            if s.stt_source == vf_core::db::SttSource::Local && stt::models::is_installed(&state.models_dir(), m) {
                if let Err(e) = state.models.preload(&stt::models::path(&state.models_dir(), m.id)) {
                    tracing::warn!("model preload: {e}");
                }
            }
        });
    }
    #[cfg(not(feature = "local-whisper"))]
    let _ = app;
}

pub fn sends_text_away(state: &AppState, s: &Settings) -> bool {
    let uses_ai = dictation_mode(state, s).and_then(|(m, _)| Ok(catalog().mode(&m)?.needs_ai)).unwrap_or(true);
    let away = match s.llm_source {
        LlmSource::None => false,
        LlmSource::Cloud => true,
        LlmSource::Api => state.db.provider(ProviderKind::Llm).ok().flatten().is_some_and(|p| !http::is_this_computer(&p.base_url)),
    };
    uses_ai && away && providers::has_ai(state, s)
}
