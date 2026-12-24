//! Microphone capture. A worker thread owns the audio stream, because platform streams are tied
//! to the thread that opened them, and because the audio callback must not block.

use super::{resample::Resampler, rms, AudioClip, SAMPLE_RATE};
use crate::{Result, VfError};
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{ErrorKind, FromSample, Sample, SampleFormat, SizedSample};
use serde::Serialize;
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::JoinHandle;
use std::time::Duration;

/// If a running stream delivers nothing for this long, the device has gone.
const STALL: Duration = Duration::from_secs(4);
const LEVEL_WINDOW: usize = SAMPLE_RATE as usize / 25;

#[derive(Debug, Clone, Serialize)]
pub struct InputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum CaptureEvent {
    /// RMS level of the last 40 ms, 0.0 to 1.0.
    Level(f32),
    /// The configured maximum length was reached. The recording is kept; call `stop`.
    LimitReached,
    /// The device failed. Audio captured before the failure is kept; call `stop`.
    Failed(VfError),
}

fn map_error(e: cpal::Error) -> VfError {
    match e.kind() {
        ErrorKind::PermissionDenied => VfError::MicrophonePermission,
        ErrorKind::DeviceBusy => VfError::MicrophoneBusy,
        ErrorKind::DeviceNotAvailable | ErrorKind::HostUnavailable => VfError::NoMicrophone,
        _ => VfError::Microphone(e.to_string()),
    }
}

pub fn input_devices() -> Result<Vec<InputDevice>> {
    let host = cpal::default_host();
    let default = host.default_input_device().and_then(|d| d.id().ok()).map(|i| i.to_string());
    let mut out: Vec<InputDevice> = host
        .input_devices()
        .map_err(map_error)?
        .filter_map(|d| {
            let id = d.id().ok()?.to_string();
            let name = d.description().ok()?.name().to_string();
            Some(InputDevice { is_default: Some(&id) == default.as_ref(), id, name })
        })
        .collect();
    out.sort_by_key(|d| !d.is_default);
    Ok(out)
}

enum Msg {
    Audio(Vec<f32>),
    Error(VfError),
    Pause,
    Resume,
    Finish(Sender<AudioClip>),
    Discard,
}

pub struct Recorder {
    tx: Sender<Msg>,
    worker: Option<JoinHandle<()>>,
}

impl Recorder {
    /// Opens the microphone and returns once audio is flowing or the device has refused.
    pub fn start(
        device_id: Option<&str>,
        max: Duration,
        on_event: impl Fn(CaptureEvent) + Send + 'static,
    ) -> Result<Self> {
        let (tx, rx) = mpsc::channel::<Msg>();
        let (ready_tx, ready_rx) = mpsc::channel::<Result<u32>>();
        let device_id = device_id.map(str::to_owned);
        let audio_tx = tx.clone();

        let worker = std::thread::Builder::new()
            .name("vf-capture".into())
            .spawn(move || {
                let opened = open(device_id.as_deref(), audio_tx);
                let (stream, rate) = match opened {
                    Ok(v) => v,
                    Err(e) => {
                        let _ = ready_tx.send(Err(e));
                        return;
                    }
                };
                let _ = ready_tx.send(Ok(rate));
                let mut acc = Accumulator::new(rate, max);
                let mut failed = false;
                loop {
                    match rx.recv_timeout(STALL) {
                        Ok(Msg::Audio(block)) => acc.push(&block, &on_event),
                        Ok(Msg::Error(e)) => {
                            if !std::mem::replace(&mut failed, true) {
                                on_event(CaptureEvent::Failed(e));
                            }
                        }
                        Ok(Msg::Pause) => acc.paused = true,
                        Ok(Msg::Resume) => acc.paused = false,
                        Ok(Msg::Finish(reply)) => {
                            drop(stream);
                            // Blocks already queued behind the stop request still belong to the take.
                            while let Ok(m) = rx.try_recv() {
                                if let Msg::Audio(b) = m {
                                    acc.push(&b, &|_| {});
                                }
                            }
                            let _ = reply.send(acc.finish());
                            return;
                        }
                        Ok(Msg::Discard) | Err(RecvTimeoutError::Disconnected) => return,
                        Err(RecvTimeoutError::Timeout) => {
                            if !std::mem::replace(&mut failed, true) {
                                on_event(CaptureEvent::Failed(VfError::Microphone("no audio is arriving".into())));
                            }
                        }
                    }
                }
            })
            .map_err(|e| VfError::Microphone(e.to_string()))?;

        ready_rx
            .recv_timeout(Duration::from_secs(8))
            .map_err(|_| VfError::Microphone("it did not start in time".into()))??;
        Ok(Self { tx, worker: Some(worker) })
    }

    pub fn pause(&self) {
        let _ = self.tx.send(Msg::Pause);
    }

    pub fn resume(&self) {
        let _ = self.tx.send(Msg::Resume);
    }

    /// Stops and returns everything captured.
    pub fn stop(mut self) -> Result<AudioClip> {
        let (tx, rx) = mpsc::channel();
        self.tx.send(Msg::Finish(tx)).map_err(|_| VfError::Microphone("recording had already ended".into()))?;
        let clip = rx.recv().map_err(|_| VfError::Microphone("recording had already ended".into()))?;
        if let Some(w) = self.worker.take() {
            let _ = w.join();
        }
        Ok(clip)
    }
}

/// Dropping a recorder closes the microphone and discards the audio, so no path can leave it open.
impl Drop for Recorder {
    fn drop(&mut self) {
        let _ = self.tx.send(Msg::Discard);
        if let Some(w) = self.worker.take() {
            let _ = w.join();
        }
    }
}

fn open(device_id: Option<&str>, tx: Sender<Msg>) -> Result<(cpal::Stream, u32)> {
    let host = cpal::default_host();
    let device = match device_id.filter(|d| !d.is_empty()) {
        Some(id) => id
            .parse()
            .ok()
            .and_then(|id| host.device_by_id(&id))
            .ok_or_else(|| VfError::MicrophoneMissing(id.to_string()))?,
        None => host.default_input_device().ok_or(VfError::NoMicrophone)?,
    };
    let config = device.default_input_config().map_err(map_error)?;
    let rate = config.sample_rate();
    let channels = config.channels().max(1) as usize;
    let format = config.sample_format();
    let cfg: cpal::StreamConfig = config.into();

    fn build<T>(device: &cpal::Device, cfg: cpal::StreamConfig, channels: usize, tx: Sender<Msg>) -> Result<cpal::Stream>
    where
        T: SizedSample,
        f32: FromSample<T>,
    {
        let err_tx = tx.clone();
        device
            .build_input_stream(
                cfg,
                move |data: &[T], _: &_| {
                    let mono = data
                        .chunks_exact(channels)
                        .map(|f| f.iter().map(|s| f32::from_sample(*s)).sum::<f32>() / channels as f32)
                        .collect();
                    let _ = tx.send(Msg::Audio(mono));
                },
                move |e: cpal::Error| {
                    if matches!(e.kind(), ErrorKind::Xrun | ErrorKind::RealtimeDenied | ErrorKind::DeviceChanged) {
                        tracing::warn!("audio stream: {e}");
                    } else {
                        let _ = err_tx.send(Msg::Error(map_error(e)));
                    }
                },
                None,
            )
            .map_err(map_error)
    }

    let stream = match format {
        SampleFormat::F32 => build::<f32>(&device, cfg, channels, tx),
        SampleFormat::I16 => build::<i16>(&device, cfg, channels, tx),
        SampleFormat::U16 => build::<u16>(&device, cfg, channels, tx),
        SampleFormat::I32 => build::<i32>(&device, cfg, channels, tx),
        SampleFormat::I24 => build::<cpal::I24>(&device, cfg, channels, tx),
        SampleFormat::U8 => build::<u8>(&device, cfg, channels, tx),
        SampleFormat::F64 => build::<f64>(&device, cfg, channels, tx),
        other => Err(VfError::Microphone(format!("its sample format ({other}) is not supported"))),
    }?;
    stream.play().map_err(map_error)?;
    Ok((stream, rate))
}

/// Turns device blocks into a 16 kHz recording. Separate from the stream so it can be tested.
struct Accumulator {
    resampler: Option<Resampler>,
    samples: Vec<i16>,
    max_samples: usize,
    limit_sent: bool,
    level_from: usize,
    paused: bool,
}

impl Accumulator {
    fn new(rate: u32, max: Duration) -> Self {
        Self {
            resampler: (rate != SAMPLE_RATE).then(|| Resampler::new(rate, SAMPLE_RATE)),
            samples: Vec::with_capacity(SAMPLE_RATE as usize * 30),
            max_samples: (max.as_secs_f64() * SAMPLE_RATE as f64) as usize,
            limit_sent: false,
            level_from: 0,
            paused: false,
        }
    }

    fn push(&mut self, block: &[f32], on_event: &dyn Fn(CaptureEvent)) {
        if self.paused || self.limit_sent {
            return;
        }
        match &mut self.resampler {
            Some(r) => r.push(block, &mut self.samples),
            None => self.samples.extend(block.iter().map(|s| (s * 32767.0).clamp(-32768.0, 32767.0) as i16)),
        }
        while self.samples.len() - self.level_from >= LEVEL_WINDOW {
            let to = self.level_from + LEVEL_WINDOW;
            on_event(CaptureEvent::Level(rms(&self.samples[self.level_from..to])));
            self.level_from = to;
        }
        if self.samples.len() >= self.max_samples {
            self.samples.truncate(self.max_samples);
            self.limit_sent = true;
            on_event(CaptureEvent::LimitReached);
        }
    }

    fn finish(mut self) -> AudioClip {
        if let Some(r) = &mut self.resampler {
            if !self.limit_sent {
                r.finish(&mut self.samples);
            }
        }
        AudioClip::new(self.samples)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[test]
    fn pause_leaves_a_gap_out_of_the_recording() {
        let mut a = Accumulator::new(16_000, Duration::from_secs(60));
        a.push(&[0.1; 16_000], &|_| {});
        a.paused = true;
        a.push(&[0.9; 16_000], &|_| {});
        a.paused = false;
        a.push(&[0.1; 16_000], &|_| {});
        let clip = a.finish();
        assert_eq!(clip.duration_ms(), 2000);
        assert!(clip.samples.iter().all(|s| *s < 4000));
    }

    #[test]
    fn stops_collecting_at_the_limit_and_says_so_once() {
        let events = RefCell::new(Vec::new());
        let mut a = Accumulator::new(48_000, Duration::from_secs(1));
        for _ in 0..200 {
            a.push(&[0.2; 480], &|e| events.borrow_mut().push(e));
        }
        assert_eq!(a.finish().samples.len(), 16_000);
        let e = events.borrow();
        assert_eq!(e.iter().filter(|e| **e == CaptureEvent::LimitReached).count(), 1);
        assert_eq!(e.iter().filter(|e| matches!(e, CaptureEvent::Level(_))).count(), 25);
    }

    #[test]
    fn an_unknown_device_is_reported_by_name() {
        let err = Recorder::start(Some("not-a-device"), Duration::from_secs(1), |_| {}).err().unwrap();
        assert_eq!(err.code(), "microphone_missing");
    }
}
