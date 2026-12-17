# Audit: Day 30 Club #1 (push-ups), v1

How I checked: a frame every second (`dense` sheet), key frames with the YouTube Shorts UI zones drawn on,
the loop seam, the mix measured as a whole and per stem, line and shot timing from `align.json`, and the facts
against the sources. I can't listen, so "how it sounds" comes from measurements, not ears.

## Must fix (they cost views or trust)

1. **Text hidden under the Shorts UI.** The bottom ~20% of the screen is covered by the title, channel name and
   music line, and the right edge by the like/comment/share buttons. These all sit there now:
   - the "DAY 1 / DAY 30" labels (y = 81%);
   - the "Illustration · results vary" disclaimer (95%, completely hidden, and it's our honesty line);
   - the CTA's "30" badge (88%);
   - the right edge of the study card, where the citation ends ("...10 YEARS").

   **Fix:** keep everything between 12% and 78% of the height, and the card inside x = 8-82%.
2. **The music is basically inaudible.** After ducking it measures -34 LUFS against a -14 LUFS mix (20 LU
   under). The voice runs 94% of the time with 0.15 s gaps, so the music never surfaces. Loudness range is 1.0 LU,
   which reads as flat and wall-to-wall. **Fix:** music about 6 dB up (target about -26 to -28 LUFS under the voice),
   lighter ducking, and a few real pauses of 0.4-0.6 s after the big beats (the hook, "sagging?", "Day thirty",
   the 96%).
3. **The music is a basic synth loop I wrote in code.** I can't judge it by ear, and simple sine/saw beats often
   sound cheap. **Fix:** a royalty-free track (YouTube Audio Library, free, or a CC0 track), or have you listen and
   decide.
4. **The loop is broken at the end.** The last 0.5 s fades to -33 dB (0.45 s of tail silence plus a fade), so a
   replay starts after a gap, and replays count as views. **Fix:** cut on the last word, no fade. End on the same
   camera as frame 0, so the jump back to the hook feels like one shot.
5. **A 9 s static stretch (35.9-44.7 s).** The study card sits over the same dark shot for two lines. It's the
   longest shot by far (every other shot is 2.4-4.4 s) and right where people swipe. Also, one frame shows "0%"
   while the number counts up. **Fix:** split it into three shots:
   - push-up counter "40+";
   - a heart X-ray with a pulse for "96% fewer";
   - the card with its citation.

   Count from "??" straight to 96.
6. **The face is frozen.** He never blinks or changes expression for 48 s, which is the main thing that makes a
   realistic human look uncanny. **Fix:** blinks every 3-5 s using the eyelid bones (the MakeHuman rig has them),
   a strain face on the push-ups, a wince on "sore", and a grin on the flex.

## Should fix (polish that makes it feel premium)

7. **The hook is slow to pay off.** The Day 1 to Day 30 body change takes 3.6 s and the first second barely
   moves. **Fix:** flash the Day 30 body in the first 0.3 s (a "here's the end" tease), then rewind to Day 1. Or
   run the morph in under 2 s with a punch-in.
8. **The visual for "triceps help" is weak.** It's a small label and a faint ring. **Fix:** a triceps X-ray
   region (same shader as the chest) from a side camera.
9. **The "chest fat" glow looks like a lighting error,** not fat. **Fix:** an X-ray-style yellow fat layer in the
   shader with a soft blobby texture, then the cross.
10. **The white "tendon" patch at the armpit** in the standing X-ray looks like a bandage. **Fix:** only show it
    in the push-up close-up, and make it thinner.
11. **The voice is fast:** 3.19 words/s, against about 2.6-2.9 for clear Shorts narration. **Fix:** cut about
    12 words or slow 5% (the pauses in item 2 also help).
12. **Week 4 camera:** his head is very close on the right with a bright window behind; the Day 1 vs Day 30 split
    has both athletes small. Tighten both.
13. **The hips-sag shot is subtle.** The red line appears about 0.3 s after "sagging". **Fix:** show it on the word,
    exaggerate the sag a little, and slow-mo the drop.
14. **The flex has open, flat hands.** **Fix:** fist poses (curl the finger bones).
15. **Skin:** uniform and a bit plastic up close, and the hair edges are jagged. **Fix:** a subtle pore/normal
    detail map, a hair alpha-to-coverage or a second hair layer, and slight colour variation (redder knees,
    elbows and cheeks).

## Small things

16. **One wording isn't hedged.** "The reps start feeling easier" says it as fact; make it "should start feeling
    easier". Everything else is hedged or sourced (Yang 2019 on screen; Vispute 2011, ACSM in the description).
17. **One caption is too long.** Line 13 is a 120-character caption cue; split it into 2-3 cues.
18. **Repeated whooshes.** A whoosh on all 14 cuts gets samey. Use them on half the cuts and vary pitch.
19. **Shorts that look like underwear.** The shorts are fine for YouTube, but longer shorts or a tank top read
    as more "fitness channel" and less "underwear" at a glance.

## What already works (keep)
The realistic body and gym; Day 1 vs Day 30; the X-ray chest; the green/red form lines; a text change every
2.4-3 s; the citation on screen; the loop line ("...and find out" -> "What happens to your body..."); -14.0 LUFS
with a -1.5 dBTP true peak.

## v2: what changed (every item above)

| # | Fix in v2 |
|---|-----------|
| 1 | Everything important now sits above 76% of the height. The Day 1/Day 30 labels and the disclaimer are at 69-74%; the study card is inside x = 10-80%; the end badge is at 71%. |
| 2 | Music about 7 dB up: -27.4 LUFS after ducking (was -34). Lighter ducking (2:1). Real pauses: 0.45 s after the hook, 0.3 s after "sagging?", 0.6 s after "Day thirty", 0.3 s after the 96%. |
| 3 | The code-made loop is replaced by "Inspiration" (FreePD, public domain / CC0, 117 BPM). It drops out under "Day one… Day thirty" and slams back on the reveal. |
| 4 | No tail fade or silence; the audio runs to the last frame. The CTA shot ends on the hook's exact camera and Day 30 pose, and the hook now opens on that Day 30 frame, so the loop has no visible jump. |
| 5 | The study is now three shots: a push-up rep counter to "40+", the heart glowing through the chest with "??%" -> "96%" (no 0%), then the citation card. |
| 6 | Blinks every 2.8-4.6 s; an effort squint, brow and parted lips that follow each rep; a wince on "sore". Smiles weren't usable: the MakeHuman mouth bones barely move the lips. |
| 7 | The hook opens on the Day 30 body ("THE END RESULT…"), flashes and rewinds to Day 1 at 0.4 s, then morphs in 2.3 s with a punch-in. |
| 8 | A triceps X-ray (same shader, fibres along the arm), shown from a back-side camera with its own label. |
| 9 | Chest fat is now an X-ray yellow fat layer on the body, not a glow. |
| 10 | The tendon is thinner, and hidden on the standing shots. |
| 11 | 142 words instead of 150, read 3% slower: 2.85 words/s (was 3.19). |
| 12 | Week 4 camera pulled back with no window behind his head; the split shot is closer. |
| 13 | The sag is 35% deeper and drops slowly into the word "sagging". |
| 14 | Fists on the flex (finger bones curled). |
| 15 | Pore-scale normal detail, redder knees, elbows, cheeks, nose and ears, and alpha-to-coverage hair edges. |
| 16 | "The reps should start feeling easier." |
| 17 | Captions split into cues of 42 characters or fewer. |
| 18 | Whooshes on every other cut only, with varied seeds. |
| 19 | Mid-thigh athletic shorts (the shader hem moved from 30% to 50% of the thigh). |
