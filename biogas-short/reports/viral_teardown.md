# Viral Teardown: 3D/2D Visual-Explainer Shorts

*Data collected 2026-12-20. Sources:*
- *`data/videos_raw.json` (288 Shorts)*
- *`data/transcripts/` (58 transcripts)*
- *`data/samples_metrics.json` (15 downloaded videos measured with `scripts/analyze_visuals.py`)*
- *`data/patterns.json` (`scripts/analyze_patterns.py`)*

## 0. Dataset and its limits

| Source | Videos | Median views | Notes |
|---|---:|---:|---|
| Zack D. Films (channel, newest 150) | 150 | 4,966,820 | 3D-animated "how it works" and true stories; the category leader |
| ArmadaHub (all Shorts) | 48 | 6,618 | 3D military "X vs Y" and "how it works" |
| Dr. Paulien Moyaert (all Shorts) | 6 | 22,756 | 3D medical inside-the-body |
| Awesome3D (all Shorts) | 6 | 107,456 | 3D meme loops |
| Peelwick (all Shorts) | 4 | 331,289 | 3D train journeys with numbered stops (your reference) |
| Amerra Medical | 2 | 159,705 | 3D medical |
| 4 search queries ("how it works 3d animation", "3d explainer facts", "how farming works animation", "geography map animation") | 72 | — | Outlier discovery only; no channel median |
| **Total** | **288** | | |

- **Outlier score** is a video's views divided by its own channel's median views. Like and comment rates are per view.
- **Top 50 / Bottom 20** come only from channels with at least 4 Shorts. Videos less than 7 days old are excluded because their views are still climbing.
- **Fetch method:** YouTube blocks per-video requests from this cloud server, so metadata, transcripts and MP4s came through Apify. The yt-dlp path in the script still works from a home internet connection.
- **Caveat: one channel dominates.** Zack D. Films is 150 of the 216 channel videos. Patterns *within* Zack (one format, one audience) are the cleanest evidence. Cross-channel patterns are directional.
- **Caveat: no retention data.** YouTube Studio's "viewed vs swiped away" and average-view-duration figures are private to each channel. Everything below is inferred from views and from the videos themselves.

## 1. Headline numbers: Top 50 outliers vs Bottom 20

| Metric | Top 50 | Bottom 20 | Read |
|---|---:|---:|---|
| Median views | 8,914,870 | 1,926 | |
| Median outlier score | 3.10x | 0.29x | |
| Median duration | 32 s | 23 s | Length is **not** what separates them (see §3) |
| **Narration words per minute** | **158** (167 among the 37 narrated) | **18** | Most of the bottom 20 are **music-only, with no voiceover** |
| **First spoken word** | **0.08 s** | 0.52 s (when there is speech at all) | The winners talk from frame 0 |
| Like / view | 2.67% | 2.67% | Identical, so viewers who stay like both equally |
| Comment / view | 0.03% | 0.11% | Small channels get more comments per view; comments don't drive reach |
| Title has emoji | 62% | 5% | A Zack house style; within Zack, emoji choice makes no difference (median outlier is about 1.0 for every emoji) |
| Title is "X VS Y" | 20% | **65%** | A spec-sheet comparison with music is the most common loser |
| Title opens a story ("The…" / "A…") | 18% | 0% | |
| Title starts with How / Why / What | 28% | 15% | |
| Median title length | 7 words | 4 words | |

**Conclusion 1.** Like rate is the same in both groups. What separates them is **how many people get shown the video and stay**, which is decided in the first seconds and by retention. A video with no narration, a static spec-sheet and a "vs" title loses even on a channel whose other videos do well.

## 2. Topic and curiosity architecture (what produces 3x+ outliers)

These are the 50 outliers grouped by trigger. The examples are real titles from the dataset.

Each of the 50 was hand-labelled by its title and keyframes; the counts add up to 50.

| Trigger | Count (share) | Examples (views, outlier) |
|---|---:|---|
| **Weapons / military hero or "X vs Y"** (all ArmadaHub) | 14 (28%) | SU-47 vs F-22 (23.9x) · Shahed 136 kamikaze drone (23.3x) · T14 Armata (4.1x). These are outliers only against a 6.6K-view median: the *best* is 158K views |
| **Hidden mechanism / "why X is designed like that"** | 9 (18%) | Why Revolving Doors Have Side Doors (12.0M) · Chainsaw Protective Pants (10.5M) · Man-In-The-Middle Attack (12.1M) · Street Gum → Sneaker Soles (12.1M) · How A Bullet Works (9x) · Inside A Grenade (3.1x) |
| **Animal in trouble, then rescued or explained** | 8 (16%) | Elephant That Walked Up To A Vet (20.5M) · Hornbill 3D-Printed Casque (16.0M) · Dog Gets New Front Legs (11.3M) · Crows Can Count (11.6M) |
| **Bodily threat / "this could happen to you"** | 7 (14%) | Stray Bullet That Changed Direction (33.2M, 6.7x) · Mouth Breathing Changes Your Face (18.4M) · Handshakes Transfer Bacteria (12.2M) · No Brakes (10.9M) · Colonoscopy (2.1M, **92x**) |
| **Clever hack / DIY (food, money, social)** | 6 (12%) | Chipotle Bowl Ordering Hack (33.7M, 6.8x) · Sneak Thanksgiving Into A Movie Theater (18.8M) · Bagel Into Linked Halves (10.3M) |
| **Human story with a moral twist** | 3 (6%) | The Potter And The Mug (32.3M) · Tsunami Baby Claimed By Nine Families (10.4M) · She Pretended To Be A 9/11 Survivor (8.7M) |
| **Journey with a numbered payoff** | 2 (4%) | Bengaluru → Mumbai Vande Bharat, "5 amazing places" (1.04M, 3.1x) · India's slowest Vande Bharat stops at 5 places (0.62M) |
| **Meme loop** | 1 (2%) | Cornball (0.66M) |

Patterns that repeat across all triggers:
1. **A concrete subject plus a consequence within the first sentence.** "The elephant was shot in the head", not "Elephants are large mammals".
2. **Inside or cutaway reveals.** Bullet entering the skull, cross-section of the hornbill casque, colon interior, inside a grenade. Seeing *inside* something is the niche's core payoff. Your biogas digester cross-section is exactly this kind of asset, but it appears at 28 s.
3. **Universal relevance.** Your face, your food, your hands, your car. Niche-only topics (rifle spec sheets) underperform even within their own channel.
4. **The search side confirms it.** The biggest search-query hits are *Slicing A Bullet In Half?* (63.6M, 20 s), *World Map In Future* (6.8M, 8 s) and *Countries & Their Enemies* (6.8M, 14 s): a single striking visual question answered fast. Farming-specific search results top out at 0.93M (*This Ancient Farming Method is Pure Genius*, Wacky Farmer, 54 s). That is still a strong ceiling for your exact niche when the framing is "genius / ancient / hack".

## 3. The 0–3 second hook

### First words and first frame of the top 20 outliers (from transcripts and keyframes)

| # | Video | First words (transcript) | Frame 0 (keyframe grid) |
|---|---|---|---|
| 1 | Colonoscopy (92x) | "A colonoscopy is performed using a flexible tube called a colonoscope…" | Inside the colon, red, scope already moving |
| 2 | Shahed 136 (23x) | "This is the Iranian Shahed 136, an unmanned aerial vehicle that has…" | Drone hero shot |
| 3 | Colonoscopy Prep (20x) | "Proper bowel preparation is key to a successful colonoscopy…" | Intestines filling the frame |
| 4 | How a Bullet Works (9x) | "First, we have the bullet itself, also known as the projectile…" | Bullet close-up |
| 5 | Chipotle Hack (6.8x) | "Order a bowl, but when they ask if you want rice, tell…" | Person at the counter, bright |
| 6 | Stray Bullet (6.7x) | "He shot the pistol and as it kicked upward, a second bullet…" | First-person hands firing a pistol, muzzle flash |
| 7 | Potter & Mug (6.5x) | "The teacher handed them the special clay and told them to make…" | Characters mid-action |
| 8 | Elephant (4.1x) | "The elephant was shot in the head, and the bullet missed his kill zone…" | Rifle barrel aimed at the elephant |
| 9 | T14 Armata (4.1x) | "This is the Russian T14 Armata, one of the best…" | Tank hero shot |
| 10 | Thanksgiving (3.8x) | "She'll need to shove an entire turkey into a fake pregnancy belly…" | Woman holding a turkey against her belly |
| 11 | Mouth Breathing (3.7x) | "If you breathe through your mouth instead of your nose, as you…" | Face close-up |
| 12 | Hornbill (3.2x) | "The cancer spread through the bird's horn, growing dangerously close to her…" | Bird on a branch, then a cross-section by 3 s |
| 13 | Vande Bharat (3.1x) | "Did you know the Bengaluru to Mumbai Vande Bharat sleeper passes five…" | Moonlit train on a bridge, headlights |
| 14 | Inside A Grenade (3.1x) | "This small but powerful explosive device plays a crucial role…" | Grenade close-up |
| 15 | Finger Gun (2.8x) | "Insert a sealed metal chamber into your fingertip and add a special…" | Finger close-up |
| 16 | Dog Walks Upright (2.8x) | "The dog was hit by a car, and although he survived, vets…" | Dog |
| 17 | Handshakes (2.5x) | "He dipped his gloved hand into bacteria, then shook his colleague's hand." | Gloved hand over a beaker |
| 18 | MITM Attack (2.4x) | "You want to send a note to your crush, but you're nervous." | Character mid-scene |
| 19 | Street Gum (2.4x) | "He spat out his gum where it hardened over the next few…" | Gum on the street |
| 20 | Revolving Doors (2.4x) | "If you go through a revolving door, you'll notice that there's always…" | Door, person walking |

**In all 15 measured samples, speech starts at 0.0 s with no lead-in silence.** Frame 0 is never black. Median frame-0 brightness is **129/255**.

### The 5 repeatable hook templates

| Template | Formula | Count in top 20 | Example |
|---|---|---:|---|
| **H1 · In-medias-res consequence** | Past tense, subject + violent or surprising verb + stake, all inside 2 s | 6/20 (30%) | "The elephant was shot in the head…" |
| **H2 · Second-person scenario** | "You / If you / Order / Insert…" puts the viewer inside the mechanism | 6/20 (30%) | "If you breathe through your mouth instead of your nose…" |
| **H3 · Named-object / definition authority** | "This is the [specific named thing]…" or "A [procedure] is performed using…" over a hero shot. Common on small medical/military channels | 6/20 (30%) | "This is the Iranian Shahed 136…" |
| **H4 · Visible experiment** | Someone does X on camera and the result is shown within 3 s | 1/20 (5%) | "He dipped his gloved hand into bacteria, then shook…" |
| **H5 · "Did you know" + number promise** | "Did you know [specific route/thing] [does N surprising things]" | 1/20 (5%), the template of the closest format to yours | "Did you know the Bengaluru to Mumbai Vande Bharat sleeper passes five amazing places" |

## 4. Pacing and retention mechanics (15 measured samples)

| Channel | Video | Views | Outlier | Dur s | New view / 10 s | Longest same view (s) | First-3 s luma | First-3 s motion | WPM | LUFS |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Zack D. Films | Mouth Breathing | 18.4M | 3.7x | 32 | 8.7 | 3.0 | 123 | 4.0 | 180 | -9.0 |
| Dr. Paulien | Colonoscopy Prep | 0.5M | 20.4x | 60 | 4.8 | 9.0 | 122 | 4.0 | 142 | -21.1 |
| Zack D. Films | Chipotle Hack | 33.7M | 6.8x | 59 | 9.9 | 1.0 | 127 | 11.3 | 176 | -10.3 |
| ArmadaHub | SU-47 vs F-22 | 0.2M | 23.9x | 22 | 8.6 | 2.0 | 153 | 1.6 | music | -6.6 |
| Awesome3D | Cornball (meme loop) | 0.7M | 6.1x | 7 | 1.4 | 6.2 | 156 | 1.5 | music | -34.6 |
| Zack D. Films | Hornbill Casque | 16.0M | 3.2x | 30 | 9.3 | 2.0 | 149 | 5.2 | 166 | -10.4 |
| Zack D. Films | Handshakes | 12.2M | 2.4x | 25 | 9.1 | 2.0 | 146 | 6.7 | 178 | -12.3 |
| Zack D. Films | Stray Bullet | 33.2M | 6.7x | 31 | 9.4 | 2.0 | 150 | 4.4 | 165 | -9.3 |
| Zack D. Films | Potter & Mug | 32.3M | 6.5x | 55 | 8.7 | 3.0 | 114 | 6.0 | 157 | -11.2 |
| Zack D. Films | Elephant | 20.5M | 4.1x | 32 | 9.7 | 1.0 | 105 | 10.8 | 167 | -10.8 |
| Zack D. Films | Finger Gun | 14.0M | 2.8x | 30 | 6.9 | 4.0 | 164 | 2.0 | 184 | -9.9 |
| Dr. Paulien | Colonoscopy | 2.1M | 92.3x | 18 | 3.8 | 6.3 | 68 | 0.7 | 197 | -26.5 |
| Peelwick | India's slowest Vande Bharat | 0.6M | 1.9x | 58 | 7.7 | 4.4 | 83 | 5.8 | 144 | -20.7 |
| Peelwick | Bengaluru → Mumbai | 1.0M | 3.1x | 56 | 6.1 | 5.0 | 54 | 4.8 | 152 | -14.1 |
| Zack D. Films | Thanksgiving | 18.8M | 3.8x | 64 | 9.7 | 2.0 | 60 | 5.2 | 147 | -8.8 |
| **Median** | | | | **32** | **8.7** | **3.0** | **123** | **4.8** | **166** | **-10.8** |

How to read the columns:
- **New view / 10 s:** how many of the ten 1-second steps show a substantially different picture.
- **Longest same view:** the longest stretch with no new view.
- **Luma:** average brightness, 0–255.
- **Motion:** mean optical flow in pixels per frame at 270 px wide.

Findings:
- **They change the view without cutting.** Hard-cut detection finds about 0 cuts in most Zack videos. They use a **continuous "follow the object" camera** that flies with the bullet, pushes into the skull and morphs into a cross-section. The picture still changes about **9 times every 10 s**, and never holds more than **2–3 s**.
- **Duration is not the lever.** Across all 216 channel videos, the median outlier by length is: <15 s 1.02x · 15–30 s 0.95x · 30–45 s 0.99x · 45–60 s 1.10x · >60 s 0.83x. The share of 2x+ hits is highest at **45–60 s (29%)** and lowest over 60 s (14%). Long is fine if every second earns its place; **over 60 s is penalized**.
- **Speech rate.** Narrated winners speak at **142–197 WPM, median 166**. Medical and journey channels sit at about 145; the Zack-style story format at 165–185.
- **Narrative shape.** It is almost always *consequence → mechanism → twist → outcome*, with "but" or "and" chaining (the "But → Therefore" pattern). Zack's transcripts contain "but / until / so / then" in nearly every sentence. Peelwick uses an **escalating numbered list** ("First, Lepakshi… Then, Kalaburagi…").

## 5. Visual and aesthetic standards (keyframe grids in `data/keyframes/`)

From looking directly at the 15 keyframe grids:
- **Brightness.** Daylight Zack scenes run at luma 105–164 with saturated sky-cyan and warm skin. The only dark winners are Peelwick's moonlit night trains (54–83) and the inside-the-colon shots (68). Both are dark *by subject*, with strong highlights (headlights, red tissue) that hold contrast at 41–61.
- **Framing.** The hero subject fills 40–70% of the frame from frame 0: a hand with a pistol, an elephant's head, a turkey on a belly. Wide establishing shots never open a winner.
- **Model fidelity.** Zack uses realistic humans and animals with clean PBR, shallow depth of field and macro push-ins. Polish is very high, but the *camera* does more work than the models.
- **Captions.** Zack uses **2–3 words** in plain white bold with a soft shadow, centred at about 75–80% of frame height, low over the action. Paulien uses **uppercase, with a blue highlight box on the keyword**, centred. Peelwick uses a serif title card at the top with small gold labels. No winner shows more than one line of 3 words at a time, except Peelwick's 2-line titles.
- **HUD density.** Zack has none. Peelwick has a minimal header, stop number and route map at the end. Dense spec-sheet text panels (ArmadaHub's speed/altitude/price tables) appear in their *lowest*-performing comparisons.

## 6. Audio and sound design

- **No dead air at the start.** Leading silence is 0.0 s in 14 of 15 (Cornball is a music meme). There were 0 silence gaps of 0.35 s or more in any narrated sample.
- **Loudness.** Zack masters hot, at -8.8 to -12.3 LUFS (median -10.8). Peelwick and Paulien sit at -14 to -26. YouTube normalizes playback to about -14 LUFS, so louder files don't earn reach. The real point is that Zack's voice sits well above dense SFX (whooshes on every camera move, impacts, gore squelches) under a quiet bed.
- **Voice.** Fast, calm, and slightly deadpan, which reads as authoritative. The narration does not pause between sentences.
- **Music-only loses.** 65% of the bottom 20 have no voiceover (a transcript of "foreign" or "[music]").

## 7. Engagement and loop engineering

- **The endings don't use "follow me" CTAs.** Zack stories end on the outcome line ("…allowing the bird to live", "…killing him", "…just hours later") and the video restarts immediately, so many viewers watch twice before realising. Peelwick ends on a map with "Follow @peelwick **for the next route**": a specific promise rather than a generic follow.
- **Comment triggers come from the topic.** Moral ambiguity (*She Pretended To Be A 9/11 Survivor*), "would you do this?" hacks and graphic injuries drive comments. None of the top 50 asks a "comment below" question.
- **Shares come from relevance.** Hacks (Chipotle 33.7M), body facts (mouth breathing) and hygiene (handshakes) are things people send to a specific friend.

## 8. What this means for your channel (summary)

The winners in your niche:
- **talk from frame 0** with a consequence or "you" sentence
- **show the subject large and bright** from frame 0
- **fly the camera into and through the mechanism**, with a new view every 1–2 s and a cutaway reveal by 3 s
- **end on the payoff line with no tail**, then loop
- use a **specific, universally relevant stake** (your food, your body, your money)

`video_1.mp4` does the opposite on first-frame brightness, hook framing, camera motion and the ending; see `reports/video_1_fix_plan.md`.
