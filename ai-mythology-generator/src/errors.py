"""Exceptions shared by the pipeline.

The orchestrator retries only `TransientError`. Everything else needs a person to change something.
"""


class AppError(Exception):
    """Base class. The message is shown to the user as written."""


class TransientError(AppError):
    """A failure that may go away on its own, such as a dropped connection."""


class InputError(AppError):
    """The request or an edited story/scene is not usable."""


class ProviderUnavailableError(AppError):
    """A selected provider is not installed, not running or missing a model."""


class MissingVoiceModelError(ProviderUnavailableError):
    """The requested narration voice is not installed."""


class NarrationTooLongError(AppError):
    """The narration cannot fit the requested duration at a natural speed."""


class MediaError(AppError):
    """FFmpeg failed or produced an invalid file."""


class JobCancelledError(AppError):
    """The user asked for the job to stop."""


class JobBusyError(AppError):
    """Another worker is already running this job."""
