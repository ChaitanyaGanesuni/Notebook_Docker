use crate::{Clipboard, InsertError, Keyboard, Result, WindowRef, Windows};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Method {
    /// Clipboard and Ctrl+V. Instant, and keeps line breaks in every supported app.
    Paste,
    /// One keystroke per character, for apps that block pasting.
    Type,
    /// Leaves the text on the clipboard for the user to paste.
    Copy,
}

#[derive(Debug, Clone)]
pub struct Options {
    pub method: Method,
    pub restore_clipboard: bool,
    /// How long to wait for the target window to come forward.
    pub focus_timeout: Duration,
    /// How long the target gets to read the clipboard before it is restored.
    pub paste_settle: Duration,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            method: Method::Paste,
            restore_clipboard: true,
            focus_timeout: Duration::from_millis(1200),
            paste_settle: Duration::from_millis(350),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InsertReport {
    pub method: Method,
    /// False when the previous clipboard contents could not be put back.
    pub clipboard_restored: bool,
}

const POLL: Duration = Duration::from_millis(15);

pub struct TextInserter<W, C, K> {
    pub windows: W,
    pub clipboard: C,
    pub keyboard: K,
}

impl<W: Windows, C: Clipboard, K: Keyboard> TextInserter<W, C, K> {
    pub fn new(windows: W, clipboard: C, keyboard: K) -> Self {
        Self { windows, clipboard, keyboard }
    }

    pub fn copy(&self, text: &str) -> Result<()> {
        self.clipboard.set_text(text, false).map(|_| ())
    }

    /// Inserts `text` into `target`. On error, nothing was typed into any window.
    pub fn insert(&self, text: &str, target: &WindowRef, opts: &Options) -> Result<InsertReport> {
        if opts.method == Method::Copy {
            self.copy(text)?;
            return Ok(InsertReport { method: Method::Copy, clipboard_restored: true });
        }
        if !self.windows.is_open(target) {
            return Err(InsertError::TargetGone(target.app_name()));
        }
        if self.windows.blocks_input(target) {
            return Err(InsertError::Elevated(target.app_name()));
        }
        self.focus(target, opts.focus_timeout)?;
        self.wait_for_modifiers(opts.focus_timeout)?;
        match opts.method {
            Method::Type => {
                self.confirm(target)?;
                self.keyboard.type_text(text)?;
                Ok(InsertReport { method: Method::Type, clipboard_restored: true })
            }
            _ => self.paste(text, target, opts),
        }
    }

    fn paste(&self, text: &str, target: &WindowRef, opts: &Options) -> Result<InsertReport> {
        // Unreadable clipboard contents must not stop the user's text from arriving.
        let saved = opts.restore_clipboard.then(|| self.clipboard.save().ok()).flatten();
        let ours = self.clipboard.set_text(text, true)?;
        let sent = self.confirm(target).and_then(|_| self.keyboard.paste());
        if sent.is_ok() {
            std::thread::sleep(opts.paste_settle);
        }
        let mut restored = !opts.restore_clipboard;
        if let Some(saved) = saved {
            // If the user copied something in the meantime, theirs stays.
            restored = self.clipboard.sequence() != ours || self.clipboard.restore(saved).is_ok();
        }
        sent.map(|_| InsertReport { method: Method::Paste, clipboard_restored: restored })
    }

    fn confirm(&self, target: &WindowRef) -> Result<()> {
        match self.windows.foreground() {
            Some(w) if w.id == target.id => Ok(()),
            _ => Err(InsertError::FocusLost),
        }
    }

    fn focus(&self, target: &WindowRef, timeout: Duration) -> Result<()> {
        if self.confirm(target).is_ok() {
            return Ok(());
        }
        self.windows.activate(target);
        let start = Instant::now();
        while start.elapsed() < timeout {
            if self.confirm(target).is_ok() {
                // Windows reports the new foreground window before its text field has focus.
                std::thread::sleep(POLL * 4);
                return Ok(());
            }
            std::thread::sleep(POLL);
        }
        Err(InsertError::FocusFailed(target.app_name()))
    }

    fn wait_for_modifiers(&self, timeout: Duration) -> Result<()> {
        let start = Instant::now();
        while self.keyboard.modifiers_down() {
            if start.elapsed() > timeout {
                return Err(InsertError::Input("a modifier key is held down".into()));
            }
            std::thread::sleep(POLL);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    #[derive(Default)]
    struct Desk {
        front: u64,
        open: Vec<u64>,
        elevated: bool,
        /// Refuses to give up the foreground.
        stubborn: bool,
        /// Another window jumps in when the clipboard is written.
        steal_focus: bool,
        user_copies_after_paste: bool,
        clipboard_locked: bool,
        clip: String,
        seq: u64,
        transient: bool,
        held_polls: u32,
        received: Vec<(u64, String)>,
    }

    #[derive(Clone, Default)]
    struct Fake(Arc<Mutex<Desk>>);

    fn window(id: u64) -> WindowRef {
        WindowRef { id, pid: 1, process: "notepad".into(), title: "Untitled".into() }
    }

    impl Windows for Fake {
        fn foreground(&self) -> Option<WindowRef> {
            Some(window(self.0.lock().unwrap().front))
        }
        fn is_open(&self, w: &WindowRef) -> bool {
            self.0.lock().unwrap().open.contains(&w.id)
        }
        fn blocks_input(&self, _: &WindowRef) -> bool {
            self.0.lock().unwrap().elevated
        }
        fn activate(&self, w: &WindowRef) {
            let mut d = self.0.lock().unwrap();
            if !d.stubborn {
                d.front = w.id;
            }
        }
    }

    impl Clipboard for Fake {
        type Saved = String;
        fn save(&self) -> Result<String> {
            Ok(self.0.lock().unwrap().clip.clone())
        }
        fn set_text(&self, text: &str, transient: bool) -> Result<u64> {
            let mut d = self.0.lock().unwrap();
            if d.clipboard_locked {
                return Err(InsertError::Clipboard("locked".into()));
            }
            d.clip = text.into();
            d.transient = transient;
            d.seq += 1;
            if d.steal_focus {
                d.front = 99;
            }
            Ok(d.seq)
        }
        fn sequence(&self) -> u64 {
            self.0.lock().unwrap().seq
        }
        fn restore(&self, saved: String) -> Result<()> {
            let mut d = self.0.lock().unwrap();
            d.clip = saved;
            d.seq += 1;
            Ok(())
        }
    }

    impl Keyboard for Fake {
        fn modifiers_down(&self) -> bool {
            let mut d = self.0.lock().unwrap();
            d.held_polls = d.held_polls.saturating_sub(1);
            d.held_polls > 0
        }
        fn paste(&self) -> Result<()> {
            let mut d = self.0.lock().unwrap();
            let got = (d.front, d.clip.clone());
            d.received.push(got);
            if d.user_copies_after_paste {
                d.clip = "user copy".into();
                d.seq += 1;
            }
            Ok(())
        }
        fn type_text(&self, text: &str) -> Result<()> {
            let mut d = self.0.lock().unwrap();
            let got = (d.front, text.to_string());
            d.received.push(got);
            Ok(())
        }
    }

    fn setup(d: Desk) -> (TextInserter<Fake, Fake, Fake>, Fake) {
        let f = Fake(Arc::new(Mutex::new(Desk { open: vec![1, 2], clip: "before".into(), ..d })));
        (TextInserter::new(f.clone(), f.clone(), f.clone()), f)
    }

    fn fast(method: Method) -> Options {
        Options { method, focus_timeout: Duration::from_millis(80), paste_settle: Duration::ZERO, ..Default::default() }
    }

    #[test]
    fn brings_the_target_back_pastes_and_restores_the_clipboard() {
        let (t, f) = setup(Desk { front: 2, ..Default::default() });
        let r = t.insert("hello", &window(1), &fast(Method::Paste)).unwrap();
        assert!(r.clipboard_restored);
        let d = f.0.lock().unwrap();
        assert_eq!(d.received, [(1, "hello".to_string())]);
        assert_eq!(d.clip, "before");
        assert!(d.transient, "temporary text must stay out of clipboard history");
    }

    #[test]
    fn a_closed_target_receives_nothing_and_neither_does_anything_else() {
        let (t, f) = setup(Desk { front: 2, ..Default::default() });
        assert_eq!(t.insert("x", &window(7), &fast(Method::Paste)).unwrap_err().code(), "target_gone");
        assert!(f.0.lock().unwrap().received.is_empty());
    }

    #[test]
    fn gives_up_when_the_target_will_not_come_forward() {
        let (t, f) = setup(Desk { front: 2, stubborn: true, ..Default::default() });
        for m in [Method::Paste, Method::Type] {
            assert_eq!(t.insert("x", &window(1), &fast(m)).unwrap_err().code(), "focus_failed");
        }
        let d = f.0.lock().unwrap();
        assert!(d.received.is_empty());
        assert_eq!(d.clip, "before");
    }

    #[test]
    fn a_window_that_steals_focus_at_the_last_moment_gets_nothing() {
        let (t, f) = setup(Desk { front: 1, steal_focus: true, ..Default::default() });
        assert_eq!(t.insert("secret", &window(1), &fast(Method::Paste)).unwrap_err(), InsertError::FocusLost);
        let d = f.0.lock().unwrap();
        assert!(d.received.is_empty());
        assert_eq!(d.clip, "before", "the clipboard is restored after a failure too");
    }

    #[test]
    fn administrator_windows_are_refused_with_a_reason() {
        let (t, f) = setup(Desk { front: 1, elevated: true, ..Default::default() });
        let e = t.insert("x", &window(1), &fast(Method::Paste)).unwrap_err();
        assert!(e.to_string().contains("Notepad is running as administrator"));
        assert!(f.0.lock().unwrap().received.is_empty());
    }

    #[test]
    fn something_the_user_copies_meanwhile_is_kept() {
        let (t, f) = setup(Desk { front: 1, user_copies_after_paste: true, ..Default::default() });
        t.insert("hello", &window(1), &fast(Method::Paste)).unwrap();
        assert_eq!(f.0.lock().unwrap().clip, "user copy");
    }

    #[test]
    fn a_locked_clipboard_is_an_error_not_a_wrong_paste() {
        let (t, f) = setup(Desk { front: 1, clipboard_locked: true, ..Default::default() });
        assert_eq!(t.insert("x", &window(1), &fast(Method::Paste)).unwrap_err().code(), "clipboard");
        assert!(f.0.lock().unwrap().received.is_empty());
    }

    #[test]
    fn waits_for_the_shortcut_keys_to_be_released() {
        let (t, f) = setup(Desk { front: 1, held_polls: 3, ..Default::default() });
        t.insert("x", &window(1), &fast(Method::Paste)).unwrap();
        assert_eq!(f.0.lock().unwrap().received.len(), 1);
        let (t, f) = setup(Desk { front: 1, held_polls: 10_000, ..Default::default() });
        assert_eq!(t.insert("x", &window(1), &fast(Method::Paste)).unwrap_err().code(), "input_blocked");
        assert!(f.0.lock().unwrap().received.is_empty());
    }

    #[test]
    fn typing_leaves_the_clipboard_alone_and_copy_types_nothing() {
        let (t, f) = setup(Desk { front: 1, ..Default::default() });
        t.insert("typed", &window(1), &fast(Method::Type)).unwrap();
        assert_eq!(f.0.lock().unwrap().clip, "before");
        t.insert("copied", &window(1), &fast(Method::Copy)).unwrap();
        let d = f.0.lock().unwrap();
        assert_eq!(d.received, [(1, "typed".to_string())]);
        assert_eq!(d.clip, "copied");
        assert!(!d.transient, "text the user asked to copy belongs in their history");
    }

    #[test]
    fn app_names() {
        let n = |p: &str| WindowRef { process: p.into(), ..window(1) }.app_name();
        assert_eq!(n("chrome"), "Chrome");
        assert_eq!(n("Code"), "VS Code");
        assert_eq!(n("figma"), "Figma");
        assert_eq!(n(""), "the app");
    }
}
