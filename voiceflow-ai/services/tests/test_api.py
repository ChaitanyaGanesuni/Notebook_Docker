import io
import threading
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from voiceflow_api import cleanup, cli, payments
from voiceflow_api.config import Settings
from voiceflow_api.main import create_app
from voiceflow_api.models import Transcription, UsageEvent
from voiceflow_stt.audio import to_wav

from .conftest import PASSWORD, busy, code, set_plan, tone


def at(**ago) -> str:
    return f"{datetime.now(UTC) - timedelta(**ago):%Y-%m-%dT%H:%M:%S.%f}Z"


def recording(seconds=2.0):
    return {"file": ("speech.wav", to_wav(tone(seconds)), "audio/wav")}


# Accounts


def test_sign_up_sign_in_and_out(client, asha):
    assert asha.get("/auth/me").json()["email"] == "asha@example.com"
    r = client.post("/api/v1/auth/login", json={"email": " ASHA@example.com ".strip(), "password": PASSWORD})
    assert r.status_code == 200
    assert client.post("/api/v1/auth/logout", json={"refresh_token": r.json()["refresh_token"]}).status_code == 204
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": r.json()["refresh_token"]}).status_code == 401
    # Signing out of one device leaves the other signed in.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": asha.tokens["refresh_token"]}).status_code == 200


def test_sign_up_is_validated(client, asha):
    post = lambda **b: client.post("/api/v1/auth/register", json=b)  # noqa: E731
    assert code(post(email="asha@example.com", password=PASSWORD)) == "email_taken"
    r = post(email="new@example.com", password="short")
    assert code(r) == "invalid_input" and "short" not in r.text.replace("shorter", "")
    assert code(post(email="nobody", password=PASSWORD)) == "invalid_input"


def test_wrong_password_and_unknown_account_look_the_same(client, asha):
    a = client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "wrong password"})
    b = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "wrong password"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_guessing_passwords_is_slowed_down(client, asha):
    codes = [client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": f"guess {i}"}).status_code for i in range(12)]
    assert codes[:10] == [401] * 10 and codes[10:] == [429] * 2


def test_a_stolen_refresh_token_ends_the_session(client, app, asha):
    old = asha.tokens["refresh_token"]
    new = client.post("/api/v1/auth/refresh", json={"refresh_token": old}).json()["refresh_token"]
    # Two requests of one app may refresh at the same moment.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": old}).status_code == 200
    with app.state.sessions() as db:
        db.execute(
            text("UPDATE refresh_tokens SET used_at = :t WHERE used_at IS NOT NULL"), {"t": datetime.now(UTC) - timedelta(minutes=5)}
        )
        db.commit()
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": old}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new}).status_code == 401


def test_browsers_get_the_refresh_token_only_as_a_cookie(client):
    web = {"X-VoiceFlow-Client": "web"}
    r = client.post("/api/v1/auth/register", json={"email": "web@example.com", "password": PASSWORD}, headers=web)
    assert "refresh_token" not in r.json()
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie and "path=/api/v1/auth" in cookie
    r = client.post("/api/v1/auth/refresh", json={})
    assert r.status_code == 200 and "refresh_token" not in r.json()
    client.post("/api/v1/auth/logout", json={})
    assert client.post("/api/v1/auth/refresh", json={}).status_code == 401


def test_bad_tokens(client, asha, config):
    for token in ["", "nonsense", asha.tokens["refresh_token"], asha.tokens["access_token"][:-3] + "abc"]:
        r = client.get("/api/v1/usage", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 401 and code(r) == "not_authenticated"
    expired = config.model_copy(update={"access_token_minutes": -1})
    from voiceflow_api.security import access_token

    assert client.get("/api/v1/usage", headers={"Authorization": f"Bearer {access_token(uuid.uuid4(), expired)}"}).status_code == 401


def test_changing_the_password_signs_out_other_devices(client, asha):
    assert code(asha.put("/auth/password", json={"current_password": "wrong", "new_password": "another long one"})) == "wrong_password"
    r = asha.put("/auth/password", json={"current_password": PASSWORD, "new_password": "another long one"})
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": asha.tokens["refresh_token"]}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": r.json()["refresh_token"]}).status_code == 200


def test_deleting_an_account_deletes_everything(client, app, asha, ravi):
    asha.post("/documents", json={"title": "Private", "content": "text"})
    asha.post("/transcriptions/upload", files=recording())
    ravi.post("/documents", json={"title": "Stays", "content": "text"})
    assert code(asha.post("/account/delete", json={"password": "wrong"})) == "wrong_password"
    assert asha.post("/account/delete", json={"password": PASSWORD}).status_code == 204
    assert asha.get("/usage").status_code == 401
    with app.state.sessions() as db:
        for table in ["users", "documents"]:
            assert db.scalar(text(f"SELECT count(*) FROM {table}")) == 1  # noqa: S608
        for table in ["transcriptions", "recordings", "usage_events"]:
            assert db.scalar(text(f"SELECT count(*) FROM {table}")) == 0  # noqa: S608


# Speech


def test_upload_transcribes_and_saves(asha, stt):
    r = asha.post("/transcriptions/upload", files=recording(), data={"language": "hi", "vocabulary": "Priya"})
    assert r.status_code == 200, r.text
    assert r.json()["raw_text"] == "send the report to Priya" and r.json()["segments"] == [
        {"start_ms": 0, "end_ms": 1500, "text": "send the report to Priya"}
    ]
    assert stt.calls[0][1:] == ("hi", "Priya")
    listed = asha.get("/transcriptions").json()
    assert [t["id"] for t in listed] == [r.json()["id"]] and listed[0]["word_count"] == 5
    assert round(asha.get("/usage").json()["used"]["transcription_minutes"], 2) == 0.03


def test_upload_for_the_desktop_keeps_nothing(asha):
    r = asha.post("/transcriptions/upload", files=recording(), data={"save": "false"})
    assert r.json()["id"] is None and asha.get("/transcriptions").json() == []


def test_upload_refuses_bad_files(asha, stt):
    send = lambda data, name="a.wav": asha.post("/transcriptions/upload", files={"file": (name, data)})  # noqa: E731
    assert code(send(b"#!/bin/sh")) == "invalid_audio"
    assert code(send(b"x" * 3_500_000)) == "too_large"
    r = send(b"x" * 4_500_000)
    assert r.status_code == 413 and code(r) == "too_large"
    assert code(asha.post("/transcriptions/upload", files=recording(130))) in ("invalid_audio", "too_large")
    assert code(asha.post("/transcriptions/upload", files=recording(), data={"language": "klingon"})) == "invalid_input"
    assert not stt.calls


def test_a_failed_transcription_is_not_counted(asha, stt):
    stt.error = busy
    r = asha.post("/transcriptions/upload", files=recording())
    assert r.status_code == 502 and code(r) == "provider_error"
    assert asha.get("/usage").json()["used"]["transcription_minutes"] == 0


def test_no_transaction_is_open_while_a_provider_works(asha, stt, app):
    # Otherwise one slow request would block every other one.
    stt.during = lambda: asha.post("/documents", json={"title": "meanwhile"}).raise_for_status()
    assert asha.post("/transcriptions/upload", files=recording()).status_code == 200


def test_history_can_be_searched_paged_and_deleted(asha):
    for t in ["buy 100% cotton", "call Priya", "buy 100 stamps"]:
        assert asha.post("/transcriptions", json={"raw_text": t}).status_code == 201
    find = lambda **q: [t["raw_text"] for t in asha.get("/transcriptions", params=q).json()]  # noqa: E731
    assert find(query="100%") == ["buy 100% cotton"] and find(query="PRIYA") == ["call Priya"]
    first = asha.get("/transcriptions", params={"limit": 1}).json()[0]
    assert find(before=first["created_at"]) == ["call Priya", "buy 100% cotton"]
    assert asha.delete(f"/transcriptions/{first['id']}").status_code == 204
    assert asha.get(f"/transcriptions/{first['id']}").status_code == 404 and len(find()) == 2


# Transformation and plans


def test_transform(asha, ai):
    r = asha.post("/transformations", json={"mode": "clean", "text": "um send the report to Priya", "vocabulary": ["Priya"]})
    assert r.json() == {
        "text": "Send the report to Priya.",
        "subject": None,
        "provider": "Test AI",
        "model": "test-2",
        "used_ai": True,
        "unsupported": [],
        "shortened": False,
    }
    ai.answer = "Send the report to Priya by Monday."
    assert asha.post("/transformations", json={"mode": "clean", "text": "send the report to Priya"}).json()["unsupported"] == ["Monday"]
    assert asha.get("/usage").json()["used"]["transformations"] == 2


def test_free_plan_limits(asha, app, ai):
    send = lambda **b: asha.post("/transformations", json={"mode": "clean", "text": "hello"} | b)  # noqa: E731
    assert code(send(mode="email")) == code(send(instructions="Rhyme.")) == "plan_required"
    assert send(mode="raw").status_code == 200  # Needs no AI, so it is not counted.
    with app.state.sessions() as db:
        user = db.scalar(text("SELECT id FROM users"))
        user = uuid.UUID(str(user))
        db.add_all(
            [UsageEvent(user_id=user, kind="transformation") for _ in range(199)]
            + [UsageEvent(user_id=user, kind="dictation", audio_ms=59 * 60_000)]
        )
        db.add(UsageEvent(user_id=user, kind="transformation", created_at=datetime.now(UTC) - timedelta(days=40)))
        db.commit()
    assert send().status_code == 200
    r = send()
    assert r.status_code == 402 and code(r) == "quota_exceeded"
    assert asha.post("/transcriptions/upload", files=recording(30)).status_code == 200
    assert code(asha.post("/transcriptions/upload", files=recording(45))) == "quota_exceeded"
    set_plan(app, asha, "pro")
    assert send(mode="email", instructions="Be brief.").status_code == 200
    u = asha.get("/usage").json()
    assert u["plan"] == "pro" and [p["id"] for p in u["plans"]] == ["free", "pro", "business"] and u["payments_available"] is False


def test_parallel_requests_cannot_pass_a_limit_together(asha, app):
    with app.state.sessions() as db:
        user = uuid.UUID(str(db.scalar(text("SELECT id FROM users"))))
        db.add_all([UsageEvent(user_id=user, kind="transformation") for _ in range(197)])
        db.commit()
    codes = []
    threads = [
        threading.Thread(target=lambda: codes.append(asha.post("/transformations", json={"mode": "clean", "text": "hi"}).status_code))
        for _ in range(8)
    ]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(codes) == [200] * 3 + [402] * 5


def test_ai_failures_are_reported_and_not_counted(asha, ai, app):
    ai.error = busy
    assert asha.post("/transformations", json={"mode": "clean", "text": "hello"}).status_code == 502
    assert asha.get("/usage").json()["used"]["transformations"] == 0
    with app.state.sessions() as db:
        assert db.execute(text("SELECT status, error_code FROM transformation_jobs")).one() == ("failed", "provider_error")


def test_a_server_without_providers_says_so(config, database):
    with TestClient(create_app(config)) as c:
        assert c.get("/api/v1/health").json()["providers"] == {"transcription": False, "ai": False}
        t = c.post("/api/v1/auth/register", json={"email": "a@example.com", "password": PASSWORD}).json()["access_token"]
        h = {"Authorization": f"Bearer {t}"}
        r = c.post("/api/v1/transformations", json={"mode": "clean", "text": "hi"}, headers=h)
        assert r.status_code == 503 and code(r) == "ai_not_configured"
        assert code(c.post("/api/v1/transcriptions/upload", files=recording(), headers=h)) == "stt_not_configured"


def test_no_payment_is_ever_pretended(asha):
    r = asha.post("/subscription/checkout", json={"plan": "pro"})
    assert r.status_code == 503 and code(r) == "payment_provider_not_configured"
    assert asha.get("/usage").json()["plan"] == "free"


def test_only_a_verified_event_changes_the_plan(config, asha, app):
    class Pay:
        name = "test"

        def price(self, plan):
            return {"pro": "10 a month"}.get(plan)

        def checkout_url(self, user, plan):
            return f"https://pay.example/{plan}"

        def verify_webhook(self, body, headers):
            return payments.PlanChange(body.decode(), "pro", "active", "sub_1") if headers.get("x-signature") == "good" else None

    app.state.payments = Pay()
    me = asha.get("/auth/me").json()["id"]
    assert asha.post("/subscription/checkout", json={"plan": "pro"}).json()["url"] == "https://pay.example/pro"
    assert asha.get("/usage").json()["plan"] == "free"
    assert code(asha.post("/subscription/webhook", content=me)) == "invalid_signature"
    assert asha.post("/subscription/webhook", content=me, headers={"x-signature": "good"}).status_code == 204
    assert asha.get("/usage").json()["plan"] == "pro"


# Documents, settings and isolation


def test_documents(asha):
    d = asha.post("/documents", json={"title": "Plan", "content": "v1"}).json()
    assert asha.put(f"/documents/{d['id']}", json={"title": "Plan", "content": "v2\x00"}).json()["content"] == "v2"
    assert [x["content"] for x in asha.get("/documents", params={"query": "plan"}).json()] == ["v2"]
    assert asha.delete(f"/documents/{d['id']}").status_code == 204
    assert asha.get(f"/documents/{d['id']}").status_code == asha.delete(f"/documents/{d['id']}").status_code == 404


def test_settings(asha, ravi):
    assert asha.get("/settings").json() == {"theme": "system"}
    asha.put("/settings", json={"theme": "dark"})
    asha.put("/settings", json={"theme": "paper"})
    assert asha.get("/settings").json() == {"theme": "paper"} and ravi.get("/settings").json() == {"theme": "system"}
    assert code(asha.put("/settings", json={"theme": "neon"})) == "invalid_input"


def test_one_account_cannot_reach_another(asha, ravi):
    d = asha.post("/documents", json={"title": "Secret", "content": "s"}).json()["id"]
    t = asha.post("/transcriptions", json={"raw_text": "secret"}).json()["id"]
    for r in [
        ravi.get(f"/documents/{d}"),
        ravi.put(f"/documents/{d}", json={"title": "x"}),
        ravi.delete(f"/documents/{d}"),
        ravi.get(f"/transcriptions/{t}"),
        ravi.delete(f"/transcriptions/{t}"),
    ]:
        assert r.status_code == 404
    assert ravi.get("/documents").json() == ravi.get("/transcriptions").json() == []
    assert ravi.get("/sync/pull", params={"transcripts": True}).json()["changes"]["documents"] == []
    # Sending a row with someone else's id makes a row of one's own and leaves theirs alone.
    row = {"id": d, "created_at": at(), "updated_at": at(days=-1), "title": "Mine now", "content": "x", "kind": "document"}
    assert ravi.post("/sync/push", json={"documents": [row]}).json() == {"accepted": 1}
    assert asha.get(f"/documents/{d}").json()["title"] == "Secret" and ravi.get(f"/documents/{d}").json()["title"] == "Mine now"


def test_every_route_needs_an_account(client, app):
    public = {"/health", "/auth/register", "/auth/login", "/auth/refresh", "/auth/logout"}
    checked = 0
    for path, methods in app.openapi()["paths"].items():
        for method in methods:
            if path.removeprefix("/api/v1") in public:
                continue
            app.state.limiter._hits.clear()
            url = path.replace("{", "").replace("}", "")
            assert client.request(method, url).status_code == 401, f"{method} {path}"
            checked += 1
    assert checked > 25


# Sync


def doc(id=None, *, title="Plan", content="v1", updated, deleted=None):
    return {
        "id": id or str(uuid.uuid4()),
        "created_at": at(days=3),
        "updated_at": updated,
        "deleted_at": deleted,
        "title": title,
        "content": content,
        "kind": "document",
    }


def test_sync_between_two_devices(asha):
    d = doc(updated=at(hours=2))
    assert asha.post("/sync/push", json={"documents": [d]}).json() == {"accepted": 1}
    p = asha.get("/sync/pull", params={"since": "0"}).json()
    assert p["changes"]["documents"] == [d] and p["has_more"] is False
    # Older edits lose, newer ones win, and nothing is sent twice.
    asha.post("/sync/push", json={"documents": [d | {"content": "old", "updated_at": at(hours=3)}]})
    assert asha.get("/sync/pull", params={"since": p["cursor"]}).json()["changes"]["documents"] == []
    asha.post("/sync/push", json={"documents": [d | {"content": "v2", "updated_at": at(hours=1)}]})
    p2 = asha.get("/sync/pull", params={"since": p["cursor"]}).json()
    assert [x["content"] for x in p2["changes"]["documents"]] == ["v2"]
    # A deletion travels as an empty row.
    asha.post("/sync/push", json={"documents": [d | {"updated_at": at(), "deleted_at": at()}]})
    gone = asha.get("/sync/pull", params={"since": p2["cursor"]}).json()["changes"]["documents"][0]
    assert gone["deleted_at"] and gone["content"] == gone["title"] == ""
    assert asha.get("/documents").json() == []


def test_deleting_on_the_web_reaches_devices(asha):
    d = doc(updated=at(hours=1))
    asha.post("/sync/push", json={"documents": [d]})
    cursor = asha.get("/sync/pull").json()["cursor"]
    asha.delete(f"/documents/{d['id']}")
    [row] = asha.get("/sync/pull", params={"since": cursor}).json()["changes"]["documents"]
    assert row["deleted_at"] and row["updated_at"] > d["updated_at"]


def test_sync_pages_without_losing_rows(asha):
    docs = [doc(title=f"d{i}", updated=at(minutes=i)) for i in range(450)]
    terms = [{"id": str(uuid.uuid4()), "created_at": at(), "updated_at": at(), "term": f"t{i}", "aliases": ["x"]} for i in range(30)]
    assert asha.post("/sync/push", json={"documents": docs, "personal_dictionary": terms}).json() == {"accepted": 480}
    got, cursor, pages = [], "0", 0
    while True:
        p = asha.get("/sync/pull", params={"since": cursor}).json()
        got += [r["id"] for rows in p["changes"].values() for r in rows]
        cursor, pages = p["cursor"], pages + 1
        if not p["has_more"]:
            break
    assert pages == 3 and sorted(got) == sorted(r["id"] for r in docs + terms)


def test_transcripts_sync_only_when_asked(asha):
    t = {"id": str(uuid.uuid4()), "created_at": at(days=1), "updated_at": at(days=1), "raw_text": "a", "final_text": "A", "mode": "clean", "language": None, "segments": [{"start_ms": 0, "end_ms": 5, "text": "a"}], "provider": "p", "model": "m", "word_count": 1, "duration_ms": 5, "target_app": None}  # fmt: skip
    old = t | {"id": str(uuid.uuid4()), "created_at": at(days=60)}
    # The Free plan keeps 30 days.
    assert asha.post("/sync/push", json={"transcriptions": [t, old]}).json() == {"accepted": 1}
    assert asha.get("/sync/pull").json()["changes"]["transcriptions"] == []
    [row] = asha.get("/sync/pull", params={"transcripts": True}).json()["changes"]["transcriptions"]
    assert row == t | {"deleted_at": None}


def test_a_wrong_clock_does_not_win_forever(asha):
    d = doc(updated="2099-01-01T00:00:00.000000Z")
    asha.post("/sync/push", json={"documents": [d]})
    assert asha.get(f"/documents/{d['id']}").json()["updated_at"] < at(days=-2)


def test_parallel_pushes_get_their_own_numbers(asha, app):
    push = lambda n: asha.post("/sync/push", json={"documents": [doc(title=str(n), updated=at()) for _ in range(20)]}).raise_for_status()  # noqa: E731
    threads = [threading.Thread(target=push, args=(n,)) for n in range(6)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    with app.state.sessions() as db:
        assert sorted(db.scalars(text("SELECT rev FROM documents"))) == list(range(1, 121))


# Teams


def test_workspaces(signup, app):
    asha, ravi, meera = signup("asha", "business"), signup("ravi"), signup("meera")
    assert code(ravi.post("/workspaces", json={"name": "Mine"})) == "plan_required"
    w = asha.post("/workspaces", json={"name": "Support"}).json()["id"]
    assert code(asha.post(f"/workspaces/{w}/members", json={"email": "nobody@example.com"})) == "no_such_account"
    asha.post(f"/workspaces/{w}/members", json={"email": "ravi@example.com"})
    assert code(asha.post(f"/workspaces/{w}/members", json={"email": "ravi@example.com"})) == "already_member"
    # Nothing is visible before the invitation is accepted, or to anyone outside.
    template = asha.post(f"/workspaces/{w}/templates", json={"name": "Reply", "mode": "email", "instructions": "Be kind."}).json()
    assert ravi.get(f"/workspaces/{w}/templates").status_code == meera.get(f"/workspaces/{w}/templates").status_code == 404
    assert ravi.get("/workspaces").json()[0]["accepted"] is False
    assert ravi.post(f"/workspaces/{w}/accept").status_code == 204 and meera.post(f"/workspaces/{w}/accept").status_code == 404
    # Members use templates, administrators manage them.
    assert [t["name"] for t in ravi.get(f"/workspaces/{w}/templates").json()] == ["Reply"]
    assert code(ravi.post(f"/workspaces/{w}/templates", json={"name": "x", "mode": "email", "instructions": "y"})) == "not_allowed"
    assert code(ravi.get(f"/workspaces/{w}/usage")) == "not_allowed"
    assert ravi.post(f"/workspaces/{w}/templates/{template['id']}/copy").status_code == 201
    assert [t["name"] for t in ravi.get("/sync/pull").json()["changes"]["templates"]] == ["Reply"]
    ravi.post("/transformations", json={"mode": "clean", "text": "hello"})
    usage = {u["email"]: u for u in asha.get(f"/workspaces/{w}/usage").json()}
    assert usage["ravi@example.com"] == {"email": "ravi@example.com", "transcription_minutes": 0, "transformations": 1}
    # The owner stays, others can leave, and a lapsed plan pauses the workspace.
    me = asha.get("/auth/me").json()["id"]
    assert code(asha.delete(f"/workspaces/{w}/members/{me}")) == "owner"
    set_plan(app, asha, "free")
    assert code(ravi.get(f"/workspaces/{w}/templates")) == "plan_required"
    assert ravi.delete(f"/workspaces/{w}/members/{ravi.get('/auth/me').json()['id']}").status_code == 204
    assert ravi.delete(f"/workspaces/{w}").status_code == 404 and asha.delete(f"/workspaces/{w}").status_code == 204


# The service


def test_health_docs_and_headers(client):
    r = client.get("/api/v1/health")
    assert r.json()["status"] == "ok" and r.headers["x-content-type-options"] == "nosniff" and r.headers["x-request-id"]
    assert client.get("/api/v1/docs").status_code == 200
    paths = client.get("/api/v1/openapi.json").json()["paths"]
    assert {
        "/api/v1/transcriptions",
        "/api/v1/transcriptions/upload",
        "/api/v1/transformations",
        "/api/v1/documents",
        "/api/v1/usage",
        "/api/v1/settings",
    } <= set(paths)
    assert code(client.get("/api/v1/nothing")) == "not_found"


def test_only_listed_sites_may_call_the_api(client):
    ask = lambda origin: client.options("/api/v1/usage", headers={"Origin": origin, "Access-Control-Request-Method": "GET"}).headers  # noqa: E731
    assert ask("http://localhost:5173")["access-control-allow-origin"] == "http://localhost:5173"
    assert "access-control-allow-origin" not in ask("https://evil.example")


def test_a_body_without_a_length_is_refused(client):
    assert code(client.post("/api/v1/auth/login", content=iter([b"{}"]))) == "length_required"


def test_a_crash_shows_no_details(client, app, asha, ai):
    ai.error = RuntimeError("password=hunter2")
    r = asha.post("/transformations", json={"mode": "clean", "text": "hi"})
    assert r.status_code == 500 and code(r) == "internal_error" and "hunter2" not in r.text
    assert asha.get("/usage").json()["used"]["transformations"] == 0


def test_logs_hold_no_private_text(asha, client):
    import logging

    out = io.StringIO()
    h = logging.StreamHandler(out)
    logging.getLogger("voiceflow").addHandler(h)
    asha.post("/documents", json={"title": "Secret title", "content": "secret words"})
    asha.get("/documents", params={"query": "secretquery"})
    client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": "secret-password"})
    logging.getLogger("voiceflow").removeHandler(h)
    assert "/api/v1/documents" in out.getvalue() and "ecret" not in out.getvalue() and "asha@" not in out.getvalue()


def test_production_refuses_unsafe_settings():
    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(env="production")
    with pytest.raises(ValueError, match="CORS"):
        Settings(env="production", secret_key="x" * 40, cors_origins="*")
    assert Settings(database_url="postgres://u@h/d").database_url == "postgresql+psycopg://u@h/d"


def test_forwarded_addresses_are_believed_only_behind_a_proxy(config):
    from voiceflow_api.deps import client_ip

    class Req:
        headers = {"x-forwarded-for": "6.6.6.6, 1.2.3.4"}  # noqa: RUF012
        client = type("C", (), {"host": "10.0.0.1"})

    r = Req()
    r.app = type("A", (), {"state": type("S", (), {"settings": config})})
    assert client_ip(r) == "10.0.0.1"
    r.app.state.settings = config.model_copy(update={"trust_proxy": True})
    assert client_ip(r) == "1.2.3.4"


def test_cleanup_deletes_only_what_expired(app, asha, signup):
    pro = signup("ravi", "pro")
    for who in (asha, pro):
        for t in ("old", "new"):
            who.post("/transcriptions", json={"raw_text": t})
    with app.state.sessions() as db:
        for t in db.scalars(select(Transcription).where(Transcription.raw_text == "old")):
            t.created_at = datetime.now(UTC) - timedelta(days=45)
        db.commit()
        assert [t["raw_text"] for t in asha.get("/transcriptions").json()] == ["new"]
        assert cleanup.run(db)["expired_transcripts"] == 1
    assert len(asha.get("/transcriptions").json()) == 1 and len(pro.get("/transcriptions").json()) == 2


def test_admin_command(monkeypatch, config, asha, capsys):
    monkeypatch.setattr(cli, "get_settings", lambda: config)
    assert cli.main(["migrate"]) == 0
    assert cli.main(["set-plan", "ASHA@example.com", "pro"]) == 0 and asha.get("/usage").json()["plan"] == "pro"
    assert cli.main(["set-plan", "nobody@example.com", "pro"]) == 1
    assert cli.main(["accounts"]) == 0 and "asha@example.com\tpro" in capsys.readouterr().out
    assert cli.main(["cleanup"]) == 0
    assert [e["action"] for e in asha.get("/account/activity").json()] == ["plan_changed", "account_created"]


def test_admin_can_help_with_a_forgotten_password(monkeypatch, config, client, asha, capsys):
    monkeypatch.setattr(cli, "get_settings", lambda: config)
    assert cli.main(["reset-password", "asha@example.com"]) == 0
    new = capsys.readouterr().out.splitlines()[0].rsplit(" ", 1)[1]
    login = lambda password: client.post("/api/v1/auth/login", json={"email": "asha@example.com", "password": password})  # noqa: E731
    assert login(PASSWORD).status_code == 401 and login(new).status_code == 200
    # Other devices are signed out, because the old password may be known to someone else.
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": asha.tokens["refresh_token"]}).status_code == 401


def test_models_and_migrations_agree(database):
    from alembic import command as alembic

    from voiceflow_api.cli import alembic_config

    alembic.check(alembic_config(database))
