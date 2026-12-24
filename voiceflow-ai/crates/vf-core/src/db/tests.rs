use super::*;

fn sample(text: &str) -> NewTranscription {
    NewTranscription { raw_text: text.into(), final_text: text.into(), mode: "clean".into(), provider: "p".into(), model: "m".into(), duration_ms: 2000, ..Default::default() }
}

#[test]
fn data_survives_reopening() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("data/voiceflow.db");
    let id = {
        let db = Db::open(&path).unwrap();
        db.save_settings(&Settings { shortcut: "Alt+D".into(), ..Default::default() }).unwrap();
        db.add_transcription(&sample("persist me")).unwrap().id
    };
    let db = Db::open(&path).unwrap();
    assert_eq!(db.transcription(&id).unwrap().final_text, "persist me");
    assert_eq!(db.settings().unwrap().shortcut, "Alt+D");
}

#[test]
fn search_treats_wildcards_literally() {
    let db = Db::in_memory().unwrap();
    db.add_transcription(&sample("done 100% today")).unwrap();
    db.add_transcription(&sample("done 1000 today")).unwrap();
    assert_eq!(db.transcriptions("100%", 10, 0).unwrap().len(), 1);
    assert_eq!(db.transcriptions("", 10, 0).unwrap().len(), 2);
    assert_eq!(db.transcriptions("", 1, 1).unwrap()[0].final_text, "done 100% today");
}

#[test]
fn deleting_a_transcript_removes_its_words_and_names_its_audio() {
    let db = Db::in_memory().unwrap();
    let rec = db.add_recording("microphone", Some(Path::new("/tmp/a.wav")), 2000, 7).unwrap();
    let t = db.add_transcription(&NewTranscription { recording_id: Some(rec), ..sample("secret words") }).unwrap();
    assert!(t.has_audio);
    assert_eq!(db.delete_transcription(&t.id).unwrap().as_deref(), Some("/tmp/a.wav"));
    assert_eq!(db.transcription(&t.id).unwrap_err(), VfError::NotFound);
    let left: i64 = db.conn().query_row("SELECT COUNT(*) FROM transcriptions WHERE raw_text || final_text LIKE '%secret%'", [], |r| r.get(0)).unwrap();
    assert_eq!(left, 0);
}

#[test]
fn retention_deletes_only_what_has_expired() {
    let db = Db::in_memory().unwrap();
    db.add_recording("microphone", Some(Path::new("old.wav")), 1, 0).unwrap();
    db.add_recording("microphone", Some(Path::new("new.wav")), 1, 7).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(5));
    let old = db.add_transcription(&sample("old")).unwrap();
    db.conn().execute("UPDATE transcriptions SET created_at = '2020-01-01T00:00:00Z'", []).unwrap();
    let new = db.add_transcription(&sample("new")).unwrap();
    assert_eq!(db.purge_expired(0).unwrap(), ["old.wav"]);
    assert!(db.transcription(&old.id).is_ok(), "0 days must mean keep");
    db.purge_expired(30).unwrap();
    assert!(db.transcription(&old.id).is_err());
    assert!(db.transcription(&new.id).is_ok());
}

#[test]
fn documents_update_in_place() {
    let db = Db::in_memory().unwrap();
    let d = db.save_document(None, "  ", "a", "document").unwrap();
    assert_eq!(d.title, "Untitled");
    let d2 = db.save_document(Some(&d.id), "Plan", "b", "document").unwrap();
    assert_eq!((d2.id.as_str(), d2.content.as_str()), (d.id.as_str(), "b"));
    assert_eq!(db.save_document(Some("missing"), "x", "y", "document").unwrap_err(), VfError::NotFound);
    db.delete_document(&d.id).unwrap();
    assert!(db.documents("").unwrap().is_empty());
}

#[test]
fn dictionary_rejects_duplicates_and_blanks() {
    let db = Db::in_memory().unwrap();
    db.save_term(None, "Kafka", &["cafca".into(), " ".into()]).unwrap();
    assert_eq!(db.dictionary().unwrap()[0].aliases, ["cafca"]);
    assert_eq!(db.save_term(None, "kafka", &[]).unwrap_err().code(), "invalid_input");
    assert_eq!(db.save_term(None, " - ", &[]).unwrap_err().code(), "invalid_input");
    let id = db.dictionary().unwrap()[0].id.clone();
    db.delete_term(&id).unwrap();
    db.save_term(None, "Kafka", &[]).expect("a deleted term can be added again");
}

#[test]
fn analytics_add_up() {
    let db = Db::in_memory().unwrap();
    db.add_usage("dictation", 400, 120_000, Some("en"), Some("email")).unwrap();
    db.add_usage("dictation", 100, 60_000, Some("te"), Some("clean")).unwrap();
    db.add_usage("transformation", 0, 0, None, Some("email")).unwrap();
    let a = db.analytics(50).unwrap();
    assert_eq!((a.words, a.sessions, a.audio_ms), (500, 2, 180_000));
    // 500 words at 50 wpm is 10 minutes of typing, less 3 minutes of speaking.
    assert_eq!(a.minutes_saved_estimate, 7);
    assert_eq!(a.modes[0].key, "email");
    assert_eq!(a.modes[0].value, 2);
    assert_eq!((a.daily.len(), a.daily[13].value), (14, 500));
    assert_eq!((a.monthly.len(), a.monthly[5].value), (6, 500));
}

#[test]
fn invalid_settings_are_refused() {
    let db = Db::in_memory().unwrap();
    for s in [
        Settings { mode: "nope".into(), ..Default::default() },
        Settings { max_recording_minutes: 0, ..Default::default() },
        Settings { cloud_url: "http://example.com".into(), ..Default::default() },
        Settings { shortcut: " ".into(), ..Default::default() },
    ] {
        assert_eq!(db.save_settings(&s).unwrap_err().code(), "invalid_input");
    }
}

#[test]
fn sync_round_trip_between_two_devices() {
    let (a, b) = (Db::in_memory().unwrap(), Db::in_memory().unwrap());
    let doc = a.save_document(None, "Shared", "v1", "document").unwrap();
    a.save_term(None, "Kafka", &["cafca".into()]).unwrap();
    a.add_transcription(&sample("private")).unwrap();

    let sent = a.changes(false).unwrap();
    assert!(sent.get("transcriptions").is_none(), "transcripts need their own opt-in");
    assert_eq!(b.apply_remote(&sent).unwrap(), 2);
    assert_eq!(b.document(&doc.id).unwrap().content, "v1");
    assert_eq!(b.terms().unwrap(), a.terms().unwrap());
    assert!(b.changes(false).unwrap()["documents"].as_array().unwrap().is_empty(), "received rows must not echo back");

    // An edit made while the upload was in flight must stay dirty.
    let edited = a.save_document(Some(&doc.id), "Shared", "v2", "document").unwrap();
    a.mark_synced(&sent).unwrap();
    let again = a.changes(false).unwrap();
    assert_eq!(again["documents"][0]["updated_at"], edited.updated_at);
    assert!(again["personal_dictionary"].as_array().unwrap().is_empty());

    // The newer edit wins in both directions.
    b.apply_remote(&again).unwrap();
    assert_eq!(b.document(&doc.id).unwrap().content, "v2");
    assert_eq!(b.apply_remote(&sent).unwrap(), 0);

    // Deletion travels too.
    a.delete_document(&doc.id).unwrap();
    b.apply_remote(&a.changes(false).unwrap()).unwrap();
    assert_eq!(b.document(&doc.id).unwrap_err(), VfError::NotFound);
}

#[test]
fn erase_removes_content_and_keeps_settings() {
    let db = Db::in_memory().unwrap();
    db.save_settings(&Settings { onboarded: true, ..Default::default() }).unwrap();
    db.add_transcription(&sample("x")).unwrap();
    db.save_document(None, "d", "c", "meeting").unwrap();
    db.add_usage("dictation", 5, 1, None, None).unwrap();
    db.erase_content().unwrap();
    assert!(db.transcriptions("", 10, 0).unwrap().is_empty());
    assert!(db.documents("").unwrap().is_empty());
    assert_eq!(db.analytics(40).unwrap().words, 0);
    assert!(db.settings().unwrap().onboarded);
}

#[test]
fn erasing_and_expiring_also_delete_synced_copies() {
    let db = Db::in_memory().unwrap();
    let synced = db.add_transcription(&sample("secret words")).unwrap();
    let doc = db.save_document(None, "secret title", "secret body", "document").unwrap();
    db.mark_synced(&db.changes(true).unwrap()).unwrap();
    db.add_transcription(&sample("never synced")).unwrap();

    db.erase_content().unwrap();
    // History sync has been turned off since, and the deletion must still reach the server.
    let out = db.changes(false).unwrap();
    assert!(!out.to_string().contains("secret"), "{out}");
    let deleted = |t: &str| -> Vec<String> {
        out[t].as_array().unwrap().iter().filter(|r| r["deleted_at"].is_string()).map(|r| r["id"].as_str().unwrap().to_string()).collect()
    };
    assert_eq!(deleted("transcriptions"), [synced.id]);
    assert_eq!(deleted("documents"), [doc.id]);
}

#[test]
fn a_new_account_receives_everything_but_old_deletions() {
    let db = Db::in_memory().unwrap();
    let kept = db.save_document(None, "Plan", "v1", "document").unwrap();
    let gone = db.save_document(None, "Old", "v1", "document").unwrap();
    db.mark_synced(&db.changes(true).unwrap()).unwrap();
    db.delete_document(&gone.id).unwrap();
    db.mark_synced(&db.changes(true).unwrap()).unwrap();
    assert!(db.changes(true).unwrap()["documents"].as_array().unwrap().is_empty());

    db.resend_all().unwrap();
    let sent = db.changes(true).unwrap();
    let ids: Vec<_> = sent["documents"].as_array().unwrap().iter().map(|d| d["id"].as_str().unwrap().to_string()).collect();
    assert_eq!(ids, [kept.id]);
}
