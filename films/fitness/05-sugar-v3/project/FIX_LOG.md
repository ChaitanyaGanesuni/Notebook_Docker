# v3 fix log: every item from AUDIT_v2.md

✅ fixed · 🟡 improved (a limit remains, stated) · ⏸ kept on purpose (reason given)

| # | Audit item | What changed in v3 |
|---|---|---|
| 1 | Bottle floats beside the hand | ✅ The palm-normal sign was wrong for this rig (the palm side is fingers × index-side). `gripPose` and `inHand` are fixed, the grip curls tighter (0.95) and the thumb wraps. The bottle sits in the closed hand from the lift to the end. |
| 2 | The can isn't at his lips; the mouth is closed | ✅ The lip point is measured from the mesh (y 1.778, z 0.170) and tracks the head's rotation. The can's rim goes to the lower lip, the jaw opens as it tilts, and the camera is a 3/4 profile where the contact shows. |
| 3 | Study payoff on screen for 0.6 s | ✅ The scan now runs on "in just nine days", with a live counter **7.2% → 3.8%**. The improved liver then holds about 1.5 s, through "their liver fat dropped". |
| 4 | Day roll in 0.4 s plus a white flash | ✅ The roll runs 3 → 30 over about 1.25 s (a beat added before the line), with ticking. The flash went from 0.55 to 0.22. |
| 5 | Frame 0 doesn't say "liver" | ✅ Frame 0 shows the whole liver (its wedge shape), with "HIS LIVER" and "30 DAYS. ZERO ADDED SUGAR." fully on screen from the first frame. |
| 6 | Sweet-potato liver | 🟡 New material: deep red-brown tissue with lobule mottling under a yellow fat cast in soft patches. Softer clearcoat, a sharper lower edge, a deeper groove between the lobes, and short vessel stubs. It's closer to a medical illustration but still stylised. |
| 7 | Green-olive gallbladder | ✅ Smaller, matte olive, tucked under the right lobe. |
| 8 | Coil-spring ribs | ✅ Ribs removed. |
| 9 | Rib-end shards | ✅ Gone with the ribs. |
| 10 | X-ray eye goggles | ✅ Eyes, lashes and brows are hidden in X-ray. |
| 11 | Blocky square dust motes | ✅ Round, soft dots, and all of them sit behind the body (none near the lens). |
| 12 | The liver floats in an empty torso | ✅ Faint ghost lungs, heart and stomach at 8% opacity; only the liver is in colour. |
| 13 | Flat expression, no smile | ✅ A smile rig, built by testing the face bones (mouth corners out and up, cheeks lifted): a small smile at Day 30, a bigger one in the final close-up. |
| 14 | Dark close-up, eyelash line, no foreground can | 🟡 It's now a "can's-eye" shot, looking up at him from the counter with a face fill light. Lashes are darker and the squint lower. No foreground can, because the can's height and his face can't share a frame. |
| 15 | Jagged hairline | 🟡 4× MSAA on the whole render (it had none) plus a softer hair alpha cut. The edge is smoother; the hair cap's shape is the asset's. |
| 16 | Plasticky orange skin, red nipples | 🟡 18% desaturation and subtle blotch variation, less sheen, a touch more roughness. |
| 17 | Spider hand on the reach | ✅ Fingers half-curled during the reach, and he leans in. |
| 18 | Sugar cubes through his face | ✅ The cubes are pushed out of a 16 cm sphere around his head. |
| 19 | Day 30 body the same as Day 1 | ✅ A **DAY 1 \| DAY 30 split screen**: the same frame rendered with both bodies, wiped in. The belly change goes from 0.32 to 0.5 morph, labelled an illustration. |
| 20 | Shirtless in a kitchen | ⏸ Kept: your brief (Phase 4) says to keep the same clothing and character identity, and the X-ray needs the bare torso. |
| 21 | Kitchen doesn't read as a kitchen; habit cans unseen | ✅ An open shelf with jars and a wall clock at head height behind him, lower upper cabinets, and three empty cans on the island in the Day 1–3 shots (gone by Day 30). |
| 22 | Blown-out counter | ✅ A darker stone, highlight roll-off in the grade, and a lower kitchen exposure. |
| 23 | Brightness swings | 🟡 The X-ray background is lighter navy, kitchen exposure is down and the flashes are softer. The swing is smaller but still intentional (X-ray vs. life). |
| 24 | Grid lines in the study | ✅ Grid removed. |
| 25 | Empty bottom of the study frame | ✅ The livers are larger and centred, and the citation and disclaimer sit at the bottom. |
| 26 | 5 s of the same X-ray look | ✅ Sugar cubes stream down into the liver. On "swapped" they give way to orbiting starch grains, and the camera moves differently in each of 3 shots. |
| 27 | Dive passes through the bottle and fogs | ✅ The bottle is hidden during the dive, the flash is shorter (0.24 s) and weaker, and the comment card leaves before the dive. |
| 28 | Almost no depth of field | ✅ The kitchen aperture went from 0.0025 to 0.006 (0.008 in the close-up) and maxblur from 0.006 to 0.01. |
| 29 | Smear leaves a title ghost | ✅ A lighter smear (16% vs 20%, 3 copies), and chips start 0.15 s into a shot. |
| 30 | Titles repeat captions | ✅ The scene labels are small chapter chips ("HIS DAILY SUGAR HABIT", "THE CRAVINGS"), and no title says the same as the caption. Captions are off in the study shot (its numbers carry it) and in the CTA (the title and the comment card carry it). |
| 31 | "DAY 3" three times | ✅ The chip says "THE CRAVINGS"; Day 3 is only in the HUD. |
| 32 | Bad caption splits | ✅ Phrase-aware breaks: never after a word that leans on the next ("the, for, added, give…"), with orphans penalised. For example "HE QUIT / ADDED SUGAR / FOR 30 DAYS", "COULD YOU / GIVE UP…". |
| 33 | "41 CHILDREN" vs "41 KIDS" | ✅ The voice now says "children". |
| 34 | Small print unreadable / overlaps the can | ✅ Notes are 40 px, and the HUD sub-line 46 px. "Illustration · results vary" moved under the HUD, away from the props. |
| 35 | HUD never shows Day 1 | ✅ New Day 1 beat: the HUD reads 1, then 3, then rolls to 30. |
| 36 | Comment box near the like column | ✅ 700 px wide (x 190–890). |
| 37 | No decision to quit | ✅ New line and shot: **"Day one: he stopped."** He puts the can down on the counter and lets it go. |
| 38 | Soft payoff | ✅ New line: **"After thirty days, the habit had flipped: water, not cola."** It comes with the split-screen, the smile and the choice shot. |
| 39 | Choice not staged | ✅ The can and bottle are 27 cm apart. His hand goes toward the cola, pauses, then switches to the water, grips and lifts. |
| 40 | Too fast (188 wpm, CTA 225) | ✅ About 168 wpm overall; the CTA is about 208 wpm (slower, but it's the longest line). |
| 41 | Can-opening sound mismatch | ✅ Removed. The Day 1 set-down gets a soft stamp. |
| 42 | Music too faint | ✅ The music stem went from -28 to -23 LUFS after ducking; the voice stays clear. |
| 43 | Pause/rush imbalance | ✅ Pauses rebalanced: 0.65 s before the Day 30 beat, 0.45 s before the CTA. |
| 44 | Not a deep documentary voice | 🟡 Same series voice (your locked Kokoro blend), lowered 1 semitone for a deeper tone at the same timing. |
| 45 | Title 61 characters | ✅ The recommended title is "His Liver After 30 Days Without Sugar 😳" (37); your brief's title is kept as the alternative. |
| 46 | Cover had the sweet-potato liver | ✅ The cover is re-rendered from v3. |
| 47 | Caption pops at the loop seam | ✅ The first caption waits 0.1 s, so the loop's first frames match the last. |
| 48 | "After" liver drawn perfectly healthy | ✅ The scan now leaves residual fat (shader fat 1.0 → 0.25), and the counter shows the real median 3.8%. "Illustration of the study result" is at 40 px. |
| 49 | "ZERO ADDED SUGAR" vs the study's sugar → starch | ✅ The study line now reads "SUGAR SWAPPED FOR STARCH · SAME CALORIES", which is clearly a different intervention from his. |
