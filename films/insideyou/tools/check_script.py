import json, sys, unicodedata
def norm(w): return "".join(c for c in w.lower() if c.isalnum() or unicodedata.category(c).startswith("M"))
bad = 0
for p in sys.argv[1:]:
    s = json.load(open(p)); cnt = []; chars = 0
    for l in s["takes"][0]["lines"]:
        caps = [norm(w) for w in l["text"].replace('"', "").split()]
        for w in ([l["hit"]] if l.get("hit") else []) + [c["word"] for c in l.get("cues", []) if "word" in c]:
            if not any(c.startswith(norm(w)) for c in caps): print("MISSING", p, l["id"], w); bad += 1
        cnt.append(len(l["spoken"].split()))
    for h in s.get("score", {}).get("hush", []):
        l = next(x for x in s["takes"][0]["lines"] if x["id"] == h["line"])
        if not any(norm(w).startswith(norm(h["word"])) for w in l["text"].split()): print("MISSING hush", p, h); bad += 1
        stacked = [c for c in l.get("cues", []) if c.get("word") and norm(h["word"]) and norm(c["word"]) == norm(h["word"])]
        if stacked: print("STACKED on hush word", p, h["line"], stacked); bad += 1
    assert isinstance(s["score"].get("pulse", []), list)
    txt = "\n".join(l["spoken"] for l in s["takes"][0]["lines"])
    print(p, "words", cnt, sum(cnt), "chars", len(txt), "~s", round(sum(cnt)/170*60 + 0.3*(len(cnt)-1), 1))
sys.exit(1 if bad else 0)
