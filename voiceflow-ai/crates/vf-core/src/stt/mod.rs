//! Transcription. Providers handle one chunk; this module does everything they share: rejecting
//! silence, splitting long audio, retrying, and stitching timestamps back together.

#[cfg(feature = "local-whisper")]
pub mod local;
pub mod models;
pub mod openai;

use crate::audio::{vad, AudioClip};
use crate::{http, Result, VfError};
use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Default)]
pub struct SttOptions {
    /// `None` lets the provider detect the language.
    pub language: Option<String>,
    /// Personal dictionary terms, passed as a spelling hint.
    pub vocabulary: Vec<String>,
}

impl SttOptions {
    /// Whisper reads at most about 224 tokens of prompt, so long dictionaries are cut.
    pub fn vocabulary_hint(&self) -> Option<String> {
        let mut out = String::new();
        for term in &self.vocabulary {
            if out.len() + term.len() + 2 > 500 {
                break;
            }
            if !out.is_empty() {
                out.push_str(", ");
            }
            out.push_str(term);
        }
        (!out.is_empty()).then_some(out)
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Segment {
    pub start_ms: u64,
    pub end_ms: u64,
    pub text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Transcript {
    pub text: String,
    /// ISO 639-1 code, when the provider reports one.
    pub language: Option<String>,
    pub segments: Vec<Segment>,
    pub provider: String,
    pub model: String,
}

#[async_trait]
pub trait Transcriber: Send + Sync {
    fn name(&self) -> &str;
    fn max_chunk_seconds(&self) -> usize;
    async fn transcribe_chunk(&self, clip: &AudioClip, opts: &SttOptions) -> Result<Transcript>;
}

/// Transcribes a recording of any length. `progress` receives 0.0 to 1.0.
pub async fn transcribe(
    provider: &dyn Transcriber,
    clip: &AudioClip,
    opts: &SttOptions,
    progress: &(dyn Fn(f32) + Sync),
) -> Result<Transcript> {
    let range = vad::speech_range(clip).ok_or(VfError::NoSpeech)?;
    let lead_ms = range.start as u64 * 1000 / crate::audio::SAMPLE_RATE as u64;
    let speech = AudioClip::new(clip.samples[range.start..range.end].to_vec()).boost_quiet();

    let parts = speech.split(provider.max_chunk_seconds());
    let total = parts.len();
    let mut out = Transcript::default();
    let mut opts = opts.clone();
    for (i, (offset, part)) in parts.iter().enumerate() {
        // A long recording can contain a stretch with nobody talking. Models invent text for those.
        if vad::speech_range(part).is_some() {
            let t = http::with_retry(3, Duration::from_millis(600), || provider.transcribe_chunk(part, &opts)).await?;
            if is_looping(&t.text) || is_wrong_script(&t.text, opts.language.as_deref().or(t.language.as_deref())) {
                return Err(VfError::Unintelligible);
            }
            append(&mut out, t, lead_ms + offset);
            // Later chunks keep the language found in the first, so one quiet chunk cannot flip it.
            if opts.language.is_none() {
                opts.language = out.language.clone();
            }
        }
        progress((i + 1) as f32 / total as f32);
    }
    if out.text.trim().is_empty() {
        return Err(VfError::NoSpeech);
    }
    Ok(out)
}

fn append(out: &mut Transcript, t: Transcript, offset_ms: u64) {
    let text = t.text.trim();
    if !text.is_empty() {
        if !out.text.is_empty() {
            out.text.push(' ');
        }
        out.text.push_str(text);
    }
    out.segments.extend(t.segments.into_iter().map(|s| Segment {
        start_ms: s.start_ms + offset_ms,
        end_ms: s.end_ms + offset_ms,
        text: s.text.trim().to_string(),
    }));
    out.language = out.language.take().or(t.language);
    out.provider = t.provider;
    out.model = t.model;
}

/// Whisper's own test for text it made up over silence.
pub(crate) fn is_hallucinated(no_speech_prob: f32, avg_logprob: f32) -> bool {
    no_speech_prob > 0.6 && avg_logprob < -1.0
}

/// Speech models that lose the thread repeat one phrase until they run out of room. That output is
/// not what was said and must never be shown as a transcript.
pub(crate) fn is_looping(text: &str) -> bool {
    fn longest_run<T: PartialEq>(items: &[T], unit: usize) -> usize {
        let (mut best, mut same) = (0, 0);
        for i in unit..items.len() {
            same = if items[i] == items[i - unit] { same + 1 } else { 0 };
            best = best.max(same);
        }
        best / unit + 1
    }
    let words: Vec<String> = text.split_whitespace().map(str::to_lowercase).collect();
    let by_word = (1..=10).any(|u| {
        let n = longest_run(&words, u);
        n >= 5 && n * u >= 12
    });
    let chars: Vec<char> = text.chars().filter(|c| !c.is_whitespace()).collect();
    by_word || (2..=12).any(|u| longest_run(&chars, u) * u >= 48)
}

/// A model that does not know a language well can answer in unrelated alphabets. English, Hindi and
/// Telugu, and any mix of them, use only three scripts.
pub(crate) fn is_wrong_script(text: &str, language: Option<&str>) -> bool {
    if !matches!(language, Some("en" | "hi" | "te")) {
        return false;
    }
    let (mut letters, mut foreign) = (0, 0);
    for c in text.chars().filter(|c| c.is_alphabetic()) {
        letters += 1;
        let known = matches!(c as u32, 0..=0x24F | 0x1E00..=0x1EFF | 0x0900..=0x097F | 0x0C00..=0x0C7F);
        foreign += usize::from(!known);
    }
    foreign * 100 > letters * 15
}

/// Some providers answer with a language name instead of a code.
pub(crate) fn language_code(name: &str) -> String {
    let n = name.trim().to_lowercase();
    match n.as_str() {
        "english" => "en",
        "hindi" => "hi",
        "telugu" => "te",
        "urdu" => "ur",
        "tamil" => "ta",
        "kannada" => "kn",
        "marathi" => "mr",
        "bengali" => "bn",
        other => other,
    }
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_loops_but_not_emphasis() {
        assert!(is_looping(&"arning o ".repeat(24)));
        assert!(is_looping(&format!("We begin well {}", "and then it ".repeat(9))));
        assert!(is_looping(&"లో".repeat(40)));
        for ok in [
            "no no no no no that is wrong",
            "It was very very very good.",
            "The build is done and the tests are done and the docs are done and the release is done.",
            "one two three one two three one two three",
            "",
        ] {
            assert!(!is_looping(ok), "{ok}");
        }
    }

    #[test]
    fn detects_answers_in_unrelated_alphabets() {
        // Whisper Small answered a Telugu sentence with this.
        assert!(is_wrong_script("zieć ԰ատաՑ Գտդուրակս Եկն հում հում ոո տիճապ, Գשוב Դիր", Some("te")));
        for ok in ["దయచేసి Nazis గురించి వేళాకోళం చేయకండి.", "कल Kubernetes deploy करेंगे", "Café naïve, 5 µm", ""] {
            assert!(!is_wrong_script(ok, Some("hi")), "{ok}");
        }
        assert!(!is_wrong_script("Привет", Some("ru")), "other services may support more languages");
    }
}
