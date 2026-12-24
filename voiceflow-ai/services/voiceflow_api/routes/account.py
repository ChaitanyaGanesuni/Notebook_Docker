"""Usage, plans, settings, activity and leaving."""

from dataclasses import asdict

from fastapi import APIRouter, Request
from sqlalchemy import select

from .. import payments, plans, security
from ..deps import CurrentUser, Db, audit, limit_ip, limit_user
from ..errors import ApiError
from ..models import AuditEvent, UserSettings, utcnow
from ..schemas import Activity, CheckoutIn, CheckoutOut, DeleteAccount, Limits, PlanOut, Preferences, Usage, Used

router = APIRouter()


@router.get("/usage", tags=["Usage and plans"])
def usage(user: CurrentUser, db: Db, request: Request) -> Usage:
    pay = request.app.state.payments
    s = plans.subscription(db, user.id)
    start, end = plans.period()
    return Usage(
        plan=plans.plan_of(db, user.id).id,
        status=s.status if s else "active",
        period_start=start,
        period_end=end,
        used=Used(**plans.used(db, user.id)),
        plans=[
            PlanOut(
                id=p.id,
                name=p.name,
                limits=Limits(**{k: v for k, v in asdict(p).items() if k not in ("id", "name")}),
                price=pay.price(p.id) if pay else None,
            )
            for p in plans.PLANS.values()
        ],
        payments_available=pay is not None,
    )


@router.post("/subscription/checkout", tags=["Usage and plans"], dependencies=[limit_user("checkout", 10)])
def checkout(body: CheckoutIn, user: CurrentUser, request: Request) -> CheckoutOut:
    """Starts a payment. The plan changes only after the payment provider confirms it."""
    pay = request.app.state.payments
    if pay is None:
        raise payments.not_configured()
    return CheckoutOut(url=pay.checkout_url(user, body.plan))


@router.post("/subscription/webhook", status_code=204, tags=["Usage and plans"], include_in_schema=False)
async def webhook(request: Request) -> None:
    pay = request.app.state.payments
    if pay is None:
        raise payments.not_configured()
    change = pay.verify_webhook(await request.body(), dict(request.headers))
    if change is None:
        raise ApiError(400, "invalid_signature", "This message is not from the payment provider.")
    with request.app.state.sessions() as db:
        payments.apply_event(db, pay, change)
        db.commit()


@router.get("/settings", tags=["Settings"])
def get_settings(user: CurrentUser, db: Db) -> Preferences:
    row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    return Preferences.model_validate(row.data if row else {})


@router.put("/settings", tags=["Settings"])
def put_settings(body: Preferences, user: CurrentUser, db: Db) -> Preferences:
    security.lock_account(db, user.id)
    row = db.scalar(select(UserSettings).where(UserSettings.user_id == user.id))
    if row is None:
        db.add(UserSettings(user_id=user.id, data=body.model_dump()))
    else:
        row.data, row.updated_at = body.model_dump(), utcnow()
    db.commit()
    return body


@router.get("/account/activity", tags=["Accounts"])
def activity(user: CurrentUser, db: Db) -> list[Activity]:
    """The latest sign-ins and changes to the account."""
    rows = db.scalars(select(AuditEvent).where(AuditEvent.user_id == user.id).order_by(AuditEvent.created_at.desc()).limit(50))
    return [Activity.model_validate(r) for r in rows]


@router.post("/account/delete", status_code=204, tags=["Accounts"], dependencies=[limit_ip("delete", 5, 300)])
def delete_account(body: DeleteAccount, user: CurrentUser, db: Db) -> None:
    """Deletes the account and everything stored for it at once. What is on the user's computers stays there."""
    if not security.check_password(user, body.password):
        audit(db, user.id, "account_delete_refused")
        db.commit()
        raise ApiError(422, "wrong_password", "The password is wrong.")
    db.delete(user)
    db.commit()
