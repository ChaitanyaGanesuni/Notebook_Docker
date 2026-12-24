//! One HTTP client and one way of turning HTTP failures into errors the user can act on.

use crate::{Result, VfError};
use reqwest::{RequestBuilder, Response, StatusCode};
use serde_json::Value;
use std::future::Future;
use std::time::Duration;

pub fn client() -> reqwest::Client {
    use std::sync::OnceLock;
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::Client::builder()
                .connect_timeout(Duration::from_secs(10))
                .user_agent("VoiceFlow-AI")
                .build()
                .expect("TLS backend is compiled in")
        })
        .clone()
}

pub fn is_this_computer(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|u| matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]" | "::1")))
}

/// Accepts HTTPS anywhere, and plain HTTP only on this machine, so keys and speech are never sent in the clear.
pub fn validate_base_url(url: &str) -> Result<String> {
    let trimmed = url.trim().trim_end_matches('/');
    let parsed = reqwest::Url::parse(trimmed).map_err(|_| VfError::InvalidInput(format!("“{trimmed}” is not a valid address.")))?;
    let local = is_this_computer(trimmed);
    match parsed.scheme() {
        "https" => Ok(trimmed.to_string()),
        "http" if local => Ok(trimmed.to_string()),
        _ => Err(VfError::InvalidInput("Use an https:// address. Plain http:// is allowed only for localhost.".into())),
    }
}

pub fn map_send_error(provider: &str, e: reqwest::Error) -> VfError {
    if e.is_timeout() {
        VfError::Timeout(provider.into())
    } else {
        tracing::warn!("{provider}: {}", e.without_url());
        VfError::Network(provider.into())
    }
}

/// Sends a request and turns a non-2xx answer into a typed error.
pub async fn send(provider: &str, req: RequestBuilder) -> Result<Response> {
    let res = req.send().await.map_err(|e| map_send_error(provider, e))?;
    let status = res.status();
    if status.is_success() {
        return Ok(res);
    }
    let body = res.text().await.unwrap_or_default();
    let detail = error_detail(&body);
    Err(match status {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => VfError::InvalidApiKey(provider.into()),
        StatusCode::PAYMENT_REQUIRED => VfError::QuotaExceeded(detail),
        StatusCode::TOO_MANY_REQUESTS => VfError::RateLimited(provider.into()),
        StatusCode::PAYLOAD_TOO_LARGE => VfError::InvalidAudio(format!("{provider} says this audio is too large.")),
        s => VfError::Provider { provider: provider.into(), status: s.as_u16(), detail },
    })
}

pub async fn send_json(provider: &str, req: RequestBuilder) -> Result<Value> {
    send(provider, req).await?.json().await.map_err(|e| {
        if e.is_timeout() {
            VfError::Timeout(provider.into())
        } else {
            VfError::Provider { provider: provider.into(), status: 200, detail: "the answer was not valid JSON".into() }
        }
    })
}

fn error_detail(body: &str) -> String {
    let v: Option<Value> = serde_json::from_str(body).ok();
    let msg = v.as_ref().and_then(|v| {
        ["/error/message", "/error", "/message", "/detail"].iter().find_map(|p| v.pointer(p).and_then(Value::as_str))
    });
    let msg = msg.unwrap_or("no details were given");
    msg.chars().take(300).collect()
}

/// Retries transient failures with backoff. Anything the user must fix is returned at once.
pub async fn with_retry<T, F, Fut>(attempts: u32, base_delay: Duration, mut f: F) -> Result<T>
where
    F: FnMut() -> Fut,
    Fut: Future<Output = Result<T>>,
{
    let mut n = 0;
    loop {
        n += 1;
        match f().await {
            Err(e) if e.is_transient() && n < attempts => {
                tracing::warn!("attempt {n} failed ({}), retrying", e.code());
                tokio::time::sleep(base_delay * 3u32.pow(n - 1)).await;
            }
            r => return r,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base_urls() {
        assert_eq!(validate_base_url(" https://api.openai.com/v1/ ").unwrap(), "https://api.openai.com/v1");
        assert!(validate_base_url("http://localhost:11434/v1").is_ok());
        assert!(validate_base_url("http://127.0.0.1:8080").is_ok());
        assert!(validate_base_url("http://api.example.com/v1").is_err());
        assert!(validate_base_url("http://localhost.evil.com/v1").is_err());
        assert!(validate_base_url("file:///etc/passwd").is_err());
        assert!(validate_base_url("nonsense").is_err());
    }
}
