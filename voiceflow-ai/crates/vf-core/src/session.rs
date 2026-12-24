//! The dictation state machine. It decides what may happen next; the desktop shell does the work.
//! Every take has a number, so a result that arrives after the user cancelled is ignored.

use crate::{Result, VfError};
use serde::Serialize;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Idle,
    Recording,
    Paused,
    Processing,
    Completed,
    Error,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Stage {
    Transcribing,
    Transforming,
    Inserting,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Target {
    pub app: String,
    pub title: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Outcome {
    pub transcription_id: Option<String>,
    pub raw_text: String,
    pub text: String,
    pub subject: Option<String>,
    pub mode: String,
    pub language: Option<String>,
    pub duration_ms: u64,
    pub provider: String,
    pub used_ai: bool,
    pub unsupported: Vec<String>,
    pub shortened: bool,
    /// Set when the transcript is good but the AI step failed, so the user still gets their words.
    pub transform_error: Option<VfError>,
    /// What happened to the text: "Inserted into Notepad", "Copied. Press Ctrl+V to paste."
    pub delivery: Option<String>,
    pub delivered: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Snapshot {
    pub take: u64,
    pub phase: Phase,
    pub stage: Option<Stage>,
    pub progress: f32,
    pub elapsed_ms: u64,
    pub target: Option<Target>,
    /// Where speech is sent, or `None` when it stays on this device.
    pub sent_to: Option<String>,
    pub outcome: Option<Outcome>,
    pub error: Option<VfError>,
    pub can_retry: bool,
}

pub struct SessionMachine {
    snap: Snapshot,
    running_since: Option<Instant>,
    banked: Duration,
}

impl Default for SessionMachine {
    fn default() -> Self {
        Self {
            snap: Snapshot {
                take: 0,
                phase: Phase::Idle,
                stage: None,
                progress: 0.0,
                elapsed_ms: 0,
                target: None,
                sent_to: None,
                outcome: None,
                error: None,
                can_retry: false,
            },
            running_since: None,
            banked: Duration::ZERO,
        }
    }
}

impl SessionMachine {
    pub fn snapshot(&self) -> Snapshot {
        let mut s = self.snap.clone();
        s.elapsed_ms = (self.banked + self.running_since.map(|t| t.elapsed()).unwrap_or_default()).as_millis() as u64;
        s
    }

    pub fn phase(&self) -> Phase {
        self.snap.phase
    }

    pub fn is_capturing(&self) -> bool {
        matches!(self.snap.phase, Phase::Recording | Phase::Paused)
    }

    fn expect(&self, allowed: &[Phase], action: &str) -> Result<()> {
        if allowed.contains(&self.snap.phase) {
            Ok(())
        } else {
            Err(VfError::InvalidState(format!("cannot {action} now")))
        }
    }

    /// Starts a new take. Allowed whenever nothing is in progress.
    pub fn start(&mut self, target: Option<Target>, sent_to: Option<String>) -> Result<u64> {
        self.expect(&[Phase::Idle, Phase::Completed, Phase::Error], "start a recording")?;
        let take = self.snap.take + 1;
        *self = Self::default();
        self.snap = Snapshot { take, phase: Phase::Recording, target, sent_to, ..self.snap.clone() };
        self.running_since = Some(Instant::now());
        Ok(take)
    }

    pub fn pause(&mut self) -> Result<()> {
        self.expect(&[Phase::Recording], "pause")?;
        self.bank();
        self.snap.phase = Phase::Paused;
        Ok(())
    }

    pub fn resume(&mut self) -> Result<()> {
        self.expect(&[Phase::Paused], "resume")?;
        self.running_since = Some(Instant::now());
        self.snap.phase = Phase::Recording;
        Ok(())
    }

    fn bank(&mut self) {
        self.banked += self.running_since.take().map(|t| t.elapsed()).unwrap_or_default();
    }

    pub fn stop(&mut self) -> Result<u64> {
        self.expect(&[Phase::Recording, Phase::Paused], "stop")?;
        self.bank();
        self.processing();
        Ok(self.snap.take)
    }

    /// Runs the same audio again after a failure or an unsatisfying result.
    pub fn retry(&mut self) -> Result<u64> {
        self.expect(&[Phase::Error, Phase::Completed], "retry")?;
        if !self.snap.can_retry {
            return Err(VfError::InvalidState("there is no recording to retry".into()));
        }
        self.snap.take += 1;
        self.processing();
        Ok(self.snap.take)
    }

    fn processing(&mut self) {
        self.snap.phase = Phase::Processing;
        self.snap.stage = Some(Stage::Transcribing);
        self.snap.progress = 0.0;
        self.snap.outcome = None;
        self.snap.error = None;
    }

    /// Whether `take` is still the one being processed.
    pub fn is_current(&self, take: u64) -> bool {
        self.snap.take == take && self.snap.phase == Phase::Processing
    }

    pub fn advance(&mut self, take: u64, stage: Stage, progress: f32) -> bool {
        if !self.is_current(take) {
            return false;
        }
        self.snap.stage = Some(stage);
        self.snap.progress = progress;
        true
    }

    pub fn complete(&mut self, take: u64, outcome: Outcome) -> bool {
        if !self.is_current(take) {
            return false;
        }
        self.snap.phase = Phase::Completed;
        self.snap.stage = None;
        self.snap.outcome = Some(outcome);
        self.snap.can_retry = true;
        true
    }

    /// Changes the finished result, for example after the user edits or inserts it.
    pub fn update_outcome(&mut self, f: impl FnOnce(&mut Outcome)) -> Result<()> {
        match &mut self.snap.outcome {
            Some(o) => {
                f(o);
                Ok(())
            }
            None => Err(VfError::InvalidState("there is no result yet".into())),
        }
    }

    pub fn fail(&mut self, take: u64, error: VfError, can_retry: bool) -> bool {
        if self.snap.take != take || !matches!(self.snap.phase, Phase::Recording | Phase::Paused | Phase::Processing) {
            return false;
        }
        self.bank();
        self.snap.phase = Phase::Error;
        self.snap.stage = None;
        self.snap.error = Some(error);
        self.snap.can_retry = can_retry;
        true
    }

    /// Returns to idle from anywhere. Later results for the abandoned take are ignored.
    pub fn reset(&mut self) {
        let take = self.snap.take;
        *self = Self::default();
        self.snap.take = take;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_usual_path() {
        let mut m = SessionMachine::default();
        let take = m.start(None, None).unwrap();
        assert_eq!(m.stop().unwrap(), take);
        assert!(m.advance(take, Stage::Transforming, 0.0));
        assert!(m.complete(take, Outcome { text: "hi".into(), ..Default::default() }));
        assert_eq!(m.phase(), Phase::Completed);
        m.start(None, None).expect("a new take can follow a finished one");
        assert!(m.snapshot().outcome.is_none(), "the old result must not show during a new take");
    }

    #[test]
    fn a_result_after_cancel_is_ignored() {
        let mut m = SessionMachine::default();
        let take = m.start(None, None).unwrap();
        m.stop().unwrap();
        m.reset();
        assert!(!m.complete(take, Outcome::default()));
        assert!(!m.fail(take, VfError::NoSpeech, false));
        assert_eq!(m.phase(), Phase::Idle);
        // Nor may it land in a newer take.
        m.start(None, None).unwrap();
        m.stop().unwrap();
        assert!(!m.complete(take, Outcome::default()));
        assert_eq!(m.phase(), Phase::Processing);
    }

    #[test]
    fn time_does_not_run_while_paused() {
        let mut m = SessionMachine::default();
        m.start(None, None).unwrap();
        std::thread::sleep(Duration::from_millis(30));
        m.pause().unwrap();
        let at = m.snapshot().elapsed_ms;
        std::thread::sleep(Duration::from_millis(30));
        assert_eq!(m.snapshot().elapsed_ms, at);
        assert!(at >= 30);
        m.resume().unwrap();
        m.stop().unwrap();
    }

    #[test]
    fn refuses_what_makes_no_sense() {
        let mut m = SessionMachine::default();
        assert!(m.stop().is_err());
        assert!(m.pause().is_err());
        assert!(m.retry().is_err());
        let take = m.start(None, None).unwrap();
        assert!(m.start(None, None).is_err());
        m.fail(take, VfError::MicrophonePermission, false);
        assert!(m.retry().is_err(), "nothing was recorded");
        m.start(None, None).unwrap();
    }

    #[test]
    fn retry_after_a_provider_failure() {
        let mut m = SessionMachine::default();
        let first = m.start(None, None).unwrap();
        m.stop().unwrap();
        m.fail(first, VfError::Timeout("x".into()), true);
        let second = m.retry().unwrap();
        assert!(!m.complete(first, Outcome::default()));
        assert!(m.complete(second, Outcome::default()));
    }
}
