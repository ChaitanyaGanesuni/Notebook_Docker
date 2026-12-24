//! Audio capture and processing. Everything downstream of capture is mono 16-bit PCM at 16 kHz,
//! which is what speech models expect and keeps an hour of audio near 115 MB in memory.

pub mod capture;
pub mod decode;
pub mod resample;
pub mod vad;

use crate::{Result, VfError};
use std::io::Cursor;

pub const SAMPLE_RATE: u32 = 16_000;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct AudioClip {
    pub samples: Vec<i16>,
}

impl AudioClip {
    pub fn new(samples: Vec<i16>) -> Self {
        Self { samples }
    }

    pub fn duration_ms(&self) -> u64 {
        self.samples.len() as u64 * 1000 / SAMPLE_RATE as u64
    }

    pub fn is_empty(&self) -> bool {
        self.samples.is_empty()
    }

    /// Raises a very quiet recording to a normal level. Louder ones are left alone.
    pub fn boost_quiet(mut self) -> Self {
        const TARGET: f32 = 0.3 * 32768.0;
        let mut levels: Vec<u16> = self.samples.iter().map(|s| s.unsigned_abs()).collect();
        if levels.is_empty() {
            return self;
        }
        // Nearly the peak, so that one click does not decide the gain.
        let at = (levels.len() - 1) * 999 / 1000;
        let peak = *levels.select_nth_unstable(at).1 as f32;
        if peak > 0.0 && peak < TARGET / 3.0 {
            let gain = (TARGET / peak).min(100.0);
            self.samples.iter_mut().for_each(|s| *s = (*s as f32 * gain).round() as i16);
        }
        self
    }

    pub fn to_f32(&self) -> Vec<f32> {
        self.samples.iter().map(|s| *s as f32 / 32768.0).collect()
    }

    pub fn to_wav(&self) -> Result<Vec<u8>> {
        let spec = hound::WavSpec {
            channels: 1,
            sample_rate: SAMPLE_RATE,
            bits_per_sample: 16,
            sample_format: hound::SampleFormat::Int,
        };
        let mut buf = Cursor::new(Vec::with_capacity(self.samples.len() * 2 + 44));
        let fail = |e: hound::Error| VfError::InvalidAudio(format!("The recording could not be encoded: {e}"));
        let mut w = hound::WavWriter::new(&mut buf, spec).map_err(fail)?;
        for s in &self.samples {
            w.write_sample(*s).map_err(fail)?;
        }
        w.finalize().map_err(fail)?;
        Ok(buf.into_inner())
    }

    /// Splits at the quietest point near each boundary so words are not cut in half.
    /// Returns `(offset_ms, clip)` pairs.
    pub fn split(&self, max_seconds: usize) -> Vec<(u64, AudioClip)> {
        let max = max_seconds * SAMPLE_RATE as usize;
        let search = (SAMPLE_RATE as usize * 5).min(max / 4);
        let frame = SAMPLE_RATE as usize / 50;
        let mut out = Vec::new();
        let mut start = 0;
        while self.samples.len() - start > max {
            let end = start + max;
            let cut = (end - search..end - frame)
                .step_by(frame)
                .min_by(|a, b| {
                    let e = |i: usize| rms(&self.samples[i..i + frame]);
                    e(*a).total_cmp(&e(*b))
                })
                .map(|i| i + frame / 2)
                .unwrap_or(end);
            out.push((start as u64 * 1000 / SAMPLE_RATE as u64, AudioClip::new(self.samples[start..cut].to_vec())));
            start = cut;
        }
        out.push((start as u64 * 1000 / SAMPLE_RATE as u64, AudioClip::new(self.samples[start..].to_vec())));
        out
    }
}

/// Root-mean-square level, 0.0 to 1.0.
pub fn rms(samples: &[i16]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum: f64 = samples.iter().map(|s| (*s as f64 / 32768.0).powi(2)).sum();
    (sum / samples.len() as f64).sqrt() as f32
}

/// Maps a level to 0..1 for display. Speech sits between about -50 dBFS and -10 dBFS.
pub fn display_level(rms: f32) -> f32 {
    let db = 20.0 * rms.max(1e-6).log10();
    ((db + 55.0) / 45.0).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wav_round_trips() {
        let clip = AudioClip::new((0..1600).map(|i| (i * 7 % 3000) as i16 - 1500).collect());
        let back = decode::decode(clip.to_wav().unwrap(), Some("wav")).unwrap();
        assert_eq!(back, clip);
    }

    #[test]
    fn split_cuts_in_silence_and_loses_nothing() {
        let sr = SAMPLE_RATE as usize;
        let mut s = vec![8000i16; sr * 25];
        // A pause between 8.0 s and 8.5 s is the only quiet part near the 10 s boundary.
        s[sr * 8..sr * 8 + sr / 2].fill(0);
        let clip = AudioClip::new(s);
        let parts = clip.split(10);
        assert!(parts.len() >= 3);
        assert!((8000..8500).contains(&parts[1].0), "cut at {} ms", parts[1].0);
        assert_eq!(parts.iter().map(|p| p.1.samples.len()).sum::<usize>(), clip.samples.len());
    }

    #[test]
    fn display_level_is_bounded() {
        assert_eq!(display_level(0.0), 0.0);
        assert_eq!(display_level(1.0), 1.0);
        assert!(display_level(0.05) > display_level(0.005));
    }
}
