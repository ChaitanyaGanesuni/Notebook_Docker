"""Each test gets an empty database, built by the real migrations. SQLite is the default. Set
VOICEFLOW_TEST_DATABASE_URL to a PostgreSQL server to run the same tests there."""

import os
import shutil
import uuid

import numpy as np
import pytest
from alembic import command
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from voiceflow_ai.providers import AiError
from voiceflow_api.cli import alembic_config
from voiceflow_api.config import Settings
from voiceflow_api.main import create_app
from voiceflow_stt import Segment, Transcript

PASSWORD = "correct horse battery"
SERVER = os.environ.get("VOICEFLOW_TEST_DATABASE_URL")


@pytest.fixture(scope="session")
def template(tmp_path_factory):
    if not SERVER:
        path = tmp_path_factory.mktemp("db") / "template.db"
        command.upgrade(alembic_config(f"sqlite:///{path}"), "head")
        yield path
        return
    name = f"vf_test_{uuid.uuid4().hex[:10]}"
    admin = create_engine(Settings(database_url=f"{SERVER}/postgres").database_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as c:
        c.execute(text(f"CREATE DATABASE {name}"))
    url = Settings(database_url=f"{SERVER}/{name}").database_url
    command.upgrade(alembic_config(url), "head")
    yield url
    with admin.connect() as c:
        c.execute(text(f"DROP DATABASE {name} WITH (FORCE)"))


@pytest.fixture
def database(template, tmp_path):
    if not SERVER:
        shutil.copy(template, tmp_path / "test.db")
        return f"sqlite:///{tmp_path}/test.db"
    engine = create_engine(template)
    with engine.begin() as c:
        c.execute(text("TRUNCATE users CASCADE"))
    engine.dispose()
    return template


class FakeStt:
    """Stands in for a speech service, which these tests cannot call."""

    name, model, max_seconds = "Test speech", "test-1", 600

    def __init__(self):
        self.calls, self.error, self.during = [], None, None

    def transcribe(self, samples, language, vocabulary):
        self.calls.append((len(samples), language, vocabulary))
        if self.during:
            self.during()
        if self.error:
            raise self.error
        return Transcript("send the report to Priya", language or "en", [Segment(0, 1500, " send the report to Priya")], self.model)


class FakeAi:
    name, model = "Test AI", "test-2"

    def __init__(self):
        self.calls, self.answer, self.error = [], "Send the report to Priya.", None

    def complete(self, system, user):
        self.calls.append((system, user))
        if self.error:
            raise self.error
        return self.answer


class Account:
    def __init__(self, client, email, tokens):
        self.client, self.email, self.tokens = client, email, tokens

    def __getattr__(self, method):
        call = getattr(self.client, method)
        return lambda path, **kw: call(
            f"/api/v1{path}", headers={"Authorization": f"Bearer {self.tokens['access_token']}"} | kw.pop("headers", {}), **kw
        )


@pytest.fixture
def stt():
    return FakeStt()


@pytest.fixture
def ai():
    return FakeAi()


@pytest.fixture
def config(database):
    return Settings(database_url=database, max_upload_mb=3, max_audio_minutes=2)


@pytest.fixture
def app(config, stt, ai):
    return create_app(config, stt=stt, llm=ai)


@pytest.fixture
def client(app):
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture
def signup(client, app):
    def make(name="asha", plan=None):
        app.state.limiter._hits.clear()
        r = client.post("/api/v1/auth/register", json={"email": f"{name}@example.com", "password": PASSWORD})
        assert r.status_code == 201, r.text
        account = Account(client, f"{name}@example.com", r.json())
        if plan:
            set_plan(app, account, plan)
        return account

    return make


def set_plan(app, account, plan):
    from sqlalchemy import select

    from voiceflow_api import payments
    from voiceflow_api.models import User

    with app.state.sessions() as db:
        payments.set_plan(db, db.scalar(select(User).where(User.email == account.email)), plan)
        db.commit()


@pytest.fixture
def asha(signup):
    return signup("asha")


@pytest.fixture
def ravi(signup):
    return signup("ravi")


def tone(seconds: float, gaps: bool = True) -> np.ndarray:
    """A sound that has the loud and quiet parts of speech."""
    t = np.arange(int(seconds * 16_000)) / 16_000
    voice = np.sin(2 * np.pi * 180 * t) * 0.3 + np.random.default_rng(1).normal(0, 0.002, len(t))
    if gaps:
        voice *= (np.sin(2 * np.pi * 1.3 * t) > -0.3) * 0.98 + 0.02
    return (voice * 32767).astype(np.int16)


def code(r) -> str:
    return r.json()["error"]["code"]


busy = AiError("provider_error", "The service had a problem.")
