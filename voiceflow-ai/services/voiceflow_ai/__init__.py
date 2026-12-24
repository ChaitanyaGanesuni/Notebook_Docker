"""Turns dictation into finished text. The desktop's Rust engine follows the same definitions and test cases."""

from .catalog import CATALOG, Catalog, Mode, UnknownChoice
from .engine import Output, Request, build_prompt, run
from .providers import AiError, ChatModel, OpenAiChat

__all__ = ["CATALOG", "AiError", "Catalog", "ChatModel", "Mode", "OpenAiChat", "Output", "Request", "UnknownChoice", "build_prompt", "run"]
