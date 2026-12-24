//! Decodes uploaded audio. The content decides the format; the file name is only a hint.

use super::{resample::Resampler, AudioClip, SAMPLE_RATE};
use crate::{Result, VfError};
use std::io::Cursor;
use std::path::Path;
use std::sync::OnceLock;
use symphonia::core::codecs::audio::AudioDecoderOptions;
use symphonia::core::codecs::registry::CodecRegistry;
use symphonia::core::errors::Error as SymError;
use symphonia::core::formats::{probe::Hint, FormatOptions, TrackType};
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;

pub const MAX_UPLOAD_BYTES: u64 = 500 * 1024 * 1024;
pub const EXTENSIONS: &[&str] = &["wav", "mp3", "m4a", "mp4", "aac", "flac", "ogg", "opus", "webm", "mkv"];

fn bad(detail: impl std::fmt::Display) -> VfError {
    VfError::InvalidAudio(format!(
        "This file can’t be read as audio ({detail}). Supported: {}.",
        EXTENSIONS.join(", ")
    ))
}

fn codecs() -> &'static CodecRegistry {
    static C: OnceLock<CodecRegistry> = OnceLock::new();
    C.get_or_init(|| {
        let mut r = CodecRegistry::new();
        symphonia::default::register_enabled_codecs(&mut r);
        r.register_audio_decoder::<symphonia_adapter_libopus::OpusDecoder>();
        r
    })
}

pub fn decode_file(path: &Path) -> Result<AudioClip> {
    let size = std::fs::metadata(path).map_err(|e| VfError::InvalidAudio(format!("The file can’t be opened: {e}")))?.len();
    if size > MAX_UPLOAD_BYTES {
        return Err(VfError::AudioTooLarge { actual_mb: size >> 20, limit_mb: MAX_UPLOAD_BYTES >> 20 });
    }
    let bytes = std::fs::read(path).map_err(|e| VfError::InvalidAudio(format!("The file can’t be opened: {e}")))?;
    decode(bytes, path.extension().and_then(|e| e.to_str()))
}

pub fn decode(bytes: Vec<u8>, extension: Option<&str>) -> Result<AudioClip> {
    if bytes.is_empty() {
        return Err(VfError::InvalidAudio("This file is empty.".into()));
    }
    let mut hint = Hint::new();
    if let Some(e) = extension {
        hint.with_extension(e);
    }
    let stream = MediaSourceStream::new(Box::new(Cursor::new(bytes)), Default::default());
    let mut format = symphonia::default::get_probe()
        .probe(&hint, stream, FormatOptions::default(), MetadataOptions::default())
        .map_err(|_| bad("unknown format"))?;
    let track = format.default_track(TrackType::Audio).ok_or_else(|| bad("no audio track"))?;
    let track_id = track.id;
    let params = track.codec_params.as_ref().and_then(|p| p.audio()).ok_or_else(|| bad("no audio track"))?;
    let mut decoder = codecs()
        .make_audio_decoder(params, &AudioDecoderOptions::default())
        .map_err(|_| bad("unsupported codec"))?;

    let mut out = Vec::new();
    let mut resampler: Option<(u32, Resampler)> = None;
    let mut interleaved: Vec<f32> = Vec::new();
    let mut mono: Vec<f32> = Vec::new();
    loop {
        let packet = match format.next_packet() {
            Ok(Some(p)) => p,
            Ok(None) => break,
            // A truncated file still has usable audio before the damage.
            Err(SymError::IoError(_)) if !out.is_empty() => break,
            Err(e) => return Err(bad(e)),
        };
        if packet.track_id != track_id {
            continue;
        }
        let buf = match decoder.decode(&packet) {
            Ok(b) => b,
            Err(SymError::DecodeError(_)) => continue,
            Err(e) => return Err(bad(e)),
        };
        let rate = buf.spec().rate();
        let channels = buf.spec().channels().count().max(1);
        interleaved.resize(buf.samples_interleaved(), 0.0);
        buf.copy_to_slice_interleaved(&mut interleaved);
        mono.clear();
        mono.extend(interleaved.chunks_exact(channels).map(|f| f.iter().sum::<f32>() / channels as f32));
        if rate == SAMPLE_RATE {
            out.extend(mono.iter().map(|s| (s * 32768.0).round().clamp(-32768.0, 32767.0) as i16));
            continue;
        }
        let r = match &mut resampler {
            Some((current, r)) if *current == rate => r,
            slot => &mut slot.insert((rate, Resampler::new(rate, SAMPLE_RATE))).1,
        };
        r.push(&mono, &mut out);
    }
    if let Some((_, r)) = &mut resampler {
        r.finish(&mut out);
    }
    if out.is_empty() {
        return Err(VfError::InvalidAudio("This file contains no audio.".into()));
    }
    Ok(AudioClip::new(out))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_files_that_are_not_audio() {
        assert_eq!(decode(vec![], Some("wav")).unwrap_err().code(), "invalid_audio");
        assert_eq!(decode(b"%PDF-1.7 not audio at all".repeat(50), Some("mp3")).unwrap_err().code(), "invalid_audio");
    }

    #[test]
    fn a_wav_header_without_samples_is_rejected() {
        let wav = AudioClip::default().to_wav().unwrap();
        assert_eq!(decode(wav, Some("wav")).unwrap_err().code(), "invalid_audio");
    }

    #[test]
    fn downmixes_and_resamples_stereo() {
        let spec = hound::WavSpec { channels: 2, sample_rate: 48_000, bits_per_sample: 16, sample_format: hound::SampleFormat::Int };
        let mut buf = Cursor::new(Vec::new());
        let mut w = hound::WavWriter::new(&mut buf, spec).unwrap();
        for i in 0..48_000 {
            let s = ((i as f32 * 440.0 * std::f32::consts::TAU / 48_000.0).sin() * 16_000.0) as i16;
            w.write_sample(s).unwrap();
            w.write_sample(s).unwrap();
        }
        w.finalize().unwrap();
        // The wrong extension must not matter.
        let clip = decode(buf.into_inner(), Some("mp3")).unwrap();
        assert!((clip.duration_ms() as i64 - 1000).abs() < 5);
        assert!((crate::audio::rms(&clip.samples) - 0.345).abs() < 0.01);
    }
    /// One second of a 440 Hz tone in each format people are likely to upload, made with ffmpeg.
    #[test]
    fn reads_common_formats() {
        for name in ["tone.opus", "tone.webm", "tone.mp3", "tone.m4a", "tone.flac"] {
            let clip = decode_file(&Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/audio").join(name)).unwrap_or_else(|e| panic!("{name}: {e}"));
            assert!((clip.duration_ms() as i64 - 1000).abs() < 80, "{name}: {} ms", clip.duration_ms());
            let middle = &clip.samples[4_000..12_000];
            let crossings = middle.windows(2).filter(|w| (w[0] < 0) != (w[1] < 0)).count();
            assert!((crossings as i32 - 440).abs() < 6, "{name}: {crossings} zero crossings in half a second");
        }
    }
}
