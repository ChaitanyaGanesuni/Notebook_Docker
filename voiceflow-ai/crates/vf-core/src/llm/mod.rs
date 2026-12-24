//! Chat-completion client for any service that implements OpenAI's `POST /chat/completions`.

use crate::{http, Result, VfError};
use async_trait::async_trait;
use serde_json::{json, Value};
use std::time::Duration;

#[async_trait]
pub trait ChatModel: Send + Sync {
    fn name(&self) -> &str;
    fn model(&self) -> &str;
    async fn complete(&self, system: &str, user: &str) -> Result<String>;
}

pub struct OpenAiChat {
    pub label: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub model: String,
    pub timeout: Duration,
}

impl OpenAiChat {
    pub fn new(label: &str, base_url: &str, api_key: Option<String>, model: &str) -> Result<Self> {
        Ok(Self {
            label: label.into(),
            base_url: http::validate_base_url(base_url)?,
            api_key,
            model: model.into(),
            timeout: Duration::from_secs(120),
        })
    }

    async fn request(&self, body: &Value) -> Result<Value> {
        let mut req = http::client().post(format!("{}/chat/completions", self.base_url)).timeout(self.timeout).json(body);
        if let Some(k) = &self.api_key {
            req = req.bearer_auth(k);
        }
        http::send_json(&self.label, req).await
    }
}

#[async_trait]
impl ChatModel for OpenAiChat {
    fn name(&self) -> &str {
        &self.label
    }

    fn model(&self) -> &str {
        &self.model
    }

    async fn complete(&self, system: &str, user: &str) -> Result<String> {
        let mut body = json!({
            "model": self.model,
            "temperature": 0.2,
            "messages": [{ "role": "system", "content": system }, { "role": "user", "content": user }],
        });
        let v = match self.request(&body).await {
            // Reasoning models accept only the default temperature.
            Err(VfError::Provider { status: 400, detail, .. }) if detail.contains("temperature") => {
                body.as_object_mut().expect("object").remove("temperature");
                self.request(&body).await?
            }
            r => r?,
        };
        let choice = &v["choices"][0];
        let text = strip_reasoning(choice["message"]["content"].as_str().unwrap_or_default());
        let fail = |detail: &str| VfError::Provider { provider: self.label.clone(), status: 200, detail: detail.into() };
        if choice["finish_reason"] == "length" {
            return Err(fail("the answer was cut off. Try a shorter dictation or a model with a larger limit"));
        }
        if text.is_empty() {
            return Err(fail("the answer was empty"));
        }
        Ok(text)
    }
}

/// Some local models print their reasoning before the answer.
fn strip_reasoning(s: &str) -> String {
    match (s.trim_start().starts_with("<think>"), s.split_once("</think>")) {
        (true, Some((_, rest))) => rest.trim().into(),
        _ => s.trim().into(),
    }
}

/// Checks an address and key by listing models, which every compatible service supports and none charge for.
pub async fn list_models(label: &str, base_url: &str, api_key: Option<&str>) -> Result<Vec<String>> {
    let mut req = http::client().get(format!("{}/models", http::validate_base_url(base_url)?)).timeout(Duration::from_secs(15));
    if let Some(k) = api_key {
        req = req.bearer_auth(k);
    }
    let v = http::send_json(label, req).await?;
    let mut ids: Vec<String> =
        v["data"].as_array().into_iter().flatten().filter_map(|m| m["id"].as_str().map(str::to_string)).collect();
    ids.sort();
    Ok(ids)
}
