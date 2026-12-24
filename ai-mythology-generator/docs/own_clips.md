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
5. **Ask for no speech, no music and no lettering.** The app adds those, and it ignores the sound of the clips.
6. Look at every second of a clip before you use it. Hands, second heads and changing clothes are the usual mistakes.

**What it costs.** The app itself costs nothing. Canva and Kling have their own limits and prices: Canva stops for a while when your AI
allowance is used up, and Kling charges credits for every clip, also for a bad one. So test an idea with one clip before you make the rest.

## The film file

A film file says what is seen and heard, and when. `config/films/nandanar.yaml` (moving) and
`config/films/kailash.yaml` (heroic) are complete examples.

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
