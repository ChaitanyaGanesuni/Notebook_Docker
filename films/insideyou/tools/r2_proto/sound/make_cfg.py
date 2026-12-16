import json
# phrase table: (text, speed multiplier, emphasised words, pause after)
L = {
 1: ([("Midnight energy drink?", 1.00, ["drink"], 0.14, 5.0),
      ("By five a.m., about half of it can still be in your blood.", 0.97, ["half"], 0)], 0.30),
 2: ([("I'm your liver.", 0.97, ["liver"], 0.24),
      ("But what did it cost you?", 0.95, ["cost"], 0, 0.0)], 0.34),
 3: ([("Twelve twenty.", 1.02, [], 0.18),
      ("It blocks the signal that says, I'm tired.", 0.99, ["blocks", "tired"], 0)], 0.27),
 4: ([("One a.m.", 1.02, [], 0.12), ("Wide awake.", 1.00, ["wide"], 0.20),
      ("I'm on the night shift, breaking it down.", 1.04, ["shift"], 0)], 0.32),
 5: ([("One sleep study:", 1.02, [], 0.14),
      ("a big dose six hours before bed still cut over an hour of sleep.", 0.95, ["big", "hour"], 0)], 0.60),
 6: ([("And people didn't even notice.", 0.88, ["even", "notice"], 0)], 0.40),
 7: ([("Five a.m.", 1.02, [], 0.12), ("Alarm in two hours.", 0.98, ["alarm", "two"], 0.18),
      ("I'm still on it.", 0.97, ["still"], 0)], 0.30),
 8: ([("Tonight, you're wiped.", 0.95, ["wiped"], 0.22), ("Didn't notice?", 0.97, ["notice"], 0.14, 5.0),
      ("So you reach for another...", 0.95, ["another"], 0, 2.0)], 0),
}
def cfg(voice, base, f0, emph_st, emph_slow, q_rise, seed, gs=0.8):
    lines = {str(k): {"gap": round(gap * gs, 3), "phrases": [dict(text=x[0], speed=round(base * x[1], 3), emph=x[2], pause=round(x[3] * gs, 3), **({"rise": x[4]} if len(x) > 4 else {})) for x in ph]}
             for k, (ph, gap) in L.items()}
    return {"voice": voice, "f0_expand": f0, "emph_st": emph_st, "emph_slow": emph_slow, "q_rise_st": q_rise,
            "seed": seed, "lead": 0.12, "tail": 0.45, "lines": lines}
import sys
out = sys.argv[1]
V = {
 "A_blend": cfg("am_michael:0.5,am_puck:0.5", 1.07, 1.25, 1.2, 1.15, 3.5, 5),
 "B_puck": cfg("am_puck", 1.03, 1.20, 1.2, 1.15, 3.5, 6),
 "C_michael": cfg("am_michael", 1.10, 1.25, 1.2, 1.15, 3.5, 7),
 "D_blend64": cfg("am_michael:0.6,am_puck:0.4", 1.08, 1.30, 1.4, 1.18, 4.0, 8),
}
for k, v in V.items(): json.dump(v, open(f"{out}/{k}.json", "w"), indent=1)
