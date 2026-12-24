//! Win32 implementation. Runs without administrator rights.

use crate::{Clipboard, InsertError, Keyboard, Result, WindowRef, Windows};
use std::mem::size_of;
use std::path::Path;
use std::time::Duration;
use windows::core::{w, PWSTR};
use windows::Win32::Foundation::{CloseHandle, GlobalFree, HANDLE, HGLOBAL, HWND};
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardSequenceNumber, OpenClipboard,
    RegisterClipboardFormatW, SetClipboardData,
};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Ole::CF_UNICODETEXT;
use windows::Win32::System::Threading::{
    AttachThreadInput, GetCurrentProcess, GetCurrentThreadId, OpenProcess, OpenProcessToken, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, KEYEVENTF_UNICODE, VIRTUAL_KEY,
    VK_CONTROL, VK_LWIN, VK_MENU, VK_RETURN, VK_RWIN, VK_SHIFT, VK_TAB, VK_V,
};
use windows::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, GetForegroundWindow, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow, SetForegroundWindow,
    ShowWindow, SW_RESTORE,
};

#[derive(Clone, Copy)]
pub struct Win32;

fn hwnd(id: u64) -> HWND {
    HWND(id as usize as *mut _)
}

fn pid_of(h: HWND) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
    pid
}

struct Owned(HANDLE);
impl Drop for Owned {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

fn process_name(pid: u32) -> String {
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
        let h = Owned(h);
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        if QueryFullProcessImageNameW(h.0, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_err() {
            return String::new();
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]);
        Path::new(path.rsplit('\\').next().unwrap_or(&path)).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default()
    }
}

/// `None` when Windows will not say, which for a normal process means the other one is elevated.
fn is_elevated(process: HANDLE) -> Option<bool> {
    unsafe {
        let mut token = HANDLE::default();
        OpenProcessToken(process, TOKEN_QUERY, &mut token).ok()?;
        let token = Owned(token);
        let mut e = TOKEN_ELEVATION::default();
        let mut len = 0;
        GetTokenInformation(token.0, TokenElevation, Some(&mut e as *mut _ as *mut _), size_of::<TOKEN_ELEVATION>() as u32, &mut len).ok()?;
        Some(e.TokenIsElevated != 0)
    }
}

impl Windows for Win32 {
    fn foreground(&self) -> Option<WindowRef> {
        unsafe {
            let h = GetForegroundWindow();
            if h.is_invalid() {
                return None;
            }
            let mut title = vec![0u16; GetWindowTextLengthW(h).max(0) as usize + 1];
            let n = GetWindowTextW(h, &mut title);
            let pid = pid_of(h);
            Some(WindowRef { id: h.0 as usize as u64, pid, process: process_name(pid), title: String::from_utf16_lossy(&title[..n as usize]) })
        }
    }

    fn is_open(&self, w: &WindowRef) -> bool {
        // Windows reuses handles, so the owner must match too.
        unsafe { IsWindow(Some(hwnd(w.id))).as_bool() && pid_of(hwnd(w.id)) == w.pid }
    }

    fn blocks_input(&self, w: &WindowRef) -> bool {
        unsafe {
            if is_elevated(GetCurrentProcess()) == Some(true) {
                return false;
            }
            match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, w.pid) {
                Ok(h) => is_elevated(Owned(h).0).unwrap_or(true),
                Err(_) => true,
            }
        }
    }

    fn activate(&self, w: &WindowRef) {
        unsafe {
            let h = hwnd(w.id);
            if IsIconic(h).as_bool() {
                let _ = ShowWindow(h, SW_RESTORE);
            }
            if SetForegroundWindow(h).as_bool() && GetForegroundWindow() == h {
                return;
            }
            // Windows lets only the foreground thread hand over focus. Joining its input queue
            // for a moment is the documented way to be allowed to.
            let front = GetWindowThreadProcessId(GetForegroundWindow(), None);
            let us = GetCurrentThreadId();
            let joined = front != 0 && front != us && AttachThreadInput(us, front, true).as_bool();
            let _ = BringWindowToTop(h);
            let _ = SetForegroundWindow(h);
            if joined {
                let _ = AttachThreadInput(us, front, false);
            }
        }
    }
}

/// Keeps the clipboard open for one operation and always closes it.
struct Open;
impl Open {
    fn new() -> Result<Self> {
        // Another app may hold the clipboard for a few milliseconds.
        for _ in 0..20 {
            if unsafe { OpenClipboard(None) }.is_ok() {
                return Ok(Open);
            }
            std::thread::sleep(Duration::from_millis(15));
        }
        Err(InsertError::Clipboard("busy".into()))
    }
}
impl Drop for Open {
    fn drop(&mut self) {
        unsafe {
            let _ = CloseClipboard();
        }
    }
}

fn put(format: u32, bytes: &[u8]) -> Result<()> {
    let fail = |e: windows::core::Error| InsertError::Clipboard(e.message());
    unsafe {
        let mem = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1)).map_err(fail)?;
        let p = GlobalLock(mem) as *mut u8;
        if p.is_null() {
            let _ = GlobalFree(Some(mem));
            return Err(InsertError::Clipboard("out of memory".into()));
        }
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), p, bytes.len());
        let _ = GlobalUnlock(mem);
        // On success the system owns the memory.
        SetClipboardData(format, Some(HANDLE(mem.0))).map(|_| ()).map_err(|e| {
            let _ = GlobalFree(Some(mem));
            fail(e)
        })
    }
}

/// Formats whose handle is a GDI or metafile object rather than memory. Windows recreates the
/// bitmap ones from CF_DIB, which is copied.
fn is_plain_memory(format: u32) -> bool {
    !matches!(format, 2 | 3 | 9 | 14 | 0x80..=0x8E | 0x200..=0x3FF)
}

const MAX_SAVED: usize = 64 * 1024 * 1024;

impl Clipboard for Win32 {
    type Saved = Vec<(u32, Vec<u8>)>;

    fn save(&self) -> Result<Self::Saved> {
        let _open = Open::new()?;
        let mut out = Vec::new();
        let mut total = 0;
        unsafe {
            let mut format = EnumClipboardFormats(0);
            while format != 0 {
                if is_plain_memory(format) {
                    if let Ok(h) = GetClipboardData(format) {
                        let mem = HGLOBAL(h.0);
                        let size = GlobalSize(mem);
                        total += size;
                        let p = GlobalLock(mem) as *const u8;
                        if !p.is_null() {
                            if total <= MAX_SAVED {
                                out.push((format, std::slice::from_raw_parts(p, size).to_vec()));
                            }
                            let _ = GlobalUnlock(mem);
                        }
                    }
                }
                format = EnumClipboardFormats(format);
            }
        }
        if total > MAX_SAVED {
            return Err(InsertError::Clipboard("contents too large to preserve".into()));
        }
        Ok(out)
    }

    fn set_text(&self, text: &str, transient: bool) -> Result<u64> {
        let open = Open::new()?;
        unsafe {
            EmptyClipboard().map_err(|e| InsertError::Clipboard(e.message()))?;
            let normal = text.replace("\r\n", "\n").replace('\n', "\r\n");
            let bytes: Vec<u8> = normal.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
            put(CF_UNICODETEXT.0 as u32, &bytes)?;
            if transient {
                // Documented opt-outs for clipboard history, cloud clipboard and monitoring tools.
                for name in [w!("ExcludeClipboardContentFromMonitorProcessing"), w!("CanIncludeInClipboardHistory"), w!("CanUploadToCloudClipboard")] {
                    let _ = put(RegisterClipboardFormatW(name), &0u32.to_le_bytes());
                }
            }
        }
        drop(open);
        Ok(self.sequence())
    }

    fn sequence(&self) -> u64 {
        unsafe { GetClipboardSequenceNumber() as u64 }
    }

    fn restore(&self, saved: Self::Saved) -> Result<()> {
        let _open = Open::new()?;
        unsafe { EmptyClipboard() }.map_err(|e| InsertError::Clipboard(e.message()))?;
        for (format, bytes) in saved {
            put(format, &bytes)?;
        }
        Ok(())
    }
}

fn key(vk: VIRTUAL_KEY, scan: u16, flags: KEYBD_EVENT_FLAGS) -> INPUT {
    INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: vk, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0 } } }
}

fn send(inputs: &[INPUT]) -> Result<()> {
    let n = unsafe { SendInput(inputs, size_of::<INPUT>() as i32) };
    if n as usize == inputs.len() {
        Ok(())
    } else {
        Err(InsertError::Input(windows::core::Error::from_thread().message()))
    }
}

impl Keyboard for Win32 {
    fn modifiers_down(&self) -> bool {
        [VK_SHIFT, VK_CONTROL, VK_MENU, VK_LWIN, VK_RWIN].iter().any(|k| unsafe { GetAsyncKeyState(k.0 as i32) } < 0)
    }

    fn paste(&self) -> Result<()> {
        let none = KEYBD_EVENT_FLAGS(0);
        send(&[key(VK_CONTROL, 0, none), key(VK_V, 0, none), key(VK_V, 0, KEYEVENTF_KEYUP), key(VK_CONTROL, 0, KEYEVENTF_KEYUP)])
    }

    fn type_text(&self, text: &str) -> Result<()> {
        let mut batch = Vec::new();
        for c in text.replace("\r\n", "\n").chars() {
            match c {
                '\n' | '\t' => {
                    let vk = if c == '\n' { VK_RETURN } else { VK_TAB };
                    batch.push(key(vk, 0, KEYBD_EVENT_FLAGS(0)));
                    batch.push(key(vk, 0, KEYEVENTF_KEYUP));
                }
                c => {
                    for unit in c.encode_utf16(&mut [0; 2]) {
                        batch.push(key(VIRTUAL_KEY(0), *unit, KEYEVENTF_UNICODE));
                        batch.push(key(VIRTUAL_KEY(0), *unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
                    }
                }
            }
            // Large bursts overflow the input queue of slower apps.
            if batch.len() >= 40 {
                send(&std::mem::take(&mut batch))?;
                std::thread::sleep(Duration::from_millis(4));
            }
        }
        if batch.is_empty() {
            Ok(())
        } else {
            send(&batch)
        }
    }
}
