//! Local storage. All SQL is in this module.

mod settings;
pub use settings::*;

use crate::dictionary::Term;
use crate::stt::Segment;
use crate::{Result, VfError};
use chrono::{DateTime, Duration, SecondsFormat, Utc};
use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::Path;
use std::sync::{Mutex, MutexGuard};

const MIGRATIONS: &[&str] = &[include_str!("../../../../database/local/0001_init.sql")];

pub fn now() -> String {
    stamp(Utc::now())
}

fn stamp(t: DateTime<Utc>) -> String {
    t.to_rfc3339_opts(SecondsFormat::Micros, true)
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

pub fn word_count(s: &str) -> u32 {
    s.split_whitespace().filter(|w| w.chars().any(char::is_alphanumeric)).count() as u32
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Transcription {
    pub id: String,
    pub raw_text: String,
    pub final_text: String,
    pub mode: String,
    pub language: Option<String>,
    pub segments: Vec<Segment>,
    pub provider: String,
    pub model: String,
    pub word_count: u32,
    pub duration_ms: u64,
    pub target_app: Option<String>,
    pub has_audio: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Default)]
pub struct NewTranscription {
    pub raw_text: String,
    pub final_text: String,
    pub mode: String,
    pub language: Option<String>,
    pub segments: Vec<Segment>,
    pub provider: String,
    pub model: String,
    pub duration_ms: u64,
    pub target_app: Option<String>,
    pub recording_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Document {
    pub id: String,
    pub title: String,
    pub content: String,
    pub kind: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Template {
    pub id: String,
    pub name: String,
    pub mode: String,
    pub instructions: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DictionaryEntry {
    pub id: String,
    pub term: String,
    pub aliases: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Count {
    pub key: String,
    pub value: u64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Analytics {
    pub words: u64,
    pub sessions: u64,
    pub audio_ms: u64,
    /// Typing time for the same words, less the time spent speaking. An estimate.
    pub minutes_saved_estimate: u64,
    pub typing_wpm: u32,
    pub languages: Vec<Count>,
    pub modes: Vec<Count>,
    /// Words per local day, oldest first, with empty days included.
    pub daily: Vec<Count>,
    /// Words per month, oldest first.
    pub monthly: Vec<Count>,
}

/// Tables that sync between devices, with the columns that travel.
const SYNCED: &[(&str, &[&str])] = &[
    ("documents", &["title", "content", "kind"]),
    ("templates", &["name", "mode", "instructions"]),
    ("personal_dictionary", &["term", "aliases"]),
    ("transcriptions", &["raw_text", "final_text", "mode", "language", "segments", "provider", "model", "word_count", "duration_ms", "target_app"]),
];

/// What clears the content of a deleted row in each synced table.
fn blank(table: &str) -> &'static str {
    match table {
        "documents" => "title = '', content = ''",
        "templates" => "instructions = ''",
        "personal_dictionary" => "aliases = '[]'",
        _ => "raw_text = '', final_text = '', segments = '[]', target_app = NULL, recording_id = NULL",
    }
}

/// Deletes the rows that match, whose copies may also be on the server. Those stay as empty,
/// deleted rows, because the next sync needs them to delete the server's copy too.
fn forget(c: &Connection, table: &str, condition: &str, at: &str) -> rusqlite::Result<()> {
    c.execute(&format!("DELETE FROM {table} WHERE ({condition}) AND synced_at IS NULL"), [])?;
    c.execute(&format!("UPDATE {table} SET {}, deleted_at = ?1, updated_at = ?1 WHERE ({condition}) AND deleted_at IS NULL", blank(table)), [at])?;
    Ok(())
}

pub struct Db {
    conn: Mutex<Connection>,
    user: String,
}

const TRANSCRIPTION_COLS: &str = "t.id, raw_text, final_text, mode, language, segments, provider, model, word_count, t.duration_ms, target_app, r.file_path IS NOT NULL, t.created_at, t.updated_at";
const TRANSCRIPTION_FROM: &str = "transcriptions t LEFT JOIN recordings r ON r.id = t.recording_id";

fn transcription(r: &Row) -> rusqlite::Result<Transcription> {
    Ok(Transcription {
        id: r.get(0)?,
        raw_text: r.get(1)?,
        final_text: r.get(2)?,
        mode: r.get(3)?,
        language: r.get(4)?,
        segments: serde_json::from_str(&r.get::<_, String>(5)?).unwrap_or_default(),
        provider: r.get(6)?,
        model: r.get(7)?,
        word_count: r.get(8)?,
        duration_ms: r.get::<_, i64>(9)? as u64,
        target_app: r.get(10)?,
        has_audio: r.get(11)?,
        created_at: r.get(12)?,
        updated_at: r.get(13)?,
    })
}

fn document(r: &Row) -> rusqlite::Result<Document> {
    Ok(Document { id: r.get(0)?, title: r.get(1)?, content: r.get(2)?, kind: r.get(3)?, created_at: r.get(4)?, updated_at: r.get(5)? })
}

/// Escapes LIKE wildcards so a search for "100%" finds exactly that.
fn like(q: &str) -> String {
    format!("%{}%", q.trim().replace('\\', "\\\\").replace('%', "\\%").replace('_', "\\_"))
}

impl Db {
    pub fn open(path: &Path) -> Result<Self> {
        if let Some(d) = path.parent() {
            std::fs::create_dir_all(d).map_err(|e| VfError::Storage(e.to_string()))?;
        }
        Self::init(Connection::open(path)?)
    }

    pub fn in_memory() -> Result<Self> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> Result<Self> {
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;")?;
        let version: usize = conn.pragma_query_value(None, "user_version", |r| r.get::<_, i64>(0))? as usize;
        if version > MIGRATIONS.len() {
            return Err(VfError::Storage("this data was created by a newer version of VoiceFlow AI. Update the app.".into()));
        }
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(version) {
            let tx = conn.transaction()?;
            tx.execute_batch(sql)?;
            tx.pragma_update(None, "user_version", (i + 1) as i64)?;
            tx.commit()?;
        }
        let user: Option<String> = conn.query_row("SELECT id FROM users ORDER BY created_at LIMIT 1", [], |r| r.get(0)).optional()?;
        let user = match user {
            Some(u) => u,
            None => {
                let (id, t) = (new_id(), now());
                conn.execute("INSERT INTO users (id, created_at, updated_at) VALUES (?1, ?2, ?2)", params![id, t])?;
                id
            }
        };
        Ok(Self { conn: Mutex::new(conn), user })
    }

    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.conn.lock().unwrap_or_else(|e| e.into_inner())
    }

    // ── Settings ────────────────────────────────────────────────────────────

    pub fn settings(&self) -> Result<Settings> {
        let data: Option<String> =
            self.conn().query_row("SELECT data FROM user_settings WHERE user_id = ?1", [&self.user], |r| r.get(0)).optional()?;
        Ok(data.and_then(|d| serde_json::from_str(&d).ok()).unwrap_or_default())
    }

    pub fn save_settings(&self, s: &Settings) -> Result<()> {
        s.validate()?;
        self.conn().execute(
            "INSERT INTO user_settings (id, user_id, data, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
             ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
            params![new_id(), self.user, serde_json::to_string(s).expect("settings serialise"), now()],
        )?;
        Ok(())
    }

    pub fn provider(&self, kind: ProviderKind) -> Result<Option<ProviderConfig>> {
        Ok(self
            .conn()
            .query_row(
                "SELECT preset, base_url, model FROM provider_settings WHERE user_id = ?1 AND kind = ?2",
                params![self.user, kind.id()],
                |r| Ok(ProviderConfig { preset: r.get(0)?, base_url: r.get(1)?, model: r.get(2)? }),
            )
            .optional()?)
    }

    pub fn save_provider(&self, kind: ProviderKind, p: &ProviderConfig) -> Result<()> {
        self.conn().execute(
            "INSERT INTO provider_settings (id, user_id, kind, preset, base_url, model, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
             ON CONFLICT (user_id, kind) DO UPDATE SET preset = excluded.preset, base_url = excluded.base_url, model = excluded.model, updated_at = excluded.updated_at",
            params![new_id(), self.user, kind.id(), p.preset, p.base_url, p.model, now()],
        )?;
        Ok(())
    }

    pub fn delete_provider(&self, kind: ProviderKind) -> Result<()> {
        self.conn().execute("DELETE FROM provider_settings WHERE user_id = ?1 AND kind = ?2", params![self.user, kind.id()])?;
        Ok(())
    }

    // ── Recordings and transcriptions ───────────────────────────────────────

    pub fn add_recording(&self, source: &str, file: Option<&Path>, duration_ms: u64, keep_days: u32) -> Result<String> {
        let id = new_id();
        let expires = file.map(|_| stamp(Utc::now() + Duration::days(keep_days as i64)));
        self.conn().execute(
            "INSERT INTO recordings (id, user_id, source, file_path, duration_ms, expires_at, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
            params![id, self.user, source, file.map(|f| f.to_string_lossy().into_owned()), duration_ms as i64, expires, now()],
        )?;
        Ok(id)
    }

    pub fn recording_path(&self, transcription_id: &str) -> Result<Option<String>> {
        Ok(self.conn().query_row(
            &format!("SELECT r.file_path FROM {TRANSCRIPTION_FROM} WHERE t.id = ?1 AND t.user_id = ?2"),
            params![transcription_id, self.user],
            |r| r.get(0),
        )?)
    }

    pub fn add_transcription(&self, n: &NewTranscription) -> Result<Transcription> {
        let id = new_id();
        self.conn().execute(
            "INSERT INTO transcriptions (id, user_id, recording_id, raw_text, final_text, mode, language, segments, provider, model, word_count, duration_ms, target_app, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)",
            params![
                id, self.user, n.recording_id, n.raw_text, n.final_text, n.mode, n.language,
                serde_json::to_string(&n.segments).expect("segments serialise"), n.provider, n.model,
                word_count(&n.final_text), n.duration_ms as i64, n.target_app, now()
            ],
        )?;
        self.transcription(&id)
    }

    pub fn transcription(&self, id: &str) -> Result<Transcription> {
        Ok(self.conn().query_row(
            &format!("SELECT {TRANSCRIPTION_COLS} FROM {TRANSCRIPTION_FROM} WHERE t.id = ?1 AND t.user_id = ?2 AND t.deleted_at IS NULL"),
            params![id, self.user],
            transcription,
        )?)
    }

    pub fn transcriptions(&self, query: &str, limit: u32, offset: u32) -> Result<Vec<Transcription>> {
        let c = self.conn();
        let mut st = c.prepare(&format!(
            "SELECT {TRANSCRIPTION_COLS} FROM {TRANSCRIPTION_FROM}
             WHERE t.user_id = ?1 AND t.deleted_at IS NULL AND (final_text LIKE ?2 ESCAPE '\\' OR raw_text LIKE ?2 ESCAPE '\\')
             ORDER BY t.created_at DESC LIMIT ?3 OFFSET ?4"
        ))?;
        let rows = st.query_map(params![self.user, like(query), limit, offset], transcription)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn update_transcription(&self, id: &str, final_text: &str, mode: &str) -> Result<Transcription> {
        let n = self.conn().execute(
            "UPDATE transcriptions SET final_text = ?3, mode = ?4, word_count = ?5, updated_at = ?6 WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL",
            params![id, self.user, final_text, mode, word_count(final_text), now()],
        )?;
        if n == 0 {
            return Err(VfError::NotFound);
        }
        self.transcription(id)
    }

    /// Deletes a transcript and returns the audio file to remove, if one was kept.
    pub fn delete_transcription(&self, id: &str) -> Result<Option<String>> {
        let path = self.recording_path(id)?;
        let c = self.conn();
        c.execute("DELETE FROM recordings WHERE id = (SELECT recording_id FROM transcriptions WHERE id = ?1 AND user_id = ?2)", params![id, self.user])?;
        c.execute(
            "UPDATE transcriptions SET raw_text = '', final_text = '', segments = '[]', target_app = NULL, deleted_at = ?3, updated_at = ?3 WHERE id = ?1 AND user_id = ?2",
            params![id, self.user, now()],
        )?;
        Ok(path)
    }

    pub fn add_job(&self, transcription_id: Option<&str>, mode: &str, elapsed_ms: u64, outcome: std::result::Result<(&str, &str), &str>) -> Result<()> {
        let (status, error, provider, model) = match outcome {
            Ok((p, m)) => ("succeeded", None, Some(p), Some(m)),
            Err(code) => ("failed", Some(code), None, None),
        };
        self.conn().execute(
            "INSERT INTO transformation_jobs (id, user_id, transcription_id, mode, status, error_code, provider, model, elapsed_ms, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)",
            params![new_id(), self.user, transcription_id, mode, status, error, provider, model, elapsed_ms as i64, now()],
        )?;
        Ok(())
    }

    // ── Documents ───────────────────────────────────────────────────────────

    pub fn save_document(&self, id: Option<&str>, title: &str, content: &str, kind: &str) -> Result<Document> {
        let title = title.trim();
        let title = if title.is_empty() { "Untitled" } else { title };
        let c = self.conn();
        let id = match id {
            Some(id) => {
                let n = c.execute(
                    "UPDATE documents SET title = ?3, content = ?4, updated_at = ?5 WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL",
                    params![id, self.user, title, content, now()],
                )?;
                if n == 0 {
                    return Err(VfError::NotFound);
                }
                id.to_string()
            }
            None => {
                let id = new_id();
                c.execute(
                    "INSERT INTO documents (id, user_id, title, content, kind, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
                    params![id, self.user, title, content, kind, now()],
                )?;
                id
            }
        };
        drop(c);
        self.document(&id)
    }

    pub fn document(&self, id: &str) -> Result<Document> {
        Ok(self.conn().query_row(
            "SELECT id, title, content, kind, created_at, updated_at FROM documents WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL",
            params![id, self.user],
            document,
        )?)
    }

    pub fn documents(&self, query: &str) -> Result<Vec<Document>> {
        let c = self.conn();
        let mut st = c.prepare(
            "SELECT id, title, content, kind, created_at, updated_at FROM documents
             WHERE user_id = ?1 AND deleted_at IS NULL AND (title LIKE ?2 ESCAPE '\\' OR content LIKE ?2 ESCAPE '\\') ORDER BY updated_at DESC LIMIT 500",
        )?;
        let rows = st.query_map(params![self.user, like(query)], document)?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn delete_document(&self, id: &str) -> Result<()> {
        self.soft_delete("documents", id)
    }

    // ── Templates and dictionary ────────────────────────────────────────────

    pub fn templates(&self) -> Result<Vec<Template>> {
        let c = self.conn();
        let mut st = c.prepare("SELECT id, name, mode, instructions FROM templates WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY name COLLATE NOCASE")?;
        let rows = st.query_map([&self.user], |r| Ok(Template { id: r.get(0)?, name: r.get(1)?, mode: r.get(2)?, instructions: r.get(3)? }))?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn save_template(&self, id: Option<&str>, name: &str, mode: &str, instructions: &str) -> Result<()> {
        if name.trim().is_empty() || instructions.trim().is_empty() {
            return Err(VfError::InvalidInput("A template needs a name and instructions.".into()));
        }
        crate::transform::catalog().mode(mode)?;
        let c = self.conn();
        match id {
            Some(id) => {
                let n = c.execute(
                    "UPDATE templates SET name = ?3, mode = ?4, instructions = ?5, updated_at = ?6 WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL",
                    params![id, self.user, name.trim(), mode, instructions.trim(), now()],
                )?;
                if n == 0 {
                    return Err(VfError::NotFound);
                }
            }
            None => {
                c.execute(
                    "INSERT INTO templates (id, user_id, name, mode, instructions, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
                    params![new_id(), self.user, name.trim(), mode, instructions.trim(), now()],
                )?;
            }
        }
        Ok(())
    }

    pub fn delete_template(&self, id: &str) -> Result<()> {
        self.soft_delete("templates", id)
    }

    pub fn dictionary(&self) -> Result<Vec<DictionaryEntry>> {
        let c = self.conn();
        let mut st = c.prepare("SELECT id, term, aliases FROM personal_dictionary WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY term")?;
        let rows = st.query_map([&self.user], |r| {
            Ok(DictionaryEntry { id: r.get(0)?, term: r.get(1)?, aliases: serde_json::from_str(&r.get::<_, String>(2)?).unwrap_or_default() })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    pub fn terms(&self) -> Result<Vec<Term>> {
        Ok(self.dictionary()?.into_iter().map(|e| Term { term: e.term, aliases: e.aliases }).collect())
    }

    pub fn save_term(&self, id: Option<&str>, term: &str, aliases: &[String]) -> Result<()> {
        let term = term.trim();
        if !term.chars().any(char::is_alphanumeric) || term.len() > 200 {
            return Err(VfError::InvalidInput("Enter the word or phrase as you want it spelled.".into()));
        }
        let aliases: Vec<&str> = aliases.iter().map(|a| a.trim()).filter(|a| !a.is_empty()).collect();
        let aliases = serde_json::to_string(&aliases).expect("aliases serialise");
        let c = self.conn();
        let r = match id {
            Some(id) => c.execute(
                "UPDATE personal_dictionary SET term = ?3, aliases = ?4, updated_at = ?5 WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL",
                params![id, self.user, term, aliases, now()],
            ),
            None => c.execute(
                "INSERT INTO personal_dictionary (id, user_id, term, aliases, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
                params![new_id(), self.user, term, aliases, now()],
            ),
        };
        match r {
            Ok(0) => Err(VfError::NotFound),
            Ok(_) => Ok(()),
            Err(rusqlite::Error::SqliteFailure(e, _)) if e.code == rusqlite::ErrorCode::ConstraintViolation => {
                Err(VfError::InvalidInput(format!("“{term}” is already in your dictionary.")))
            }
            Err(e) => Err(e.into()),
        }
    }

    pub fn delete_term(&self, id: &str) -> Result<()> {
        self.soft_delete("personal_dictionary", id)
    }

    /// Hides a row and clears its content. The empty row stays so the deletion can sync.
    fn soft_delete(&self, table: &str, id: &str) -> Result<()> {
        self.conn().execute(
            &format!("UPDATE {table} SET {}, deleted_at = ?3, updated_at = ?3 WHERE id = ?1 AND user_id = ?2", blank(table)),
            params![id, self.user, now()],
        )?;
        Ok(())
    }

    // ── Usage ───────────────────────────────────────────────────────────────

    pub fn add_usage(&self, kind: &str, words: u32, audio_ms: u64, language: Option<&str>, mode: Option<&str>) -> Result<()> {
        self.conn().execute(
            "INSERT INTO usage_events (id, user_id, kind, words, audio_ms, language, mode, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)",
            params![new_id(), self.user, kind, words, audio_ms as i64, language, mode, now()],
        )?;
        Ok(())
    }

    pub fn analytics(&self, typing_wpm: u32) -> Result<Analytics> {
        let c = self.conn();
        let (words, sessions, audio_ms) = c.query_row(
            "SELECT COALESCE(SUM(words), 0), COUNT(*), COALESCE(SUM(audio_ms), 0) FROM usage_events WHERE user_id = ?1 AND kind = 'dictation'",
            [&self.user],
            |r| Ok((r.get::<_, i64>(0)? as u64, r.get::<_, i64>(1)? as u64, r.get::<_, i64>(2)? as u64)),
        )?;
        let group = |sql: &str| -> Result<Vec<Count>> {
            let mut st = c.prepare(sql)?;
            let rows = st.query_map([&self.user], |r| Ok(Count { key: r.get(0)?, value: r.get::<_, i64>(1)? as u64 }))?;
            Ok(rows.collect::<rusqlite::Result<_>>()?)
        };
        let typing = words as f64 / typing_wpm.max(1) as f64;
        Ok(Analytics {
            words,
            sessions,
            audio_ms,
            minutes_saved_estimate: (typing - audio_ms as f64 / 60_000.0).max(0.0).round() as u64,
            typing_wpm,
            languages: group("SELECT COALESCE(language, 'unknown'), COUNT(*) FROM usage_events WHERE user_id = ?1 AND kind = 'dictation' GROUP BY 1 ORDER BY 2 DESC")?,
            modes: group("SELECT mode, COUNT(*) FROM usage_events WHERE user_id = ?1 AND mode IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8")?,
            daily: group(
                "WITH RECURSIVE d(day, n) AS (SELECT date('now', 'localtime', '-13 days'), 0 UNION ALL SELECT date(day, '+1 day'), n + 1 FROM d WHERE n < 13)
                 SELECT day, (SELECT COALESCE(SUM(words), 0) FROM usage_events WHERE user_id = ?1 AND kind = 'dictation' AND date(created_at, 'localtime') = day) FROM d",
            )?,
            monthly: group(
                "WITH RECURSIVE m(start, n) AS (SELECT date('now', 'localtime', 'start of month', '-5 months'), 0 UNION ALL SELECT date(start, '+1 month'), n + 1 FROM m WHERE n < 5)
                 SELECT strftime('%Y-%m', start), (SELECT COALESCE(SUM(words), 0) FROM usage_events WHERE user_id = ?1 AND kind = 'dictation' AND strftime('%Y-%m', created_at, 'localtime') = strftime('%Y-%m', start)) FROM m",
            )?,
        })
    }

    // ── Privacy ─────────────────────────────────────────────────────────────

    pub fn audit(&self, action: &str, detail: Option<&str>) -> Result<()> {
        self.conn().execute(
            "INSERT INTO audit_events (id, user_id, action, detail, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
            params![new_id(), self.user, action, detail, now()],
        )?;
        Ok(())
    }

    /// Applies retention. Returns audio files to delete from disk.
    pub fn purge_expired(&self, history_days: u32) -> Result<Vec<String>> {
        let c = self.conn();
        let mut st = c.prepare("SELECT file_path FROM recordings WHERE expires_at < ?1 AND file_path IS NOT NULL")?;
        let mut files: Vec<String> = st.query_map([now()], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        drop(st);
        c.execute("DELETE FROM recordings WHERE expires_at < ?1", [now()])?;
        if history_days > 0 {
            let cutoff = stamp(Utc::now() - Duration::days(history_days as i64));
            let mut st = c.prepare(&format!("SELECT r.file_path FROM {TRANSCRIPTION_FROM} WHERE t.created_at < ?1 AND r.file_path IS NOT NULL"))?;
            files.extend(st.query_map([&cutoff], |r| r.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?);
            drop(st);
            c.execute("DELETE FROM recordings WHERE id IN (SELECT recording_id FROM transcriptions WHERE created_at < ?1)", [&cutoff])?;
            // The cutoff is our own timestamp, so it is safe inside the statement.
            forget(&c, "transcriptions", &format!("created_at < '{cutoff}'"), &now())?;
        }
        Ok(files)
    }

    /// Deletes all content and statistics. Settings and provider choices stay.
    pub fn erase_content(&self) -> Result<Vec<String>> {
        let c = self.conn();
        let mut st = c.prepare("SELECT file_path FROM recordings WHERE file_path IS NOT NULL")?;
        let files = st.query_map([], |r| r.get(0))?.collect::<rusqlite::Result<_>>()?;
        drop(st);
        c.execute_batch("BEGIN; DELETE FROM transformation_jobs; DELETE FROM recordings; DELETE FROM usage_events; DELETE FROM audit_events;")?;
        for (table, _) in SYNCED {
            forget(&c, table, "1", &now())?;
        }
        c.execute_batch("COMMIT; VACUUM;")?;
        drop(c);
        self.audit("content_erased", None)?;
        Ok(files)
    }

    // ── Sync ────────────────────────────────────────────────────────────────

    /// Rows changed since they were last synced, grouped by table.
    pub fn changes(&self, include_transcripts: bool) -> Result<Value> {
        let c = self.conn();
        let mut out = serde_json::Map::new();
        for (table, cols) in SYNCED {
            // Deletions of history that was synced earlier are sent even after the user turns that off.
            let scope = if *table == "transcriptions" && !include_transcripts { "AND synced_at IS NOT NULL AND deleted_at IS NOT NULL" } else { "" };
            let mut st = c.prepare(&format!(
                "SELECT id, created_at, updated_at, deleted_at, {} FROM {table} WHERE user_id = ?1 AND (synced_at IS NULL OR synced_at < updated_at) {scope} LIMIT 500",
                cols.join(", ")
            ))?;
            let rows = st.query_map([&self.user], |r| {
                let mut o = json!({ "id": r.get::<_, String>(0)?, "created_at": r.get::<_, String>(1)?, "updated_at": r.get::<_, String>(2)?, "deleted_at": r.get::<_, Option<String>>(3)? });
                for (i, col) in cols.iter().enumerate() {
                    o[*col] = match r.get_ref(i + 4)? {
                        rusqlite::types::ValueRef::Integer(n) => json!(n),
                        rusqlite::types::ValueRef::Text(t) => {
                            let s = String::from_utf8_lossy(t);
                            if matches!(*col, "aliases" | "segments") { serde_json::from_str(&s).unwrap_or(json!([])) } else { json!(s) }
                        }
                        _ => Value::Null,
                    };
                }
                Ok(o)
            })?;
            let rows: Vec<Value> = rows.collect::<rusqlite::Result<_>>()?;
            if !rows.is_empty() || scope.is_empty() {
                out.insert(table.to_string(), Value::Array(rows));
            }
        }
        Ok(Value::Object(out))
    }

    /// Marks exactly the versions that were sent, so an edit made during the upload stays dirty.
    pub fn mark_synced(&self, sent: &Value) -> Result<()> {
        let mut c = self.conn();
        let tx = c.transaction()?;
        for (table, _) in SYNCED {
            for row in sent[*table].as_array().into_iter().flatten() {
                tx.execute(
                    &format!("UPDATE {table} SET synced_at = updated_at WHERE id = ?1 AND updated_at = ?2"),
                    params![row["id"].as_str(), row["updated_at"].as_str()],
                )?;
            }
        }
        Ok(tx.commit()?)
    }

    /// Forgets what a server already has, so that a new account receives everything. Deleted rows stay behind:
    /// the new account never had them.
    pub fn resend_all(&self) -> Result<()> {
        let c = self.conn();
        for (table, _) in SYNCED {
            c.execute(&format!("UPDATE {table} SET synced_at = NULL WHERE user_id = ?1 AND deleted_at IS NULL"), [&self.user])?;
        }
        Ok(())
    }

    /// Applies rows from the server. The newer edit wins. Returns how many rows changed.
    pub fn apply_remote(&self, incoming: &Value) -> Result<u32> {
        let mut c = self.conn();
        let tx = c.transaction()?;
        let mut changed = 0;
        for (table, cols) in SYNCED {
            for row in incoming[*table].as_array().into_iter().flatten() {
                let (Some(id), Some(updated)) = (row["id"].as_str(), row["updated_at"].as_str()) else { continue };
                let local: Option<String> = tx.query_row(&format!("SELECT updated_at FROM {table} WHERE id = ?1"), [id], |r| r.get(0)).optional()?;
                if local.is_some_and(|l| l.as_str() >= updated) {
                    continue;
                }
                if *table == "personal_dictionary" && row["deleted_at"].is_null() {
                    // The same term added on two devices has two ids. Keep the incoming one.
                    tx.execute("DELETE FROM personal_dictionary WHERE user_id = ?1 AND term = ?2 AND id <> ?3", params![self.user, row["term"].as_str(), id])?;
                }
                let names = cols.join(", ");
                let marks = (0..cols.len()).map(|i| format!("?{}", i + 6)).collect::<Vec<_>>().join(", ");
                let sets = cols.iter().map(|c| format!("{c} = excluded.{c}")).collect::<Vec<_>>().join(", ");
                let mut p: Vec<rusqlite::types::Value> = vec![
                    id.to_string().into(),
                    self.user.clone().into(),
                    row["created_at"].as_str().unwrap_or(updated).to_string().into(),
                    updated.to_string().into(),
                    row["deleted_at"].as_str().map(str::to_string).into(),
                ];
                p.extend(cols.iter().map(|c| match &row[*c] {
                    Value::Number(n) => n.as_i64().unwrap_or(0).into(),
                    Value::String(s) => s.clone().into(),
                    Value::Null => rusqlite::types::Value::Null,
                    other => other.to_string().into(),
                }));
                tx.execute(
                    &format!(
                        "INSERT INTO {table} (id, user_id, created_at, updated_at, deleted_at, synced_at, {names}) VALUES (?1, ?2, ?3, ?4, ?5, ?4, {marks})
                         ON CONFLICT (id) DO UPDATE SET updated_at = excluded.updated_at, deleted_at = excluded.deleted_at, synced_at = excluded.synced_at, {sets}"
                    ),
                    rusqlite::params_from_iter(p),
                )?;
                changed += 1;
            }
        }
        tx.commit()?;
        Ok(changed)
    }

    pub fn save_subscription(&self, usage: &Value) -> Result<()> {
        let field = |k: &str| usage[k].as_str().unwrap_or("unknown").to_string();
        self.conn().execute(
            "INSERT INTO subscriptions (id, user_id, plan, status, data, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
             ON CONFLICT (user_id) DO UPDATE SET plan = excluded.plan, status = excluded.status, data = excluded.data, updated_at = excluded.updated_at",
            params![new_id(), self.user, field("plan"), field("status"), usage.to_string(), now()],
        )?;
        Ok(())
    }

    pub fn clear_subscription(&self) -> Result<()> {
        self.conn().execute("DELETE FROM subscriptions WHERE user_id = ?1", [&self.user])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests;
