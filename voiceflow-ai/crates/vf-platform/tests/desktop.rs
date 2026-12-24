//! Drives a real desktop: starts Notepad on Windows (or Mousepad on Linux), inserts text with
//! every method and reads the result back from the app itself.
//!
//! Ignored by default because it takes over the keyboard:
//!   cargo test -p vf-platform --test desktop -- --ignored --test-threads=1

use std::process::{Child, Command};
use std::time::{Duration, Instant};
use vf_platform::{system, Clipboard, Keyboard, Method, Options, SystemInserter, WindowRef, Windows};

const TEXT: &str = "Hi Team,\nThe API returned 500 — नमस्ते, నమస్కారం.";

struct App(Child);
impl Drop for App {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
        std::thread::sleep(Duration::from_millis(400));
    }
}

fn wait<T>(what: &str, mut f: impl FnMut() -> Option<T>) -> T {
    let start = Instant::now();
    loop {
        if let Some(v) = f() {
            return v;
        }
        assert!(start.elapsed() < Duration::from_secs(10), "timed out waiting for {what}");
        std::thread::sleep(Duration::from_millis(50));
    }
}

fn open_editor(s: &SystemInserter) -> (App, WindowRef) {
    // Window ids are reused, so a closed window must not count as the previous one.
    let before = s.windows.foreground().filter(|w| s.windows.is_open(w)).map(|w| w.id);
    #[cfg(windows)]
    let child = Command::new("notepad.exe").spawn();
    #[cfg(not(windows))]
    let child = Command::new("mousepad").arg("--disable-server").spawn();
    let app = App(child.expect("start the editor"));
    let w = wait("the editor window", || {
        s.windows.foreground().filter(|w| Some(w.id) != before && ["notepad", "mousepad"].contains(&w.process.to_lowercase().as_str()))
    });
    std::thread::sleep(Duration::from_millis(800));
    (app, w)
}

fn read_back(s: &SystemInserter) -> String {
    s.clipboard.set_text("nothing was copied", false).unwrap();
    test_keys::ctrl('a');
    std::thread::sleep(Duration::from_millis(200));
    test_keys::ctrl('c');
    std::thread::sleep(Duration::from_millis(400));
    test_keys::clipboard_text()
}

fn check(method: Method) {
    let s = system().expect("a desktop session");
    let (_app, target) = open_editor(&s);
    s.clipboard.set_text("the user's clipboard", false).unwrap();
    let opts = Options { method, ..Default::default() };
    let r = s.insert(TEXT, &target, &opts).expect("insert");
    assert!(r.clipboard_restored);
    std::thread::sleep(Duration::from_millis(600));
    assert_eq!(test_keys::clipboard_text(), "the user's clipboard", "the clipboard was not restored");
    assert_eq!(read_back(&s).replace("\r\n", "\n").trim_end(), TEXT);
}

#[test]
#[ignore]
fn pastes_into_an_editor() {
    check(Method::Paste);
}

#[test]
#[ignore]
fn types_into_an_editor() {
    check(Method::Type);
}

#[test]
#[ignore]
fn returns_to_the_first_window_when_another_is_active() {
    let s = system().expect("a desktop session");
    let (_a, first) = open_editor(&s);
    let (_b, second) = open_editor(&s);
    assert_ne!(first.id, second.id);
    s.insert("first window only", &first, &Options::default()).expect("insert");
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(s.windows.foreground().map(|w| w.id), Some(first.id));
    assert_eq!(read_back(&s).trim_end(), "first window only");
    s.windows.activate(&second);
    wait("the second window", || s.windows.foreground().filter(|w| w.id == second.id));
    std::thread::sleep(Duration::from_millis(300));
    assert_eq!(read_back(&s), "nothing was copied", "the other window must stay empty");
}

#[test]
#[ignore]
fn a_closed_window_is_reported() {
    let s = system().expect("a desktop session");
    let (app, target) = open_editor(&s);
    drop(app);
    wait("the window to close", || (!s.windows.is_open(&target)).then_some(()));
    assert_eq!(s.insert("x", &target, &Options::default()).unwrap_err().code(), "target_gone");
}

/// Keys and clipboard access that only the test needs.
mod test_keys {
    #[cfg(windows)]
    pub fn ctrl(c: char) {
        use windows::Win32::UI::Input::KeyboardAndMouse::*;
        let k = |vk: VIRTUAL_KEY, f: KEYBD_EVENT_FLAGS| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: f, time: 0, dwExtraInfo: 0 } },
        };
        let (v, none) = (VIRTUAL_KEY(c.to_ascii_uppercase() as u16), KEYBD_EVENT_FLAGS(0));
        let i = [k(VK_CONTROL, none), k(v, none), k(v, KEYEVENTF_KEYUP), k(VK_CONTROL, KEYEVENTF_KEYUP)];
        unsafe { SendInput(&i, std::mem::size_of::<INPUT>() as i32) };
    }

    #[cfg(windows)]
    pub fn clipboard_text() -> String {
        use windows::Win32::System::{DataExchange::*, Memory::*};
        unsafe {
            for _ in 0..50 {
                if OpenClipboard(None).is_ok() {
                    let h = GetClipboardData(13).expect("text on the clipboard");
                    let mem = windows::Win32::Foundation::HGLOBAL(h.0);
                    let p = GlobalLock(mem) as *const u16;
                    let len = (0..).take_while(|i| *p.add(*i) != 0).count();
                    let s = String::from_utf16_lossy(std::slice::from_raw_parts(p, len));
                    let _ = GlobalUnlock(mem);
                    CloseClipboard().unwrap();
                    return s;
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            panic!("the clipboard stayed busy");
        }
    }

    #[cfg(not(windows))]
    pub fn ctrl(c: char) {
        assert!(std::process::Command::new("xdotool").args(["key", "--clearmodifiers", &format!("ctrl+{c}")]).status().unwrap().success());
    }

    #[cfg(not(windows))]
    pub fn clipboard_text() -> String {
        arboard::Clipboard::new().unwrap().get_text().unwrap_or_default()
    }
}

#[allow(unused_imports)]
use Keyboard as _;
