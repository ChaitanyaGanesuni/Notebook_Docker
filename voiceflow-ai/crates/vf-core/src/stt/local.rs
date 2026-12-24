//! On-device transcription with whisper.cpp. Audio never leaves the machine.

use super::{is_hallucinated, is_looping, Segment, SttOptions, Transcriber, Transcript};
use crate::audio::AudioClip;
use crate::{Result, VfError};
use async_trait::async_trait;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

/// whisper.cpp is built with instructions that a few low-cost processors lack. There it would crash the app.
pub fn check_processor() -> Result<()> {
    #[cfg(target_arch = "x86_64")]
    if !(is_x86_feature_detected!("avx2") && is_x86_feature_detected!("fma") && is_x86_feature_detected!("f16c")) {
        return Err(VfError::Model("this processor is too old or too simple for it. Choose a transcription service in Settings > Providers.".into()));
    }
    Ok(())
}

/// Holds the loaded model between dictations. Loading takes far longer than a short transcription.
#[derive(Clone, Default)]
pub struct ModelCache(Arc<Mutex<Option<(PathBuf, Arc<WhisperContext>)>>>);

impl ModelCache {
    fn load(&self, path: &Path) -> Result<Arc<WhisperContext>> {
        let mut slot = self.0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((p, ctx)) = slot.as_ref() {
            if p == path {
                return Ok(ctx.clone());
            }
        }
        check_processor()?;
        whisper_rs::install_logging_hooks();
        *slot = None;
        let ctx = WhisperContext::new_with_params(path, WhisperContextParameters::default())
            .map_err(|e| VfError::Model(format!("{e}. Delete it and download it again.")))?;
        let ctx = Arc::new(ctx);
        *slot = Some((path.to_path_buf(), ctx.clone()));
        Ok(ctx)
    }

    /// Loads ahead of time so the first dictation is not slow.
    pub fn preload(&self, path: &Path) -> Result<()> {
        self.load(path).map(|_| ())
    }

    pub fn clear(&self) {
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

pub struct LocalTranscriber {
    pub cache: ModelCache,
    pub model_path: PathBuf,
    pub model_name: String,
}

#[async_trait]
impl Transcriber for LocalTranscriber {
    fn name(&self) -> &str {
        "On this device"
    }

    fn max_chunk_seconds(&self) -> usize {
        // whisper.cpp windows internally. Chunking here only bounds memory and gives progress.
        120
    }

    async fn transcribe_chunk(&self, clip: &AudioClip, opts: &SttOptions) -> Result<Transcript> {
        if !self.model_path.is_file() {
            return Err(VfError::ModelMissing(self.model_name.clone()));
        }
        let (cache, path, model) = (self.cache.clone(), self.model_path.clone(), self.model_name.clone());
        let (clip, opts) = (clip.clone(), opts.clone());
        tokio::task::spawn_blocking(move || {
            let ctx = cache.load(&path)?;
            let first = run(&ctx, &clip, &opts, &model, false)?;
            if !is_looping(&first.text) {
                return Ok(first);
            }
            // Sampling with some randomness often escapes a loop. The caller rejects it if not.
            let opts = SttOptions { language: opts.language.or(first.language), vocabulary: Vec::new() };
            run(&ctx, &clip, &opts, &model, true)
        })
        .await
        .map_err(|e| VfError::Model(e.to_string()))?
    }
}

fn fail(e: whisper_rs::WhisperError) -> VfError {
    VfError::Model(e.to_string())
}

/// How much of Whisper's 30-second window to encode, at 50 frames a second. Encoding only what was
/// recorded makes a short dictation two to three times faster. Below 768 accuracy starts to drop.
fn audio_ctx(samples: usize) -> i32 {
    let frames = samples / (crate::audio::SAMPLE_RATE as usize / 50);
    if frames + 128 >= 1500 {
        0
    } else {
        (frames + 128).max(768) as i32
    }
}

/// Picks the likeliest of the languages the app supports. Left to choose among all of Whisper's
/// languages, it often hears Telugu as Tamil and Hindi as Urdu.
fn detect_language(state: &mut whisper_rs::WhisperState, samples: &[f32], threads: usize, audio_ctx: i32) -> Result<String> {
    let window = &samples[..samples.len().min(30 * crate::audio::SAMPLE_RATE as usize)];
    // Detection has no window setting of its own and uses the one from the last run. This run
    // stops before it computes anything and only leaves that setting behind.
    let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    p.set_language(Some("en"));
    p.set_audio_ctx(audio_ctx);
    p.set_print_progress(false);
    p.set_abort_callback_safe(|| true);
    let _ = state.full(p, window);
    state.pcm_to_mel(window, threads).map_err(fail)?;
    let (_, probabilities) = state.lang_detect(0, threads).map_err(fail)?;
    let score = |id: &str| whisper_rs::get_lang_id(id).and_then(|i| probabilities.get(i as usize).copied()).unwrap_or(0.0);
    let best = crate::transform::catalog().languages.iter().max_by(|a, b| score(&a.id).total_cmp(&score(&b.id)));
    Ok(best.map(|l| l.id.clone()).unwrap_or_else(|| "en".into()))
}

/// Whisper writes at most 224 tokens for each stretch of audio and drops the rest. English fits 30
/// seconds in that. Indic scripts take several tokens a letter, so they are cut into shorter pieces.
fn piece_seconds(language: &str) -> usize {
    match language {
        "te" => 7,
        "hi" => 14,
        _ => 120,
    }
}

fn run(ctx: &WhisperContext, clip: &AudioClip, opts: &SttOptions, model: &str, escape_loop: bool) -> Result<Transcript> {
    let mut state = ctx.create_state().map_err(fail)?;
    let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(1, 8);
    let language = match &opts.language {
        Some(l) => l.clone(),
        None => {
            let samples = padded(clip);
            detect_language(&mut state, &samples, threads, audio_ctx(samples.len()))?
        }
    };
    let mut segments = Vec::new();
    for (offset_ms, piece) in clip.split(piece_seconds(&language)) {
        decode(&mut state, &padded(&piece), &language, opts, threads, escape_loop, offset_ms, &mut segments)?;
    }
    Ok(Transcript {
        text: segments.iter().map(|s| s.text.as_str()).collect::<Vec<_>>().join(" "),
        language: Some(language),
        segments,
        provider: "On this device".into(),
        model: model.into(),
    })
}

/// whisper.cpp ignores input under one second, so short words are padded with silence.
fn padded(clip: &AudioClip) -> Vec<f32> {
    let mut s = clip.to_f32();
    s.resize(s.len().max(17_600), 0.0);
    s
}

#[allow(clippy::too_many_arguments)]
fn decode(
    state: &mut whisper_rs::WhisperState,
    samples: &[f32],
    language: &str,
    opts: &SttOptions,
    threads: usize,
    escape_loop: bool,
    offset_ms: u64,
    segments: &mut Vec<Segment>,
) -> Result<()> {
    let mut p = FullParams::new(if escape_loop {
        SamplingStrategy::Greedy { best_of: 3 }
    } else {
        SamplingStrategy::BeamSearch { beam_size: 3, patience: -1.0 }
    });
    if escape_loop {
        p.set_temperature(0.5);
        p.set_no_context(true);
    }
    p.set_n_threads(threads as i32);
    p.set_audio_ctx(audio_ctx(samples.len()));
    p.set_language(Some(language));
    p.set_translate(false);
    p.set_suppress_blank(true);
    p.set_suppress_nst(true);
    p.set_print_special(false);
    p.set_print_progress(false);
    p.set_print_realtime(false);
    p.set_print_timestamps(false);
    if let Some(hint) = opts.vocabulary_hint() {
        p.set_initial_prompt(&hint);
    }
    state.full(p, samples).map_err(fail)?;

    for s in state.as_iter() {
        let n = s.n_tokens();
        let logprob: f32 = (0..n)
            .filter_map(|i| s.get_token(i))
            .map(|t| t.token_probability().max(1e-6).ln())
            .sum::<f32>()
            / n.max(1) as f32;
        if is_hallucinated(s.no_speech_probability(), logprob) {
            continue;
        }
        let text = s.to_str_lossy().map_err(fail)?.trim().to_string();
        if !text.is_empty() {
            segments.push(Segment {
                start_ms: offset_ms + s.start_timestamp().max(0) as u64 * 10,
                end_ms: offset_ms + s.end_timestamp().max(0) as u64 * 10,
                text,
            });
        }
    }
    Ok(())
}
