import json, copy
SRC = "/home/user/Notebook_Docker/films/insideyou/01-energy-drink/script.json"
OUT = "/home/user/Notebook_Docker/films/insideyou/council/"
v3 = json.load(open(SRC))
L = {l["id"]: l for l in v3["takes"][0]["lines"]}

def line(base, id, text, spoken, hit, cues, **kw):
    l = copy.deepcopy(L[base]); l["id"] = id; l["text"] = text; l["spoken"] = spoken; l["hit"] = hit; l["cues"] = cues
    l.pop("kokoro_spoken", None)
    l.update(kw); return l

# ---------------- A: minimal punch-up (same 8 scenes, same order) ----------------
A = copy.deepcopy(v3)
A["format"] = v3["format"].replace("v3 frozen", "r2 draft A (v4 candidate, punch-up of v3)")
A["takes"][0]["lines"] = [
    line(1, 1, "Midnight energy drink? By 5 AM, about half can still be in your blood.",
         "Midnight energy drink? By five A M, about half can still be in your blood.", "half", copy.deepcopy(L[1]["cues"])),
    line(2, 2, "I'm your liver. And your sleep pays for this.",
         "I'm your liver. And your sleep pays for this.", "pays",
         [{"type": "pop", "word": "liver", "gain": 0.55}, {"type": "click", "word": "pays", "gain": 0.6}]),
    line(3, 3, "12:20. \"I'm tired\"? Blocked. Left on read.",
         "Twelve twenty. I'm tired? Blocked. Left on read.", "blocked",
         [{"type": "ticks", "t": 0.0, "gain": 0.4}, {"type": "click", "word": "blocked", "gain": 0.6},
          {"type": "pop", "word": "read", "gain": 0.45}]),
    line(4, 4, "1 AM. You're scrolling. I'm on night shift, breaking it down.",
         "One A M. You're scrolling. I'm on night shift, breaking it down.", "shift",
         [{"type": "pop", "word": "shift", "gain": 0.6}, {"type": "snip", "word": "breaking", "gain": 0.5}],
         kokoro_spoken="One a.m. You're scrolling. I'm on night shift, breaking it down."),
    line(5, 5, "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study.", "Over an hour of sleep, cut by a big dose even six hours before bed. One sleep study.", "cut", []),
    copy.deepcopy(L[6]),
    line(7, 7, "5 AM. You're asleep. Alarm in 2 hours. Still on it.",
         "Five A M. You're asleep. Alarm in two hours. Still on it.", "alarm",
         [{"type": "clock", "word": "Alarm", "gain": 0.4, "dur": 1.5}],
         kokoro_spoken="Five a.m. You're asleep. Alarm in two hours. Still on it."),
    line(8, 8, "Tonight? You're wiped. No idea why. So you reach for another...",
         "Tonight? You're wiped. No idea why. So you reach for another...", "another",
         [{"type": "riser", "word": "reach", "gain": 0.5}]),
]
A["facts"] = v3["facts"] + [
    "r2 draft A changes no claim. Line 1 drops 'of it' from the approved D1 line (same claim and hedge). Line 3 '\"I'm tired\"? Blocked.' = v3 'It blocks the signal that says I'm tired' compressed (fact 2); 'Left on read' is a joke gloss of the same simplification (the signal is sent, nobody answers), not a new claim. Line 4 'You're scrolling' is story about 'you' (the viewer's choice, like 'still scrolling', which the fact editor approved in debate_facts b4). Line 2 'And your sleep pays for this' is story (the audit's own proposal), no number; the turn says what the study measured. Line 7 'You're asleep' makes the sleep story consistent. Line 8 'No idea why' replaces 'Didn't notice?' as the same recall of Drake 2013 (people didn't notice the lost sleep); it claims nothing new and is never paired with a dose or a can count."]

# ---------------- B: bolder rewrite (9 lines, You:/Me: rule of three) ----------------
B = copy.deepcopy(v3)
B["format"] = v3["format"].replace("v3 frozen", "r2 draft B (v4 candidate, bold rewrite: 9 lines, 'your thing? my shift' rule of three)")
B["takes"][0]["lines"] = [
    line(1, 1, "Midnight energy drink? By 5 AM, about half can still be in your blood.",
         "Midnight energy drink? By five A M, about half can still be in your blood.", "half",
         copy.deepcopy(L[1]["cues"]), kokoro_speed=1.04, kokoro_gap=0.30),
    line(2, 2, "I'm your liver. Nobody asked me. Or your sleep.",
         "I'm your liver. Nobody asked me. Or your sleep.", "asked",
         [{"type": "pop", "word": "liver", "gain": 0.55}, {"type": "click", "word": "asked", "gain": 0.6}],
         kokoro_speed=0.98, kokoro_gap=0.42),
    line(3, 3, "12:20. \"I'm tired\"? Blocked. Left on read.",
         "Twelve twenty. I'm tired? Blocked. Left on read.", "blocked",
         [{"type": "ticks", "t": 0.0, "gain": 0.4}, {"type": "click", "word": "blocked", "gain": 0.6},
          {"type": "pop", "word": "read", "gain": 0.45}], kokoro_speed=1.0, kokoro_gap=0.32),
    line(4, 4, "1 AM. Group chat? I'm breaking it down.",
         "One A M. Group chat? I'm breaking it down.", "breaking",
         [{"type": "snip", "word": "breaking", "gain": 0.5}],
         kokoro_spoken="One a.m. Group chat? I'm breaking it down.", kokoro_speed=1.03, kokoro_gap=0.30),
    line(4, 5, "3 AM. One more video? Still at it.",
         "Three A M. One more video? Still at it.", "still",
         [{"type": "pop", "word": "still", "gain": 0.55}],
         year="3:00 AM", kokoro_spoken="Three a.m. One more video? Still at it.", kokoro_speed=1.03, kokoro_gap=0.40,
         **{"in": {"type": "whip", "dir": "left"}}),
    line(5, 6, "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study.", "Over an hour of sleep, cut by a big dose even six hours before bed. One sleep study.", "cut", [], kokoro_speed=0.96, kokoro_gap=0.28),
    line(6, 7, "People didn't even notice.", "People didn't even notice.", "notice", copy.deepcopy(L[6]["cues"]), kokoro_speed=0.92, kokoro_gap=0.44),
    line(7, 8, "5 AM. Finally asleep? I'm halfway-ish. Alarm at 7.",
         "Five A M. Finally asleep? I'm halfway-ish. Alarm at seven.", "alarm",
         [{"type": "clock", "word": "Alarm", "gain": 0.4, "dur": 1.5}],
         kokoro_spoken="Five a.m. Finally asleep? I'm halfway-ish. Alarm at seven.", kokoro_speed=1.0, kokoro_gap=0.36),
    line(8, 9, "Tonight? You're wiped. So you reach for another...",
         "Tonight? You're wiped. So you reach for another...", "another",
         [{"type": "riser", "word": "reach", "gain": 0.5}], kokoro_speed=0.97),
]
B["score"] = copy.deepcopy(v3["score"])
B["score"]["sections"] = [{"from": 1, "chord": ["D2", "A2", "D3", "F3"], "gain": 0.32},
                          {"from": 3, "chord": ["Bb1", "F2", "Bb2", "D3"], "gain": 0.32},
                          {"from": 6, "chord": ["G1", "D2", "G2", "Bb2"], "gain": 0.3},
                          {"from": 8, "chord": ["A1", "E2", "A2", "C#3"], "gain": 0.32}]
B["score"]["pulse"] = [{"from": 3, "to": 8, "period": 0.5, "note": "D1", "gain": 0.35}]
B["score"]["hush"] = [{"line": 6, "word": "cut", "dur": 0.45}]
B["facts"] = v3["facts"] + [
    "r2 draft B. Line 1 drops 'of it' from the approved D1 line (same claim, same 'about' + 'can' hedge, 'blood' kept). Line 2 'Nobody asked me. Or your sleep.' is attitude plus story (sleep is the other party nobody consulted), no claim; it plants the sleep stake the turn pays off. Line 7 drops 'And' only. Line 3 '\"I'm tired\"? Blocked.' = 'it blocks the signal that says I'm tired' (fact 2, the adenosine simplification); 'Left on read' is a joke gloss of the same thing. Line 4 'Group chat? I'm breaking it down' = fact 1 plus story about 'you'. Line 5 (3 AM) 'One more video?' is story about 'you' (never 'one more can'); 'I'm still at it' = the liver is still breaking caffeine down, true for a 5 h half-life). Lines 6-7 = Drake 2013 verbatim from v3. Line 8 'I'm halfway-ish' at 5 AM restates line 1's hedged claim from the liver's side (about half broken down = about half left; '-ish' is the 'about' hedge in character); fact editor to confirm, fallback 'I'm about halfway' (+1 word). 'Finally asleep?' at 5 AM is story about 'you' and agrees with Drake (people did sleep, just less). 'Alarm at 7' = the v3 'alarm in 2 hours'. Line 9 'Weird.' is sarcastic recall of 'didn't notice', no new claim, no dose, no can count. NEEDS a scene for the new 3 AM line (line 5): reuse s04 with a violet background and the 'you' inset showing a video; lines 6-9 shift to s05-s08."]
TURN_NOTE = ("r2 turn (both drafts, after the audience audit's 13-16 s lecture cliff): 'Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study.' "
  "Same Drake 2013 facts as v3 in a new order: the stake ('over an hour of sleep') is now the first words, so the -1 HOUR stamp lands on the cut instead of 4 s later; 'a big dose' kept (never 'a can'); "
  "'even 6 hours' replaces 'still' (same surprise); 'One sleep study' is still spoken out loud (must-not-claim rule 11), now as the closing tag. Fact editor to confirm the reorder. "
  "Top text 'SLEEP: 0' -> 'SLEEP: ?' (audit: 'SLEEP: 0' says you never slept, which the study contradicts). 5 AM line now says you ARE asleep, so the sleep story is consistent: you slept, less, and didn't notice. "
  "'Tonight? You're wiped.' replaces 'Tonight you're wiped' (audit: Puck's 'wiped' heard as 'your wife'; the '?' forces a break before 'You're').")
for name, sc in (("A", A), ("B", B)):
    sc["top"] = None
    sc["facts"].append(TURN_NOTE)
    for l in sc["takes"][0]["lines"]:
        if "top" in l: l["top"] = ["CAN: 1", "SLEEP: ?"]
for name, s in (("A", A), ("B", B)):
    s.pop("top", None)
    json.dump(s, open(OUT + f"r2_script_{name}.json", "w"), indent=1, ensure_ascii=False)
    print("wrote", name)
