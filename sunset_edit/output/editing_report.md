# Sunset edit: editing report

**Source:** `1000155022.mp4`, 576 × 1024, 30 fps, 125.07 s, H.264 at 0.66 Mbit/s. Never modified: its SHA-256 is compared before and after every run.

**The idea:** the clip is one unbroken take in which the sun really does sink and dissolve into haze. Every edit tells that story in order, from a full coral sun to a last ember.

## 1. Shot selection

Every frame was measured for sharpness, camera motion, horizon tilt, exposure, white balance, and how strongly the sun stands out from the haze.

| Source time | What is there | Measured | Decision |
|---|---|---|---|
| 0.0–6.2 s | Full zoom, largest sun, fishing boat | 1.6° tilt, slow drift, soft water | **Hook**, boat detail |
| 6.2–7.1 s | The phone zooms out abruptly (2.03× to 1.09×) | up to 13 px/frame | Cut; hidden inside a matched dissolve |
| 7.1–11.0 s | Widest view, strongest peach sky | steady, 0.45 px/frame | **Pull-back**, **tilt-down** |
| 11.0–13.3 s | Same view, auto-exposure dips 25% | steady | Used, exposure evened out |
| 13.3–18.5 s | Botched re-zoom, whip pan, refocus | up to 64 px/frame, badly blurred | **Rejected** |
| 18.5–31.5 s | Steady, flat, cyan cast | steady, 2.0° tilt | Long version only |
| 31.5–40.0 s | Sharpest water, birds crossing | sharpest in the clip | **Birds** |
| 40–88 s | Sun sinks and fades; white balance jumps at 81.0 s | very steady | **Time-lapse peak** |
| 88–101.8 s | Last ember in the haze, low contrast | steady | **Closing** |
| 101.9–125 s | Phone being put away: fabric, hands, passers-by | 82 px/frame average, zero sharpness | **Rejected**, unusable; also shows other people |

- **Best opening:** 3.3 s. The sun is at its largest and cleanest, with no wait for a zoom.
- **Best closing:** 95–101.8 s. The last steady seconds, with the sun almost gone.

## 2. Master timeline (43.3 s, 72 BPM)

At 72 BPM one beat is exactly 25 frames, so every edit point sits on a beat to the frame.

| Out | Source | Shot | Move | Music |
|---|---|---|---|---|
| 0:00–0:02.5 | 3.3–5.7 s | Coral sun, *"Some sunsets feel like a goodbye."* | slow drift out | solo piano |
| 0:02.5–0:06.7 | 7.7–11.8 s | Same move opens to the peach sky | pull-back 2.5× → 1.13× | piano, pad |
| 0:06.7–0:10 | 0.0–3.3 s | Sun and fishing boat | slow push | left hand enters |
| 0:10–0:13.3 | 9.7–13.0 s | Clean cut to open sky, tilting down with the sun | reveal | strings begin |
| 0:13.3–0:20 | 32.7–39.3 s | Birds cross; real time | almost still | build |
| 0:20–0:33.3 | 39.3–87.5 s | **Peak:** the sun sinks, *"Some moments deserve to last forever."* | pull-back 2.2× → 1.42×, 1× → ~4.6× → 1× | full strings, top melody note |
| 0:33.3–0:36.7 | 87.3–90.6 s | Dark water, lifting to the last of the sun | tilt up | release |
| 0:36.7–0:43.3 | 95.2–101.8 s | Ember in the haze, *"Chasing sunsets."* | slow push in, fade | solo piano |

**The master without text** (`sunset_cinematic_master_no_text.mp4`) is the same cut, grade and music with the three titles left out.

**The Reel (20.0 s)** is a separate, faster cut with no text, made for Reels and Shorts. It is exactly six bars of the score at its strongest point, slightly louder and richer in colour than the master.

| Out | Source | Shot | Music |
|---|---|---|---|
| 0:00–0:03.3 | 5.0–6.0, 7.2–9.9 s (4.0–5.0 s at the loop) | Coral sun, opening out to the full sky | piano already moving |
| 0:03.3–0:05 | 0.7–2.3 s | Fishing boat | build |
| 0:05–0:06.7 | 33.0–34.7 s | Birds crossing | build |
| 0:06.7–0:10 | 9.5–12.9 s | Tilt down the peach sky to the sun | strings arrive |
| 0:10–0:16.7 | 39.3–90 s | The sun sinks, up to 9.6× speed | peak, top melody note at 0:13.3 |
| 0:16.7–0:20 | 98.5–101.8 s | Ember in the haze, blooming into the opening sun | release |

Picture and music both loop: the last ember sits exactly where the opening sun appears, so the full sun grows out of it.

**The single take in 4K** (`sunset_single_take_4k.mp4`, 20.0 s, 2160 × 3840) is one unbroken real-time shot, source 30.7–50.7 s: the sharpest water in the clip, a strong sun, and birds crossing. The frame is fixed. There are no cuts, zooms, speed changes, titles, added glow or vignette; the colour grade is the same as the other versions. The 4K size is an enlargement of the 576 × 1024 original, so it adds pixels, not new detail; the water is smoothed slightly to hide compression marks that 4K would expose.

**The Instagram short** (`sunset_instagram_short.mp4`, 20.0 s, 1080 × 1920) is the complete sunset in one fixed shot, source 20.0–100.7 s at a constant 4× speed. No cuts, zooms, speed changes, titles, added glow or vignette. Each frame blends about two seconds of footage, so the water is smooth and the phone's compression marks disappear. Birds are too quick to survive that blending; the boat stays until it drifts out of frame. The music loops; the picture restarts with a plain cut.

**The Instagram short in 4K** (`sunset_instagram_short_4k.mp4`, 2160 × 3840) is the same shot rendered again and enlarged. It adds pixels, not new detail.

**The long version (93.3 s)** keeps nearly all usable footage in real time, with no text. It is 0–6.2 s, 7.2–13.3 s, and one unbroken 82-second take from 19.6 s to 101.8 s.

## 3. Picture

- **Stabilisation.** Ordinary stabilisers follow texture, and here the only texture is moving water. The horizon and sun were tracked instead and the frame locked to them. Tilt of 1.2–2.3° is levelled in every shot. Framing never looks past the edge of the source, so there are no borders or invented pixels.
- **Exposure and white balance.** The haze just above the horizon is held to one slow colour path, which removes the phone's automatic jumps while letting dusk fall naturally. The upper sky needed a second anchor, because the phone brightens it separately whenever exposure dips; its height profile is now held to a slow path too.
- **Grade.** Lower mid-tones with protected highlights; peach, coral and rose lifted more than blues; slightly cool shadows against warm highlights; a limit on saturation so nothing goes neon; graduated darkening on the water; light glow taken from the sun's own light; fine grain.
- **Sky and sun.** The phone's compression had broken the gradient into blocks and the fading sun into notches. Averaging neighbouring locked frames recovers the smooth shape that was filmed.
- **Water.** Texture keeps its original brightness detail, and its blocky colour is rebuilt as a smooth field. In the time-lapse, each frame averages about two seconds of footage for a long-exposure look.
- **Nothing was generated.** The sun, sky, water, boat and birds are all from the clip.

**Limits.** 1080 × 1920 is an upscale of a 576 × 1024 original, and close shots use only part of that frame. Averaging removes noise and blocks, but it cannot restore fine detail that was never recorded, so the water is soft when viewed very close.

## 4. Sound

- **Original audio:** wind rumble with people talking through most of it, so it is not used directly. Short grains from three stretches with the least speech (28–30.8, 60.5–63 and 67–69.4 s) sit under the mix as real shore ambience.
- **Ocean:** synthesised swells, mixed to step back as the strings rise.
- **Music:** an original piece in D major written for this edit. No commercial music was used.
- **Instruments:** piano from Salamander Grand Piano V3 by Alexander Holm (CC BY 3.0); strings from MuseScore General (MIT).

**Credit to include in the caption:** `Piano samples: Salamander Grand Piano by Alexander Holm (CC BY 3.0)`. Typeface: Cormorant Garamond (OFL 1.1).

## 5. Quality control

<!--QC-->
All exports pass. Each was measured on the finished file, and its frames and transitions were reviewed as stills.

| | Master | Reel | Long version |
|---|---|---|---|
| Length | 43.33 s, 1,300 frames | 20.00 s, 600 frames | 93.33 s, 2,800 frames |
| Format | 1080 × 1920, 30 fps, H.264 High | same | same |
| Size | 76.7 MB, 14.2 Mbit/s | 37.3 MB, 14.9 Mbit/s | 91.6 MB, 7.9 Mbit/s |
| Decode errors, frozen frames | none | none | none |
| Black frames | only the closing fade | none | only the closing fade |
| Largest sky change between frames (limit 1.6 of 255) | 1.12 | 1.53 | 1.00 |
| Largest sun offset in a dissolve (limit 16 px) | 13.3 px | 11.7 px | 9.8 px |
| Edit points off the beat | 0 ms | 0 ms | 0 ms |
| Loudness, true peak | −16.0 LUFS, −1.5 dB | −14.1 LUFS, −1.5 dB | −16.0 LUFS, −1.5 dB |
| Framing past the source edge | 0 px | 0 px | 0 px |
| Text inside safe margins | yes | no text | no text |

The four later versions pass the same checks:

- **Master without text:** 43.33 s, 1080 × 1920, 77.6 MB, largest sky change 1.09, −16.0 LUFS.
- **Single take in 4K:** 20.00 s, 600 frames, 2160 × 3840, 95.0 MB, 38 Mbit/s, largest sky change 0.59, −14.2 LUFS. The sun stays within 1.4 px of its natural path, measured at 1080 × 1920.
- **Instagram short:** 20.00 s, 600 frames, 1080 × 1920, 41.8 MB, largest sky change 0.69, −14.2 LUFS. The sun stays within 2.1 px of its natural path, and no part of the sky differs from its surroundings by more than 2 levels out of 255.
- **Instagram short in 4K:** 20.00 s, 600 frames, 2160 × 3840, 115.9 MB, 46 Mbit/s, largest sky change 1.03, −14.2 LUFS. The sun stays within 2.0 px of its natural path, measured at 1080 × 1920.

- **Reel loop:** the change from the last frame to the first matches any other pair of frames (1.57 against 1.2–1.4), and the sound joins without a click.
- **Remaining softness:** in the master, the sun's upper edge blurs for a few frames at 13.3 s, because the sun really sank between those two shots.
- **Not checked by ear:** the sound was verified by measurement, not by listening.
<!--/QC-->

## 6. Changes made after watching the renders

1. Peak was greyer than the shots before it: recoloured, and the push-in became a pull-back that opens up with the strings.
2. Water in the time-lapse was busy: swell there stays correlated for about 18 frames, so the exposure was lengthened to about 2 s.
3. Two dissolves showed a second sun: framings were matched so the suns land on each other.
4. Dusk ran long and dark: one bar removed, brightness lifted, two shots joined into one camera move.
5. White balance jump at 81.0 s caused a visible pop: each averaged frame is now matched in colour first.
6. The quiet intro was 12 dB below the peak: lifted so the hook is audible on a phone.

7. Sky stepped brighter in the pull-back (frame 175) as the phone's exposure dipped: fixed by the second sky anchor described in section 3. The largest frame-to-frame change there fell from 2.01 to 0.86 levels out of 255, and the same dip in the long version from 1.77 to 0.91.
8. The dissolve at 10.0 s showed a second sun in the water, and the one at 13.3 s doubled the sun's edge: the first is now a clean cut on the beat, and every dissolve in all three edits shares one camera path. The checker missed this at first, so it now measures the distance between the two suns in every dissolve.
9. The Reel's loop showed the ember as a second sun under the opening one, 195 px away: the closing shot now pushes in until the two are in the same place (5.5 px), and the check covers loops too.
10. The Reel was first cut at 33 s with titles. It was rebuilt as a 20 s version with no text, as requested.

## 7. Reproduce

```
./fetch_assets.sh && pip install -r requirements.txt
python run.py --source 1000155022.mp4 --work /tmp/sunset --out output
```

All creative choices are in `config.json`.
