//! Domain core for VoiceFlow AI. No UI, window-system or Tauri dependencies.

pub mod audio;
pub mod cloud;
pub mod db;
pub mod dictionary;
pub mod error;
pub mod export;
pub mod http;
pub mod llm;
pub mod secrets;
pub mod session;
pub mod stt;
pub mod transform;

pub use error::{Result, VfError};
