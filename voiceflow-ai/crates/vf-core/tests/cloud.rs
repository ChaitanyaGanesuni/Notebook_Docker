//! Two computers and the real VoiceFlow Cloud service. scripts/test-sync.sh starts the service and runs this.

use std::sync::Arc;
use vf_core::cloud::CloudClient;
use vf_core::db::{Db, NewTranscription};
use vf_core::secrets::MemoryStore;

struct Computer {
    db: Db,
    cloud: CloudClient,
    cursor: Option<String>,
}

impl Computer {
    fn new(url: &str) -> Self {
        Self { db: Db::in_memory().unwrap(), cloud: CloudClient::new(url, Arc::new(MemoryStore::default())).unwrap(), cursor: None }
    }
    async fn sync(&mut self, transcripts: bool) -> u32 {
        let (cursor, received) = self.cloud.sync(&self.db, self.cursor.as_deref(), transcripts).await.unwrap();
        self.cursor = Some(cursor);
        received
    }
    fn titles(&self) -> Vec<String> {
        self.db.documents("").unwrap().into_iter().map(|d| d.title).collect()
    }
}

#[tokio::test]
#[ignore = "needs the service, see scripts/test-sync.sh"]
async fn two_computers_share_one_account() {
    let url = std::env::var("VF_CLOUD_URL").expect("VF_CLOUD_URL");
    let (mut desk, mut laptop) = (Computer::new(&url), Computer::new(&url));
    desk.cloud.sign_in("asha@example.com", "correct horse battery", true).await.unwrap();
    laptop.cloud.sign_in("asha@example.com", "correct horse battery", false).await.unwrap();
    let wrong = Computer::new(&url).cloud.sign_in("asha@example.com", "wrong password!", false).await.unwrap_err();
    assert!(wrong.to_string().contains("password"), "{wrong}");

    // Documents and dictionary words travel. Transcripts stay until their own switch is on.
    let doc = desk.db.save_document(None, "Plan", "योजना: ship on Friday", "document").unwrap();
    desk.db.save_term(None, "Kubernetes", &["cooper netties".into()]).unwrap();
    let said = NewTranscription { raw_text: "um hello".into(), final_text: "Hello.".into(), mode: "clean".into(), ..Default::default() };
    desk.db.add_transcription(&said).unwrap();
    desk.sync(false).await;
    laptop.sync(false).await;
    assert_eq!(laptop.db.document(&doc.id).unwrap().content, "योजना: ship on Friday");
    assert_eq!(laptop.db.terms().unwrap()[0].aliases, ["cooper netties"]);
    assert!(laptop.db.transcriptions("", 10, 0).unwrap().is_empty());
    desk.sync(true).await;
    laptop.cursor = None;
    laptop.sync(true).await;
    assert_eq!(laptop.db.transcriptions("", 10, 0).unwrap()[0].final_text, "Hello.");

    // An edit made later replaces an earlier one, in both directions.
    laptop.db.save_document(Some(&doc.id), "Plan B", "Ship on Monday", "document").unwrap();
    laptop.sync(true).await;
    desk.sync(true).await;
    assert_eq!(desk.titles(), ["Plan B"]);

    // Nothing is sent back and forth once both agree.
    assert_eq!((desk.sync(true).await, laptop.sync(true).await), (0, 0));

    // A deletion reaches the other computer and does not come back.
    desk.db.delete_document(&doc.id).unwrap();
    desk.sync(true).await;
    laptop.sync(true).await;
    desk.sync(true).await;
    assert!(laptop.titles().is_empty() && desk.titles().is_empty());

    // Another person sees none of it.
    let mut other = Computer::new(&url);
    other.cloud.sign_in("ravi@example.com", "another long password", true).await.unwrap();
    assert_eq!(other.sync(true).await, 0);

    laptop.cloud.sign_out().await.unwrap();
    assert_eq!(laptop.cloud.email().unwrap(), None);
    let out = laptop.cloud.usage().await.unwrap_err();
    assert!(out.to_string().contains("ign in"), "{out}");
}
