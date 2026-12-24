"""Teams: members, shared templates and usage. An administrator sees how much a member used, never what they said."""

import uuid

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.orm import Session

from voiceflow_ai.catalog import CATALOG

from .. import plans, security
from ..deps import CurrentUser, Db, audit, limit_user
from ..errors import ApiError, not_found
from ..models import Template, User, Workspace, WorkspaceMember, WorkspaceTemplate, utcnow
from ..schemas import MemberIn, MemberOut, MemberUsage, RoleIn, TemplateIn, TemplateOut, WorkspaceIn, WorkspaceOut

router = APIRouter(prefix="/workspaces", tags=["Teams"])


def _enter(db: Session, user: User, id: uuid.UUID, *, admin: bool = False) -> tuple[Workspace, WorkspaceMember]:
    """A workspace that the user is in. To everyone else it does not exist."""
    member = db.get(WorkspaceMember, (id, user.id))
    if member is None or not member.accepted:
        raise not_found("That workspace")
    if admin and member.role not in ("owner", "admin"):
        raise ApiError(403, "not_allowed", "Only an administrator of this workspace can do that.")
    ws = db.get_one(Workspace, id)
    if not plans.plan_of(db, ws.owner_id).workspaces:
        raise ApiError(402, "plan_required", "This workspace is paused, because its owner no longer has the Business plan.")
    return ws, member


def _show(ws: Workspace, m: WorkspaceMember) -> WorkspaceOut:
    return WorkspaceOut(id=ws.id, name=ws.name, role=m.role, accepted=m.accepted, created_at=ws.created_at)


def _member(db: Session, id: uuid.UUID, user_id: uuid.UUID) -> WorkspaceMember:
    m = db.get(WorkspaceMember, (id, user_id))
    if m is None:
        raise not_found("That member")
    return m


@router.get("")
def mine(user: CurrentUser, db: Db) -> list[WorkspaceOut]:
    """The user's workspaces, and invitations that are not accepted yet."""
    q = select(Workspace, WorkspaceMember).join(WorkspaceMember).where(WorkspaceMember.user_id == user.id).order_by(Workspace.name)
    return [_show(w, m) for w, m in db.execute(q)]


@router.post("", status_code=201, dependencies=[limit_user("workspace", 10)])
def create(body: WorkspaceIn, user: CurrentUser, db: Db) -> WorkspaceOut:
    if not plans.plan_of(db, user.id).workspaces:
        raise ApiError(402, "plan_required", "Team workspaces are part of the Business plan.")
    ws = Workspace(name=body.name, owner_id=user.id)
    db.add(ws)
    db.flush()
    m = WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner", accepted=True)
    db.add(m)
    audit(db, user.id, "workspace_created", body.name)
    db.commit()
    return _show(ws, m)


@router.delete("/{id}", status_code=204)
def remove(id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    ws = db.get(Workspace, id)
    if ws is None or ws.owner_id != user.id:
        raise not_found("That workspace")
    db.delete(ws)
    audit(db, user.id, "workspace_deleted", ws.name)
    db.commit()


@router.post("/{id}/accept", status_code=204)
def accept(id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    m = db.get(WorkspaceMember, (id, user.id))
    if m is None:
        raise not_found("That invitation")
    m.accepted, m.updated_at = True, utcnow()
    db.commit()


@router.get("/{id}/members")
def members(id: uuid.UUID, user: CurrentUser, db: Db) -> list[MemberOut]:
    _enter(db, user, id)
    q = (
        select(WorkspaceMember, User.email)
        .join(User, User.id == WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == id)
        .order_by(User.email)
    )
    return [MemberOut(user_id=m.user_id, email=email, role=m.role, accepted=m.accepted) for m, email in db.execute(q)]


@router.post("/{id}/members", status_code=201, dependencies=[limit_user("invite", 20)])
def invite(id: uuid.UUID, body: MemberIn, user: CurrentUser, db: Db) -> MemberOut:
    """Invites an existing account. The person has to accept before they are a member."""
    ws, _ = _enter(db, user, id, admin=True)
    other = db.scalar(select(User).where(User.email == body.email))
    if other is None:
        raise ApiError(404, "no_such_account", f"{body.email} has no account on this server yet. Ask them to create one first.")
    if db.get(WorkspaceMember, (id, other.id)):
        raise ApiError(409, "already_member", f"{body.email} is already in this workspace.")
    m = WorkspaceMember(workspace_id=id, user_id=other.id, role=body.role)
    db.add(m)
    audit(db, user.id, "member_invited", f"{body.email} to {ws.name}"[:500])
    db.commit()
    return MemberOut(user_id=other.id, email=other.email, role=m.role, accepted=False)


@router.put("/{id}/members/{user_id}")
def change_role(id: uuid.UUID, user_id: uuid.UUID, body: RoleIn, user: CurrentUser, db: Db) -> MemberOut:
    _enter(db, user, id, admin=True)
    m = _member(db, id, user_id)
    if m.role == "owner":
        raise ApiError(422, "owner", "The owner’s role can’t be changed.")
    m.role, m.updated_at = body.role, utcnow()
    db.commit()
    return MemberOut(user_id=user_id, email=db.get_one(User, user_id).email, role=m.role, accepted=m.accepted)


@router.delete("/{id}/members/{user_id}", status_code=204)
def leave(id: uuid.UUID, user_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    """Removes a member. Everyone can remove themselves, which also declines an invitation."""
    if user_id != user.id:
        _enter(db, user, id, admin=True)
    m = _member(db, id, user_id)
    if m.role == "owner":
        raise ApiError(422, "owner", "The owner can’t leave. Delete the workspace instead.")
    db.delete(m)
    db.commit()


@router.get("/{id}/usage")
def usage(id: uuid.UUID, user: CurrentUser, db: Db) -> list[MemberUsage]:
    """How much each member used this month on this server."""
    _enter(db, user, id, admin=True)
    q = (
        select(User)
        .join(WorkspaceMember, WorkspaceMember.user_id == User.id)
        .where(WorkspaceMember.workspace_id == id, WorkspaceMember.accepted)
    )
    return [MemberUsage(email=u.email, **plans.used(db, u.id)) for u in db.scalars(q.order_by(User.email)).all()]


def _template(db: Session, id: uuid.UUID, template_id: uuid.UUID) -> WorkspaceTemplate:
    t = db.get(WorkspaceTemplate, template_id)
    if t is None or t.workspace_id != id:
        raise not_found("That template")
    return t


@router.get("/{id}/templates")
def templates(id: uuid.UUID, user: CurrentUser, db: Db) -> list[TemplateOut]:
    _enter(db, user, id)
    rows = db.scalars(select(WorkspaceTemplate).where(WorkspaceTemplate.workspace_id == id).order_by(WorkspaceTemplate.name))
    return [TemplateOut.model_validate(t) for t in rows]


@router.post("/{id}/templates", status_code=201, dependencies=[limit_user("write", 120)])
def add_template(id: uuid.UUID, body: TemplateIn, user: CurrentUser, db: Db) -> TemplateOut:
    _enter(db, user, id, admin=True)
    CATALOG.mode(body.mode)
    t = WorkspaceTemplate(workspace_id=id, **body.model_dump())
    db.add(t)
    db.commit()
    return TemplateOut.model_validate(t)


@router.put("/{id}/templates/{template_id}", dependencies=[limit_user("write", 120)])
def edit_template(id: uuid.UUID, template_id: uuid.UUID, body: TemplateIn, user: CurrentUser, db: Db) -> TemplateOut:
    _enter(db, user, id, admin=True)
    CATALOG.mode(body.mode)
    t = _template(db, id, template_id)
    t.name, t.mode, t.instructions, t.updated_at = body.name, body.mode, body.instructions, utcnow()
    db.commit()
    return TemplateOut.model_validate(t)


@router.delete("/{id}/templates/{template_id}", status_code=204)
def remove_template(id: uuid.UUID, template_id: uuid.UUID, user: CurrentUser, db: Db) -> None:
    _enter(db, user, id, admin=True)
    db.delete(_template(db, id, template_id))
    db.commit()


@router.post("/{id}/templates/{template_id}/copy", status_code=201, dependencies=[limit_user("write", 120)])
def copy_template(id: uuid.UUID, template_id: uuid.UUID, user: CurrentUser, db: Db) -> TemplateOut:
    """Adds a shared template to the user's own, which sync to their desktop app."""
    _enter(db, user, id)
    t = _template(db, id, template_id)
    row = Template(user_id=user.id, rev=security.next_rev(db, user.id), name=t.name, mode=t.mode, instructions=t.instructions)
    db.add(row)
    db.commit()
    return TemplateOut.model_validate(row)
