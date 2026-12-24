//! API keys and session tokens live in the operating system's credential store: Windows
//! Credential Manager, macOS Keychain or the Secret Service on Linux. They are never written to
//! SQLite or sent to the UI.

use crate::{Result, VfError};
use std::collections::HashMap;
use std::sync::Mutex;

pub trait SecretStore: Send + Sync {
    fn get(&self, name: &str) -> Result<Option<String>>;
    fn set(&self, name: &str, value: &str) -> Result<()>;
    fn delete(&self, name: &str) -> Result<()>;
}

const SERVICE: &str = "VoiceFlow AI";

pub struct SystemStore;

fn fail(e: keyring::Error) -> VfError {
    VfError::SecretStore(match e {
        keyring::Error::NoDefaultStore => "no keyring service is running.".into(),
        e => e.to_string(),
    })
}

impl SecretStore for SystemStore {
    fn get(&self, name: &str) -> Result<Option<String>> {
        // An environment variable wins, for development and managed deployments.
        let var = format!("VOICEFLOW_{}", name.to_uppercase().replace(['-', '.'], "_"));
        if let Ok(v) = std::env::var(var) {
            if !v.is_empty() {
                return Ok(Some(v));
            }
        }
        match keyring::Entry::new(SERVICE, name).and_then(|e| e.get_password()) {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(fail(e)),
        }
    }

    fn set(&self, name: &str, value: &str) -> Result<()> {
        keyring::Entry::new(SERVICE, name).and_then(|e| e.set_password(value)).map_err(fail)
    }

    fn delete(&self, name: &str) -> Result<()> {
        match keyring::Entry::new(SERVICE, name).and_then(|e| e.delete_credential()) {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(fail(e)),
        }
    }
}

/// For tests.
#[derive(Default)]
pub struct MemoryStore(Mutex<HashMap<String, String>>);

impl SecretStore for MemoryStore {
    fn get(&self, name: &str) -> Result<Option<String>> {
        Ok(self.0.lock().unwrap().get(name).cloned())
    }
    fn set(&self, name: &str, value: &str) -> Result<()> {
        self.0.lock().unwrap().insert(name.into(), value.into());
        Ok(())
    }
    fn delete(&self, name: &str) -> Result<()> {
        self.0.lock().unwrap().remove(name);
        Ok(())
    }
}
