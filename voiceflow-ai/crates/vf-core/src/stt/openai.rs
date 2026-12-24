//! Any service that implements OpenAI's `POST /audio/transcriptions`: OpenAI, Groq, a self-hosted
//! Whisper server and others.

use super::{is_hallucinated, language_code, Segment, SttOptions, Transcriber, Transcript};
use crate::audio::AudioClip;
use crate::{http, Result};
use async_trait::async_trait;
use reqwest::multipart::{Form, Part};
use serde_json::Value;
use std::time::Duration;

pub struct OpenAiTranscriber {
    pub label: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub model: String,
    pub timeout: Duration,
}

impl OpenAiTranscriber {
    pub fn new(label: &str, base_url: &str, api_key: Option<String>, model: &str) -> Result<Self> {
        Ok(Self {
            label: label.into(),
            base_url: http::validate_base_url(base_url)?,
            api_key,
            model: model.into(),
            timeout: Duration::from_secs(120),
        })
    }

    /// Only the Whisper models return timestamps and a detected language.
    fn verbose(&self) -> bool {
        !self.model.starts_with("gpt-")
    }
}

#[async_trait]
impl Transcriber for OpenAiTranscriber {
    fn name(&self) -> &str {
        &self.label
    }

    /// The common limit is 25 MB. Ten minutes of 16 kHz mono PCM is about 19 MB.
    fn max_chunk_seconds(&self) -> usize {
        600
    }

    async fn transcribe_chunk(&self, clip: &AudioClip, opts: &SttOptions) -> Result<Transcript> {
        let file = Part::bytes(clip.to_wav()?).file_name("audio.wav").mime_str("audio/wav").expect("valid mime type");
        let mut form = Form::new()
            .part("file", file)
            .text("model", self.model.clone())
            .text("response_format", if self.verbose() { "verbose_json" } else { "json" });
        if let Some(l) = &opts.language {
            form = form.text("language", l.clone());
        }
        if let Some(p) = opts.vocabulary_hint() {
            form = form.text("prompt", p);
        }
        let mut req = http::client()
            .post(format!("{}/audio/transcriptions", self.base_url))
            .timeout(self.timeout)
            .multipart(form);
        if let Some(k) = &self.api_key {
            req = req.bearer_auth(k);
        }
        let v = http::send_json(&self.label, req).await?;
        Ok(parse(&v, &self.label, &self.model, opts))
    }
}

fn parse(v: &Value, provider: &str, model: &str, opts: &SttOptions) -> Transcript {
    let num = |s: &Value, k: &str| s[k].as_f64().unwrap_or(0.0);
    let segments: Option<Vec<Segment>> = v["segments"].as_array().map(|a| {
        a.iter()
            .filter(|s| !is_hallucinated(num(s, "no_speech_prob") as f32, num(s, "avg_logprob") as f32))
            .map(|s| Segment {
                start_ms: (num(s, "start") * 1000.0) as u64,
                end_ms: (num(s, "end") * 1000.0) as u64,
                text: s["text"].as_str().unwrap_or_default().trim().to_string(),
            })
            .collect()
    });
    let text = match &segments {
        Some(s) if !v["segments"].as_array().unwrap().is_empty() => {
            s.iter().map(|s| s.text.as_str()).collect::<Vec<_>>().join(" ")
        }
        _ => v["text"].as_str().unwrap_or_default().trim().to_string(),
    };
    Transcript {
        text,
        language: v["language"].as_str().map(language_code).or_else(|| opts.language.clone()),
        segments: segments.unwrap_or_default(),
        provider: provider.into(),
        model: model.into(),
    }
}
