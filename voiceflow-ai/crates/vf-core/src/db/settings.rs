use crate::{Result, VfError};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderKind {
    Stt,
    Llm,
}

impl ProviderKind {
    pub fn id(self) -> &'static str {
        match self {
            Self::Stt => "stt",
            Self::Llm => "llm",
        }
    }

    /// Name of the API key in the system credential store.
    pub fn secret(self) -> &'static str {
        match self {
            Self::Stt => "stt-api-key",
            Self::Llm => "llm-api-key",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ProviderConfig {
    pub preset: String,
    pub base_url: String,
    pub model: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SttSource {
    Local,
    Api,
    Cloud,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LlmSource {
    None,
    Api,
    Cloud,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InsertMode {
    /// Show the text first; the user presses Insert.
    Preview,
    /// Insert as soon as the text is ready.
    Auto,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum InsertMethod {
    Paste,
    Type,
    Copy,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub onboarded: bool,
    pub theme: String,
    pub shortcut: String,
    pub insert_mode: InsertMode,
    pub insert_method: InsertMethod,
    pub restore_clipboard: bool,
    pub microphone_id: Option<String>,
    /// `auto`, or an ISO 639-1 code.
    pub input_language: String,
    pub mode: String,
    pub tone: String,
    pub length: String,
    /// Empty keeps the language of the dictation.
    pub target_language: String,
    pub custom_instructions: String,
    /// A template that replaces `mode` and the custom instructions for dictation.
    pub template_id: Option<String>,
    pub stt_source: SttSource,
    pub llm_source: LlmSource,
    pub local_model: String,
    pub max_recording_minutes: u32,
    pub save_history: bool,
    /// 0 keeps no audio.
    pub keep_audio_days: u32,
    /// 0 keeps history until the user deletes it.
    pub keep_history_days: u32,
    pub typing_wpm: u32,
    pub launch_at_login: bool,
    pub cloud_url: String,
    pub sync_enabled: bool,
    pub sync_transcripts: bool,
    pub sync_cursor: Option<String>,
    /// Keeps the widget on screen between dictations.
    pub widget_at_rest: bool,
    /// The bottom centre of the widget in pixels, once the user has moved it.
    pub widget_position: Option<(i32, i32)>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            onboarded: false,
            theme: "paper".into(),
            shortcut: "Ctrl+Shift+Space".into(),
            insert_mode: InsertMode::Preview,
            insert_method: InsertMethod::Paste,
            restore_clipboard: true,
            microphone_id: None,
            input_language: "auto".into(),
            mode: "clean".into(),
            tone: "neutral".into(),
            length: "auto".into(),
            target_language: String::new(),
            custom_instructions: String::new(),
            template_id: None,
            stt_source: SttSource::Local,
            llm_source: LlmSource::None,
            local_model: "base".into(),
            max_recording_minutes: 10,
            save_history: true,
            keep_audio_days: 0,
            keep_history_days: 0,
            typing_wpm: 40,
            launch_at_login: false,
            cloud_url: String::new(),
            sync_enabled: false,
            sync_transcripts: false,
            sync_cursor: None,
            widget_at_rest: true,
            widget_position: None,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<()> {
        let catalog = crate::transform::catalog();
        let bad = |m: &str| Err(VfError::InvalidInput(m.into()));
        catalog.mode(&self.mode)?;
        crate::stt::models::find(&self.local_model)?;
        if !["paper", "dark", "system"].contains(&self.theme.as_str()) {
            return bad("Unknown theme.");
        }
        if self.input_language != "auto" && !catalog.languages.iter().any(|l| l.id == self.input_language) {
            return bad("Unsupported language.");
        }
        if !self.target_language.is_empty() && !catalog.languages.iter().any(|l| l.id == self.target_language) {
            return bad("Unsupported language.");
        }
        if !(1..=180).contains(&self.max_recording_minutes) {
            return bad("The recording limit must be between 1 and 180 minutes.");
        }
        if !(10..=200).contains(&self.typing_wpm) {
            return bad("Typing speed must be between 10 and 200 words a minute.");
        }
        if self.shortcut.trim().is_empty() {
            return bad("Choose a shortcut.");
        }
        if !self.cloud_url.is_empty() {
            crate::http::validate_base_url(&self.cloud_url)?;
        }
        Ok(())
    }
}
