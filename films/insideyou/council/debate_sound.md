# Debate: sound designer (questions 2, 4, 5, 6, 8)

Read for this round: `debate_questions.md`, the v2 `script.json` files (pulse is now a list, so the crash in
`sound_plan.md` section 0 is fixed), `hooks_retention.md`, `packaging_growth.md`, `scripts_notes.md`,
`visual_notes.md` and `facts_research.md`. No credits were spent, and no other file was edited.

## Q2. Loop or no loop: a hybrid, and the sound carries the seam

**Position.** Land the payoff first. Then add a tag of 1 second or less: an unfinished half-sentence that
completes into frame 0. The v2 tags already do this:
- #2: "That makes..." runs into "36,500 cracks".
- #3: "until you're" runs into "24 hours awake".
- #1: "So you reach for another..." runs into "Midnight energy drink?".

**Evidence.** The hook specialist found that none of the 4 transcribed outliers loops, and also called a
seamless loop "a craft edge none of these use". The loop costs nothing in sound:
- The riser peaks at the end of the file.
- The "tick, lub-dub" sting lands on frame 0.
- The music ends on V and resolves to i at the replay.
- `--tail 0.45` makes the gap across the seam about 0.7 s, close to a normal line gap.

A viewer who does not loop still hears a finished payoff, then a cliff-hanger hit. A viewer who loops hears
one continuous sentence.

**Rebuttal of "drop it, the outliers don't loop".** Four Shorts are not evidence that loops hurt. They
only show that loops are not needed for a hit. The hybrid keeps the payoff, which is the outliers' strength,
and adds a replay hook for about 1 s of runtime. What I reject is a loop that withholds the payoff (the
hook specialist's own "Drop 5" warning).

**Change.** Every last line ends on a tag of 1 s or less. The riser `dur` is set from `timing.json` after the
voice step. The visual director's last camera move must end on the frame-0 framing (question 7).

## Q4. Narrator voice: an adult dry voice, and yes, the A/B is worth 82 credits

**Position.** An adult dry voice. Callum, or a 25-40 voice tagged deadpan, wry or conversational, and never
cartoon, kids or bubbly. Clover only if a blind phone-speaker A/B shows it does not read as a kids' voice.

**Evidence.**
- The made-for-kids signals are already stacked: cartoon art, a nursery song on the channel, and a voice
  "made for cartoons". The packaging lead lists the same signals (`packaging_growth.md`).
- The voice is the only one of those we can change for free.
- The v2 scripts are drier than v1 ("I'm on the night shift", "They swore you'd lose your hands"). Dry lines
  need a dry delivery.

**Rebuttal of the packaging plan** (Clover on #1 and #2, the voice as the test variable on #3):
- One Short per arm, with a different topic in each, cannot separate the voice from the topic. That is noise
  by the auditor's own standard ("one Short is noise").
- Switching voice mid-series also breaks the one thing a faceless channel builds: a recognisable narrator.
- The A/B before #1 costs 82 credits, against about 265 per Short. If it is skipped and the voice is wrong,
  every Short voiced before the switch carries the kids' risk.
- The A/B also measures the real per-character rate: read the balance before and after. If the two clips
  cost more than about 90, the model is not half-rate, and the whole plan below is wrong. That check alone
  is worth the 82 credits.

**Change.** Run the A/B before #1. Lock one voice, model and settings for the series. Remove "voice" from the
packaging experiment table and put "cast" or "length" there instead.

## Q5. Cadence and budget: 2 a week, one half-rate model for everything

v2 counts are 463, 529 and 535 characters (1,527 in total). Joined with newlines for one take they are
470, 536 and 542, which adds about 4 credits per Short. The table uses the showrunner's counts.

| Step | Chars | Half-rate (0.5) | Running total | Left of 1,480 |
| --- | ---: | ---: | ---: | ---: |
| A/B, 2 voices × 82-char line | 164 | 82 | 82 | 1,398 |
| #1 energy drink | 463 | 232 | 314 | 1,166 |
| #2 knuckles | 529 | 265 | 579 | 901 |
| #3 no sleep | 535 | 268 | 847 | **633** |
| #4 (about 520 chars, assumed) | 520 | 260 | 1,107 | **373** (above the 300 floor) |
| #5 (about 520 chars) | 520 | 260 | 1,367 | 113 (owner's call: breaks the floor) |

- **Full rate (v4 or v3) does not fit:** 1,527 characters is more than 1,480 credits, even without the A/B.
- **3 a week** is about 10 Shorts by 10 Jan, about 2,600 credits. It is impossible.
- **2 a week** is about 7 slots. The budget voices 4 with a reserve, or 5 with almost none. The remaining
  slots go to the zero-voice variant (Q8) or wait for the reset.
- **Rebuttal of "3 a week, FORMAT says so":** FORMAT's cadence predates the credit count, and nobody has
  shown a source of voice for Shorts 5 to 10.
- **Rebuttal of "a full-rate model sounds better":** it is better, but it buys 2 Shorts instead of 4, and
  mixing models changes the narrator's timbre.

## Q6. Long-form: prove the Shorts first, and spend nothing on it before the reset

**Position.** No long-form voice before 10 Jan.
- About 2,900 characters is about 1,450 credits, the entire remaining balance.
- It would end the Shorts experiment that is supposed to tell us whether the art and the voice work.

**After the reset:**
- The monthly allowance refills. Confirm the plan's figure in the account first.
- The long-form can then be voiced by the A/B-winning voice on the same half-rate model, so the Shorts act
  as its trailers with the same narrator.
- The sound kit (bed, SFX, loudness) is free and scales to 3-4 minutes as it is.

**Rebuttal of packaging's "don't wait for the 6-Short verdict".** The demand is real (CasiCreativo, Organ
Drama). But a 3-minute video built on an unproven voice and unproven art would spend a month's voice on
guesses. Waiting for 3 to 4 Shorts' retention curves costs about 3 weeks and no credits.

**Change.** Gate the long-form on the reset plus at least 3 published Shorts' data. Write its script now,
which is free.

## Is `sound_plan.md` section 3 still valid for the v2 words? No: re-key it

A missing cue word does **not** fail. `p.W()` silently puts the cue at 40% of the line, so these errors
would be heard, not reported.

**#1:**
- Cue words now in the wrong line or gone:
  - L1 "liver" (now in L2).
  - L2 "half" (now in L1).
  - L3 "Rewind" (gone: L3 opens on "12:20", so use `ticks` at t 0).
  - L4 "work" (gone: use "shift").
  - L5 "half" (gone).
  - L6 "hour" (the turn moved: "hour" is now in **L5**).
- Still valid: "stops", "alarm", "reach".
- New mapping:
  - L5: `hush` and `stamp` on "hour". The v2 script has hush, drum and `boom` all on "cut": drop the boom.
  - L6: `stamp` on "notice", with a hard `cut` in.
  - Pulse: `to` 5. Turn-fifth section `from` 6.

**#2:**
- Wrong line or gone:
  - L2 "arthritis" (now in L1).
  - L3 "Rewind" (gone: the writer's riser on "Crack" is fine, with `dur` 0.6).
- Still valid: "pull" (matches "pulls"), "Pop", "bursting", "filmed", "born", "cracked", "Never" (matches
  "never" in "Almost never"), "No", "link", "bending".
- Change L6's stamp from "Almost" to "never". The stamp should land on the payoff word.

**#3:**
- Wrong line or gone:
  - L1 "brain" (now in L2).
  - L2 "drunk" (gone: L1 says "drink-drive", and the stamp is on "limit").
  - L5 "Over" (gone: use "limit").
  - L8 "play" (gone: use "video").
- Still valid: "Rewind", "already", "slow", "0.10%", "woke", "midnight", "all", "late".

**All three:** the "tick, lub-dub" sting is still missing from line 1. The v2 line 1 cues open with `impact`
at t 0, plus `stamp` (and in #2 a `pop` as well). Put `tick` and `heartbeat` first, keep #2's knuckle pop,
and drop the impacts.

## Q8. What the team is still getting wrong

1. **The "zero-credit variant" cannot be built as planned** (`packaging_growth.md`, 6 Jan). `toon_short.py`
   takes every line time from `audio/timing.json`, which the voice step writes. With no voice there are no
   line times, and `audio`, `stills` and `render` cannot run.
   - Fix: a hand-written `timing.json` (a start and end per line) and a silent `narration.m4a`, made with ffmpeg.
   - Also: captions-only needs louder SFX, and the bed's ducking has nothing to duck against.
2. **Freeze the words before voicing.** One take per Short means any word change after the voice step costs
   a full re-voice (about 265 credits). The facts and hook edits must be signed off at the gate, before generation.
3. **The unfinished tags are a one-take risk.** A TTS read of "until you're" or "That makes..." can fall in
   pitch as if the sentence ended. Write them with "..." (done in #1 and #2, missing in #3: "until you're...").
   Accept whatever comes back; never retry.
4. **Stacked hits are still in the v2 cues.** #1 L5 has hush, drum and boom on one word. #3 L5 has a stamp
   and a boom one line before the turn. These flatten the turn and, because the SFX bus is peak-normalised,
   pull every other cue down. One hit per line, and the biggest one on the turn.
5. **The engine fixes have no owner.** -14 LUFS, the -3 dBFS post-limiter and the seamless bed loop
   (`sound_plan.md` 5.2-5.6) are small code changes that nobody is assigned. Until then, master each Short
   by hand with `mix_soundtrack.py --lufs -14 --stems` (sound plan section 4).
