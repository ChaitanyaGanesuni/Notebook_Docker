//! Voice activity detection by adaptive energy. The noise floor is estimated from the recording
//! itself, so steady background noise does not count as speech.

use super::{rms, AudioClip, SAMPLE_RATE};

const FRAME: usize = SAMPLE_RATE as usize * 30 / 1000;
/// Quieter than this is never speech, however quiet the room is (about -68 dBFS).
/// Many real microphones record speech at -55 dBFS, so a higher floor would reject their owners.
const ABSOLUTE_FLOOR: f32 = 0.0004;
/// Below this level (about -52 dBFS) speech has to stand out more, because room noise is as loud.
const QUIET: f32 = 0.0025;
const NOISE_RATIO: f32 = 2.8;
const MIN_SPEECH_FRAMES: usize = 5;
const PAD_FRAMES: usize = 8;

#[derive(Debug, Clone, PartialEq)]
pub struct SpeechRange {
    pub start: usize,
    pub end: usize,
}

/// Finds the span from the first to the last speech, or `None` when nobody spoke.
pub fn speech_range(clip: &AudioClip) -> Option<SpeechRange> {
    let levels: Vec<f32> = clip.samples.chunks(FRAME).map(rms).collect();
    if levels.len() < MIN_SPEECH_FRAMES {
        return None;
    }
    let mut sorted = levels.clone();
    sorted.sort_by(f32::total_cmp);
    let noise = sorted[sorted.len() / 10];
    let loud = sorted[sorted.len() * 95 / 100];
    // In continuous speech with no pauses the 10th percentile is itself speech, so the threshold
    // is also capped relative to the loud parts.
    let threshold = (noise * NOISE_RATIO).min(loud * 0.5).max(ABSOLUTE_FLOOR);
    // Steady noise or hum has almost no dynamic range. Speech always does.
    let range = if loud < QUIET { 4.0 } else { 1.6 };
    if loud < threshold || loud < noise * range {
        return None;
    }

    let voiced: Vec<bool> = levels.iter().map(|l| *l >= threshold).collect();
    // A click is short. Speech keeps most of a 150 ms window busy.
    let busy = |i: usize| voiced[i..i + MIN_SPEECH_FRAMES].iter().filter(|v| **v).count() >= MIN_SPEECH_FRAMES - 1;
    let last_window = voiced.len() - MIN_SPEECH_FRAMES;
    let first = (0..=last_window).find(|i| busy(*i))?;
    let last = (0..=last_window).rev().find(|i| busy(*i))? + MIN_SPEECH_FRAMES;

    Some(SpeechRange {
        start: first.saturating_sub(PAD_FRAMES) * FRAME,
        end: ((last + PAD_FRAMES) * FRAME).min(clip.samples.len()),
    })
}

/// Removes leading and trailing silence. `None` means there is no speech to transcribe.
pub fn trim(clip: &AudioClip) -> Option<AudioClip> {
    let r = speech_range(clip)?;
    Some(AudioClip::new(clip.samples[r.start..r.end].to_vec()))
}

#[cfg(test)]
mod tests {
    use super::*;

    const SR: usize = SAMPLE_RATE as usize;

    fn noise(n: usize, amp: f32, seed: u32) -> Vec<i16> {
        let mut x = seed.max(1);
        (0..n)
            .map(|_| {
                x ^= x << 13;
                x ^= x >> 17;
                x ^= x << 5;
                ((x as f32 / u32::MAX as f32 * 2.0 - 1.0) * amp * 32767.0) as i16
            })
            .collect()
    }

    /// Syllable-like bursts: a 150 Hz tone with a 4 Hz envelope.
    fn voice(n: usize) -> Vec<i16> {
        (0..n)
            .map(|i| {
                let t = i as f32 / SR as f32;
                let env = (std::f32::consts::PI * 4.0 * t).sin().abs();
                ((2.0 * std::f32::consts::PI * 150.0 * t).sin() * env * 0.3 * 32767.0) as i16
            })
            .collect()
    }

    fn mix(a: &mut [i16], b: &[i16]) {
        a.iter_mut().zip(b).for_each(|(x, y)| *x = x.saturating_add(*y));
    }

    #[test]
    fn silence_and_empty_audio_have_no_speech() {
        assert_eq!(speech_range(&AudioClip::default()), None);
        assert_eq!(speech_range(&AudioClip::new(vec![0; SR * 3])), None);
    }

    #[test]
    fn steady_noise_is_not_speech() {
        for amp in [0.0005, 0.002, 0.02, 0.1] {
            assert_eq!(speech_range(&AudioClip::new(noise(SR * 3, amp, 9))), None, "amp {amp}");
        }
    }

    #[test]
    fn hears_speech_from_a_very_quiet_microphone() {
        let mut s = noise(SR * 4, 0.0002, 5);
        // About -58 dBFS on average, as measured in real recordings.
        let quiet: Vec<i16> = voice(SR * 2).iter().map(|v| v / 60).collect();
        mix(&mut s[SR..SR * 3], &quiet);
        assert!(speech_range(&AudioClip::new(s)).is_some());
    }

    #[test]
    fn a_click_is_not_speech() {
        let mut s = vec![0i16; SR * 2];
        s[SR..SR + 200].fill(20_000);
        assert_eq!(speech_range(&AudioClip::new(s)), None);
    }

    #[test]
    fn finds_speech_in_a_noisy_room() {
        let mut s = noise(SR * 5, 0.02, 3);
        mix(&mut s[SR * 2..SR * 3], &voice(SR));
        let r = speech_range(&AudioClip::new(s)).expect("speech");
        assert!((SR * 3 / 2..=SR * 2 + SR / 10).contains(&r.start), "{r:?}");
        assert!((SR * 29 / 10..=SR * 7 / 2).contains(&r.end), "{r:?}");
    }

    #[test]
    fn speech_without_pauses_is_kept_whole() {
        let clip = AudioClip::new(voice(SR * 4));
        let t = trim(&clip).expect("speech");
        assert!(t.samples.len() > SR * 37 / 10);
    }
}
