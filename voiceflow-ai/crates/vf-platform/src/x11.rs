//! X11 implementation, used for development and end-to-end tests on Linux.

use crate::{Clipboard, InsertError, Keyboard, Result, WindowRef, Windows};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use x11rb::connection::Connection;
use x11rb::protocol::xproto::{AtomEnum, ClientMessageEvent, ConnectionExt, EventMask, KEY_PRESS_EVENT, KEY_RELEASE_EVENT};
use x11rb::protocol::xtest::ConnectionExt as _;
use x11rb::rust_connection::RustConnection;
use x11rb::wrapper::ConnectionExt as _;

const CONTROL_L: u32 = 0xffe3;
const RETURN: u32 = 0xff0d;
const TAB: u32 = 0xff09;

#[derive(Clone)]
pub struct X11 {
    c: Arc<RustConnection>,
    root: u32,
}

impl X11 {
    pub fn connect() -> Option<Self> {
        let (c, screen) = x11rb::connect(None).ok()?;
        let root = c.setup().roots[screen].root;
        Some(Self { c: Arc::new(c), root })
    }

    fn atom(&self, name: &str) -> Option<u32> {
        Some(self.c.intern_atom(false, name.as_bytes()).ok()?.reply().ok()?.atom)
    }

    fn property(&self, window: u32, name: &str) -> Option<Vec<u8>> {
        let r = self.c.get_property(false, window, self.atom(name)?, AtomEnum::ANY, 0, 1024).ok()?.reply().ok()?;
        (!r.value.is_empty()).then_some(r.value)
    }

    fn u32_property(&self, window: u32, name: &str) -> Option<u32> {
        self.property(window, name)?.get(..4)?.try_into().ok().map(u32::from_ne_bytes)
    }

    fn press(&self, code: u8, down: bool) -> Result<()> {
        let kind = if down { KEY_PRESS_EVENT } else { KEY_RELEASE_EVENT };
        self.c.xtest_fake_input(kind, code, 0, self.root, 0, 0, 0).map(|_| ()).map_err(|e| InsertError::Input(e.to_string()))
    }

    fn keycode(&self, sym: u32) -> Option<u8> {
        let s = self.c.setup();
        let map = self.c.get_keyboard_mapping(s.min_keycode, s.max_keycode - s.min_keycode + 1).ok()?.reply().ok()?;
        let per = map.keysyms_per_keycode as usize;
        map.keysyms.chunks(per).position(|k| k[0] == sym).map(|i| s.min_keycode + i as u8)
    }
}

impl Windows for X11 {
    fn foreground(&self) -> Option<WindowRef> {
        let id = self.u32_property(self.root, "_NET_ACTIVE_WINDOW").filter(|w| *w != 0)?;
        let pid = self.u32_property(id, "_NET_WM_PID").unwrap_or(0);
        let text = |v: Vec<u8>| String::from_utf8_lossy(&v).trim_end_matches('\0').to_string();
        let process = self
            .property(id, "WM_CLASS")
            .map(|v| String::from_utf8_lossy(&v).split('\0').next().unwrap_or_default().to_string())
            .unwrap_or_default();
        let title = self.property(id, "_NET_WM_NAME").or_else(|| self.property(id, "WM_NAME")).map(text).unwrap_or_default();
        Some(WindowRef { id: id as u64, pid, process, title })
    }

    fn is_open(&self, w: &WindowRef) -> bool {
        self.c.get_window_attributes(w.id as u32).ok().is_some_and(|c| c.reply().is_ok())
    }

    fn blocks_input(&self, _: &WindowRef) -> bool {
        false
    }

    fn activate(&self, w: &WindowRef) {
        let Some(atom) = self.atom("_NET_ACTIVE_WINDOW") else { return };
        let msg = ClientMessageEvent::new(32, w.id as u32, atom, [2, 0, 0, 0, 0]);
        let mask = EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY;
        let _ = self.c.send_event(false, self.root, mask, msg);
        let _ = self.c.flush();
    }
}

impl Keyboard for X11 {
    fn modifiers_down(&self) -> bool {
        // Bits: Shift, Control, Mod1 (Alt), Mod4 (Super). Lock keys do not count.
        self.c.query_pointer(self.root).ok().and_then(|c| c.reply().ok()).is_some_and(|r| u16::from(r.mask) & 0b0100_1101 != 0)
    }

    fn paste(&self) -> Result<()> {
        let missing = || InsertError::Input("the keyboard has no V key".into());
        let (ctrl, v) = (self.keycode(CONTROL_L).ok_or_else(missing)?, self.keycode('v' as u32).ok_or_else(missing)?);
        for (code, down) in [(ctrl, true), (v, true), (v, false), (ctrl, false)] {
            self.press(code, down)?;
        }
        self.c.sync().map_err(|e| InsertError::Input(e.to_string()))
    }

    /// Borrows an unused key and assigns each character to it in turn, so any script can be typed.
    fn type_text(&self, text: &str) -> Result<()> {
        let fail = |e: String| InsertError::Input(e);
        let spare = self.c.setup().max_keycode;
        for ch in text.replace("\r\n", "\n").chars() {
            let sym = match ch {
                '\n' => RETURN,
                '\t' => TAB,
                c if (c as u32) < 0x100 => c as u32,
                c => 0x0100_0000 | c as u32,
            };
            self.c.change_keyboard_mapping(1, spare, 2, &[sym, sym]).map_err(|e| fail(e.to_string()))?;
            self.c.sync().map_err(|e| fail(e.to_string()))?;
            std::thread::sleep(Duration::from_millis(12));
            self.press(spare, true)?;
            self.press(spare, false)?;
            self.c.sync().map_err(|e| fail(e.to_string()))?;
            std::thread::sleep(Duration::from_millis(12));
        }
        self.c.change_keyboard_mapping(1, spare, 2, &[0, 0]).map_err(|e| fail(e.to_string()))?;
        self.c.sync().map_err(|e| fail(e.to_string()))
    }
}

/// X11 has no clipboard change counter, so changes are found by comparing the text.
pub struct X11Clipboard {
    inner: Mutex<arboard::Clipboard>,
    seq: AtomicU64,
    ours: Mutex<String>,
}

impl X11Clipboard {
    pub fn new() -> Option<Self> {
        Some(Self { inner: Mutex::new(arboard::Clipboard::new().ok()?), seq: AtomicU64::new(1), ours: Mutex::default() })
    }
}

pub enum Saved {
    Empty,
    Text(String),
    Image(arboard::ImageData<'static>),
}

impl Clipboard for X11Clipboard {
    type Saved = Saved;

    fn save(&self) -> Result<Saved> {
        let mut c = self.inner.lock().unwrap();
        if let Ok(t) = c.get_text() {
            return Ok(Saved::Text(t));
        }
        Ok(c.get_image().map(Saved::Image).unwrap_or(Saved::Empty))
    }

    fn set_text(&self, text: &str, _transient: bool) -> Result<u64> {
        self.inner.lock().unwrap().set_text(text).map_err(|e| InsertError::Clipboard(e.to_string()))?;
        *self.ours.lock().unwrap() = text.into();
        Ok(self.seq.fetch_add(1, Ordering::Relaxed) + 1)
    }

    fn sequence(&self) -> u64 {
        let unchanged = self.inner.lock().unwrap().get_text().is_ok_and(|t| t == *self.ours.lock().unwrap());
        self.seq.load(Ordering::Relaxed) + u64::from(!unchanged)
    }

    fn restore(&self, saved: Saved) -> Result<()> {
        let mut c = self.inner.lock().unwrap();
        match saved {
            Saved::Empty => c.clear(),
            Saved::Text(t) => c.set_text(t),
            Saved::Image(i) => c.set_image(i),
        }
        .map_err(|e| InsertError::Clipboard(e.to_string()))
    }
}
