"""Administration from the command line: voiceflow-admin --help"""

import argparse
import secrets
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import select

from . import cleanup, payments, plans, security
from .config import get_settings
from .db import make_engine, make_sessions
from .deps import audit
from .errors import ApiError
from .models import User, utcnow


def alembic_config(url: str) -> Config:
    s = get_settings()
    folder = s.migrations_dir or Path(__file__).resolve().parents[2] / "database" / "cloud"
    c = Config()
    c.set_main_option("script_location", str(folder))
    c.attributes["url"] = url
    return c


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="voiceflow-admin", description="Administers VoiceFlow Cloud.")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("migrate", help="create or update the database tables")
    sub.add_parser("cleanup", help="delete expired data now")
    sub.add_parser("accounts", help="list accounts and their plans")
    sp = sub.add_parser("set-plan", help="change an account's plan, for example after an invoice was paid")
    sp.add_argument("email")
    sp.add_argument("plan", choices=list(plans.PLANS))
    rp = sub.add_parser("reset-password", help="give someone who forgot their password a new one, and sign out their devices")
    rp.add_argument("email")
    a = p.parse_args(argv)
    url = get_settings().database_url
    if a.cmd == "migrate":
        command.upgrade(alembic_config(url), "head")
        print("The database is up to date.")
        return 0
    engine = make_engine(url)
    try:
        with make_sessions(engine)() as db:
            if a.cmd == "cleanup":
                print(cleanup.run(db))
            elif a.cmd == "accounts":
                for u in db.scalars(select(User).order_by(User.email)):
                    print(f"{u.email}\t{plans.plan_of(db, u.id).id}\t{u.created_at:%Y-%m-%d}")
            else:
                user = db.scalar(select(User).where(User.email == a.email.strip().lower()))
                if user is None:
                    print(f"There is no account for {a.email}.", file=sys.stderr)
                    return 1
                if a.cmd == "reset-password":
                    password = secrets.token_urlsafe(12)
                    user.password_hash, user.updated_at = security.hash_password(password), utcnow()
                    security.end_all_sessions(db, user.id)
                    audit(db, user.id, "password_changed", "by the administrator")
                    db.commit()
                    print(f"New password for {user.email}: {password}\nAsk them to change it on the Account page.")
                    return 0
                payments.set_plan(db, user, a.plan, provider="manual")
                audit(db, user.id, "plan_changed", a.plan)
                db.commit()
                print(f"{user.email} now has the {plans.PLANS[a.plan].name} plan.")
    except ApiError as e:
        print(e.message, file=sys.stderr)
        return 1
    finally:
        engine.dispose()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
