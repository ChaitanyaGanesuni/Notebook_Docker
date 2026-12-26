"""Command line: python -m src.main <command>. The dashboard uses the same functions."""

import argparse
import logging
import subprocess
import sys
from pathlib import Path

from src.config import PROJECT_ROOT, load_settings
from src.container import App, build_app
from src.errors import AppError, InputError
from src.ffmpeg_utils import ffmpeg_version
from src.film_cutter import load_film
from src.hardware import detect_hardware
from src.logging_setup import setup_logging
from src.models import AssetKind, Job, JobConfig, JobStatus, Language, StoryCategory
from src.moving_camera import bake, load_moves


def environment_checks(app: App) -> list[tuple[str, bool | None, str]]:
    """(item, works, details); None means optional and not set up."""
    hardware = detect_hardware()
    version = ffmpeg_version()
    checks: list[tuple[str, bool | None, str]] = [
        ("Python", sys.version_info >= (3, 12), sys.version.split()[0]),
        ("FFmpeg", version is not None, version or "Not found. Install FFmpeg and add it to PATH."),
        ("Computer", True, f"{hardware.os}, {hardware.cpu_threads} CPU threads, {hardware.ram_total_mb / 1024:.0f} GB RAM"),
        ("NVIDIA GPU", True if hardware.gpu else None,
         f"{hardware.gpu.name}, {hardware.gpu.vram_total_mb} MB" if hardware.gpu else "None found; everything except AI images still works"),
        ("Subtitle font", app.settings.font_path.exists(), app.settings.subtitles.font_name),
    ]
    for language in Language:
        voices = app.piper.list_voices(language)
        checks.append((f"{language.label} voice", True if voices else None,
                       ", ".join(v.voice_id for v in voices) or "None installed. See: python -m src.main voices"))
    optional = (("3D scenes (Blender)", app.blender.check_available), ("Realistic film", lambda: app.film.check(motion=True)),
                ("Acted voices", lambda: app.studio_voice.resolve_voice(Language.HINDI, None)), ("AI images (ComfyUI)", app.comfyui.check_available), ("AI video (Wan 2.1)", app.wan.check_available),
                ("Local language model", app.local_llm.check_available))
    for label, check in optional:
        try:
            check()
            checks.append((label, True, "Ready"))
        except AppError as exc:
            checks.append((label, None, str(exc)))
    return checks


def start_worker(app: App, job_id: str, until: JobStatus = JobStatus.QUALITY_CHECK) -> subprocess.Popen:
    """Produce a video in its own process, so closing or sleeping the browser does not stop it."""
    log = app.settings.data_path("data/worker.log")
    log.parent.mkdir(parents=True, exist_ok=True)
    detach = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW} if sys.platform == "win32" \
        else {"start_new_session": True}
    with log.open("w", encoding="utf-8") as output:
        return subprocess.Popen([sys.executable, "-m", "src.main", "run", job_id, "--until", until.value], cwd=PROJECT_ROOT,
                                stdin=subprocess.DEVNULL, stdout=output, stderr=subprocess.STDOUT, **detach)


def _print_story(job: Job) -> None:
    print(f"\n{job.story.title}\n{job.story.source_note}\n")
    for number, beat in enumerate(job.story.beats, 1):
        print(f"{number}. {f'[{beat.speaker}] ' if beat.speaker else ''}{beat.narration}")
    for warning in job.story.warnings:
        print(f"! {warning}")


def _report(app: App, job: Job) -> int:
    for warning in job.warnings:
        print(f"! {warning}")
    if job.error:
        print(f"FAILED in {job.failed_stage}: {job.error}\nFix the problem, then run: python -m src.main run {job.job_id}")
        return 1
    video = app.store.get(job.job_id, AssetKind.VIDEO)
    print(f"{job.status} ({job.progress:.0f}%)" + (f"\nVideo: {app.store.absolute(video)}" if job.status == JobStatus.COMPLETED else ""))
    return 0


def _make(app: App, args: argparse.Namespace) -> int:
    defaults = app.settings.defaults
    images, animation = app.default_look()
    if args.images:  # a chosen picture source also decides the matching animation, unless that was chosen too
        images, animation = args.images, args.images if args.images in ("blender", "film") else "ffmpeg"
    config = JobConfig(
        topic=args.topic, language=args.language or defaults.language, duration_seconds=args.duration or defaults.duration_seconds,
        scene_count=args.scenes or defaults.scene_count, category=args.category, shots_per_scene=args.shots,
        visual_style=args.style, narration_style=args.narration, image_provider=images,
        animation_mode=args.animation or animation, voice_provider=args.voice or defaults.voice_provider,
        voice_id=args.voice_id, render_profile=args.quality or defaults.render_profile, seed=args.seed, music=args.music,
        show_title=args.title, show_cta=args.cta)
    job = app.orchestrator.create_job(config)
    job = app.orchestrator.generate_story(job.job_id, args.template)
    print(f"Job: {job.job_id}")
    _print_story(job)
    if not args.approve:
        print(f"\nIf you like this story: python -m src.main approve {job.job_id} && python -m src.main run {job.job_id}")
        return 0
    app.orchestrator.approve_story(job.job_id)
    return _report(app, app.orchestrator.run(job.job_id))


def _voices(app: App, args: argparse.Namespace) -> int:
    from providers.tts_provider import install_voice, voice_catalogue

    if args.install:
        print(f"Downloading {args.install} ...")
        print(f"Installed: {install_voice(args.install, app.piper.model_dir)}")
        return 0
    installed = {v.voice_id for v in app.piper.list_voices()}
    monetise = {"yes": "OK for monetised videos", "no": "NOT for monetised videos", "check": "read the licence before monetising"}
    for voice in voice_catalogue().values():
        mark = "installed" if voice["voice_id"] in installed else f"{voice['size_mb']} MB"
        print(f"{voice['voice_id']:26} {mark:10} {voice['description']}: {monetise[voice['commercial']]}. {voice['licence']}")
    return 0


def _dashboard(app: App, args: argparse.Namespace) -> int:
    address = "0.0.0.0" if args.lan else "127.0.0.1"
    if args.lan:
        print("Anyone on this network can open the dashboard. Use --lan only on a network you trust.")
    print(f"Dashboard: http://{'<this computer>' if args.lan else address}:{args.port}   (press Ctrl+C to stop)", flush=True)
    command = [sys.executable, "-m", "streamlit", "run", str(PROJECT_ROOT / "dashboard" / "app.py"), "--server.address", address,
               "--server.port", str(args.port), "--server.headless", "true" if args.lan else "false", "--browser.gatherUsageStats", "false"]
    return subprocess.call(command, cwd=PROJECT_ROOT)


def _cut(app: App, args: argparse.Namespace) -> int:
    film = load_film(args.film)
    target = args.output or app.settings.data_path("output/films") / f"{args.film.stem}.mp4"
    report = app.cutter.cut(film, args.clips, target, args.quality, lambda share, step: print(f"{share:4.0%} {step}", flush=True))
    for warning in report.warnings:
        print(f"Warning: {warning}")
    print(f"{report.video} ({report.seconds:.1f} s, {report.loudness:.1f} LUFS)")
    return 0


def _move(args: argparse.Namespace) -> int:
    moves = load_moves(args.moves)
    if unknown := set(args.only or ()) - {m.name for m in moves}:
        raise InputError(f"There is no move called {', '.join(sorted(unknown))} in {args.moves.name}.")
    for wanted in moves:
        if not args.only or wanted.name in args.only:
            print(f"{bake(wanted, args.clips, args.clips / f'{wanted.name}.mp4')} ({wanted.seconds:.2f} s)", flush=True)
    return 0


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m src.main", description="Topic in, narrated mythology short out.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("doctor", help="check what is installed")
    commands.add_parser("list", help="show all videos")
    make = commands.add_parser("make", help="write a story and, with --approve, produce the video")
    make.add_argument("topic")
    make.add_argument("--approve", action="store_true", help="accept the story without reviewing it")
    make.add_argument("--language", choices=list(Language))
    make.add_argument("--duration", type=int, help="30 to 90 seconds")
    make.add_argument("--scenes", type=int, help="6 to 12")
    make.add_argument("--shots", type=int, default=JobConfig.model_fields["shots_per_scene"].default, help="shots per scene, 1 to 3")
    make.add_argument("--category", type=StoryCategory, choices=list(StoryCategory))
    make.add_argument("--template", help="use this built-in story")
    make.add_argument("--style", default="golden_temple")
    make.add_argument("--narration", default="storyteller")
    make.add_argument("--images", choices=["mock", "blender", "comfyui", "film"], help="film: realistic pictures and motion")
    make.add_argument("--animation", choices=["ffmpeg", "blender", "wan", "film"])
    make.add_argument("--voice", choices=["piper", "studio", "placeholder"], help="studio: acted voices, one for every character")
    make.add_argument("--voice-id")
    make.add_argument("--music", default="cinematic", help="cinematic, procedural, none, or a file name in assets/music")
    make.add_argument("--quality", choices=["draft", "preview", "final"])
    make.add_argument("--seed", type=int, default=JobConfig.model_fields["seed"].default)
    make.add_argument("--title", action="store_true", help="show the title at the start")
    make.add_argument("--cta", action="store_true", help="show the call to action at the end")
    for name, text in (("story", "print the story"), ("approve", "approve the story"), ("run", "produce or resume")):
        command = commands.add_parser(name, help=text)
        command.add_argument("job_id")
        if name == "run":
            command.add_argument("--until", type=JobStatus, default=JobStatus.QUALITY_CHECK)
    cut = commands.add_parser("cut", help="turn your own clips into a finished video, following a film file")
    cut.add_argument("film", type=Path, help="for example config/films/nandanar.yaml")
    cut.add_argument("--clips", type=Path, required=True, help="folder with the clips, music and recordings the film file names")
    cut.add_argument("--output", type=Path, help="the finished MP4")
    cut.add_argument("--quality", choices=["draft", "preview", "final"], default="final")
    move = commands.add_parser("move", help="bake camera flights, tilts, shakes and slow motion into your own clips")
    move.add_argument("moves", type=Path, help="for example config/moves/shikari.yaml")
    move.add_argument("--clips", type=Path, required=True, help="folder with the clips; the new ones are written there, too")
    move.add_argument("--only", nargs="+", metavar="NAME", help="bake only these")
    voices = commands.add_parser("voices", help="list narration voices and their licences")
    voices.add_argument("--install", metavar="VOICE")
    commands.add_parser("wan-test", help="render a few Wan 2.1 frames to see whether this computer can")
    dashboard = commands.add_parser("dashboard", help="open the dashboard")
    dashboard.add_argument("--lan", action="store_true", help="allow phones on the same network")
    dashboard.add_argument("--port", type=int, default=8501)
    return parser


def _run(app: App, args: argparse.Namespace) -> int:
    match args.command:
        case "doctor":
            for label, works, details in environment_checks(app):
                print(f"{'OK ' if works else '-- ' if works is None else 'NO '} {label:22} {details}")
            return 0
        case "list":
            for job in app.db.list_jobs():
                print(f"{job.job_id}  {job.status:20} {job.progress:3.0f}%  {job.config.topic}")
            return 0
        case "make":
            return _make(app, args)
        case "story":
            job = app.orchestrator.job(args.job_id)
            if job.story is None:
                raise InputError("This video has no story yet.")
            _print_story(job)
            return 0
        case "approve":
            app.orchestrator.approve_story(args.job_id)
            return 0
        case "run":
            return _report(app, app.orchestrator.run(args.job_id, args.until))
        case "cut":
            return _cut(app, args)
        case "move":
            return _move(args)
        case "voices":
            return _voices(app, args)
        case "wan-test":
            report = app.wan.run_hardware_test()
            print(f"PASSED: {report['frames']} frames in {report['seconds']} s" if report["passed"] else f"FAILED: {report['error']}")
            return 0 if report["passed"] else 1
        case "dashboard":
            return _dashboard(app, args)
    raise AssertionError(args.command)


def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # Windows consoles default to a code page without Hindi
    args = _parser().parse_args(argv)
    settings = load_settings()
    setup_logging(settings.log_level, settings.data_path("data/app.log"))
    try:
        return _run(build_app(settings), args)
    except (AppError, ValueError) as exc:
        logging.getLogger(__name__).debug("Command failed", exc_info=True)
        print(f"Error: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
