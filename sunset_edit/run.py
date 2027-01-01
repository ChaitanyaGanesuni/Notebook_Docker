#!/usr/bin/env python3
"""One command from raw clip to finished edits.

    python run.py --source clip.mp4 --work /tmp/sunset --out output            # everything
    python run.py ... --only reel                                              # one edit
    python run.py ... --stage score                                            # one stage: analyse | score | render | qc

The source is opened read-only and its SHA-256 is compared before and after.
Every creative decision (shots, camera moves, grade, titles, music bars) lives in config.json.
"""
import argparse, hashlib, json, logging, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sha = lambda p: hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", type=Path, required=True)
    ap.add_argument("--work", type=Path, required=True, help="scratch space, about 7 GB")
    ap.add_argument("--out", type=Path, default=ROOT / "output")
    ap.add_argument("--assets", type=Path, default=ROOT / "assets", help="folder filled by fetch_assets.sh")
    ap.add_argument("--sf2", type=Path, default=Path("/usr/share/sounds/sf2/MuseScore_General_Full.sf2"))
    ap.add_argument("--only", nargs="*", choices=["master", "master_no_text", "reel", "enhanced", "single_take", "complete_short", "complete_short_4k"])
    ap.add_argument("--stage", nargs="*", default=["analyse", "score", "render", "qc"], choices=["analyse", "score", "render", "qc"])
    ap.add_argument("--workers", type=int, default=4)
    o = ap.parse_args()
    o.work.mkdir(parents=True, exist_ok=True)
    o.out.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
                        handlers=[logging.StreamHandler(), logging.FileHandler(o.work / "pipeline.log")])
    log = logging.getLogger("sunset")
    if not o.source.exists():
        sys.exit(f"source not found: {o.source}")
    before = sha(o.source)
    cfg = json.loads((ROOT / "config.json").read_text())
    cfg["edits"] = {k: {**cfg["edits"].get(e.get("extends"), {}), **e} for k, e in cfg["edits"].items()}     # a variant only lists what differs
    cfg["work"] = str(o.work)
    font = next(o.assets.glob("fontsource-cormorant-garamond-*/package/files/cormorant-garamond-latin-400-italic.woff2"), None)
    if font is None:
        sys.exit("fonts and samples are missing: run ./fetch_assets.sh first")
    cfg["fonts"] = {"italic": str(font)}
    edits = o.only or list(cfg["edits"])

    from sunset import music, qc, render, track
    if "analyse" in o.stage:
        store = o.work / "frames.bgr"
        n = track.decode(o.source, store)
        if not (o.work / "track.csv").exists():
            track.measure(store, o.work / "track.csv", n, o.workers)
    wav = o.work / "source.wav"
    if not wav.exists():
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(o.source), "-vn", "-ac", "2", "-ar", "48000", str(wav)])
        if r.returncode or not wav.exists():
            log.warning("no usable source audio; the score will use synthesised ocean only")
            wav = None
    for e in edits:
        a = cfg["edits"][e]["audio"]
        score = o.work / f"score_{e}.wav"
        if "score" in o.stage:
            music.compose(a["bars"], score, {"piano": o.assets, "sf2": o.sf2}, wav, cfg["source"]["ambience_windows"], a["lufs"],
                          intensity={int(k): v for k, v in a.get("intensity", {}).items()}, loop=a.get("loop", False))
        if "render" in o.stage:
            render.Renderer(cfg, e).check()
            render.render(cfg, e, o.out / cfg["edits"][e]["file"], score, o.workers)
    if "render" in o.stage and "master" in edits:
        render.thumbnail(cfg, o.out / "thumbnail.jpg")
    bad = 0
    if "qc" in o.stage:
        res = {e: qc.check(o.out / cfg["edits"][e]["file"], cfg, e, cfg["edits"][e]["audio"]["lufs"]) for e in edits}
        (o.work / "qc.json").write_text(json.dumps(res, indent=1))
        bad = sum(r["result"] != "PASS" for r in res.values())
    if sha(o.source) != before:
        sys.exit("SOURCE FILE CHANGED")
    log.info("source untouched (sha256 %s...)", before[:12])
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
