"""The routes of /api/v1."""

from fastapi import APIRouter

from . import account, auth, documents, speech, sync, workspaces

router = APIRouter()
for module in (auth, account, speech, documents, sync, workspaces):
    router.include_router(module.router)
