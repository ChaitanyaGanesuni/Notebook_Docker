//! Command-line check of the real pipeline: audio in, text out.
//!
//!   dictate --model ggml-base.bin --file speech.wav
//!   dictate --model ggml-base.bin --record 5
//!   dictate ... --mode email --ai http://localhost:8080/v1 --ai-model qwen

use std::path::PathBuf;
use std::time::{Duration, Instant};
use vf_core::audio::{capture::Recorder, decode};
use vf_core::llm::{ChatModel, OpenAiChat};
use vf_core::stt::{self, local::LocalTranscriber, SttOptions};
use vf_core::transform::{self, TransformRequest};

fn arg(name: &str) -> Option<String> {
    let mut a = std::env::args();
    a.find(|x| x == name).and_then(|_| a.next())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut text = arg("--text");
    if text.is_none() {
        let clip = match (arg("--file"), arg("--record")) {
            (Some(f), _) => decode::decode_file(&PathBuf::from(f))?,
            (_, Some(secs)) => {
                let r = Recorder::start(arg("--device").as_deref(), Duration::from_secs(600), |_| {})?;
                std::thread::sleep(Duration::from_secs_f64(secs.parse()?));
                r.stop()?
            }
            _ => return Err("pass --file, --record or --text".into()),
        };
        if let Some(out) = arg("--save") {
            std::fs::write(out, clip.to_wav()?)?;
        }
        let model = PathBuf::from(arg("--model").ok_or("pass --model")?);
        let provider = LocalTranscriber { cache: Default::default(), model_name: model.display().to_string(), model_path: model };
        let opts = SttOptions { language: arg("--language"), vocabulary: arg("--vocabulary").map(|v| v.split(',').map(str::to_string).collect()).unwrap_or_default() };
        let t0 = Instant::now();
        let t = stt::transcribe(&provider, &clip, &opts, &|_| {}).await?;
        println!("[{} ms audio, {} ms, language {:?}]\n{}", clip.duration_ms(), t0.elapsed().as_millis(), t.language, t.text);
        text = Some(t.text);
    }
    if let Some(mode) = arg("--mode") {
        let ai = match arg("--ai") {
            Some(url) => Some(OpenAiChat::new("AI", &url, None, &arg("--ai-model").unwrap_or_default())?),
            None => None,
        };
        let req = TransformRequest { mode, text: text.unwrap(), target_language: arg("--to"), instructions: arg("--instructions"), ..Default::default() };
        let t0 = Instant::now();
        let out = transform::run(&req, &[], ai.as_ref().map(|a| a as &dyn ChatModel)).await?;
        println!("--- {} ({} ms) subject={:?} not said={:?}\n{}", req.mode, t0.elapsed().as_millis(), out.subject, out.unsupported, out.text);
    }
    Ok(())
}
