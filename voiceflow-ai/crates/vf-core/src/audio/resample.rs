//! Streaming windowed-sinc resampler. Works a block at a time so long recordings never sit in
//! memory at the device's native rate.

const ZERO_CROSSINGS: f64 = 16.0;

pub struct Resampler {
    step: f64,
    cutoff: f64,
    half: usize,
    /// Input samples still needed, starting at absolute index `base`.
    buf: Vec<f32>,
    base: i64,
    pos: f64,
}

impl Resampler {
    pub fn new(from: u32, to: u32) -> Self {
        let cutoff = (to as f64 / from as f64).min(1.0) * 0.95;
        let half = (ZERO_CROSSINGS / cutoff).ceil() as usize;
        Self { step: from as f64 / to as f64, cutoff, half, buf: vec![0.0; half], base: -(half as i64), pos: 0.0 }
    }

    pub fn push(&mut self, input: &[f32], out: &mut Vec<i16>) {
        self.buf.extend_from_slice(input);
        self.run(out);
    }

    /// Flushes the filter tail.
    pub fn finish(&mut self, out: &mut Vec<i16>) {
        self.buf.extend(std::iter::repeat_n(0.0, self.half));
        self.run(out);
    }

    fn run(&mut self, out: &mut Vec<i16>) {
        loop {
            let centre = self.pos.floor() as i64;
            if centre + self.half as i64 >= self.base + self.buf.len() as i64 {
                break;
            }
            let mut acc = 0.0f64;
            for i in centre - self.half as i64 + 1..=centre + self.half as i64 {
                if i < self.base {
                    continue;
                }
                let x = i as f64 - self.pos;
                acc += self.buf[(i - self.base) as usize] as f64 * self.kernel(x);
            }
            out.push((acc * 32767.0).round().clamp(-32768.0, 32767.0) as i16);
            self.pos += self.step;
        }
        let keep_from = self.pos.floor() as i64 - self.half as i64;
        let drop = (keep_from - self.base).clamp(0, self.buf.len() as i64) as usize;
        self.buf.drain(..drop);
        self.base += drop as i64;
    }

    fn kernel(&self, x: f64) -> f64 {
        use std::f64::consts::PI;
        let t = x / self.half as f64;
        if t.abs() >= 1.0 {
            return 0.0;
        }
        let window = 0.42 + 0.5 * (PI * t).cos() + 0.08 * (2.0 * PI * t).cos();
        let a = PI * x * self.cutoff;
        let sinc = if a.abs() < 1e-9 { 1.0 } else { a.sin() / a };
        self.cutoff * sinc * window
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(freq: f64, rate: u32, secs: f64) -> Vec<f32> {
        (0..(rate as f64 * secs) as usize)
            .map(|i| (2.0 * std::f64::consts::PI * freq * i as f64 / rate as f64).sin() as f32 * 0.5)
            .collect()
    }

    fn convert(input: &[f32], from: u32, block: usize) -> Vec<i16> {
        let mut r = Resampler::new(from, 16_000);
        let mut out = Vec::new();
        for b in input.chunks(block) {
            r.push(b, &mut out);
        }
        r.finish(&mut out);
        out
    }

    #[test]
    fn keeps_length_and_level_for_common_rates() {
        for rate in [8_000, 16_000, 44_100, 48_000, 96_000] {
            let out = convert(&tone(440.0, rate, 1.0), rate, 480);
            assert!((out.len() as i64 - 16_000).abs() < 40, "{rate}: {}", out.len());
            let level = crate::audio::rms(&out[2000..14_000]);
            assert!((level - 0.3535).abs() < 0.01, "{rate}: {level}");
        }
    }

    #[test]
    fn removes_frequencies_that_would_alias() {
        // 12 kHz would fold to 4 kHz at a 16 kHz output rate.
        let out = convert(&tone(12_000.0, 48_000, 0.5), 48_000, 480);
        assert!(crate::audio::rms(&out[1000..7000]) < 0.002);
    }

    #[test]
    fn block_size_does_not_change_the_result() {
        let input = tone(700.0, 44_100, 0.3);
        assert_eq!(convert(&input, 44_100, 64), convert(&input, 44_100, 5000));
    }
}
