use serde::ser::SerializeStruct;
use serde::{Serialize, Serializer};

pub type Result<T, E = VfError> = std::result::Result<T, E>;

/// Every failure the app can show. `code` is stable for the UI and tests; `Display` is written for the user.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
pub enum VfError {
    #[error("No microphone was found. Connect one, then try again.")]
    NoMicrophone,
    #[error("The microphone “{0}” is not connected. Choose another one in Settings.")]
    MicrophoneMissing(String),
    #[error("Microphone access is blocked. In Windows, open Settings > Privacy & security > Microphone and allow desktop apps.")]
    MicrophonePermission,
    #[error("Another app is using the microphone. Close it, then try again.")]
    MicrophoneBusy,
    #[error("The microphone stopped working: {0}")]
    Microphone(String),
    #[error("No speech was heard. Check that the right microphone is selected and speak a little closer.")]
    NoSpeech,
    #[error("The speech model could not make sense of this recording. Choose the language in Settings, or use a larger model.")]
    Unintelligible,
    #[error("{0}")]
    InvalidAudio(String),
    #[error("This file is {actual_mb} MB. The limit is {limit_mb} MB.")]
    AudioTooLarge { actual_mb: u64, limit_mb: u64 },

    #[error("{0} is not set up yet. Add it in Settings > Providers.")]
    ProviderNotConfigured(String),
    #[error("{0} rejected the API key. Check it in Settings > Providers.")]
    InvalidApiKey(String),
    #[error("{0} is limiting requests or the account is out of credit. Wait a moment, then try again.")]
    RateLimited(String),
    #[error("{0} did not answer in time.")]
    Timeout(String),
    #[error("{0} could not be reached. Check your connection.")]
    Network(String),
    #[error("{provider} returned an error ({status}): {detail}")]
    Provider { provider: String, status: u16, detail: String },
    #[error("{0}")]
    QuotaExceeded(String),
    #[error("The speech model “{0}” is not downloaded yet. Download it in Settings > Providers.")]
    ModelMissing(String),
    #[error("The speech model could not be used: {0}")]
    Model(String),
    #[error("This mode needs an AI provider. Connect one in Settings > Providers.")]
    AiRequired,

    #[error("That can’t be done right now: {0}")]
    InvalidState(String),
    #[error("{0}")]
    InvalidInput(String),
    #[error("That item no longer exists.")]
    NotFound,
    #[error("Your data could not be saved or read: {0}")]
    Storage(String),
    #[error("The system credential store is unavailable: {0}")]
    SecretStore(String),
    #[error("The file could not be written: {0}")]
    File(String),
    #[error("Cancelled.")]
    Cancelled,
}

impl VfError {
    pub fn code(&self) -> &'static str {
        use VfError::*;
        match self {
            NoMicrophone => "no_microphone",
            MicrophoneMissing(_) => "microphone_missing",
            MicrophonePermission => "microphone_permission",
            MicrophoneBusy => "microphone_busy",
            Microphone(_) => "microphone_error",
            NoSpeech => "no_speech",
            Unintelligible => "unintelligible",
            InvalidAudio(_) => "invalid_audio",
            AudioTooLarge { .. } => "audio_too_large",
            ProviderNotConfigured(_) => "provider_not_configured",
            InvalidApiKey(_) => "invalid_api_key",
            RateLimited(_) => "rate_limited",
            Timeout(_) => "timeout",
            Network(_) => "network",
            Provider { .. } => "provider_error",
            QuotaExceeded(_) => "quota_exceeded",
            ModelMissing(_) => "model_missing",
            Model(_) => "model_error",
            AiRequired => "ai_required",
            InvalidState(_) => "invalid_state",
            InvalidInput(_) => "invalid_input",
            NotFound => "not_found",
            Storage(_) => "storage",
            SecretStore(_) => "secret_store",
            File(_) => "file",
            Cancelled => "cancelled",
        }
    }

    /// Whether repeating the same request may succeed without the user changing anything.
    pub fn is_transient(&self) -> bool {
        match self {
            VfError::Timeout(_) | VfError::Network(_) | VfError::RateLimited(_) => true,
            VfError::Provider { status, .. } => *status >= 500,
            _ => false,
        }
    }
}

impl Serialize for VfError {
    fn serialize<S: Serializer>(&self, s: S) -> std::result::Result<S::Ok, S::Error> {
        let mut o = s.serialize_struct("VfError", 3)?;
        o.serialize_field("code", self.code())?;
        o.serialize_field("message", &self.to_string())?;
        o.serialize_field("transient", &self.is_transient())?;
        o.end()
    }
}

impl From<rusqlite::Error> for VfError {
    fn from(e: rusqlite::Error) -> Self {
        match e {
            rusqlite::Error::QueryReturnedNoRows => VfError::NotFound,
            e => VfError::Storage(e.to_string()),
        }
    }
}
