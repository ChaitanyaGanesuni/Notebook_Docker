# Packaging & growth: Inside You relaunch

Role: packaging & growth strategist. Read first: `council/README.md`, `council/audit.md`, `council/scripts_notes.md`,
`FORMAT.md`, `research/ideas.md`, `research/swipe_report.txt`, `.claude/youtube/voice-insideyou.md`, the three
`script.json` files, and the `yt-package`, `yt-seo` and `yt-plan` skill notes.
New evidence pulled for this file (public data only, 2026-12-15): `yt-dlp` metadata for the channel's 4 old
Shorts and a sample of CasiCreativo English and Organ Drama Shorts, plus three web sources (cited inline, listed at the end).
No credits spent, no other file edited.

**Packaging follows the auditor's fixes.** The titles below assume Short #1 is rewritten around sleep, with the
stakes in line 1 ("Midnight energy drink? At 5 AM, half of it's still in you."). If the head writer keeps the v1
script, the #1 title still fits, but the cover words must be checked against the final top text.

---

## 0. What the old channel tells us (fresh pull)

| Short | Published | Length | Views | Likes | Comments | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| What Happens To Your Body When You Drink Soda 📉🦷 | 22 Jan 2026 | 24 s | 1,281 | 19 | 1 | best on channel; "I am Cola" list narration |
| What Actually Happens When You Eat an Apple 🍎😲 #animation #health #soda | 24 Jan 2026 | 19 s | 1,014 | 21 | 1 | description says the apple "heals your body" (a banned word, and a health claim); `#soda` tag is on the wrong video |
| This Tiny Gland Controls Your Whole Body | 31 Jan 2026 (Sat 20:10 UTC) | 25 s | 520 | 12 | 2 | no number, no "you did" |
| Brush Your Teeth Song 🦷✨ Fun Daily Routine for Kids! | 26 Feb 2026 | 24 s | 13 | hidden | hidden | likes and comments are hidden, which is what a made-for-kids video looks like publicly |

None of the 4 has tags. Three of them averaged about 940 views with no channel behind them, which shows that the
Shorts feed will give a cold test batch of several hundred to about 1,300 views. That's our baseline to beat. The kids'
song got 13 views: the audience that came for organs did not want it, and the algorithm did not find a new one.

Benchmark for a new channel (vidIQ, July 2026, 448,413 channels created Jan-Jun 2025): the **median Short gets
about 1,300-1,360 views in 30 days and does not rise from upload 1 to upload 10** (1,362, 1,275, 1,344). The best of the
first ten Shorts reaches 1,000 views 86.5% of the time and 10,000 views 48% of the time. Long-form starts far lower
(median 180 views on upload 1) but *rises* 51% by upload 10. In short, **Shorts buy lottery tickets, and long-form builds.**

---

## 1. Per-Short packaging

How to read the scores: `title.py` deducts for length past 40 characters (mobile), no number, filler-first words,
vague words, too many capitals, and thumbnail/title overlap. It **saturates at 100**: 9 of my 30 drafts scored 98-100.
So the score is a lint gate, not a ranking. Among the passers I chose on (a) the words a person actually searches,
(b) whether the title promises what the Short pays off, and (c) whether it overclaims a source.
In the Shorts feed the title is small text over the video. It matters most in **search, the Shorts shelf and the
channel page**, which is also where the cover frame shows.

### Short #1: Energy drink at midnight (liver)

**10 titles through `title.py`** (score, characters, issue):

| Score | Chars | Title | Issue |
| --- | --- | --- | --- |
| 100 | 35 | Midnight Energy Drink: 5 AM Reality | "Reality" is vague: it doesn't say what happens |
| 100 | 39 | Caffeine at Midnight: Half Left at 5 AM | none |
| 100 | 48 | 1 Energy Drink at Midnight. Still Awake at 5 AM? | the mobile cut lands at "...Still" |
| 98 | 43 | Energy Drink at 12 AM: Still in You at 5 AM | mobile cut |
| 98 | 41 | Energy Drink Before Bed? 5 AM, Wide Awake | mobile cut; "wide awake" overclaims (the study measured lost sleep, not zero sleep) |
| 94 | 54 | Energy Drink at Midnight? Half Is Still In You at 5 AM | mobile cut (the auditor's suggestion) |
| 94 | 44 | Energy Drink at Midnight: Your Liver at 5 AM | mobile cut; promises liver damage, but the payoff is sleep (audit Risk 5) |
| 94 | 42 | Energy Drink Before Bed: Half Left at 5 AM | mobile cut |
| 94 | 44 | What 1 Energy Drink at Midnight Does by 5 AM | mobile cut |
| 94 | 42 | Energy Drink at Midnight: Caffeine at 5 AM | mobile cut; doesn't say what the caffeine is doing |

Plus two re-cuts tested with the cover words (both 100/100, 40 characters, no issues):
"Energy Drink at 12 AM: Half Left at 5 AM" and "Midnight Energy Drink: Half Left at 5 AM".

**Top 3**
1. **Midnight Energy Drink: Half Left at 5 AM**: 100, 40 chars, no issues. It has "energy drink" (the searched term: IHA's
   "What Energy Drinks Really Do" has 3.26M views), the time, and the stake.
2. Caffeine at Midnight: Half Left at 5 AM: 100, 39 chars, no issues, but "caffeine" is the less-searched word, and the
   picture is a can.
3. Energy Drink at 12 AM: Half Left at 5 AM: 100, 40 chars, no issues. "12 AM" reads slower than "Midnight".

**Winner: `Midnight Energy Drink: Half Left at 5 AM`** (with the cover words `STILL AWAKE?`: 100/100, no shared words).
"Half" is for an average adult. The description carries the "about, for most adults" hedge.

**Cover frame brief**
- **Frame**: scene 2 (the 5:00 AM flash-forward), which the auditor rated the best frame. Use it *with* the auditor's fix:
  dawn orange-pink background, the liver at about 1.5 scale so the face is about 30% of the width, the "YOUR LIVER" tag.
  Pick the frame just *after* the 50% stamp lands, so the stamp is in shot.
- **Words (3 max, not in the title)**: `STILL AWAKE?`, white condensed on the yellow box, in the top text band (13-23% height),
  left of centre, so the channel-page crop (which cuts the edges of the 9:16 frame) keeps it.
- **Expression**: exhausted but sarcastic. Half-lidded, bloodshot eyes, one sweat drop, a flat "really?" mouth, looking
  at the camera (the viewer), not at the clock. The ringing alarm clock is in the left third.
- **Contrast**: the brown liver on orange-pink needs its rim light at full strength, plus a dark vignette behind the face.
- How to set it: choose the frame in the YouTube app's Short thumbnail picker when uploading. If custom images are
  offered for Shorts on the account, export this frame as a 1080x1920 still instead.

**Description**
```
What happens to a midnight energy drink, hour by hour, told by your liver. For most adults about half the caffeine is still in you around 5 AM, and in one sleep study a big dose 6 hours before bed cut sleep by over an hour, and people didn't notice.

Sources:
StatPearls, Caffeine (NCBI Bookshelf): https://www.ncbi.nlm.nih.gov/books/NBK519490/
Drake C et al., Caffeine effects on sleep taken 0, 3, or 6 hours before going to bed, J Clin Sleep Med 2013 (the study used 400 mg): https://pmc.ncbi.nlm.nih.gov/articles/PMC3805807
FDA, Spilling the Beans: How Much Caffeine Is Too Much? (400 mg is the FDA's daily figure for most healthy adults; cans vary a lot, so check the label): https://www.fda.gov/consumers/consumer-updates/spilling-beans-how-much-caffeine-too-much

Entertainment and general education only, not medical advice.

#caffeine #sleep #humanbody #science #Shorts
```
(Drop "and people didn't notice" if the final script doesn't include Drake's finding. The description should never be ahead of the Short.)

**Pinned comment**
> Be honest: when was your latest-ever caffeine? Reply with the time. 🕛 Before 6 PM, after 9 PM, or midnight-club? My liver is reading the replies.

(This makes people choose and answer with a number, which is easy to reply to and feeds the next topic. No "like and subscribe".)

---

### Short #2: Cracking your knuckles (knuckle)

**10 titles through `title.py`**

| Score | Chars | Title | Issue |
| --- | --- | --- | --- |
| 100 | 31 | The Knuckle Pop, Filmed in 2015 | no issue flagged, but there's no "cracking" or "arthritis", the words people search |
| 98 | 42 | Cracking Knuckles 36,500 Times: Arthritis? | mobile cut; 36,500 is a story counter, not a source figure (unconfirmed, per `facts`) |
| 98 | 43 | Cracking Your Knuckles? The 2015 MRI Answer | mobile cut; the MRI answers "what is the pop", not "arthritis?" |
| 98 | 42 | He Cracked 1 Hand for 50 Years. Arthritis? | mobile cut; with the cover words it fails on "hand" (84) |
| 98 | 42 | Cracking Knuckles for 50 Years: Arthritis? | mobile cut |
| 94 | 47 | Cracking Your Knuckles 36,500 Times: Your Joint | mobile cut; "Your Joint" is a label, not a promise (the current title) |
| 94 | 39 | Does Cracking Knuckles Cause Arthritis? | no number, but it's the exact search query |
| 94 | 44 | Knuckle Cracking: 1 Doctor, 50 Years, 1 Hand | mobile cut |
| 80 | 41 | What the Knuckle Pop Is: Filmed in an MRI | mobile cut, no number |
| 80 | 46 | Knuckle Crack in an MRI: Not a Bubble Bursting | mobile cut, no number; spoils the turn |

Plus a re-cut: "Knuckle Cracking 50 Years: Arthritis?" scored 100, 37 chars, no issues.

**Top 3**
1. **Knuckle Cracking 50 Years: Arthritis?**: 100, 37 chars, no issues. It has the search words, Unger's real number
   ("over 50 years" is safe for both the 50 and the 60+ accounts), and the question the Short answers twice.
2. Does Cracking Knuckles Cause Arthritis?: 98 (no-number). It's the best pure search match, and the best choice if
   Studio shows this Short getting search traffic above 20% after 48 h. Switch to it then.
3. The Knuckle Pop, Filmed in 2015: 100, but it's weak for search and gives away the turn.

**Winner: `Knuckle Cracking 50 Years: Arthritis?`** with the cover words `ONE HAND ONLY` (100/100).
The question mark is important: the Short shows no link, but never says "harmless" (a 1990 study reported swelling and lower
grip strength, per `scripts_notes.md`). Title, description and comment all stay on "no link to arthritis", never "safe".

**Cover frame brief**
- **Frame**: scene 6, the split screen. The left hand's knuckle is mid-pop with the counter ticking, and the right hand's
  knuckle sits arms-folded and bored. Take the frame on "Never", when the right knuckle shakes its head.
- **Words**: `ONE HAND ONLY` across the top band, with "ONLY" in the yellow box.
- **Expression**: the left knuckle is wincing mid-pop with its eyes squeezed shut, and the right knuckle gives a smug side-eye at camera.
  The two faces make a contrast that reads at feed size.
- **Background**: one cool colour on each side (left warm amber, right cool blue) so the split reads before the faces do.

**Description**
```
Does cracking your knuckles cause arthritis? Your knuckle explains what the pop actually is, filmed in a 2015 MRI, and the doctor who cracked only one hand for over 50 years to find out.

Sources:
Kawchuk GN et al., Real-Time Visualization of Joint Cavitation, PLOS ONE 2015: https://pmc.ncbi.nlm.nih.gov/articles/PMC4398549
Unger DL, Does knuckle cracking lead to arthritis of the fingers? Arthritis & Rheumatism 1998;41(5):949-950 (Ig Nobel Prize in Medicine 2009): https://improbable.com/2010/02/14/knuckle-cracking-1999/
deWeber K et al., Knuckle cracking and hand osteoarthritis, J Am Board Fam Med 2011: https://pubmed.ncbi.nlm.nih.gov/21383216/

Entertainment and general education only, not medical advice.

#humanbody #science #biology #health #Shorts
```

**Pinned comment**
> Crackers vs cringers: which are you? Reply 🖐 if you crack yours every day, 😬 if the sound makes you shiver. Then name the next body myth you want tested.

(The second line gives us the next topic for free, and it's the cheapest topic research we have.)

---

### Short #3: 24 hours awake (brain)

**10 titles through `title.py`**

| Score | Chars | Title | Issue |
| --- | --- | --- | --- |
| 100 | 35 | Awake 24 Hours: Your Brain at 0.10% | overclaim: the brain is not *at* 0.10% blood alcohol; the CDC says its impairment is *comparable* |
| 100 | 35 | 17 Hours Awake: Your Brain at 0.05% | same overclaim |
| 100 | 40 | Up 17 Hours? Your Brain Tests Like 0.05% | none; accurate, but "17 hours" is a less-searched number than 24 |
| 100 | 39 | Awake 24 Hours: Impaired With 0 Drinks? | none |
| 98 | 44 | 24 Hours Awake = Over the Drink-Drive Limit? | mobile cut |
| 98 | 42 | No Sleep for 24 Hours: Like 0.10% Alcohol? | mobile cut |
| 98 | 49 | Awake Since 7 AM? At Midnight Your Brain Is 0.05% | mobile cut; gives away the turn; overclaim |
| 94 | 44 | 24 Hours Awake: Your Brain Is Over the Limit | mobile cut; states as fact what is a comparison (the current title) |
| 94 | 42 | 24 Hours Without Sleep: Your Brain vs 0.08 | mobile cut; "0.08" means nothing outside the US |
| 94 | 44 | No Sleep 24 Hours: Your Brain on Zero Drinks | mobile cut |

**Top 3**
1. **Awake 24 Hours: Impaired With 0 Drinks?**: 100, 39 chars, no issues. It uses the CDC's own word ("impaired"),
   has "awake 24 hours" and "no sleep" search intent, and the "0 drinks" paradox is the hook.
2. Up 17 Hours? Your Brain Tests Like 0.05%: 100, 40 chars, no issues. It's the most precise title and keeps the turn
   (17 hours is a normal day). It's the A/B alternative if Studio shows the Short is search-light.
3. No Sleep for 24 Hours: Like 0.10% Alcohol?: 98, mobile cut. It's the clearest for an international viewer.

**Winner: `Awake 24 Hours: Impaired With 0 Drinks?`** with the cover words `OVER THE LIMIT` (100/100).
Note that the script's top text is `ZERO DRINKS. / STILL IMPAIRED`, which now echoes the title. The cover must use different
words (done), and I'd ask the head writer to change the top text to `HOUR 24:` / `OVER THE LIMIT`, so the title, the
cover/top text and the voice each say something different.

**Cover frame brief**
- **Frame**: scene 5 (HOUR 24, the "Over" boom). The brain is slumped, with a cartoon breathalyser-style gauge past a red 0.08 line.
- **Words**: `OVER THE LIMIT`, with "LIMIT" in the yellow box.
- **Expression**: woozy. One eye half-shut, a swirl in the other, a crooked grin, swaying, looking slightly past camera.
  "Tipsy without a drink" should read in 0.5 s. No bottles or glasses in frame (the brain had zero drinks, and it
  keeps the Short clear of alcohol imagery).
- **Background**: deep navy with a single desk-lamp glow (it's midnight). The pink brain on navy is the strongest contrast of the three.

**Description**
```
You've been awake 24 hours and never had a drink, so why does your brain test like it's over the limit? Your brain explains the CDC comparison: about 17 hours awake is like 0.05% blood alcohol, and about 24 hours is like 0.10%, above the 0.08% limit in most of the US.

Sources:
CDC/NIOSH, Long work hours: impairment: https://archive.cdc.gov/www_cdc_gov/niosh/emres/longhourstraining/impaired.html
CDC/NIOSH, Driver fatigue on the job: https://www.cdc.gov/niosh/motor-vehicle/driver-fatigue
Dawson D, Reid K, Fatigue, alcohol and performance impairment, Nature 1997: https://pubmed.ncbi.nlm.nih.gov/9230429/

Entertainment and general education only, not medical advice.

#sleep #humanbody #science #health #Shorts
```
(The CDC drowsy-driving URL in `script.json` is marked "to confirm". Leave it out until the fact editor confirms it.)

**Pinned comment**
> What's the longest you've ever stayed awake? Reply with the number of hours. Your brain is keeping score. 🧠

---

### Hashtag rule for all three
Only from the FORMAT list (`#humanbody #health #science #sleep #caffeine #biology`), 3-4 of them plus `#Shorts`, in the
description and never in the title. The old Apple Short put `#animation #health #soda` in its title. That wastes title
characters and the tags were wrong (`#soda` on an apple). Never `#fyp`, `#viral` or TikTok tags.

---

## 2. Channel branding

### Channel description (779 characters, under the 1,000 limit)
```
Inside You is the human body, told by the body part doing the work.

Every Short starts with something ordinary you did: an energy drink at midnight, cracking your knuckles, staying awake 24 hours. Then your liver, your brain or your joints tell you what actually happens next, hour by hour, with one surprising fact from a real source (NIH, CDC, FDA, NHS, Mayo Clinic, Harvard Health).

Animated human body facts and body myths, tested: caffeine and sleep, knuckle cracking and arthritis, sleep deprivation, sugar, your heart, your brain and more.

New Shorts every Tuesday and Saturday. Tell us in the comments which organ should talk next.

Cartoon science for curious grown-ups. Entertainment and general education only, not medical advice. Sources are in every description.
```
It's searchable on: "human body", "animated", "organs", "caffeine and sleep", "knuckle cracking", "arthritis", "sleep deprivation".
"Cartoon science for curious grown-ups" is a deliberate adult signal (see "made for kids" below). Update "Tuesday and Saturday" if the slot changes.
Drop the "Minute by Minute" subtitle from all public branding (I agree with the audit: knuckles and half the idea list have no clock).

Related: the handle `@insideyou-j1u` has a random suffix that looks like a spam account. Check in Studio
(Customisation, Basic info) whether a cleaner handle such as `@InsideYouBody` or `@InsideYouShorts` is free. Changing it
before the relaunch costs nothing, because the old links have about 2,800 lifetime views.

### Profile photo brief (shows at about 98 px, as small as 24 px in comments)
- **Style**: the soft-3D code-drawn style of the Shorts, one character's face only, cropped tight so the eyes fill the
  middle third of the circle. At 24 px, eyes and a mouth survive, and a full body does not.
- **Character**: the liver from #1 (it debuts the channel and is the most-drawn character in `organs.py`), sarcastic
  half-lidded look, one eyebrow up. It's not cute and has no blush cheeks, which keeps it away from kids' content.
- **Background**: flat deep navy (#141a3a or so, the midnight colour of the auditor's palette), with a thin yellow ring that
  uses the caption yellow. That ties the avatar to the captions and the cover boxes.
- **No text, no logo letters.** Export at 800x800, and check it at 98 px and 24 px before uploading.
- Review it after 6 Shorts. If the knuckle or the brain clearly wins, the mascot can change, but only once, so the brand stays stable.

### Banner brief (2560x1440, everything important inside the centred 1546x423 safe area)
- **Style**: a horizontal colour arc from left to right that runs from midnight navy to violet to dawn orange-pink, the same clock arc the auditor
  proposed for the Shorts. The banner then *is* the format.
- **Inside the safe area (1546x423, centred)**:
  - Left: the liver, brain and knuckle peeking up from the bottom edge, about 280 px tall, each with a different
    expression (tired, woozy, smug), cropped at the shoulders.
  - Centre: `INSIDE YOU` in the condensed font (`fonts/cond.ttf`), white, about 150 px cap height.
    Under it: `What your body does after what you just did` in about 48 px.
  - Right: `NEW SHORTS TUE + SAT` in the yellow box, about 44 px.
- **Outside the safe area**: only the background arc and soft bokeh, nothing that has to be read, because desktop, TV and
  mobile each crop it differently.
- Leave the bottom-right of the safe area free of faces, because the channel-link overlay sits there on desktop.

### The 4 old Shorts
| Short | Decision | Why |
| --- | --- | --- |
| Brush Your Teeth Song (kids) | **Unlist now** (or delete) | It's off-niche and marked or treated as made for kids, which is the one signal we most need off the channel page. It's 13 views, so there's nothing to lose. **Do not flip it to "not made for kids"** to tidy up: a nursery song is kids' content, and mislabelling it breaks YouTube's made-for-kids (COPPA) rules. Unlist it, so it's off the channel page and away from new viewers. |
| Drink Soda (1,281) | **Keep public**, edit | It's the best proof the feed will test us. Edit: remove the emoji from the title, add sources and the disclaimer line to the description, and set **Related video** to Short #1 once it's live (free traffic from its tail). The cola remake (#4) gets announced here too. |
| Eat an Apple (1,014) | **Keep public**, edit the description | Remove "heals your body" (it's a health claim, and the voice profile bans "heals"). Move the hashtags out of the title and drop `#soda`. Add the disclaimer. Related video → #1. |
| Tiny Gland (520) | **Keep public**, light edit | It's on-niche and harmless. Add the disclaimer and the Related video link. |

Why not unlist all four: the three organ Shorts are on-topic, and old Shorts keep getting a slow trickle of feed
impressions. Each one can link to the new #1 via Related video. Unlisting them leaves the channel looking even
emptier on the day of the relaunch. The risk is that their "object lists what it does" style teaches the feed a
slightly different audience. That risk is small next to the kids' song, and the new Shorts will outnumber them within 2 weeks.

### "Made for kids"
- **Channel level** (Studio, Settings, Channel, Advanced settings): "No, set this channel as not made for kids".
- **Every new upload**: "No, it's not made for kids". Also set this as the upload default, so it can't be forgotten.
- YouTube can override the setting if the content looks child-directed. Our risk factors are cartoon organs, a
  youthful voice, bright colours and the old kids' song. What lowers the risk: adult topics (caffeine, sleep deprivation,
  drink-drive comparisons), sarcasm, no nursery visuals, "grown-ups" in the channel description, and **unlisting the kids'
  song**. If a Short ever shows "made for kids" in Studio without us setting it, check it within 24 h, because comments
  and the subscribe button are off on it, and every growth metric below breaks.

---

## 3. Growth plan

### 3.1 Cadence the budget can sustain
**The constraint:** 1,480 ElevenLabs credits until 10 Jan 2027. That's about 275 credits per Short (about 550 characters at about
0.5 credits/char), so about **5 takes**, with no allowance for retakes or the voice test the auditor asks for (about 30 credits).

**My plan: 2 Shorts a week, Tuesday and Saturday, 4 voiced Shorts before 10 Jan, and 1 take kept in reserve.**

| Date | Short | Credits (approx.) | Running total |
| --- | --- | --- | --- |
| before the first upload | voice test, line 1 only, Clover vs a drier voice (audit) | 30 | 30 |
| Sat 20 Dec | #1 Energy drink at midnight | 275 | 305 |
| Tue 23 Dec | #2 Knuckles | 275 | 580 |
| Sat 27 Dec | #3 24 hours awake (the voice variable, see the test) | 275 | 855 |
| Tue 30 Dec | #4 One can of cola (remake of the best old Short) | 275 | 1,130 |
| Sat 3 Jan | #5 Swallowed gum (or holding a sneeze, once the BMJ paper is checked), **only if no retake was needed** | 275 | 1,405 |
| Tue 6 Jan | #6 if no credits are left: the **zero-credit variant** (captions, SFX and music, no voice), which doubles as a test | 0 | 1,405 |
| from Sat 10 Jan | the reset; keep Tue + Sat; move to 3 a week (add Thursday) only when the organ library covers the next 3 topics and 2 weeks of Shorts are in the bank | | |

Rules: never publish a mispronounced take to keep to the schedule. Slip the date by one slot instead. A missed slot hurts less than a bad Short.
Bank one finished Short ahead, so a sick week doesn't turn into another 9-month silence.
If the gate decisions push #1 past 20 Dec, keep the order and the Tue/Sat rhythm and move everything back.

### 3.2 Posting time: what the evidence actually says
- **No evidence for 18:30 ET** anywhere in the repo or in what I found. FORMAT.md asserts it, so I'm dropping it.
- The best public dataset (vidIQ, 40.2M US *long-form* uploads, each compared with its own channel's average) finds that
  the **upload hour barely matters** ("the gap between the best and worst hours had shrunk to within a few percent by day 30"),
  and **day of week matters slightly**: Sunday +3.5%, Saturday +2.2%, Monday 0, Friday -0.5%, Tuesday -1.4%, Thursday -1.6%,
  Wednesday -2.2%. Their Shorts section has upload counts only, not performance, and gives no supported Shorts hour.
- The one old Short with a public timestamp went up Saturday 20:10 UTC. One data point is not evidence.
- With 16 subscribers, distribution is the feed's test batch, not notifications, so the hour matters even less for us.

**Decision:** Tuesday and Saturday (Saturday has the small long-form edge, and Tuesday spaces uploads 3-4 days apart for
production). The fixed time is **15:00 UTC** (10:00 ET, 15:00 UK, 20:30 India, 23:00 Philippines). That's a reasoned choice,
not a measured one: it puts the first hours of the test batch inside waking hours for the likely English-speaking audiences
(the auditor's point that an English cartoon channel's audience is often as much India, the Philippines and the UK as the US).
Schedule the upload, and don't post by hand.
**Revisit** after 10 Shorts using Studio, Analytics, Audience, "When your viewers are on YouTube" and the top
geographies. Move the slot only if Studio shows a clear block.

### 3.3 The 6-Short test: one variable per Short
Topic changes every time (it has to), so no single Short proves anything. Each Short changes **one production variable**
against the #1 baseline, and we read the six together. Fixed across all six: cover style, the description template,
the pinned-comment style, the upload slot, length 28-34 s (except #5), the voice (except #3), the solo narrator (except #6).

| # | Topic | Variable tested | Baseline (#1) | Question it answers |
| --- | --- | --- | --- | --- |
| 1 | Energy drink | baseline: clock timeline, Clover, solo organ, about 30 s, number-led title | | Does the fixed format beat the old Shorts (about 940-view average)? |
| 2 | Knuckles | **structure**: counter and myth-bust, no clock | clock | Is the clock the engine, or is it the turn? |
| 3 | 24 h awake | **voice**: the voice-test winner if it isn't Clover, otherwise a drier 25-35 voice | Clover | Does a less youthful voice hold viewers better and lower the under-18 share? |
| 4 | Cola remake | **proof against our own past**: same topic as the best old Short (1,281), new format | none | The cleanest before/after we will ever get |
| 5 | Gum (or sneeze) | **length**: 20-24 s | about 30 s | Do shorter loops raise average viewed above 100%? |
| 6 | Bladder or brain freeze (after 10 Jan) | **cast**: two organs arguing (CasiCreativo style) instead of a monologue | solo | Is conflict the missing piece (the audit's top format worry)? If credits are gone on 6 Jan, run the zero-voice variant here and move the cast test to #7. |

Not tested in the first six (it's held constant): titles. Titles are worth testing only once a Short gets search traffic.
YouTube's built-in title and thumbnail A/B test ("Test & compare") is for long-form, so for Shorts the swap rule is the one under #2 above.

### 3.4 Metrics and thresholds (read at 48 h and 7 days in Studio)
| Metric | Kill / fix | Okay | Win | What it tells us |
| --- | --- | --- | --- | --- |
| Viewed vs swiped away | below 55%: the first second is broken | 55-65% | above 65% (70%+ excellent) | the hook and the first frame |
| Average % viewed (about 30 s Short) | below 70% | 70-90% | above 90%; above 100% means it loops | pacing and the loop |
| Retention at the turn (about 65% in) | a drop of more than 15 points at the turn | | flat or a bump | whether the turn is worth it |
| Views at 7 days | below 500 (under the old baseline) | 500-2,000 | above 2,000; above 10,000 = make a sequel within 2 weeks | distribution |
| Subscribers per 1,000 views | below 1 | 1-3 | above 3 | whether people want *more*, not just this one |
| Shares per 1,000 views | below 2 | 2-5 | above 5 | the "wait, really?" turn landed |
| Comments per 1,000 views | below 1 | 1-3 | above 3 | the pinned question works |
| Traffic from search | | | above 20%: swap to the search title, and the topic is a long-form candidate | evergreen demand |
| Age 13-17 share | above 40%: revisit the voice and art (made-for-kids risk) | | | audience fit |

**The decision after 6 Shorts:**
- 4+ Shorts at ≥65% viewed-vs-swiped and ≥90% average viewed: the format works. Keep it, and add the third weekly slot after 10 Jan.
- Viewed-vs-swiped fine but subs per 1,000 below 1: the Shorts entertain but don't build a channel. Move effort to long-form sooner (below).
- Viewed-vs-swiped below 55% on most: the first second is the problem (art, label, motion), not the topics. Fix the opening before making more.
- Whichever variable wins (counter vs clock, voice, length, cast) becomes the new baseline. Change only one at a time.
- Run `yt-retention` on each exported retention curve, and check the drops against the auditor's predicted timestamps.

### 3.5 From Shorts to long-form: where the demand is
The audit's main finding is the most important growth fact we have: the niche's hits are **2-21 minute horizontal**
videos (CasiCreativo "Walk 10,000 Steps" 11.3M at 329 s, Organ Drama "Hold Your Pee" 721k at 278 s), and those
channels' own Shorts do far worse. The vidIQ cohort data says the same: Shorts stay flat for a new channel, and long-form grows.

**When:** start production as soon as **#1 and #2 are out (about 24 Dec)**, and publish in the **week of 12 Jan**,
after the credit reset. Don't wait for the 6-Short verdict: the long video is a separate bet on proven demand, and
it takes 2-3 weeks to make.

**What:** `Your Organs When You Drink an Energy Drink at Midnight`, 16:9, 3-4 minutes.
- Why this topic: it reuses #1's art and facts, it's the topic with the strongest proof (IHA 3.26M, Organ Drama's long
  energy-drink video about 206k per the audit), and the clock gives free chapters.
- **A cast, not a monologue**: the liver (does the work), the brain (can't hear "I'm tired"), the heart (beats faster),
  the kidneys/bladder (2 AM bathroom trip), and the stomach (the acid). They argue. This is CasiCreativo's actual formula,
  and it's the thing a 30-second Short can't do.
- **Structure**: 0-10 s, the hook from the Short ("Midnight energy drink? At 5 AM, half of it's still in you.") with
  no intro or logo. YouTube's own guidance is that the long video must "reward them instantly" and pay off the Short's hook in the first
  5-10 s. Then chapters 12:00, 12:20, 1 AM, 2 AM, 3 AM, 5 AM, 7 AM alarm, "the next night", and the Drake turn at about 65%.
  End with a lead into a second long video (the gap is the next one).
- **Art**: redraw the scenes at 1920x1080. The characters in `organs.py` are resolution-free code, so it's mostly layout
  work. 3-4 min means about 25-35 scenes, so plan on 2 weeks of visual-director time.
- **Packaging**: title `Your Organs When You Drink an Energy Drink at Midnight` (54 chars, the proven formula
  word for word, desktop-safe). A real 16:9 thumbnail with 3 organs' faces (liver sweating, brain wide-eyed, heart
  racing) and the words `5 AM` only. Use Test & compare with 3 thumbnails.

**Problem to solve now: the voice budget can't pay for it.** 3 minutes at about 170 wpm is about 510 words, which is about 2,900
characters, which is **about 1,450 credits at 0.5/char**, basically a whole month's budget, and 4 minutes is more than one. Options, which the showrunner should take to the owner at the gate:
(a) a bigger ElevenLabs plan for the long-form month, (b) the cheapest acceptable model for the long video only,
(c) the owner (or a human) voices the long-form. A cast of several voices makes (c) harder but is the most
distinctive. Without one of these, there is no long-form, and the strategy is capped at the Shorts ceiling.

**The funnel once it exists:**
- Set **Related video** on every energy-drink-adjacent Short (#1, #3 and the old Soda Short) to the long video. YouTube calls this
  "the most effective tool" for moving Short viewers to long-form. Add a visual cue in the Short's last second, *only* if it
  doesn't break the loop (a small thumbnail flash in the corner, not an end card).
- Cut 2-3 Shorts *from* the long video (the `yt-plan` anchor model: one anchor, Shorts from it, which is cheaper than writing new
  Shorts because the voice is already paid for). That's the cheapest content we can make per credit.
- After that, one long video every 3-4 weeks (knuckles and 24 h awake are next: IHA's knuckle video has 1.8M), with Shorts
  as trailers in between.

---

## 4. My honest view

**What would make this channel take off:**
1. **Long-form "Your Organs When You..." with a cast, once a month, with Shorts as its trailers.** That's where the views and
   subscribers in this niche are. The data (the audit, plus vidIQ's cohort study) says Shorts alone keep a new channel at
   about 1,300 views a Short, flat. We are building a Shorts machine for a long-form market.
2. **The sourced myth-bust as the brand.** Our real edge over the AI-cartoon clones (4-114 views) isn't the talking organ,
   it's the turn: "the pop is a bubble being *born*, filmed in an MRI", "17 hours awake is like 0.05%". The searchable
   questions ("does cracking knuckles cause arthritis", "how long does caffeine last") are evergreen, and long-form
   wins search. Pick topics where a common belief is wrong and a named study proves it.
3. **Conflict and "you" on screen.** Two organs arguing, or the organ against a visible "you", is what the winners do. Test it by Short #6 at the latest.
4. **Shipping.** 9 months of silence killed the first channel. A good-enough #1 on 20 Dec beats a perfect #1 in February.

**What the team is still getting wrong:**
- **The plan doesn't fit the budget.** FORMAT.md says 3 a week, and the credits pay for about 5 Shorts before 10 Jan and
  *zero* long-form videos at any point. The voice budget is the strategy's real constraint, and nobody owns solving it.
  Take it to the owner at the gate as a decision, not a footnote.
- **Over-trusting scores.** `title.py` gave 9 of 30 drafts 98-100, and `hookscore.py` rewards stake words the script
  can't pay off (the writer caught this on #2). Scores are lint, not judgment. "Your Brain at 0.10%" scored 100 and
  is an overclaim.
- **Packaging effort is on the wrong surface.** For Shorts, the first frame and first second are the packaging. The title and cover
  matter for search, the shelf and the channel page. The visual director's fixes to frame 1 (label, contrast, colour arc)
  will move views more than anything in section 1 of this file.
- **FORMAT.md presents guesses as rules** (18:30 ET, "Minute by Minute", 3 a week). Each one failed an evidence check. The
  format bible should mark "assumption, to test" next to anything without a source, the same standard we apply to facts.
- **Not deciding about the kids' signals.** Cartoon art, a youthful voice and a nursery song on the channel page add up. Unlisting
  the song and testing a drier voice are cheap, and being labelled "made for kids" by YouTube would cost the whole relaunch.
- **Committee speed.** Eight roles, debate and decision files for a 30-second Short. The process is good for facts. For
  packaging and growth it should be "ship, measure at 48 h, adjust": the numbers from 6 real Shorts will settle more
  than any further round of this council.

---

## Sources used in this file
- Channel and competitor metadata: `yt-dlp` public pulls, 2026-12-15 (@insideyou-j1u Shorts tab and 4 videos; CasiCreativo
  English "Red Meat" 456,890 views / 40 s, "First day walking 10,000 steps." 106,932 / 30 s; Organ Drama "Stomach after skipping
  breakfast" 41 views / 57 s).
- vidIQ, "What happens in a YouTube channel's first 10 videos" (July 2026, 448,413 channels): https://vidiq.com/research/youtube-first-10-videos-study/
- vidIQ, "Best Time to Post on YouTube: What 40 Million Videos Actually Show": https://vidiq.com/blog/post/best-time-publish-video-youtube/
- YouTube Official Blog, Related Videos traffic guide: https://blog.youtube/creator-and-artist-stories/youtube-related-videos-traffic-guide/
- `council/audit.md` for the competitor length/format table and the credit arithmetic.
