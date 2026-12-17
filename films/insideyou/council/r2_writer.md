# Round 2: head writer, Short #1 punch-up

Read: `round2_brief.md`, `01-energy-drink/script.json` (v3), `voice-insideyou.md`, `FORMAT.md`, `facts_research.md`,
`debate_facts.md`, `hooks_retention.md`, `decisions.md`, and the audience auditor's `r2_audit.md`, which came in mid-task.
I edited no shared file. My files:

- `council/r2_script_A.json` + `r2_script_A.m4a`: **A, a minimal punch-up.** 8 lines, the same 8 scenes, 90 words, 31.5 s voiced.
- `council/r2_script_B.json` + `r2_script_B.m4a`: **B, a bolder rewrite.** 9 lines (one new 3 AM scene), 90 words, 32.9 s voiced.
- The demos were voiced free with Kokoro `am_michael` in `/tmp/claude-0/s/363911642875/scratchpad/r2_writer/{A,B}/`.
  - **A** used `tools/kokoro_voice.py` unchanged.
  - **B** used a scratch copy, `/tmp/claude-0/s/363911642875/scratchpad/r2_writer/kokoro_voice_gap.py`, which changes one line: it reads a per-line `kokoro_gap`. The shared GAP table stops at id 7, so a 9-line script would get no pause before its last line.
- The generator for both JSONs is `/tmp/claude-0/s/363911642875/scratchpad/r2_writer/build.py`.

Both scripts pass `tools/check_script.py` (every hit, cue and hush word is present).

## 1. v3 line by line (Michael render, whisper word timings)

What was actually said (faster-whisper base.en, `v01-michael/audio/narration.m4a`, 31.1 s):

| # | Time | Heard | Earns its seconds? | Where's the joke? | Liver: character or narrator? |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.0-4.8 (4.8 s) | "Midnight energy drink. By 5 a.m., about half of it can still be in your blood." | **Yes.** The act and the stake are both in. But it's 4.8 s, and **the "?" doesn't rise**: whisper writes "drink." (see 5.3). | None. That's fine for a hook. | Narrator. |
| 2 | 5.6-7.2 (2.1 s) | "I'm your liver, but what did it cost you?" | **No.** "But what did it cost you" is a Thanos meme with no new information, and its answer comes 13 s later. The auditor marks 6-7 s as a swipe point. | A meme quote, not a joke. The receipt carries it, at 4% of the frame width. | It names itself, then quotes a meme. No attitude. |
| 3 | 8.0-11.0 (3.4 s) | "12:20. It blocks the signal that says I'm tired." | Partly. It's the mechanism, said like a textbook. | None. | Narrator reading a fact. |
| 4 | 11.9-15.2 (3.8 s) | "1 a.m. Wide awake. I'm on the night shift, breaking it down." | Yes. "Night shift" is the only character line in v3. | Mild wordplay. "Wide awake" also says you never slept (audit #8). | Half a character. It works, but nothing is set against it. |
| 5 | 16.2-21.1 (5.5 s) | "One sleep study. A big dose six hours before bed still cut over an hour of sleep." | **It's the best fact, but it's delivered as a lecture.** "One sleep study" is the first thing said at the cut. The stake word "hour" comes at 20.6 s, the last 0.5 s of the line. The auditor measured the swipe here (13-17 s). | None. | A narrator citing a paper. |
| 6 | 21.8-22.8 (1.7 s) | "And people didn't even notice." | **Yes.** It's the best line in the script: short, and it lands on the last word. | The sting. | The narrator gets it right by accident. |
| 7 | 23.9-26.9 (3.1 s) | "5 a.m. Alarm in two hours. I'm still on it." | Yes. It pays off line 1's 5 AM. | "Still on it" is a weak echo. There's no "about half" callback to the hook. | Some attitude. |
| 8 | 27.1-30.2 (3.2 s) | "Tonight you're wiped. Didn't notice so you **reached** for another." | The loop works. "Didn't notice?" doesn't: Michael says it flat, whisper hears no "?", and it runs on into "so you reached". Puck's version was heard as "**your wife** didn't notice" (audit). | "Didn't notice?" is meant as a callback, but it reads as a typo. | Narrator. |

**Verdict:** v3 has **one joke (line 6) and one character line (line 4) in 31 s.** Every other laugh is outsourced to the art (the receipt, the hard hat, the earmuffs).
- The liver never wants anything and never complains about you. There's no pattern, so there's nothing to break, and the hook gets no callback.
- The 0-2 s hook and the loop are sound. **The middle (5-21 s) is a narrator reading facts.**

## 2. What makes comedy-explainer Shorts land (research, applied)

| Principle | Source / evidence | How I applied it |
| --- | --- | --- |
| **Character = a job plus a grievance.** Cells at Work teaches physiology as a workplace comedy: each cell has a job, and the jokes come from the job ("delivery workers", "elite fighters"). Accuracy stays supervised. | Wikipedia/reviews of *Cells at Work* ([wiki](https://en.wikipedia.com/wiki/Cells_at_Work), [CBR](https://www.cbr.com/cells-at-work-anime-makes-you-smarter/2/)); `hooks_retention.md` #6: the cartoon-organ hit (9.6M) is **organ vs. you conflict**, not a monologue | The liver is **a night-shift worker nobody consulted**. In B: "Nobody asked me. Or your sleep." Every beat sets what YOU are doing against what I'M doing. |
| **Rule of three: set up, confirm, break.** The first beat lays the groundwork, the second shows the pattern, the third breaks it. | [Writer's Digest, "Triple the funny"](https://writersdigest.com/there-are-no-rules/comedy-writing-secrets-triples), [Wikipedia, Rule of three](https://www.Wikipedia.org/wiki/Rule_of_three_(writing)) | B: "1 AM. Group chat? I'm breaking it down." / "3 AM. One more video? Still at it." / "5 AM. Finally asleep? I'm halfway-ish. **Alarm at 7.**" The third beat breaks the pattern: a new character (the alarm) and the cost. |
| **Callbacks bookend.** Call back once, at the end. | [Backstage on callbacks](https://www.backstage.com/magazine/article/callback-comedy-explained-76712/) | "halfway-ish" (B) recalls the hook's "about half". "No idea why" (A) recalls "didn't even notice". |
| **The funny word goes last; one punch per beat.** | [funnyhow, "End with the punchline"](https://funnyhow.substack.com/p/end-with-the-punchline), [MasterClass on punchlines](https://www.masterclass.com/articles/what-is-a-punchline) | Each line ends on its turn word: "Left on **read**", "breaking it **down**", "didn't even **notice**", "Alarm at **7**". |
| **Specific and relatable beats generic.** | the swipe report (#11 vs #24: a specific prop is the 10x difference), FORMAT's "you did something ordinary" | Group chat, "one more video", left on read, the 7:00 alarm, scrolling. These are things a 19-year-old did last night. |
| **Shorts: stake early, not setup.** Shorts guides push the payoff forward. That evidence is weak (vendor pages), but it matches the auditor's measured cliff. | [fluxnote Shorts comedy guide](https://fluxnote.io/guides/youtube-comedy-shorts-strategy-2026) (low authority) and `r2_audit.md` §2 | The turn now **opens on the stake**: "Over an hour of sleep, cut..." The attribution moves to the end of the line. |
| **Payoff before the loop tag** (D2) | `decisions.md` D2 | Kept. The 5 AM payoff comes first, then a tag of 8-11 words that runs into "Midnight energy drink?". |

## 3. The two drafts

### A: minimal punch-up (same 8 scenes, same order, 90 words)

| # | v3 | A | Why |
| --- | --- | --- | --- |
| 1 | ...about half **of it** can still be in your blood. | ...about half can still be in your blood. | Saves a word for the turn. Same claim, same hedge. |
| 2 | I'm your liver. But what did it cost you? | I'm your liver. **And your sleep pays for this.** | Fixes the auditor's dead beat. It names the stake (sleep) at 6 s instead of a meme, and the turn pays it off. The receipt can print "SLEEP: ?". |
| 3 | 12:20. It blocks the signal that says "I'm tired." | 12:20. "I'm tired"? Blocked. **Left on read.** | The mechanism said as a group-chat joke. The earmuff visual already shows the bubble bouncing off unanswered. |
| 4 | 1 AM. Wide awake. I'm on the night shift, breaking it down. | 1 AM. **You're scrolling.** I'm on night shift, breaking it down. | You against me. It removes "wide awake" (audit: "did I sleep?"). |
| 5 | One sleep study: a big dose 6 hours before bed still cut over an hour of sleep. | **Over an hour of sleep, cut** by a big dose even 6 hours before bed. One sleep study. | The lecture cliff. The stake is now the first word of the cut. "hour" lands at **15.6 s** in the A demo, against 20.6 s in v3. |
| 6 | And people didn't even notice. | (same) | Already the best line. |
| 7 | 5 AM. Alarm in 2 hours. I'm still on it. | 5 AM. **You're asleep.** Alarm in 2 hours. Still on it. | Sleep clarity: you DID sleep, just less (Drake). |
| 8 | Tonight you're wiped. Didn't notice? So you reach for another... | **Tonight? You're wiped. No idea why.** So you reach for another... | The "?" forces the break that kills "your wife". "No idea why" is the in-character callback to "didn't notice". Whisper base and small both hear it correctly. |

Top text: `CAN: 1` / `SLEEP: ?` (audit fix: `SLEEP: 0` claimed you never slept).
**Visual cost:** none. Scenes read words through `A.w()` with the hit word as the fallback.
- Scene 2's receipt now fires on "pays" (the hit).
- Scene 3 fires on "blocked" (the hit).
- Scene 8's shrug falls back to the hit.

### B: bold rewrite (9 lines, 90 words)

1. "Midnight energy drink? By 5 AM, about half can still be in your blood."
2. "I'm your liver. Nobody asked me. Or your sleep."
3. "12:20. "I'm tired"? Blocked. Left on read."
4. "1 AM. Group chat? I'm breaking it down."
5. "3 AM. One more video? Still at it." *(new scene)*
6. "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study."
7. "People didn't even notice."
8. "5 AM. Finally asleep? I'm halfway-ish. Alarm at 7."
9. "Tonight? You're wiped. So you reach for another..."

How B works:
- **The liver has a grudge:** it wasn't consulted, and neither was your sleep. That gives it a want, and the turn pays it off.
- **The timeline is a rule of three.** "Your thing? My shift." repeats at 1 AM and 3 AM, then breaks at 5 AM, when the alarm walks in.
- **Every beat ends on one punch:** read / down / it / notice / 7.
- **It is a joke script, not a fact list.** The facts are the same five, in the editor's words.
- **Turn timing:** it starts at 16.8 s of 32.9 s (51%), and the stamp word "hour" comes at 17.5 s.

**Build cost:**
- **New 3 AM scene.** Reuse `s04` with a violet background, the clock at 3:00, and the "you" inset showing a phone video. Lines 6-9 then map to `s05`-`s08`, which is a renumbering in `SCENES`.
- **Voice tool:** `kokoro_voice.py` needs per-line `kokoro_gap`/`kokoro_speed` (the 1-line patch above).
- Score sections are already re-keyed in the JSON.

### Hook scores (`hookscore.py`, first two lines)

| Version | Score | Note |
| --- | --- | --- |
| v3 (with "of it") | 72 STRONG | |
| v3 without "of it" | 73 | |
| **A** | **48 WEAK** (S74 A86 St36 C24 B100) | |
| **B** | **55 WORKABLE** (S74 A86 St36 C41 B100) | |
| "...Nobody asked me. What's it cost you?" | 73 | Over the 90-word cap |

- **The drop is the keyword scorer, not the hook.** It awards "cost", "what" and "?" (see `hooks_retention.md`: the scorer "barely separates hits from misses"). The lines it rewards are exactly the meme line the auditor measured as a swipe point.
- **Line 1, which is what plays at 0-2 s, scores 42 in every version, v3 included.** I took the auditor's evidence over the keyword score.
- **If the team wants the 70+ gate,** B's line 2 can become "I'm your liver. Nobody asked me. What's it cost you?" (73), cutting "-ish" and "at" elsewhere. I'd rather not: it brings the meme back.

## 4. Fact check against the editor's wording (please sign off)

Nothing new is claimed. The reworded spots, in order of risk:

1. **Turn reorder (A5/B6):** "Over an hour of sleep, cut by a big dose even 6 hours before bed. One sleep study."
   - Same Drake 2013 numbers. "A big dose" is kept, never "a can".
   - **"One sleep study" is still spoken** (must-not-claim rule 11), now as the closing tag.
   - "even" replaces "still".
   - Risk: a listener could hear the first 6 words as being about *their* can. They are followed at once by "by a big dose". Fallback if the editor objects: "One sleep study: over an hour of sleep, cut by a big dose, even 6 hours before bed." It is the same length and keeps the stake in the first second of the line.
2. **B8 "I'm halfway-ish"** at 5 AM: the liver's side of "about half can still be in your blood". "-ish" is the "about" hedge. Fallback: "I'm about halfway" (+1 word).
3. **A2 "your sleep pays for this"**: story, the auditor's own proposed wording, no number.
4. **"\"I'm tired\"? Blocked."**: v3's "blocks the signal that says I'm tired", compressed. "Left on read" is a joke gloss, not a claim.
5. **Story lines about "you"** (scrolling, group chat, one more video, finally asleep, alarm at 7) carry no body claim. "One more video", never "one more can".
   - "You're asleep / Finally asleep" at 5 AM agrees with Drake: people slept, less.

The `facts` arrays in both JSONs carry these notes.

## 5. Delivery notes from the demos (faster-whisper base.en and small.en)

1. **All content words come through in both demos.** "wiped" is clean in both, and "halfway-ish" is heard as "halfway -ish".
2. **Natural sentences voice better than colon lists.** My first B draft used "You: group chat. Me: ...". Kokoro grouped it as "...group chat me, | breaking it down", with the pause on the wrong side of "Me". I rewrote it as "Group chat? I'm breaking it down." Keep the colons out of `spoken`.
3. **Line 1's "?" does not rise with am_michael, whatever the wording.** I measured F0 on "drink" for five variants, the question alone included. It goes 96→97 Hz in v3 and 100→83 Hz alone, and whisper writes "drink." every time.
   - So this is a voice limit, not a wording one. With Michael it reads as deadpan, which suits the character.
   - If the rise matters, use Puck for the hook, or the auditor's two-chunk voicing (a tool change).
4. **Lengths:**
   - **A** is 31.5 s. The turn starts at 15.5 s (49%) and "hour" lands at 15.6 s.
   - **B** is 32.9 s. "hour" lands at 17.5 s.

## 6. Recommendation

**Ship A now; test B as #1's v5 or on Short #4.**
- **A** fixes all four of the auditor's script findings: the dead line 2, the lecture cliff, the sleep contradiction and "your wife". It adds three jokes, needs no art changes, and keeps every scene.
- **B** is the funnier script and the stronger series template: the "your thing? my shift" triple can return in #2 and #3. It costs one new scene and a 1-line voice-tool change.
- Listen to `council/r2_script_A.m4a` and `r2_script_B.m4a` side by side on a phone speaker before choosing.
