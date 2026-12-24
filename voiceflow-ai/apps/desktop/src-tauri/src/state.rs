use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::{Arc, Mutex, MutexGuard};
use vf_core::audio::{capture::Recorder, AudioClip};
use vf_core::db::Db;
use vf_core::secrets::{SecretStore, SystemStore};
use vf_core::session::SessionMachine;
use vf_core::Result;
use vf_platform::{SystemInserter, WindowRef};

/// How the current take differs from an ordinary dictation.
#[derive(Debug, Clone, Default)]
pub struct TakeOptions {
    /// Started from inside VoiceFlow, so the result belongs to the open page.
    pub in_app: bool,
    pub meeting: bool,
}

pub struct AppState {
    pub dir: PathBuf,
    pub db: Db,
    pub secrets: Arc<dyn SecretStore>,
    pub session: Mutex<SessionMachine>,
    pub recorder: Mutex<Option<Recorder>>,
    pub mic_test: Mutex<Option<Recorder>>,
    pub take: Mutex<TakeOptions>,
    /// The last recording, kept in memory only so that Retry works.
    pub last_clip: Mutex<Option<Arc<AudioClip>>>,
    pub target: Mutex<Option<WindowRef>>,
    pub widget: Mutex<crate::shell::WidgetPlace>,
    pub inserter: Option<SystemInserter>,
    /// The registered dictation shortcut, or why it could not be registered.
    pub shortcut: Mutex<Option<tauri_plugin_global_shortcut::Shortcut>>,
    pub shortcut_error: Mutex<Option<String>>,
    pub download_cancel: Mutex<Option<Arc<AtomicBool>>>,
    pub file_job: AtomicU64,
    #[cfg(feature = "local-whisper")]
    pub models: vf_core::stt::local::ModelCache,
}

pub fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl AppState {
    pub fn open(dir: PathBuf) -> Result<Self> {
        Ok(Self {
            db: Db::open(&dir.join("voiceflow.db"))?,
            secrets: Arc::new(SystemStore),
            session: Default::default(),
            recorder: Default::default(),
            mic_test: Default::default(),
            take: Default::default(),
            last_clip: Default::default(),
            target: Default::default(),
            widget: Default::default(),
            inserter: vf_platform::system(),
            shortcut: Default::default(),
            shortcut_error: Default::default(),
            download_cancel: Default::default(),
            file_job: Default::default(),
            #[cfg(feature = "local-whisper")]
            models: Default::default(),
            dir,
        })
    }

    pub fn models_dir(&self) -> PathBuf {
        self.dir.join("models")
    }

    pub fn recordings_dir(&self) -> PathBuf {
        self.dir.join("recordings")
    }

    /// Deletes an audio file, and only from our own folder, whatever the database says.
    pub fn delete_audio(&self, path: &str) {
        let p = Path::new(path);
        if p.parent() == Some(self.recordings_dir().as_path()) {
            if let Err(e) = std::fs::remove_file(p) {
                tracing::warn!("could not delete a recording: {e}");
            }
        }
    }

    pub fn purge_expired(&self) {
        let days = self.db.settings().map(|s| s.keep_history_days).unwrap_or(0);
        match self.db.purge_expired(days) {
            Ok(files) => files.iter().for_each(|f| self.delete_audio(f)),
            Err(e) => tracing::warn!("retention: {e}"),
        }
    }
}
