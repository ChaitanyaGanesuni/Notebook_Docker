# A film from your own clips

Tools such as Canva and Kling make short clips in which people really act: they walk, fall to their knees, embrace. The app turns such clips
into a finished video. It cuts them, makes them smooth and full size, and adds acted Hindi voices, music, real sounds and captions.

```
python -m src.main cut config/films/nandanar.yaml --clips my_clips --output nandanar.mp4
```

`my_clips` is a folder with the clips, the music and any recordings that the film file names. Try `--quality draft` first; it is much
faster. Next to the video you get the subtitles (`.srt`) and a `.json` with the sound credits.

## Making the clips

This is how the 59 seconds of "पत्थर का नंदी क्यों हट गया?" were made: four Canva clips of 11 to 15 seconds, about two minutes each.

1. **Draw the characters first.** Make one picture per character: the whole body on the left, the face on the right, plain background. Make
   one more of the main place. Give these pictures to every clip as references. This keeps faces and clothes almost the same.
2. **Describe actions, not pictures.** Each shot gets one complete action with an end: "his knees give way, he falls into a puddle, water
   splashes. End: he kneels bent forward in the rain."
3. **Use up to five shots per 15-second clip**, with one camera movement or none.
4. **Repeat the same words for the same things** in every clip: hair, clothes, forehead marks, number of guards.
5. **Ask for no music and no lettering, and for no speech if a narrator tells the story.** The app adds those, and it ignores the sound of the
   clips. If the characters speak themselves, see below.
6. Look at every second of a clip before you use it. Hands, second heads and changing clothes are the usual mistakes. Look also for a second moon, skin that
   changes its colour, tears that look like glass, and things that are already there before they happen (a river on the ground before it falls).
   Often a shorter part of the clip avoids the mistake.

### Keeping people until the last frame

- **Open on a face that has just been hurt, and let it speak at once.** The first line of `upamanyu.yaml` is a question that nobody can
  scroll past, and it is over after two seconds: "माँ... झूठ क्यों बोला?" Whatever explains it (the flour in the water) comes after it, not before.
  Cut pauses out of a line with two shots, the second one closer (`camera`).
- **Or open on the strangest picture of the story, without its reason.** `kannappa.yaml` starts with a foot on the Shivling, a priest who cries out,
  and a hunter who whispers "माफ़ करना, महादेव... मुझे दिखेगा नहीं।" All that takes five seconds. The film then goes back to the beginning, and the same
  foot returns when it can be understood: he marks the place of the second eye, because he will be blind.
- **Four pictures in the first five seconds, each with one thing in it, all close.** The first version of `neelkanth.yaml` opened wide: people ran, and nobody
  could tell why. Now an eye fills the screen with the wave in it while a voice shouts "ज़हर है!", a white flower turns to ash, a king runs, and a child
  begs her calf to get up. A voice belongs on the very first picture, almost alone: on a phone it is louder than any drum, because small speakers
  do not play deep tones.
- **Let the hero arrive before he is seen.** In `neelkanth.yaml` Shiva comes in at second 21, and for seven seconds before that there are only signs: a
  small drum far away, an ear that turns, a foot under which flowers open, a trident that cracks the rock, and a frightened voice that whispers his name.
  Then half a second of near silence, and light, drums and conch break in at the same moment. The silence makes the entrance loud, not the volume.
- **One small wish at the start, the same wish at the end.** `ek_boond.yaml` begins with a dying father who asks for "एक बूँद... पानी..." and gets a tear.
  Forty seconds later, after a river has fallen from the sky, his son asks Shiva for exactly the same: "बस... एक बूँद..." The largest moment of the story
  is not the river but the drop in his hand, and the sound goes almost silent just before it falls.
- **Hide the giant in plain sight.** In the same film the young man kneels on a rock and says one word. The camera goes back for seven seconds without a
  cut until the rock turns out to be the palm of Shiva. Nothing else happens in this shot; the music grows with the camera and peaks on the face.
- **Always leave one question open.** Is it milk? Will he get any? The lamp goes out, was it all for nothing? When the main wish is fulfilled,
  ask a new, last question ("तू... अकेला आया?") and answer it with a picture in the final seconds.
- **Show the clue early.** He walks away with one trail of footprints; in the end there are two.
- **Let the audience know more than the heroine.** `maa.yaml` opens with two mothers in one room and then goes back seven days. When the mother comes, everybody
  waits for the second knock. Two clues help: her sari is dry in the pouring rain, and the dead lamp lights itself when she takes her daughter's hand.
- **Give the hero a simple wish that both sides share.** The hunter asks the lonely stone "अकेले हो, महादेव?" and says "अब मैं हूँ ना।" So his question at
  the end ("अब अकेले नहीं हो ना?") and the answer ("अब कभी नहीं।") mean more than the miracle.
- **Go from very small to very large.** A close hand that catches his wrist, then at once the giant above the forest, seen from below. The big picture
  only feels big after a close one, and it needs three seconds, a deep strike and a choir.
- **Take the music away before the most important moments** (the lamp, the last question) and let it return with the answer.
- **Make the middle short.** Journeys, objects and hands need one to one and a half seconds each. About 40 seconds in all is enough.
- **End on the strongest picture** and stay there for almost two seconds, with a bell and one last swell of the music. A closing line such as
  "हर हर महादेव 🙏" appears only then, below the figure, silently.

### Films in which only the characters speak

`config/films/upamanyu.yaml` ("माँ... झूठ क्यों बोला?", 40 seconds, five Canva clips) has no narrator. What made it work:

- **One small object carries the story**, here a clay bowl. Eight very short lines, a new shot every one to three seconds, many close-ups of
  hands, feet, tears and a flame, and one loving gesture at the end.
- **Ask Canva for speech on camera** and write each line into its shot, at most three words per second. The lips then fit the voice. Cut the line
  out of the clip and use it as the `recording`; place it with `at` where it was in the clip, and leave the shot at normal speed:
  `ffmpeg -ss 5.25 -t 2.6 -i part1.mp4 -vn -ac 1 voice/b1.wav`
- **Name the drawing style in the character sheet and in every shot**: "nose a sharp wedge of three flat facets, straight cut jaw, every facet one
  flat colour, no gradients, no outlines". If only the character sheet says so, the clips come out softly shaded.
- **Give every clip the same two pictures: one of the place and one of the person.** Draw the empty place first, then a sheet that shows a single
  character. If two people share a sheet, their clothes, skin and marks get mixed up. Without a picture of the place, every clip invents a new one, and
  the film looks like unrelated scenes.
- **Return to a few camera positions.** One wide view shows who stands where; come back to it whenever something changes. Keep directions fixed: in
  `kannappa.yaml` the stone is always on the left and the door on the right, so the hunter always looks left.
- **Let one object lead through the film**, such as the arrow or the lamp, and repeat a picture when its meaning has changed: the foot on the stone,
  the empty seat beside the stone that is taken in the end.
- **Ask for side views, small calm eyes and a still camera** ("locked-off", one person moves, clear held poses). Faces that stare into the camera, wide
  eyes, gloss and movement everywhere are what makes a cartoon look computer-made.
- **`look: clear` with `drawings: 12` is the first choice.** It enlarges the clip in one step to the size of the video and draws the lines crisp, so
  eyes and mouths stay clear even in small figures. Twelve new drawings a second replace smooth motion, and whatever does not really move stays
  still. Do not use strong paint filters: they look like art in a preview and like blur on a phone. Compare at full size, not in a small overview.
- **`look` makes the rest flat.** `flat_close` for faces, `flat_wide` for small figures. It also makes orange and blue glow. It runs on your
  computer and takes a few minutes for a whole film; finished shots are kept for the next time.
- **`captions: {style: plain, size: 126}`** shows each line quietly in white instead of word by word in yellow. Plain captions stand above the
  lowest 670 of 1920 pixels, which Shorts and Reels cover with names and buttons. Use `camera` to move a face up if they would hide the mouth, or give
  the line its own height with `caption_bottom: 700`.

### Joining shots

`config/films/ek_boond_45.yaml` tells the story of `ek_boond.yaml` in 45 instead of 58 seconds, and every shot leads into the next one. How to get there:

- **Look at the last picture of a shot and the first picture of the next one side by side.** That shows at once what jumps: open eyes that are closed
  after the cut, a man who knelt and now stands, snow that is gone, a moon that hangs in the air.
- **Cut on a falling or moving thing.** The tear leaves the chin at the lower edge, and the next shot begins when it enters at the top. Cut both
  shots exactly there, and remove everything that happens afterwards.
- **Let one colour or light run across the cut.** The drop at the fingers of Shiva was clear and the drop in the hand turquoise; tinted in the
  same colour, they are one drop.
- **Join two sizes of the same person with a camera move.** Put the head of the close-up exactly on the head of the wide picture, zoom both together
  in half a second, and fade the close-up away from the outside in while they move.
- **Put the ear in the next shot before the eye.** Start the sound of the next shot half a second early: the waterfall is heard in the eye before
  the river is seen. A tanpura (`tanpura.ogg`) under pieces of music in the same key (D) makes them one piece.
- **Then shorten.** What only repeats what the viewer already knows can go. Leave the full length to the one big picture.
- Clips with such moves need `drawings: 30`, otherwise the move stutters.

### Telling a story in parts

A big story becomes two or three shorts of about a minute. `config/films/rudraksha_1.yaml`, `rudraksha_2.yaml` and `rudraksha_3.yaml` show it, with their
camera moves in `config/moves/rudraksha_parts.yaml`:

- **Let people talk to each other.** Single words between big pictures feel like bits and pieces. A claim, an answer, a surprise ("I am his devotee, too") and
  a question that hurts tell more than ten explosions. One 15 second clip carries three or four such sentences, spoken by the painted mouths.
- **The narrator joins the scenes**, he does not describe them: what happened before, what nobody can see, and the question at the end.
- **Cut at the highest tension, not at a pause**, and end with a question that the viewer cannot answer. "Will he win?" is weak, because everybody knows.
  "On one side a weeping child, on the other his own devotee. Whom will Mahadev choose?" is strong.
- **Near silence and a heartbeat before the question**, then one blow. Limit ringing sounds with `seconds`, otherwise they fill the silence.
- **Each part must work alone.** Many people see part 2 first. Begin it with the one sentence of the last part that explains everything.
- **Say which part it is**: `bhag_1.png`, `bhag_2.png` and `bhag_3.png` in `assets/cards` stand small at the top for the first two seconds;
  `jawab_bhag_2.png` and `jawab_bhag_3.png` close a part.

### Moving the camera

Clip makers like to keep the camera calm. For a fight or a big reveal, bake the moves in yourself. `config/moves/shikari.yaml` holds all thirty
of them for `config/films/shikari.yaml`, `config/moves/rudraksha.yaml` those of `config/films/rudraksha.yaml`:

```bash
python -m src.main move config/moves/shikari.yaml --clips my_clips            # writes my_clips/k_sword.mp4 and so on
python -m src.main move config/moves/shikari.yaml --clips my_clips --only k_sword
```

```yaml
moves:
  - name: k_sword
    clip: part3.mp4
    time: [[0, 4.62], [0.42, 5.42], [1.05, 5.92], [1.4, 6.3]]        # second on screen, second of the clip
    camera: [[0, 0.5, 0.36, 0.7, -4], [0.4, 0.5, 0.46, 0.9, 0], [1.4, 0.5, 0.42, 0.82, 3]]   # second, x, y, width, tilt
    shake: [[0.4, 32, 0.55]]                                         # second, pixels, seconds until it is gone
    flash: [[0.4, 0.45, [225, 245, 255]]]                            # second, strength, colour
    drawings: 24
```

- **Let the time breathe.** Race up to the blow and slow down in it: here 0.8 s of the clip take 0.42 s, and the splinters fly in slow motion.
  The clip may also run backwards. An arrow that flies away from the viewer then flies at them.
- **Slow a quiet face down with `between: true`** (and `drawings: 30`). The app then draws new pictures between those of the clip. One second of a rising
  tear fills four seconds without a stutter. It suits small, calm movements; a waving arm would leave traces.
- **Shake only on a hit**, exactly when it lands, and let the sound come from the same moment. A shake without a cause looks like a mistake.
- **Keep the great moment sharp.** Fast moves are blurred as on film (`shutter: 0.5`). Where a face or an eye must stay clear during a shake, use `shutter: 0.1`.
- **Tilt the camera in a fight and straighten it in a prayer.** Two to five degrees are enough. The tilt returns when the feelings do.
- **One flight per shot, with a goal**: into the burning eye, up from the feet to the face, back from a small man to a god as high as the sky.
- Below a width of about 0.45, a clip of 768 pixels becomes soft. Go there only for a moment, as the end of a move.
- **Stop everything once.** After eight fast shots, one that is nearly still and nearly silent is the strongest of all.
  Silence needs help: an explosion from the library rings on for seven seconds. Give the last ones before the silence a `seconds:` of 1 to 2.
- **End each move where the next shot begins**: fly into her eye, and the next shot is that eye; end in the light, and begin in the light.
  If such a film is too long, let the whole move run a little faster. Do not cut its end off, because the end is the join.

In the film file, use the new clips with `drawings: 30`.

**What it costs.** The app itself costs nothing. Canva and Kling have their own limits and prices: Canva stops for a while when your AI
allowance is used up, and Kling charges credits for every clip, also for a bad one. So test an idea with one clip before you make the rest.

## The film file

A film file says what is seen and heard, and when. `config/films/nandanar.yaml` (moving),
`config/films/kailash.yaml` (heroic), `config/films/upamanyu.yaml` (quiet, without a narrator),
`config/films/kannappa.yaml` (starts with its climax, without a narrator), `config/films/neelkanth.yaml` (built around one
entrance, without a narrator), `config/films/ek_boond.yaml` (built around one small wish and one reveal, without a narrator;
`ek_boond_45.yaml` is its short version with joined shots), `config/films/shikari.yaml` (a fight with a moving camera) and
`config/films/rudraksha.yaml` (a war in the first half, a tear in the second, one join after the other; `rudraksha_1.yaml` to
`rudraksha_3.yaml` tell the whole story in three parts, with a narrator and full conversations) and `config/films/maa.yaml`
(built around one riddle, quiet, without a narrator) are complete examples.

```yaml
shots:
  - {name: gate, clip: part1.mp4, start: 12.4, end: 15.0, seconds: 3.0}
lines:
  - {shot: gate, at: 1.2, voice: temple_guard, text: "रुको! तुम अंदर नहीं आ सकते!", tone: "shouting a command"}
sounds:
  - {sound: wood_clack, shot: gate, at: 1.2, db: -4}
music:
  - {file: longing.ogg, shot: gate, seconds: 20, fade_out: 2}
```

- `start` and `end` are seconds inside the clip. `seconds` is the time on screen; leave it out for normal speed.
- `look` and `camera` change the picture of a shot. `camera: [[0, 0.1, 0, 0.8]]` shows the part that begins 10% from the left and is 80% wide,
  for example to hide a mistake at the edge. With several entries (seconds, left, top, width) the view glides from one to the next.
- `drawings: 12` shows twelve new drawings a second and keeps the rest of the picture still, as in cartoons drawn by hand. The most is 30,
  for clips that contain a camera move.
- `light: 1.4` lifts the middle tones of a night scene, so that it can be seen on a phone. Black stays black, and the colours get calmer.
- `pitch: -2` makes a voice two semitones deeper without changing its length; `hall: [2.8, -9]` gives it an echo of 2.8 seconds at -9 dB.
- `cards` shows a picture with a transparent background, such as the bundled `har_har_mahadev.png`:
  `{file: har_har_mahadev.png, shot: hold, at: 0.1, seconds: 1.7}`. Your own cards go into the clips folder (1080x1920 PNG).
  `up: 0.4` moves a card up by 40% of the height, so that it does not cover a face. `har_har_mahadev_wide.png` leaves a gap in the middle for something
  that stands between the words.
- `at` counts from the beginning of the shot. If you make a shot longer, everything after it moves along.
- `voice` is `narrator` or a character from `config/characters.json`. [Acted voices](studio_voices.md) must be installed, unless the line
  names a `recording`.
- `sound` is a name from `assets/sound_library` or your own file in `assets/sound_effects`. `levels` changes the volume over time.
- `file` is a piece in your clips folder or one that comes with the app in `assets/score`. Only use music you have the rights to.
  Besides music it holds a crowd shouting "Har Har Mahadev!" (`mahadev_chant.ogg`), a far call and a demon's laugh and roar.

The app warns you when two lines overlap or the last one is cut off.

## Before you publish

Check the terms of the tool that made the clips for commercial use. YouTube asks creators to mark realistic AI video as altered or
synthetic. If you retell a tradition, say so, and say what you added; `source_note` in the film file is the place for that.
