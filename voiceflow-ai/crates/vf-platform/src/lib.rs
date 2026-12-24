//! Puts text into the window the user was working in, and nowhere else.
//!
//! The rules live in [`TextInserter`], which sees the operating system only through three traits.
//! Tests drive those rules with a fake desktop. Win32 and X11 each supply a real one.

mod inserter;
#[cfg(target_os = "linux")]
mod x11;
#[cfg(windows)]
mod win32;

pub use inserter::{InsertReport, Method, Options, TextInserter};

use serde::Serialize;

/// The application window that was active when dictation started.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WindowRef {
    pub id: u64,
    pub pid: u32,
    /// Executable name without its extension, for example `chrome`.
    pub process: String,
    pub title: String,
}

impl WindowRef {
    /// The name people know the app by.
    pub fn app_name(&self) -> String {
        let known = match self.process.to_lowercase().as_str() {
            "chrome" | "google-chrome" => "Chrome",
            "msedge" => "Edge",
            "firefox" => "Firefox",
            "outlook" | "olk" => "Outlook",
            "winword" => "Word",
            "code" => "VS Code",
            "notepad" => "Notepad",
            "slack" => "Slack",
            "whatsapp" | "whatsapp.root" => "WhatsApp",
            "ms-teams" | "teams" => "Teams",
            "windowsterminal" => "Terminal",
            "explorer" => "File Explorer",
            _ => "",
        };
        if !known.is_empty() {
            return known.into();
        }
        let mut c = self.process.chars();
        c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_else(|| "the app".into())
    }
}

#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum InsertError {
    #[error("{0} was closed before the text was ready.")]
    TargetGone(String),
    #[error("{0} could not be brought to the front.")]
    FocusFailed(String),
    #[error("The active window changed while the text was being inserted.")]
    FocusLost,
    #[error("{0} is running as administrator, so Windows blocks other apps from typing into it.")]
    Elevated(String),
    #[error("The clipboard is in use by another app.")]
    Clipboard(String),
    #[error("The keystrokes were blocked.")]
    Input(String),
    #[error("Inserting text is not supported on this system yet.")]
    Unsupported,
}

impl InsertError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::TargetGone(_) => "target_gone",
            Self::FocusFailed(_) => "focus_failed",
            Self::FocusLost => "focus_lost",
            Self::Elevated(_) => "target_elevated",
            Self::Clipboard(_) => "clipboard",
            Self::Input(_) => "input_blocked",
            Self::Unsupported => "unsupported",
        }
    }
}

pub type Result<T, E = InsertError> = std::result::Result<T, E>;

pub trait Windows: Send + Sync {
    fn foreground(&self) -> Option<WindowRef>;
    fn is_open(&self, w: &WindowRef) -> bool;
    /// Whether the system would silently drop our input to this window.
    fn blocks_input(&self, w: &WindowRef) -> bool;
    /// Asks for the window to be brought forward. The caller confirms that it was.
    fn activate(&self, w: &WindowRef);
}

pub trait Clipboard: Send + Sync {
    /// Everything on the clipboard that can be put back later.
    type Saved: Send;
    fn save(&self) -> Result<Self::Saved>;
    /// Puts text on the clipboard and returns a number that changes when anyone writes to it.
    /// `transient` text is kept out of clipboard history.
    fn set_text(&self, text: &str, transient: bool) -> Result<u64>;
    fn sequence(&self) -> u64;
    fn restore(&self, saved: Self::Saved) -> Result<()>;
}

pub trait Keyboard: Send + Sync {
    /// Shift, Ctrl, Alt or Win is physically down. Pasting then would trigger another shortcut.
    fn modifiers_down(&self) -> bool;
    fn paste(&self) -> Result<()>;
    fn type_text(&self, text: &str) -> Result<()>;
}

#[cfg(windows)]
pub type SystemInserter = TextInserter<win32::Win32, win32::Win32, win32::Win32>;
#[cfg(target_os = "linux")]
pub type SystemInserter = TextInserter<x11::X11, x11::X11Clipboard, x11::X11>;

/// The real desktop. `None` when the platform is not supported or no display is available.
#[cfg(windows)]
pub fn system() -> Option<SystemInserter> {
    Some(TextInserter::new(win32::Win32, win32::Win32, win32::Win32))
}
#[cfg(target_os = "linux")]
pub fn system() -> Option<SystemInserter> {
    let x = x11::X11::connect()?;
    Some(TextInserter::new(x.clone(), x11::X11Clipboard::new()?, x))
}
