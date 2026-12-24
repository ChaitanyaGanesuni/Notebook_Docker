//! Catalogue and downloader for on-device speech models.

use crate::{http, Result, VfError};
use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::io::AsyncWriteExt;

const BASE_URL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";

#[derive(Debug, Clone, Copy, Serialize)]
pub struct ModelInfo {
    pub id: &'static str,
    pub label: &'static str,
    pub note: &'static str,
    pub bytes: u64,
    #[serde(skip)]
    pub sha256: &'static str,
}

pub const MODELS: &[ModelInfo] = &[
    ModelInfo {
        id: "base-q5_1", label: "Base, compact", note: "Fastest. Good for clear English.",
        bytes: 59_707_625, sha256: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
    },
    ModelInfo {
        id: "base", label: "Base", note: "Fast. Better English than Compact.",
        bytes: 147_951_465, sha256: "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe",
    },
    ModelInfo {
        id: "small-q5_1", label: "Small", note: "Accurate English. Hindi is understandable, with mistakes.",
        bytes: 190_085_487, sha256: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
    },
    ModelInfo {
        id: "medium-q5_0", label: "Medium", note: "Better Hindi than Small, but slower than Large turbo on most computers.",
        bytes: 539_212_467, sha256: "19fea4b380c3a618ec4723c3eef2eb785ffba0d0538cf43f8f235e7b3b34220f",
    },
    ModelInfo {
        id: "large-v3-turbo-q5_0", label: "Large turbo", note: "The best choice for Hindi and Telugu. Needs a fast processor, and Telugu chosen as the spoken language.",
        bytes: 574_041_195, sha256: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
    },
];

pub fn find(id: &str) -> Result<&'static ModelInfo> {
    MODELS.iter().find(|m| m.id == id).ok_or_else(|| VfError::InvalidInput(format!("Unknown speech model “{id}”.")))
}

pub fn path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("ggml-{id}.bin"))
}

/// A complete download has exactly the published size. The hash is checked once, when downloading.
pub fn is_installed(dir: &Path, m: &ModelInfo) -> bool {
    std::fs::metadata(path(dir, m.id)).is_ok_and(|f| f.len() == m.bytes)
}

pub async fn download(dir: &Path, id: &str, cancel: &AtomicBool, progress: impl Fn(u64, u64)) -> Result<()> {
    let m = find(id)?;
    let url = format!("{BASE_URL}/ggml-{id}.bin");
    fetch(&url, &path(dir, id), m.bytes, m.sha256, cancel, progress).await
}

/// Writes to a `.part` file and renames only after the hash matches, so a broken download is never loaded.
async fn fetch(url: &str, dest: &Path, bytes: u64, sha256: &str, cancel: &AtomicBool, progress: impl Fn(u64, u64)) -> Result<()> {
    let io = |e: std::io::Error| VfError::File(e.to_string());
    let part = dest.with_extension("part");
    tokio::fs::create_dir_all(dest.parent().expect("model path has a parent")).await.map_err(io)?;

    let result = async {
        let res = http::send("The model download", http::client().get(url)).await?;
        let mut file = tokio::fs::File::create(&part).await.map_err(io)?;
        let mut hash = Sha256::new();
        let (mut done, mut reported) = (0u64, 0u64);
        let mut body = res.bytes_stream();
        while let Some(chunk) = body.next().await {
            if cancel.load(Ordering::Relaxed) {
                return Err(VfError::Cancelled);
            }
            let chunk = chunk.map_err(|e| http::map_send_error("The model download", e))?;
            hash.update(&chunk);
            file.write_all(&chunk).await.map_err(io)?;
            done += chunk.len() as u64;
            if done - reported > 512 * 1024 || done == bytes {
                reported = done;
                progress(done, bytes);
            }
        }
        file.flush().await.map_err(io)?;
        drop(file);
        let actual: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
        if actual != sha256 {
            return Err(VfError::Model("the download was damaged. Try again.".into()));
        }
        tokio::fs::rename(&part, dest).await.map_err(io)
    }
    .await;
    if result.is_err() {
        let _ = tokio::fs::remove_file(&part).await;
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use wiremock::{matchers::any, Mock, MockServer, ResponseTemplate};

    #[tokio::test]
    async fn keeps_a_download_only_when_the_hash_matches() {
        let server = MockServer::start().await;
        Mock::given(any()).respond_with(ResponseTemplate::new(200).set_body_bytes(b"model".to_vec())).mount(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let dest = dir.path().join("ggml-x.bin");
        let never = AtomicBool::new(false);

        let err = fetch(&server.uri(), &dest, 5, "00", &never, |_, _| {}).await.unwrap_err();
        assert_eq!(err.code(), "model_error");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0, "a damaged file was left behind");

        let good = "9372c470eeadd5ecd9c3c74c2b3cb633f8e2f2fad799250a0f70d652b6b825e4";
        fetch(&server.uri(), &dest, 5, good, &never, |_, _| {}).await.unwrap();
        assert_eq!(std::fs::read(&dest).unwrap(), b"model");
    }

    #[tokio::test]
    async fn cancelling_leaves_nothing_behind() {
        let server = MockServer::start().await;
        Mock::given(any()).respond_with(ResponseTemplate::new(200).set_body_bytes(vec![0; 100])).mount(&server).await;
        let dir = tempfile::tempdir().unwrap();
        let err = fetch(&server.uri(), &dir.path().join("m.bin"), 100, "", &AtomicBool::new(true), |_, _| {}).await.unwrap_err();
        assert_eq!(err, VfError::Cancelled);
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }
}
