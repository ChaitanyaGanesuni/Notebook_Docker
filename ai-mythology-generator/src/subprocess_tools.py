"""Runs a slow helper program, reads what it prints line by line and stops it when nothing happens any more."""

import logging
import queue
import subprocess
import threading
from collections.abc import Callable
from pathlib import Path

from src.errors import MediaError, ProviderUnavailableError, TransientError

logger = logging.getLogger(__name__)


def run_tool(name: str, command: list[str], timeout: float, on_line: Callable[[str], bool], cwd: Path | None = None) -> None:
    """`on_line` returns True for a line it understood; the others are kept to explain a failure.

    It may raise, for example because the user pressed Stop: the program is then ended before the exception goes on.
    `timeout` is the longest silence allowed, not the whole running time.
    """
    try:
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", cwd=cwd)
    except OSError as exc:
        raise ProviderUnavailableError(f"{name} does not start: {exc}") from exc
    lines: queue.Queue[str | None] = queue.Queue()

    def read() -> None:
        for line in process.stdout:
            lines.put(line.rstrip())
        lines.put(None)

    threading.Thread(target=read, daemon=True).start()
    log: list[str] = []
    try:
        while (line := lines.get(timeout=timeout)) is not None:
            if line and not on_line(line):
                log = [*log[-30:], line]
        process.wait(timeout=30)
    except (queue.Empty, subprocess.TimeoutExpired) as exc:
        raise TransientError(f"{name} produced nothing for {timeout:.0f} s and was stopped.") from exc
    finally:
        if process.poll() is None:
            process.kill()
        process.wait()
    if process.returncode:
        reason = next((entry for entry in reversed(log) if "Error" in entry), log[-1] if log else "no message")
        logger.error("%s failed:\n%s", name, "\n".join(log))
        if process.returncode in (-9, 137):
            raise TransientError(f"{name} was stopped by the system, most likely because memory ran out.")
        raise MediaError(f"{name} failed: {reason}")
