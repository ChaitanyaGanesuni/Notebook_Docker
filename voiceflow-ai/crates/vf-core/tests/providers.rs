//! Exercises the HTTP providers against a local server that misbehaves on purpose.

use serde_json::json;
use std::time::Duration;
use vf_core::audio::AudioClip;
use vf_core::llm::{list_models, ChatModel, OpenAiChat};
use vf_core::stt::{openai::OpenAiTranscriber, transcribe, SttOptions, Transcriber};
use vf_core::VfError;
use wiremock::matchers::{body_string_contains, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Three seconds that the voice detector accepts as speech.
fn speech() -> AudioClip {
    AudioClip::new(
        (0..48_000)
            .map(|i| {
                let t = i as f32 / 16_000.0;
                ((t * 150.0 * std::f32::consts::TAU).sin() * (t * 4.0 * std::f32::consts::PI).sin().abs() * 9000.0) as i16
            })
            .collect(),
    )
}

fn stt(server: &MockServer) -> OpenAiTranscriber {
    OpenAiTranscriber::new("Test STT", &server.uri(), Some("sk-test".into()), "whisper-1").unwrap()
}

async fn mount(server: &MockServer, r: ResponseTemplate, times: u64) {
    Mock::given(method("POST")).respond_with(r).expect(times).mount(server).await;
}

#[tokio::test]
async fn sends_audio_language_and_vocabulary() {
    let server = MockServer::start().await;
    Mock::given(path("/audio/transcriptions"))
        .and(header("authorization", "Bearer sk-test"))
        .and(|r: &wiremock::Request| {
            let has = |needle: &[u8]| r.body.windows(needle.len()).any(|w| w == needle);
            has(b"RIFF") && has(b"Salesforce, Kafka") && has(b"verbose_json")
        })
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "text": "hello there ghost", "language": "english",
            "segments": [
                { "start": 0.0, "end": 1.2, "text": " hello there", "no_speech_prob": 0.01, "avg_logprob": -0.2 },
                { "start": 1.2, "end": 2.0, "text": " Thanks for watching!", "no_speech_prob": 0.9, "avg_logprob": -1.6 }
            ]
        })))
        .expect(1)
        .mount(&server)
        .await;
    let opts = SttOptions { language: Some("en".into()), vocabulary: vec!["Salesforce".into(), "Kafka".into()] };
    let t = transcribe(&stt(&server), &speech(), &opts, &|_| {}).await.unwrap();
    assert_eq!(t.text, "hello there", "text invented over silence must be dropped");
    assert_eq!(t.language.as_deref(), Some("en"));
    assert_eq!(t.segments[0].end_ms, 1200);
}

#[tokio::test]
async fn silence_is_never_sent() {
    let server = MockServer::start().await;
    mount(&server, ResponseTemplate::new(200), 0).await;
    for clip in [AudioClip::default(), AudioClip::new(vec![0; 48_000])] {
        let e = transcribe(&stt(&server), &clip, &SttOptions::default(), &|_| {}).await.unwrap_err();
        assert_eq!(e, VfError::NoSpeech);
    }
}

#[tokio::test]
async fn a_bad_key_is_reported_once_without_retrying() {
    let server = MockServer::start().await;
    mount(&server, ResponseTemplate::new(401).set_body_json(json!({ "error": { "message": "Incorrect API key" } })), 1).await;
    let e = transcribe(&stt(&server), &speech(), &SttOptions::default(), &|_| {}).await.unwrap_err();
    assert_eq!(e.code(), "invalid_api_key");
}

#[tokio::test]
async fn an_outage_is_retried_then_reported() {
    let server = MockServer::start().await;
    mount(&server, ResponseTemplate::new(503).set_body_json(json!({ "error": { "message": "overloaded" } })), 3).await;
    let e = transcribe(&stt(&server), &speech(), &SttOptions::default(), &|_| {}).await.unwrap_err();
    assert_eq!(e, VfError::Provider { provider: "Test STT".into(), status: 503, detail: "overloaded".into() });
}

#[tokio::test]
async fn recovers_when_the_service_comes_back() {
    let server = MockServer::start().await;
    Mock::given(method("POST")).respond_with(ResponseTemplate::new(429)).up_to_n_times(1).mount(&server).await;
    Mock::given(method("POST")).respond_with(ResponseTemplate::new(200).set_body_json(json!({ "text": "back" }))).mount(&server).await;
    assert_eq!(transcribe(&stt(&server), &speech(), &SttOptions::default(), &|_| {}).await.unwrap().text, "back");
}

#[tokio::test]
async fn slow_and_unreachable_services() {
    let server = MockServer::start().await;
    mount(&server, ResponseTemplate::new(200).set_delay(Duration::from_secs(5)), 1).await;
    let mut slow = stt(&server);
    slow.timeout = Duration::from_millis(150);
    assert_eq!(slow.transcribe_chunk(&speech(), &SttOptions::default()).await.unwrap_err().code(), "timeout");

    let gone = OpenAiTranscriber::new("x", "http://127.0.0.1:9", None, "whisper-1").unwrap();
    assert_eq!(gone.transcribe_chunk(&speech(), &SttOptions::default()).await.unwrap_err().code(), "network");
}

#[tokio::test]
async fn long_audio_is_split_and_timestamps_are_joined() {
    let server = MockServer::start().await;
    mount(
        &server,
        ResponseTemplate::new(200).set_body_json(json!({ "text": "part", "segments": [{ "start": 1.0, "end": 2.0, "text": "part" }] })),
        2,
    )
    .await;
    let clip = AudioClip::new(speech().samples.repeat(250)); // 12.5 minutes
    let seen = std::sync::Mutex::new(Vec::new());
    let t = transcribe(&stt(&server), &clip, &SttOptions::default(), &|p| seen.lock().unwrap().push(p)).await.unwrap();
    assert_eq!(t.text, "part part");
    assert!(t.segments[1].start_ms > 590_000, "{:?}", t.segments);
    assert_eq!(*seen.lock().unwrap(), [0.5, 1.0]);
}

fn chat(server: &MockServer) -> OpenAiChat {
    OpenAiChat::new("Test AI", &server.uri(), Some("k".into()), "m").unwrap()
}

#[tokio::test]
async fn chat_handles_model_quirks() {
    let server = MockServer::start().await;
    Mock::given(path("/chat/completions"))
        .and(body_string_contains("temperature"))
        .respond_with(ResponseTemplate::new(400).set_body_json(json!({ "error": { "message": "Unsupported value: 'temperature'" } })))
        .expect(1)
        .mount(&server)
        .await;
    Mock::given(path("/chat/completions"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({ "choices": [{ "message": { "content": "<think>hm</think>\n Answer " }, "finish_reason": "stop" }] })))
        .mount(&server)
        .await;
    assert_eq!(chat(&server).complete("s", "u").await.unwrap(), "Answer");
}

#[tokio::test]
async fn cut_off_or_empty_answers_are_errors() {
    for (content, reason) in [("half an ans", "length"), ("", "stop")] {
        let server = MockServer::start().await;
        mount(&server, ResponseTemplate::new(200).set_body_json(json!({ "choices": [{ "message": { "content": content }, "finish_reason": reason }] })), 1).await;
        assert_eq!(chat(&server).complete("s", "u").await.unwrap_err().code(), "provider_error");
    }
}

#[tokio::test]
async fn connection_test_lists_models() {
    let server = MockServer::start().await;
    Mock::given(path("/models")).respond_with(ResponseTemplate::new(200).set_body_json(json!({ "data": [{ "id": "b" }, { "id": "a" }] }))).mount(&server).await;
    assert_eq!(list_models("x", &server.uri(), None).await.unwrap(), ["a", "b"]);
}
