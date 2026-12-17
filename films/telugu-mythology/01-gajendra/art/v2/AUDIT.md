# Version 2 art: how each scene was checked

All art made in one ElevenLabs flow ("Katha Sagaram #1 Gajendra v2"): a character sheet first
(`character_sheet.png`: Asian elephant with gold forehead plate, mugger crocodile, four-armed Vishnu with discus
upper right, conch upper left, blessing hand lower right, mace lower left), then one 9:16 picture per line made
with the sheet as reference (GPT Image 2.5, 2K), then a 5-second clip from each picture (Kling 2.5 Turbo,
1080x1920, 24 fps) in `../clips/raw/v2_NN.mp4`.

## Pictures: first pass vs the story

| Line | First pass | Problem | Fix |
|---|---|---|---|
| 1 | Vishnu in the sky; elephant smiling | Nobody comes yet; must read as pain | Regenerated without gods, then edited the face to pain and fear |
| 2, 3, 4, 7 | Vishnu standing nearby | He only comes after the call (line 8) | Edited him out, everything else kept |
| 6 | Three panels, Vishnu in each; crocodile at the head | Wrong story, wrong grip | Regenerated as one time-lapse frame |
| 8 | Vishnu already arriving; crocodile at the neck | He hears the call in line 9 | Regenerated: only light from the parting clouds |
| 11 | Vishnu with two arms | He has four | Edited in the upper pair of arms, hands empty |
| 13 | Crocodile still gripping at the moment of release | Both are freed | Edited the crocodile out |
| 5, 9, 10, 12, 14 | Pass | | |

Rejected first passes are in `rejected/`.

## Clips

Every clip was checked frame by frame (six frames each). All 14 kept. Two needed trimming in `draw_scenes.py`:

- Line 3: the bite lands at 2.5 s, then the crocodile swims off. Only 0.2-3.4 s is used, timed so the bite
  meets 'పట్టుకుంది'.
- Line 10: after 2.7 s the camera drifts to the throne and the discus melts into a gold blob. Only the rush
  (0-2.7 s) is used, in slow motion.
- Line 12 is timed so the discus hits the water on 'మెరిసింది'.

## Facts the pictures keep

- Gajendra is an Asian (Indian) elephant; the herd could not free him (Bhagavata 8.2).
- No god appears until Gajendra calls (lines 1-8).
- Pothana: Vishnu leaves without telling Lakshmi, without conch and discus, without Garuda, still holding the end of
  Lakshmi's sari (lines 10-11): his hands are empty, conch and discus left on the throne, Garuda startled.
- Gajendra lifts a lotus; the Sudarshana discus frees him, shown as a flash on the water, nothing graphic (8.3).
- Two freed souls rise: the Gandharva (with a veena) and the king Indradyumna (crowned) (8.4).
