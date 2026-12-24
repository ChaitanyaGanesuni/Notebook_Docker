"""Runs the migrations of the cloud database: `voiceflow-admin migrate`."""

from alembic import context

from voiceflow_api.config import get_settings
from voiceflow_api.db import make_engine
from voiceflow_api.models import Base, UtcDateTime

url = context.config.attributes.get("url") or get_settings().database_url
engine = make_engine(url)


def render_item(kind, obj, _):
    # A migration must not change when the code does.
    return "sa.DateTime(timezone=True)" if kind == "type" and isinstance(obj, UtcDateTime) else False


with engine.connect() as connection:
    context.configure(
        connection=connection,
        target_metadata=Base.metadata,
        render_as_batch=url.startswith("sqlite"),
        compare_type=True,
        render_item=render_item,
    )
    with context.begin_transaction():
        context.run_migrations()
engine.dispose()
