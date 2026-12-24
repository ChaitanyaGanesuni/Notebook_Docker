//! Builds providers from the user's settings.

use crate::state::AppState;
use vf_core::cloud::CloudClient;
use vf_core::db::{LlmSource, ProviderConfig, ProviderKind, Settings, SttSource};
use vf_core::llm::{ChatModel, OpenAiChat};
use vf_core::stt::{models, openai::OpenAiTranscriber, Transcriber};
use vf_core::transform::{self, TransformOutput, TransformRequest};
use vf_core::{http, Result, VfError};

/// Services with known addresses. "custom" covers everything else.
pub const PRESETS: &[(&str, &str, &str, &str, &str)] = &[
    // id, label, base URL, default speech model, default language model
    ("openai", "OpenAI", "https://api.openai.com/v1", "whisper-1", "gpt-4o-mini"),
    ("groq", "Groq", "https://api.groq.com/openai/v1", "whisper-large-v3-turbo", "llama-3.3-70b-versatile"),
    ("ollama", "Ollama (this computer)", "http://localhost:11434/v1", "", "llama3.2"),
    ("lmstudio", "LM Studio (this computer)", "http://localhost:1234/v1", "", ""),
    ("custom", "Other OpenAI-compatible service", "", "", ""),
];

pub fn label(p: &ProviderConfig) -> String {
    match PRESETS.iter().find(|x| x.0 == p.preset && x.0 != "custom") {
        Some(x) => x.1.to_string(),
        None => p.base_url.split("//").nth(1).and_then(|s| s.split('/').next()).unwrap_or("Your AI provider").to_string(),
    }
}

fn configured(state: &AppState, kind: ProviderKind) -> Result<(ProviderConfig, Option<String>)> {
    let what = if kind == ProviderKind::Stt { "A transcription service" } else { "An AI provider" };
    let p = state.db.provider(kind)?.ok_or_else(|| VfError::ProviderNotConfigured(what.into()))?;
    let key = match state.secrets.get(kind.secret()) {
        // A model on this computer usually has no key, so it must work without a credential store too.
        Err(e) if http::is_this_computer(&p.base_url) => {
            tracing::warn!("{e}");
            None
        }
        r => r?,
    };
    Ok((p, key))
}

pub fn cloud(state: &AppState, s: &Settings) -> Result<CloudClient> {
    CloudClient::new(&s.cloud_url, state.secrets.clone())
}

pub fn transcriber(state: &AppState, s: &Settings) -> Result<Box<dyn Transcriber>> {
    Ok(match s.stt_source {
        SttSource::Local => local(state, s)?,
        SttSource::Api => {
            let (p, key) = configured(state, ProviderKind::Stt)?;
            Box::new(OpenAiTranscriber::new(&label(&p), &p.base_url, key, &p.model)?)
        }
        SttSource::Cloud => Box::new(cloud(state, s)?),
    })
}

#[cfg(feature = "local-whisper")]
fn local(state: &AppState, s: &Settings) -> Result<Box<dyn Transcriber>> {
    vf_core::stt::local::check_processor()?;
    let m = models::find(&s.local_model)?;
    if !models::is_installed(&state.models_dir(), m) {
        return Err(VfError::ModelMissing(m.label.into()));
    }
    Ok(Box::new(vf_core::stt::local::LocalTranscriber {
        cache: state.models.clone(),
        model_path: models::path(&state.models_dir(), m.id),
        model_name: m.label.into(),
    }))
}

#[cfg(not(feature = "local-whisper"))]
fn local(_: &AppState, _: &Settings) -> Result<Box<dyn Transcriber>> {
    Err(VfError::Model("this build does not include on-device transcription".into()))
}

/// The service that receives the user's speech, or `None` when it stays on this computer.
pub fn speech_destination(state: &AppState, s: &Settings) -> Option<String> {
    match s.stt_source {
        SttSource::Local => None,
        SttSource::Cloud => Some("VoiceFlow Cloud".into()),
        SttSource::Api => state.db.provider(ProviderKind::Stt).ok().flatten().filter(|p| !http::is_this_computer(&p.base_url)).map(|p| label(&p)),
    }
}

pub fn has_ai(state: &AppState, s: &Settings) -> bool {
    match s.llm_source {
        LlmSource::None => false,
        LlmSource::Cloud => true,
        LlmSource::Api => state.db.provider(ProviderKind::Llm).is_ok_and(|p| p.is_some()),
    }
}

pub async fn transform(state: &AppState, s: &Settings, mut req: TransformRequest) -> Result<TransformOutput> {
    let terms = state.db.terms()?;
    req.vocabulary = terms.iter().map(|t| t.term.clone()).take(200).collect();
    let needs_ai = transform::catalog().mode(&req.mode)?.needs_ai;
    match s.llm_source {
        LlmSource::Cloud if needs_ai => {
            if req.text.trim().is_empty() {
                return Err(VfError::InvalidInput("There is no text to work with yet.".into()));
            }
            let out = cloud(state, s)?.transform(&req).await?;
            // The service rejected what its AI wrote, so tidy the words here.
            if out.used_ai { Ok(out) } else { transform::run(&req, &terms, None).await }
        }
        LlmSource::Api if needs_ai => {
            let (p, key) = configured(state, ProviderKind::Llm)?;
            let chat = OpenAiChat::new(&label(&p), &p.base_url, key, &p.model)?;
            transform::run(&req, &terms, Some(&chat as &dyn ChatModel)).await
        }
        _ => transform::run(&req, &terms, None).await,
    }
}
