"""Payments. No provider is set up, so checkout says so. Nothing here pretends that a payment succeeded.

To add one, implement PaymentProvider and return it from `get_payments`. A plan may change only in
`apply_event`, after the provider's webhook signature was verified, never when a browser returns from checkout.
"""

import uuid
from dataclasses import dataclass
from typing import Protocol

from sqlalchemy.orm import Session

from .errors import ApiError
from .models import Subscription, User, utcnow
from .plans import PLANS, subscription


@dataclass(frozen=True)
class PlanChange:
    user_id: str
    plan: str
    status: str
    provider_ref: str


class PaymentProvider(Protocol):
    name: str

    def price(self, plan: str) -> str | None: ...
    def checkout_url(self, user: User, plan: str) -> str: ...
    def verify_webhook(self, body: bytes, headers: dict[str, str]) -> PlanChange | None: ...


def get_payments() -> PaymentProvider | None:
    return None


def not_configured() -> ApiError:
    return ApiError(
        503, "payment_provider_not_configured", "This server does not take payments. Ask its administrator to change your plan."
    )


def set_plan(db: Session, user: User, plan: str, status: str = "active", provider: str | None = None, ref: str | None = None) -> None:
    if plan not in PLANS:
        raise ApiError(422, "invalid_input", f"There is no “{plan}” plan.")
    s = subscription(db, user.id)
    if s is None:
        s = Subscription(user_id=user.id)
        db.add(s)
    s.plan, s.status, s.provider, s.provider_ref, s.updated_at = plan, status, provider, ref, utcnow()


def apply_event(db: Session, provider: PaymentProvider, change: PlanChange) -> None:
    user = db.get(User, uuid.UUID(change.user_id))
    if user:
        set_plan(db, user, change.plan, change.status, provider.name, change.provider_ref)
