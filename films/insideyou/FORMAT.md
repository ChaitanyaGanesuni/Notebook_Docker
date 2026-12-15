# Inside You: the format bible

One template for every Short. If a Short breaks the template, it needs a reason written down.

**Series name:** *Inside You, Minute by Minute*, shown as the corner badge `INSIDE YOU · #N`.
Every Short is one body part living through the next minutes or hours after one thing you did.

## Why this shape (what the research says)

- In this niche the outlier formula is **"Your Organs When You [everyday act]"**. CasiCreativo
  English runs 20-154x its own median with it ("Walk 10,000 Steps" 11.3M, "Eat Too Much Sugar" 5.5M),
  Organ Drama runs 6-12x ("Hold Your Pee" 721k), and Institute of Human Anatomy runs 22-39x with "What
  Energy Drinks Really Do" and "Pop Your Knuckles". See `research/swipe_report.txt` (873 videos and
  584 channels from public search listings, ranked by multiple over each channel's median. It is a
  search sample, so medians are rough).
- What those winners share: **the viewer did something ordinary**, and the body reacts to it. The
  old Inside You Shorts had an object listing what it does. Nothing happened, so nothing was at stake.

## The template (25-40 s, 80-110 spoken words, 7-9 scenes)

| Time | Beat | Spoken | On screen |
| --- | --- | --- | --- |
| 0.0-1.5 s | **Hook** | What you did + a number or a time + who I am. "You drank an energy drink at midnight. I'm your liver." | Top text (different words from the voice, 2 lines, last line in the yellow box) from frame 1. Clock badge "12:00 AM". The organ is already mid-reaction, not posing. |
| 1.5-4 s | **Stakes** | The cost, with a number. "At 5 am, half of it is still in you." | Clock jumps. Punch-in on the number. |
| 4-22 s | **Timeline** | 3-5 time stamps, one per scene: "12:15... 1 am... 3 am..." Each says what changes. | Clock badge ticks forward on every cut (white flash on each jump). The organ acts: sweats, juggles, yawns. |
| ~60-70% in | **The turn** | One surprising fact from a reputable source, plainly. "Turns out the pop isn't a bubble bursting. It's a bubble being *born*. Scientists filmed it in an MRI." | Big number or word stamp. Hush in the music, then a hit. Source line in small text ("PLOS ONE, 2015"). |
| last 4-6 s | **Loop ending** | A line that runs straight into the first line. "...so it's midnight. And you just opened another can." | Back to the first scene's framing, so the replay cut is invisible. |
| end card (in the description, pinned comment and last 1 s) | **Comment prompt** | Not spoken. | "Which organ next? Comment." in small text at the end. |

Rules:

1. **Hook in 1.5 s, text in 2 s.** The first spoken words are the action ("You drank..."), never
   "I am...". The on-screen hook text uses different words from the voice.
2. **A number or a time in the first sentence.** Always.
3. **One turn, one source.** A fact we can't trace to NHS, Mayo Clinic, NIH/PubMed, CDC, FDA, WHO or
   Harvard Health is cut, not softened. Anything that varies by person gets "about", "for most
   adults" or "can".
4. **Motion in every scene**: the camera move, plus the character moving (blink, talk, sweat, bounce).
   No still frame for more than about 0.6 s.
5. **Captions**: up to 3 words, current word yellow, at 68% of the height. The character stays
   above that line.
6. **Loop**: the last frame matches the first frame's framing and colour.
7. **Labels**: corner badge `INSIDE YOU · #N` top left, clock badge top right. No "illustration"
   tag is needed (these are cartoons of organs, not retellings of real events), but a source line
   appears on the turn.
8. **No medical advice.** The organ can say "maybe not at midnight". It never prescribes, doses or
   diagnoses.
9. **Sound**: one synthesised music bed per Short (licence-safe, made in code), a whoosh on every cut,
   a tick on every clock jump, a hit on the turn. Loudness -14 to -15 LUFS.
10. **Output**: 1080x1920, 30 fps, H.264, with a preview under about 30 MB.

## Packaging template

- **Title** (yt-package, `title.py`): action + number + body part, 40-55 characters, no clickbait words.
  e.g. "Energy Drink at Midnight: Your Liver at 5 AM".
- **Thumbnail / cover frame**: the organ's face mid-reaction plus up to 3 words that do NOT repeat
  the title (e.g. "STILL HERE?").
- **Description**: 2 lines of what happens, a "Sources:" list, then the line "Entertainment and
  general education only, not medical advice." Then 3-5 hashtags plus #Shorts.
- **Hashtags**: from `#humanbody #health #science #sleep #caffeine #biology` (3-5 that fit) +
  `#Shorts`. Never #fyp, #learnontiktok, #medtok or any TikTok tag.
- **Pinned comment**: the comment prompt as a question that makes people pick ("Liver or kidneys:
  who's working harder at 3 am?").
- **Audience**: "No, it's not made for kids", every time.

## Posting plan

Three Shorts a week (Monday, Wednesday, Friday) at **18:30 in the main audience's time zone**
(US Eastern for an English channel: 18:30 ET is a common evening peak). Consistency matters for
two reasons: each new Short is a fresh test in the Shorts feed, and three a week gives the
algorithm and you enough samples to see which topics win within a month. The old channel went
silent after 4 uploads, so it never had a second chance at any topic.
After 48 hours, check each Short's "viewed vs swiped away" (aim above 70%), average % viewed
(aim above 90% on a looping 30 s Short) and subscribers per 1,000 views. Make more of the topics that win.
