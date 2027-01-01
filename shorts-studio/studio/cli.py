"""Command line: `studio <command>`. Run `studio status` to see where every video stands."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import assemble, canva, db, jobs, learn, metrics, paths, prompts, publish, qc, reference, research
from . import story as st


def show(x) -> None:
    print(json.dumps(x, ensure_ascii=False, indent=1, default=str))


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="studio", description="Research, make, approve, publish and learn from original animated Shorts.")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def cmd(name, help, *args):
        p = sub.add_parser(name, help=help)
        for a, k in args:
            p.add_argument(a, **k)
        return p

    slug = ("slug", dict(help="project name"))
    cmd("status", "every video and what it is waiting for")
    cmd("import", "add scraped rows (JSON) to the research database", ("platform", dict(choices=["youtube", "instagram"])), ("file", dict(type=Path)),
        ("--sample", dict(choices=["relevance", "top_views", "creator"], default="relevance")))
    cmd("search", "search researched videos", ("text", dict(nargs="?", default="")), ("--platform", {}), ("--max-followers", dict(type=int)), ("--min-views", dict(type=int, default=0)),
        ("--sort", dict(choices=["outlier", "views", "likes", "new"], default="outlier")), ("--limit", dict(type=int, default=15)))
    cmd("evidence", "what goes with stronger results", ("platform", dict(choices=["youtube", "instagram"])), ("--all", dict(action="store_true", help="include comparisons with no clear difference")))
    cmd("winners", "creators whose typical video beats their audience size", ("--limit", dict(type=int, default=20)))
    cmd("analyse", "measure a reference video", ("file", dict(type=Path)), ("--sheet", dict(type=Path, help="also write a contact sheet")))
    cmd("new", "start a story", slug)
    cmd("check", "check a story before spending anything", slug)
    cmd("install-voice", "download the free Hindi draft voices")
    cmd("animatic", "free moving storyboard with sound", slug)
    cmd("pictures", "the Canva picture requests: cast first, then three scenes at a time", slug)
    cmd("split", "cut a wide Canva picture into its scenes", slug, ("sheet", dict(type=Path)), ("first", dict(help="id of the left-most scene")))
    cmd("preview", "free film from the scene pictures: camera moves, voice, music, captions", slug)
    cmd("clips", "the Canva video requests, five scenes each", slug, ("assets", dict(nargs="+", metavar="scene=asset_id", help="cast=… and one per shot")))
    cmd("plan", "Kling route: queue the paid jobs and show the estimate", slug)
    cmd("allow", "record the credits the owner agreed to spend", slug, ("credits", dict(type=float)), ("--words", dict(required=True, help="what the owner wrote")))
    cmd("jobs", "list paid jobs and the remaining budget", slug)
    cmd("send", "release one paid job and print its request", ("id", dict(type=int)))
    cmd("finish", "record what a paid job returned", ("id", dict(type=int)), ("--generation", {}), ("--output", {}), ("--credits", dict(type=float)), ("--failed", dict(action="store_true")))
    cmd("sheet", "join approved designs into a reference sheet", slug, ("images", dict(nargs="+", type=Path)))
    cmd("assemble", "cut the finished film from one Kling clip or the Canva clips in order", slug, ("clip", dict(type=Path, nargs="+")), ("--from", dict(nargs="*", default=[], dest="begin", metavar="scene=seconds", help="where to begin inside a scene; 06=0.3-0.8 plays only that stretch, slowed to fit")), ("--native-audio", dict(action="store_true", help="keep the clip's own sound")),
        ("--no-english", dict(action="store_true")))
    cmd("qc", "technical checks on the film", slug, ("--animatic", dict(action="store_true")), ("--listen", dict(nargs="?", const="small", metavar="MODEL", help="also transcribe the speech (Whisper model name or folder)")))
    cmd("package", "folder for posting by hand", slug)
    cmd("approve", "record the owner's approval of this exact video", slug, ("--words", dict(required=True, help="what the owner wrote")), ("--at", dict(help="publish time with zone")))
    cmd("sign-in", "connect YouTube (on your own computer)")
    cmd("upload", "send an approved video to YouTube", slug)
    cmd("metrics", "fetch results from YouTube Analytics")
    cmd("record", "type in results by hand", slug, ("values", dict(nargs="+", metavar="name=value")), ("--day", {}))
    cmd("learn", "what our own results say, and what to try next", ("--seed", dict(type=int)))
    a = ap.parse_args(argv)
    con = db.connect()
    try:
        return run(a, con) or 0
    except (PermissionError, RuntimeError, ValueError, LookupError, FileNotFoundError, FileExistsError) as e:
        print(f"Stopped: {e}", file=sys.stderr)
        return 1


def run(a, con) -> int | None:
    c = a.cmd
    if c == "status":
        for p in sorted(paths.PROJECTS.glob("*/story.json")):
            s = p.parent.name
            row = con.execute("SELECT * FROM productions WHERE slug=?", (s,)).fetchone()
            stage = (f"on YouTube: https://youtube.com/shorts/{row['platform_id']}" if row and row["platform_id"] else "approved, ready to upload" if row and row["status"] == "approved"
                     else "film ready, waiting for your approval" if publish.film(s).exists() else "storyboard ready" if (p.parent / "animatic.mp4").exists() else "story written")
            print(f"{s:24} {stage}")
        show(research.summary(con))
    elif c == "import":
        rows = json.loads(a.file.read_text(encoding="utf-8"))
        n = research.import_rows(con, a.platform, rows["items"] if isinstance(rows, dict) else rows, a.sample)
        research.reindex(con)
        print(f"{n} new videos")
    elif c == "search":
        for r in research.search(con, a.text, a.platform, a.max_followers, a.min_views, a.sort, a.limit):
            print(f"{r['views']:>12,} views  {r['followers'] or 0:>9,} followers  {r['outlier'] if r['followers'] else 0:>7.1f}x  {r['like_rate'] or 0:4.1f}% likes  {r['duration_s'] or 0:>4.0f}s  {(r['title'] or '')[:70]}\n{'':14}{r['url']}")
    elif c == "evidence":
        for e in research.evidence(con, a.platform):
            if a.all or e["verdict"] != "no clear difference":
                print(f"{e['outcome']:5} {e['verdict']:19} {e['feature']}={e['value']}: {e['top_rate']:.0%} in the top third vs {e['rest_rate']:.0%} of the rest (n={e['n']}, q={e['q']})")
    elif c == "winners":
        for w in research.repeat_winners(con)[: a.limit]:
            print(f"{w['median_multiple']:>8}x typical  best {w['best_views']:>11,}  {w['followers']:>9,} followers  {w['videos']:>3} videos  {w['platform']} {w['creator']}")
    elif c == "analyse":
        show(reference.analyse(a.file))
        if a.sheet:
            reference.contact_sheet(a.file, a.sheet)
    elif c == "new":
        print(st.new(a.slug))
    elif c == "check":
        r = st.check(st.load(a.slug), con)
        show(r)
        return 0 if r["ok"] else 1
    elif c == "install-voice":
        from . import voice
        voice.install()
        print("Draft voices ready")
    elif c == "animatic":
        from . import animatic
        need_ok(a.slug, con)
        show(animatic.build(a.slug))
    elif c == "pictures":
        need_ok(a.slug, con)
        s = st.load(a.slug)
        show([canva.cast_picture(s), *canva.scene_pictures(s)])
    elif c == "split":
        ids = [x["id"] for x in st.load(a.slug)["shots"]]
        k = ids.index(a.first)
        print("\n".join(map(str, canva.split(a.slug, a.sheet, ids[k:k + canva.PER_SHEET]))))
    elif c == "preview":
        need_ok(a.slug, con)
        show(assemble.build(a.slug, frames=canva.still_frames(st.load(a.slug), a.slug), name="preview"))
    elif c == "clips":
        need_ok(a.slug, con)
        show(canva.clip_specs(st.load(a.slug), dict(x.split("=", 1) for x in a.assets)))
    elif c == "plan":
        need_ok(a.slug, con)
        jobs.add(con, a.slug, prompts.plan(st.load(a.slug)))
        rows = jobs.listing(con, a.slug)
        for r in rows:
            print(f"{r['id']:>4}  {r['kind']:6} {r['shot']:16} {r['status']:10} ~{r['credits']:g} credits")
        print(f"Estimated total: {sum(r['credits'] for r in rows):g} credits. Nothing is sent until you agree to a budget (`studio allow`).")
    elif c == "allow":
        jobs.allow(con, a.slug, a.credits, a.words)
        show(jobs.balance(con, a.slug))
    elif c == "jobs":
        show(dict(budget=jobs.balance(con, a.slug), jobs=jobs.listing(con, a.slug)))
    elif c == "send":
        show(jobs.send(con, a.id))
    elif c == "finish":
        jobs.finish(con, a.id, a.output, a.generation, a.credits, a.failed)
    elif c == "sheet":
        print(assemble.reference_sheet(a.images, paths.project(a.slug) / "sheet.jpg"))
    elif c == "assemble":
        need_ok(a.slug, con)
        sheet, story = paths.project(a.slug) / "sheet.jpg", st.load(a.slug)
        if len(a.clip) == 1 and len(story["shots"]) > canva.PER_CLIP:
            skip = assemble.sheet_frames(a.clip[0], sheet) if sheet.exists() else 0
            show(dict(trimmed_seconds=skip, **assemble.build(a.slug, clip=a.clip[0], skip=skip, native_audio=a.native_audio, english=not a.no_english)))
        else:
            begin = {k: tuple(map(float, v.split("-"))) if "-" in v else float(v) for k, v in (x.split("=", 1) for x in a.begin)}
            show(assemble.build(a.slug, frames=canva.film_frames(story, a.clip, begin), english=not a.no_english))
        publish.register(con, a.slug)
    elif c == "qc":
        story, f = st.load(a.slug), paths.project(a.slug) / ("animatic.mp4" if a.animatic else "film.mp4")
        r = qc.check(f, story, a.animatic)
        for x in r["rows"]:
            print(("PASS " if x["ok"] else "FAIL " if x["blocks"] else "NOTE ") + f"{x['check']}: {x['detail']}")
        if a.listen:
            show(qc.heard(f, story, a.listen))
        return 0 if r["ok"] else 1
    elif c == "package":
        print(publish.package(a.slug))
    elif c == "approve":
        publish.approve(con, a.slug, a.words, a.at)
        print("Approval recorded for this exact file, title, description and time.")
    elif c == "sign-in":
        publish.sign_in()
    elif c == "upload":
        print("https://youtube.com/shorts/" + publish.upload(con, a.slug, publish.services()[0], publish.media_file))
    elif c == "metrics":
        show(metrics.fetch(con, publish.services()[1]))
    elif c == "record":
        publish.register(con, a.slug)
        metrics.record(con, a.slug, a.day, **{k: float(v) if "." in v else int(v) for k, v in (x.split("=", 1) for x in a.values)})
    elif c == "learn":
        show(dict(findings=learn.report(con), next_video=learn.propose(con, a.seed)))


def need_ok(slug: str, con) -> None:
    r = st.check(st.load(slug), con)
    if not r["ok"]:
        raise ValueError("Fix the story first: " + "; ".join(r["errors"]))


if __name__ == "__main__":
    sys.exit(main())
