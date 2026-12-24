//! Client for the optional VoiceFlow Cloud API.

use crate::audio::AudioClip;
use crate::db::Db;
use crate::secrets::SecretStore;
use crate::stt::{Segment, SttOptions, Transcriber, Transcript};
use crate::transform::{TransformOutput, TransformRequest};
use crate::{http, Result, VfError};
use async_trait::async_trait;
use reqwest::multipart::{Form, Part};
use reqwest::{Method, RequestBuilder};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;

const NAME: &str = "VoiceFlow Cloud";
const SESSION: &str = "cloud-session";

#[derive(Serialize, Deserialize)]
struct Session {
    email: String,
    access: String,
    refresh: String,
}

#[derive(Clone)]
pub struct CloudClient {
    base: String,
    secrets: Arc<dyn SecretStore>,
}

impl CloudClient {
    pub fn new(base_url: &str, secrets: Arc<dyn SecretStore>) -> Result<Self> {
        if base_url.trim().is_empty() {
            return Err(VfError::ProviderNotConfigured(NAME.into()));
        }
        Ok(Self { base: format!("{}/api/v1", http::validate_base_url(base_url)?), secrets })
    }

    fn session(&self) -> Result<Option<Session>> {
        Ok(self.secrets.get(SESSION)?.and_then(|s| serde_json::from_str(&s).ok()))
    }

    pub fn email(&self) -> Result<Option<String>> {
        Ok(self.session()?.map(|s| s.email))
    }

    fn store(&self, v: &Value, email: &str) -> Result<()> {
        let token = |k: &str| v[k].as_str().map(str::to_string);
        let (Some(access), Some(refresh)) = (token("access_token"), token("refresh_token")) else {
            return Err(VfError::Provider { provider: NAME.into(), status: 200, detail: "the sign-in answer was incomplete".into() });
        };
        let s = Session { email: email.into(), access, refresh };
        self.secrets.set(SESSION, &serde_json::to_string(&s).expect("session serialises"))
    }

    /// Signs in, or creates the account first when `register` is set.
    pub async fn sign_in(&self, email: &str, password: &str, register: bool) -> Result<()> {
        let path = if register { "register" } else { "login" };
        let req = self.request(Method::POST, &format!("/auth/{path}")).json(&json!({ "email": email, "password": password }));
        let v = http::send_json(NAME, req).await.map_err(|e| match e {
            VfError::InvalidApiKey(_) => VfError::InvalidInput("The email or password is wrong.".into()),
            VfError::Provider { status: 400..=499, detail, .. } => VfError::InvalidInput(detail),
            e => e,
        })?;
        self.store(&v, email)
    }

    pub async fn sign_out(&self) -> Result<()> {
        if let Some(s) = self.session()? {
            // Local sign-out must work offline too.
            let _ = http::send(NAME, self.request(Method::POST, "/auth/logout").json(&json!({ "refresh_token": s.refresh }))).await;
        }
        self.secrets.delete(SESSION)
    }

    fn request(&self, method: Method, path: &str) -> RequestBuilder {
        http::client().request(method, format!("{}{path}", self.base)).timeout(Duration::from_secs(30))
    }

    /// Sends an authenticated request, refreshing the access token once if it has expired.
    async fn call(&self, build: impl Fn() -> Result<RequestBuilder>) -> Result<Value> {
        let signed_out = || VfError::InvalidInput("Sign in to VoiceFlow Cloud first.".into());
        let s = self.session()?.ok_or_else(signed_out)?;
        match http::send_json(NAME, build()?.bearer_auth(&s.access)).await {
            Err(VfError::InvalidApiKey(_)) => {}
            r => return r,
        }
        let refresh = self.request(Method::POST, "/auth/refresh").json(&json!({ "refresh_token": s.refresh }));
        match http::send_json(NAME, refresh).await {
            Ok(v) => self.store(&v, &s.email)?,
            Err(VfError::InvalidApiKey(_)) => {
                self.secrets.delete(SESSION)?;
                return Err(VfError::InvalidInput("Your session has ended. Sign in again.".into()));
            }
            Err(e) => return Err(e),
        }
        let s = self.session()?.ok_or_else(signed_out)?;
        http::send_json(NAME, build()?.bearer_auth(&s.access)).await
    }

    pub async fn usage(&self) -> Result<Value> {
        self.call(|| Ok(self.request(Method::GET, "/usage"))).await
    }

    pub async fn transform(&self, r: &TransformRequest) -> Result<TransformOutput> {
        let v = self.call(|| Ok(self.request(Method::POST, "/transformations").timeout(Duration::from_secs(180)).json(r))).await?;
        serde_json::from_value(v).map_err(|e| VfError::Provider { provider: NAME.into(), status: 200, detail: e.to_string() })
    }

    /// Sends local changes, then applies remote ones. Returns the new cursor and the number of rows received.
    pub async fn sync(&self, db: &Db, cursor: Option<&str>, transcripts: bool) -> Result<(String, u32)> {
        loop {
            let changes = db.changes(transcripts)?;
            let count: usize = changes.as_object().into_iter().flatten().filter_map(|(_, v)| v.as_array()).map(Vec::len).sum();
            if count == 0 {
                break;
            }
            self.call(|| Ok(self.request(Method::POST, "/sync/push").json(&changes))).await?;
            db.mark_synced(&changes)?;
        }
        let mut cursor = cursor.unwrap_or("0").to_string();
        let mut received = 0;
        loop {
            let v = self
                .call(|| Ok(self.request(Method::GET, "/sync/pull").query(&[("since", cursor.as_str()), ("transcripts", if transcripts { "true" } else { "false" })])))
                .await?;
            received += db.apply_remote(&v["changes"])?;
            cursor = v["cursor"].as_str().unwrap_or(&cursor).to_string();
            if v["has_more"] != true {
                return Ok((cursor, received));
            }
        }
    }
}

#[async_trait]
impl Transcriber for CloudClient {
    fn name(&self) -> &str {
        NAME
    }

    fn max_chunk_seconds(&self) -> usize {
        600
    }

    async fn transcribe_chunk(&self, clip: &AudioClip, opts: &SttOptions) -> Result<Transcript> {
        let wav = clip.to_wav()?;
        let v = self
            .call(|| {
                let file = Part::bytes(wav.clone()).file_name("audio.wav").mime_str("audio/wav").expect("valid mime type");
                // The desktop saves the transcript itself; the server must not keep a second copy.
                let mut form = Form::new().part("file", file).text("save", "false");
                if let Some(l) = &opts.language {
                    form = form.text("language", l.clone());
                }
                if let Some(h) = opts.vocabulary_hint() {
                    form = form.text("vocabulary", h);
                }
                Ok(self.request(Method::POST, "/transcriptions/upload").timeout(Duration::from_secs(300)).multipart(form))
            })
            .await?;
        Ok(Transcript {
            text: v["raw_text"].as_str().unwrap_or_default().into(),
            language: v["language"].as_str().map(str::to_string),
            segments: serde_json::from_value::<Vec<Segment>>(v["segments"].clone()).unwrap_or_default(),
            provider: NAME.into(),
            model: v["model"].as_str().unwrap_or_default().into(),
        })
    }
}
