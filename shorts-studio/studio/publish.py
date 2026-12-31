"""Publishing. Nothing leaves this machine until the owner has approved this exact video.

An approval is tied to the film file, its title, description, tags and publish time. Change any of
them and the approval no longer matches, so the owner has to look again.
"""
from __future__ import annotations

import hashlib
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

import cv2

from . import assemble, paths, qc, reference
from . import story as st

SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.force-ssl",
          "https://www.googleapis.com/auth/yt-analytics.readonly"]
now = lambda: datetime.now(timezone.utc)


def film(slug: str) -> Path:
    return paths.project(slug) / "film.mp4"


def body(story: dict, publish_at: str | None = None) -> dict:
    m = story["publish"]
    tags = [t.lstrip("#") for t in m.get("hashtags", [])]
    desc = m.get("description", "").strip() + ("\n\n" + " ".join("#" + t for t in tags) if tags else "")
    status = dict(privacyStatus="private", selfDeclaredMadeForKids=bool(m.get("made_for_kids", False)), containsSyntheticMedia=True)
    if publish_at:
        when = datetime.fromisoformat(publish_at)
        if when.tzinfo is None:
            raise ValueError("Give the publish time with its zone, for example 2027-01-05T19:30:00+05:30")
        if when <= now():
            raise ValueError("The publish time is in the past")
        status["publishAt"] = when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return dict(snippet=dict(title=m["title"], description=desc, tags=tags, categoryId="1", defaultLanguage="hi", defaultAudioLanguage="hi"), status=status)


def fingerprint(slug: str, story: dict, publish_at: str | None) -> str:
    return hashlib.sha256((assemble.sha(film(slug)) + json.dumps(body(story, publish_at), sort_keys=True, ensure_ascii=False)).encode()).hexdigest()


def register(con, slug: str) -> None:
    s = st.load(slug)
    con.execute("INSERT INTO productions (slug,title,levers,status,created_at) VALUES (?,?,?,'draft',?) ON CONFLICT(slug) DO UPDATE SET title=excluded.title, levers=excluded.levers",
                (slug, s["publish"]["title"], json.dumps(s["levers"]), now().isoformat(timespec="seconds")))
    con.commit()


def approve(con, slug: str, words: str, publish_at: str | None = None) -> str:
    """Record the owner's approval. `words` is what they actually wrote about this video."""
    if len(words.strip()) < 2:
        raise ValueError("Quote the owner's own words approving this video")
    story = st.load(slug)
    report = qc.check(film(slug), story)
    if not report["ok"]:
        raise RuntimeError("Not ready for approval: " + "; ".join(f"{r['check']} ({r['detail']})" for r in report["rows"] if not r["ok"] and r["blocks"]))
    register(con, slug)
    if con.execute("SELECT platform_id FROM productions WHERE slug=?", (slug,)).fetchone()[0]:
        raise RuntimeError(f"{slug} is already on YouTube")
    fp = fingerprint(slug, story, publish_at)
    con.execute("UPDATE productions SET status='approved', fingerprint=?, approved_words=?, approved_at=?, publish_at=? WHERE slug=?",
                (fp, words, now().isoformat(timespec="seconds"), publish_at, slug))
    con.commit()
    return fp


def upload(con, slug: str, youtube, media) -> str:
    """Send the approved film. `media` turns a path into an upload body, so tests need no network."""
    row, story = con.execute("SELECT * FROM productions WHERE slug=?", (slug,)).fetchone(), st.load(slug)
    if not row or row["status"] == "draft":
        raise PermissionError(f"{slug} has not been approved by the owner")
    if row["platform_id"]:
        raise RuntimeError(f"{slug} is already on YouTube as {row['platform_id']}")
    if row["status"] == "uploading":
        raise RuntimeError("An earlier upload stopped part-way. Check YouTube Studio for it first, so it is not posted twice")
    if fingerprint(slug, story, row["publish_at"]) != row["fingerprint"]:
        raise PermissionError("The film, title, description or time changed after approval. Ask the owner to approve again")
    con.execute("UPDATE productions SET status='uploading' WHERE slug=?", (slug,))
    con.commit()
    vid = youtube.videos().insert(part="snippet,status", body=body(story, row["publish_at"]), media_body=media(film(slug), "video/mp4")).execute()["id"]
    con.execute("UPDATE productions SET status='uploaded', platform_id=? WHERE slug=?", (vid, slug))
    con.commit()
    for lang, name in (("en", "English"),):                   # Hindi is burned into the picture
        f = paths.project(slug) / f"captions.{lang}.srt"
        if f.exists() and f.read_text(encoding="utf-8").strip():
            youtube.captions().insert(part="snippet", body=dict(snippet=dict(videoId=vid, language=lang, name=name)), media_body=media(f, "application/octet-stream")).execute()
    return vid


def package(slug: str) -> Path:
    """A folder ready for posting by hand, on YouTube or Instagram."""
    story, p = st.load(slug), paths.project(slug)
    out = p / "package"
    out.mkdir(exist_ok=True)
    shutil.copy(film(slug), out / f"{slug}.mp4")
    b, m = body(story), story["publish"]
    cv2.imwrite(str(out / "cover.jpg"), reference.frame_at(film(slug), m.get("cover_at", 0)), [cv2.IMWRITE_JPEG_QUALITY, 94])
    (out / "youtube.txt").write_text(f"TITLE\n{b['snippet']['title']}\n\nDESCRIPTION\n{b['snippet']['description']}\n\nTurn on: Altered or synthetic content = Yes\nAudience: not made for kids\n", encoding="utf-8")
    (out / "instagram.txt").write_text(f"CAPTION\n{m.get('instagram_caption') or b['snippet']['description']}\n\nTurn on: Add AI label\n", encoding="utf-8")
    for f in p.glob("captions.*.srt"):
        shutil.copy(f, out)
    return out


def sign_in():
    """Google sign-in opens a browser, so run this on your own computer. The token stays in secrets/ (git-ignored)."""
    from google_auth_oauthlib.flow import InstalledAppFlow
    client = paths.SECRETS / "client_secret.json"
    if not client.exists():
        raise FileNotFoundError(f"Save your Google OAuth desktop client file as {client}")
    creds = InstalledAppFlow.from_client_secrets_file(str(client), SCOPES).run_local_server(port=0)
    token = paths.SECRETS / "token.json"
    token.write_text(creds.to_json())
    token.chmod(0o600)


def services():
    from google.auth.transport.requests import Request
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build
    token = paths.SECRETS / "token.json"
    if not token.exists():
        raise FileNotFoundError("Not signed in to YouTube. Run `studio sign-in` on your own computer first")
    creds = Credentials.from_authorized_user_file(str(token), SCOPES)
    if not creds.valid:
        creds.refresh(Request())
        token.write_text(creds.to_json())
    return build("youtube", "v3", credentials=creds), build("youtubeAnalytics", "v2", credentials=creds)


def media_file(path: Path, mime: str):
    from googleapiclient.http import MediaFileUpload
    return MediaFileUpload(str(path), mimetype=mime, chunksize=-1, resumable=True)
