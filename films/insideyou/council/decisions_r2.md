# Round 2 decisions: Short #1 v4

Read: `r2_audit`, `r2_retention`, `r2_visual`, `r2_sound`, `r2_writer`, and the debate files `r2_debate_facts`, `r2_debate_auditor`, `r2_debate_visual`, `r2_debate_sound` and `r2_debate_writer`.

## Decisions

1. **Script: A.** The writer, visual director, fact editor and auditor all chose it. B's rule-of-three pattern becomes the template for #2 and #3.
   - Line 5: "One sleep study: over an hour of sleep, cut by a big dose, even 6 hours before bed." The auditor and visual director prefer this order, and the fact editor accepts it. It puts the attribution first, so "over an hour of sleep" can't be heard as sleep you got.
   - Line 2: "Your sleep pays for this."
   - Line 6: "People didn't even notice."
   - Top text: `CAN: 1` / `SLEEP: ?`. Every on-screen "SLEEP: 0" becomes "?".
   - Captions always come from the script text. Whisper is used only for timing (the fact editor's rule).
2. **Voice: the 60/40 Michael:Puck blend through the sound designer's prosody engine.** The owner chose it by ear on 16 Dec, and it measured best on Script A. Its settings are locked in `tools/voice_blend.json` for the whole series.
   - "I'm tired?" in line 3 is voiced by the brain in a second stock Kokoro voice (sleepy), if it passes the Whisper check. The auditor found that otherwise it sounds like the liver.
3. **Gate before the owner sees v4** (the auditor):
   - `tools/words_json.py` passes: no wrong or missing word;
   - "half" is spoken by 3.0 s;
   - the finished length is 27-31 s;
   - the caption band is clear;
   - the last frame matches frame 0.
4. **Word timing:** `audio/words.json` is now read by the engine (built 16 Dec), and everything is keyed on it.
5. **Picture:** the visual director's patch, applied to a v4 copy of the scenes (the older projects keep theirs), with these fixes:
   - **Beats:** sorted by time (the auditor found a masking bug); any beat word missing from its line fails loudly.
   - **Line 5:** no longer a grey lecture room. Its own events lead: the clipboard thrust, the dose drop, the clock sweep, the sleeper swallowing the dose. The "-1 HOUR" stamp sits away from the can (the fact editor).
   - **Line 6 sleeper:** reads as a person asleep in bed, not a moon or an eyeball.
   - **"You":** big and readable where the jokes need it: a phone glow at 1 AM, a sleeper at 5 AM.
   - **Frame 0:** the can mid-crack, without breaking the loop.
   - **Transitions:** no near-white whip frame; line 8 comes in on a whip.
   - **Source line:** "J Clin Sleep Med, 2013" stays on screen at the turn.
6. **Sound:**
   - **Frame 0:** a short crack plus fizz, the heartbeat quiet underneath, no tick.
   - **The turn:** a riser into line 5's hard cut and a stamp on "cut". The music drops for all of line 6, a stamp and boom land on "notice", and the music comes back on a strong beat at line 7.
   - **The hush:** the old hush is deleted.
   - **Line 5 effects:** a drop sound on "dose" and ticks on "six".
   - **Whoosh:** none on hard cuts (an engine option).
   - **Hits:** one hit per moment.
   - **Tails:** a voice lead-in of 0.08 s and a tail of 0.30 s; the loop riser fills the gap.
   - **Loudness:** -14 LUFS, at most -1.3 dBTP, the bed 13-14 LU under the voice.
7. **Packaging and description:**
   - The fact editor's four description items: "for most adults, about half"; "400 mg pill, 12 sleepers"; the FDA line on children and teens; "not medical advice".
   - The audience is set to "No, it's not made for kids".
   - The cover frame is re-picked about 0.3 s after "half".

## Build order

1. **Sound designer:** create `films/insideyou/01-energy-drink-v4/` (Script A final, phrase tables, cues on A's words), move the prosody engine into `tools/`, voice it, then run words.json and the mix.
2. **Visual director, in parallel:** the code-only work (patch, fixes, engine options), then beats and scenes on the real timing once step 1 is done; then a draft render and a frame check.
3. **Showrunner:** the full render, the gate, the preview to the owner.
