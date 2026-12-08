"""Run after `render.py --cues` and before `build_sfx.py`: trims the effects that sat on top of key words.
Highlighter strokes and camera whooshes are texture here, not hits, so they are kept under the voice."""
import json, pathlib
p = pathlib.Path(__file__).with_name("sfx_cues.json")
d = json.loads(p.read_text())
for c in d["cues"]:
    if c["type"] == "marker":
        c["gain"] = round(c["gain"] * 0.55, 3)
    elif c["type"] == "whoosh":
        c["gain"] = round(min(c["gain"], 0.5), 3)
    elif c["type"] == "ticks":
        c["gain"] = round(c["gain"] * 0.75, 3)
p.write_text(json.dumps(d, indent=1))
print("tuned", len(d["cues"]), "cues")
