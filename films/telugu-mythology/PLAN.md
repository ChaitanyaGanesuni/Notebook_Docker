# Telugu mythology Shorts: resources and requirements

Step 1 of a new channel: Indian mythology explained in Telugu, Shorts first, long videos later.
This document lists what we already have, what we still need, and the choices only you can make.
No paid credits were spent to write it. Everything below was checked on 10 December 2026, not assumed.

---

## 0. Decisions so far (10 December 2026)

| Decision | Choice |
| --- | --- |
| Channel name | **Katha Sagaram (కథా సాగరం)**, series badge "కథా సాగరం #N". Handle to check: @KathaSagaramTelugu or @KathaSagaram |
| Visual route | **Route C** (3D-look AI pictures + motion in code, AI video for 2-3 hero shots), chosen by Claude as asked. **Route B** (drawn in code, free) whenever credits are short |
| Short #1 | Gajendra Moksham (`01-gajendra/`): script with fact notes and sources, hook scored, scenes 1-3 drawn in code |
| Telugu code support | Done and tested (section 4 items 1-3): Telugu font slot, syllable timing, 2-word captions |

Blocked on credits: Route C pictures need Higgsfield credits (balance 0). Canva returns only a small preview image
here, so it can't supply final art. ElevenLabs has 1,122 characters, enough for one take of Short #1
(904 characters with pause tags).

---

## 1. Summary

- **We can start almost for free.** The Hindi Shorts pipeline (toon-short) carries over to Telugu with
  four small code changes. I tested the hardest part: Telugu letters render correctly with the fonts below.
- **Two accounts are nearly empty.** ElevenLabs has 1,122 characters left this month (about one Telugu
  Short). Higgsfield has 0 credits. Real production needs a small top-up on one or both.
- **Only two ElevenLabs models speak Telugu:** `eleven_v3` and `eleven_v4`. The model used for most
  Hindi work (`eleven_multilingual_v2`) does not support Telugu. There are 43 Telugu voices to choose from,
  including one built for Puranic stories.
- **My recommendation:** "3D-look" AI pictures, moved in code (parallax and camera moves), plus two or
  three short AI video clips per Short for the big moments. About 30-40 Higgsfield credits per Short.
  Free fallback: characters drawn in code (the Hindi route), with new mythological character kinds.
- **Before any production I need two decisions from you:** the visual route and the channel name
  (section 12).

---

## 2. Resources at our disposal

### 2.1 Skills in this repo (`.claude/skills/`)

| Skill | What it does | Use in this project |
| --- | --- | --- |
| `toon-short` | 9:16 cartoon Shorts from a script: one picture per line, characters drawn in code (`stickdraw.py`, STYLE 2 shaded), camera moves timed to words, punch and shake, whip/tilt/flash transitions, word-by-word captions, synthesised SFX, score (dhol drums, hush), ambience. Also supports AI pictures kept on-model with a character sheet. | **Main pipeline.** Needs Telugu support (section 4) and new mythological character kinds. |
| `cinematic-film` | One continuous camera over a designed "board" of pictures, maps, cards and numbers, every hit on the narrator's word. Holds the shared voice tools: `split_takes.py`, `build_narration.py`, `build_sfx.py`, `mix_soundtrack.py`. | Needed by toon-short. Later, the base for long videos (family trees, maps of Kurukshetra, timelines of the yugas). |
| `make-the-film` | How to work on a film end to end: make something you can look at quickly, then let what you see drive the next step. | The working method for every Short. |
| `yt-script` | 21 hook formulas, scored; full script with retention beats. | Hooks and scripts for each Short. |
| `yt-viral` | Ranks videos in a niche by how far each beat its own channel's average; names the formula. | Research on Telugu mythology Shorts before launch (with Apify, section 2.3). |
| `yt-package` | Title and thumbnail as one pair, with checks for truncation and vagueness. | Titles (Telugu, Tenglish, English) and cover frames. |
| `yt-seo` | Description, tags, search text. | Descriptions with sources, tags in Telugu and English. |
| `yt-plan` | Weekly or monthly upload plan sized to real capacity. | The posting calendar after the test batch. |
| `yt-retention` | Reads a YouTube Studio retention export and finds where viewers leave. | After the first uploads: fix pacing. |
| `yt-audit` | Channel audit ending in one fix. | After about 10 uploads. |
| `yt-comment` | Drafts replies in the creator's voice, picks which comments to answer. | Comment section (important for religious topics). |
| `yt-shorts` | Finds Shorts inside a long video. | Phase 2: cut Shorts from long videos. |
| `yt-chapters` | YouTube chapters from a transcript. | Phase 2: long videos. |
| `yt-edit` | Edit list from a raw recording's transcript. | Only if you record your own voice later. |

### 2.2 The Hindi reference pipeline (`films/hindi/`)

Three finished Hindi Shorts (Saragarhi 53 s, Manjhi 57 s, Ramanujan 68 s). Each has `script.json`
(lines, fact notes, hedges, sources), `draw_scenes.py`, one ElevenLabs take, and `packaging/upload_kit.md`
(titles, description with sources, pinned comment, tags, cover frame, banner, profile picture).
Their narration ran 687-913 characters.

**Carries over to Telugu as is:**
- The whole flow: script with fact notes → one voice take → split into lines → scenes → effects, score,
  ambience → render → contact sheet review → upload kit.
- Camera moves, transitions, punch and shake, series badge, year tag, loop-ready audio, comment prompt.
- Synthesised SFX and score (no licence risk).
- The packaging format (upload kit, pinned comment, sources in the description).
- The rule "second person" (Hindi "तुम" → Telugu "నువ్వు").

**Does not carry over without changes:**
- Caption and hook fonts (Bebas Neue and Mukta have no Telugu letters).
- Script detection and word timing (section 4).
- Characters: the Indian character kinds are soldiers and villagers. Deities, sages, demons, divine weapons
  and crowns would need to be added to `stickdraw.py`.
- Score flavour: dhol suits Punjabi and North Indian stories. Mythology wants tanpura drone, mridangam-like
  drums, bells, conch, veena-like plucks (all can be synthesised in code).

### 2.3 Connected services (checked live)

| Service | Status | What it offers us |
| --- | --- | --- |
| **ElevenLabs** | Free plan. **1,122 of 10,000 characters left** this month (8,878 used). Resets **4 January 2027**. 3 voice slots, 0 used. | Telugu narration with `eleven_v3` or `eleven_v4`. 43 Telugu voices (section 6). |
| **Higgsfield** | Free plan, **0 credits**. 1 free "cameo" generation (not useful here). | Image and video models, 3D models, voices, SFX. Read-only cost quotes work (section 5). |
| **Canva** | Connected. No balance tool, so I could not see its AI limits. | `generate-image` (AI pictures, 9:16), `separate-image-layers` (splits a picture into layers: useful for parallax), `remove-background`, `create-video` (Seedance-based, but its guides are almost all product ads), designs for thumbnails, banner, profile picture. |
| **Apify** | Connected. | Web search and scrapers (e.g. YouTube) for trend research with `yt-viral`. Runs may use Apify credits; I ran nothing. |
| Others | A Salesforce connector is attached; not useful here. One more server needs sign-in and was not used. | - |

### 2.4 Local tools (this container)

| Tool | Status |
| --- | --- |
| Python | 3.13 |
| PIL (Pillow) | 13.0 **with raqm** (needed for Telugu shaping): works |
| skia-python | Was missing. I installed 144.1 and the `libegl1` library it needs: works now |
| ffmpeg | 6.1 |
| Playwright + Chromium | Works from Node (`require('playwright')`); not installed for Python |
| Blender | **Not installed.** Higgsfield has a cloud "3D scene builder" with Blender inside, if we ever need it |
| CPU / memory | 4 cores, 15 GB |

The container is reset when the session ends, so skia and `libegl1` must be reinstalled next time
(or saved in the environment's setup script; I can propose one when production starts).

### 2.5 ElevenLabs rules from the last project

- Never repeat a generation call to retry. It charges again.
- `voice_id` only from `list_voices` or from you, never from memory.
- `generations_count` 1. One take per Short; fix problems in the script, not with re-rolls.

---

## 3. Telugu text: tested

Test file: `tests/telugu_font_test.jpg` (made by `tests/telugu_font_test.py`).
Line rendered: శ్రీకృష్ణుడు ద్రౌపది అర్జునుడు (it has the hard parts: stacked consonants, reph, vowel signs).

| Font (all open licence, Google Fonts) | With raqm | Basic layout |
| --- | --- | --- |
| Noto Sans Telugu (ExtraBold) | Correct | Broken |
| Ramabhadra | Correct | Broken |
| Mandali | Correct | Broken |
| NTR | Correct | Broken |
| Suranna | Correct | Broken |
| Gidugu | Correct | Broken |

**Result:** raqm shapes Telugu correctly in every font. Without raqm the letters fall apart, so raqm is
required. For captions and hook text I suggest **Noto Sans Telugu ExtraBold** (clearest at small size,
strong outline) and **Ramabhadra** (bold, poster-like) for hooks. Suranna or Mandali suit quotes and titles
in long videos. Telugu letters stack below the line, so captions need about 35% more line height than the
Hindi ones.

---

## 4. Code changes needed for Telugu (small, free)

| # | Where | Problem found | Fix |
| --- | --- | --- | --- |
| 1 | `toon_short.py` `is_hindi()` | Checks only Devanagari (U+0900-097F), so Telugu text gets the English font and shows empty boxes | Detect Telugu (U+0C00-0C7F) and use `fonts/telugu.ttf` |
| 2 | `toon_short.py` `letters()` and `split_takes.py` `n_letters()` | They count Unicode letters and marks. In Telugu one spoken syllable can be 1 to 3 code points, so a word's share of time is off by up to 3x: నువ్వు = 6 "letters" but 2 syllables; ఎవరి = 4 letters, 3 syllables | Count aksharas (syllables): a consonant or vowel not joined by a virama (్). Same fix in `build_narration.py` if it counts letters |
| 3 | Captions | Telugu words are long (words join together), so 3 words per caption line often won't fit | 1-2 words per caption, auto-shrink kept |
| 4 | Sentence breaks | `split_takes.py` looks for `. ! ? ।` | Telugu uses `.` `?` `!` so this works; no change unless scripts use `॥` |
| 5 | `stickdraw.py` | No mythological characters | New kinds: Vishnu/Krishna/Rama (crown, dark-blue or blue skin, peacock feather, bow), Shiva (matted hair, crescent moon, trident, snake), Hanuman, sages, Ravana (ten heads), asuras, chariots, divine weapons and halos. Only needed for the code-drawn route |

---

## 5. Visual routes compared

A 50-second Short has about 12 lines, so about 10-12 pictures. Higgsfield cost quotes below are real
(read-only `estimate_*` calls). Credit-to-rupee price: Higgsfield sells packs of 500, 1,000, 2,000 and 4,000
credits; check the price on its top-up page (I did not open it, to avoid a purchase screen).

| Item | Model | Credits (quote) |
| --- | --- | --- |
| One 9:16 picture | `gpt_image_2_6` (default) | 0.75 |
| 5 s image-to-video, 9:16 | `seedance_2_0_mini` | 5 |
| 6 s image-to-video, 9:16 | `minimax_hailuo` | 6 |
| 5 s image-to-video, 9:16 | `kling3_0` | 8.75 |
| 5 s video, 720p, with references | `seedance_2_5` | 35 |

### The three routes

| | **A. Full AI video ("3D characters")** | **B. Motion graphics drawn in code** (Hindi route) | **C. 3D-look AI pictures + motion in code** (hybrid) |
| --- | --- | --- | --- |
| How | Character sheet → 10-12 pictures → each animated by an image-to-video model → edited with our captions, sound and timing | Every frame drawn by Python (skia): characters, sets, effects | 10-12 AI pictures in one consistent 3D-animated style → split into layers → parallax, camera push, light rays, smoke, particles, diya flames in code. 2-3 hero shots animated by a video model |
| Credits per Short | 60-100 (Hailuo/Seedance mini) · 100-150 (Kling 3.0) · 350-500 (Seedance 2.5), counting retakes | 0 | 25-40 |
| Voice per Short | about 1,000 ElevenLabs characters on every route | same | same |
| Looks | Closest to "3D characters". Best wow factor | Clean cartoon; less premium for mythology | Rich 3D-film look in stills; motion is camera and layers, real character motion only in the hero shots |
| Motion | Real character motion, but 5-10 s clips often drift, morph hands or faces | Fully controlled; every move on the word | Smooth and controlled; characters don't walk or fight except in hero shots |
| Consistency | Hardest: same Krishna across 10 clips needs a reference sheet and retakes | Perfect | Good: same reference sheet for every picture; only pictures to check |
| Speed | Slowest (generation queues, retakes) | Slow to build characters the first time, then fast | Fast |
| Risks | Wrong iconography (extra arms, wrong weapons, wrong skin colour), uncanny faces, cost overruns, disclosure label more likely | Looks like a kids' channel; a lot of drawing code for gods and weapons | Still-picture feel if motion is weak; needs a good layer split |
| True 3D (Meshy/Tripo + rigging + Blender) | Possible on Higgsfield, but each character is a separate model, rig and scene. Too slow and costly per Short; worth it only for a recurring mascot narrator later | - | - |

**Recommendation: Route C**, with **Route B as the free fallback**.
- It gives the "3D characters" look you want at a third or less of Route A's cost, and every frame moves.
- Motion stays under our control, timed to the narrator's words, like the Hindi Shorts.
- Hero shots (Hanuman's leap, the Sudarshana Chakra, Karna's armour) go to a video model, 2-3 clips each.
- If credits run out, Route B keeps the channel posting for free.
- Canva or Higgsfield can make the pictures. Higgsfield's prices are visible to us; Canva's limits are not.

---

## 6. Telugu voice

**Models:** `eleven_v3` and `eleven_v4` (Telugu confirmed on ElevenLabs' language page). Both take audio
tags such as `[whispers]`, `[dramatically]`, `[pause]`, useful for hooks and hushes. Both cost 1 credit per
character. `multilingual_v2`, `flash_v2_5` and `turbo_v2_5` do **not** support Telugu.

**Voices worth hearing first** (from `creative_list_voices`, language `te`; 43 in total; each has a free
preview link):

| Voice | voice_id | Why |
| --- | --- | --- |
| Sindhuja - Folk & Mythology Stories (female) | `s8acc50qGha0H0lUjoHI` | Built for Puranic episodes and village legends; lively hushes |
| Punnamaraju - Telugu Narrator (male, mature) | `ZkN6a6cgdOqImz0vUUT1` | Warm, authoritative, spiritual content |
| Rajeswari (female) | `AqBNQX7ItW5ju3GJKjEX` | Calm devotional storytelling |
| Sai Datta - Social Content Creator (male) | `zKyFQsLU8dHOrkAPfMav` | Talks "like a friend": fits the నువ్వు style and reels |
| Mahie Varma - Motivational (male, young) | `AX6NBB0ZEKsGATpe5g5a` | Made for viral Shorts; punchy |
| Kiran - Warm Telugu Narrator (male) | `TUDKZ1WWYYJHER6uf5U1` | Emotional storytelling |
| Srirama V - Warm Professor (male) | `EohubqvAiTiSkWCp1vu7` | History and literature delivery; good for long videos |
| Prakash from AP (male) | `hgjShaCCXwAqu1im8VO6` | Native Andhra accent, conversational |

**Pronunciation of Sanskrit names:** Telugu script is phonetic, so names written in Telugu (కృష్ణుడు,
ద్రౌపది) are usually read correctly. Weak spots to test: ఋ/ృ, visarga (ః), and English loanwords.
On v3/v4 a word can be replaced by IPA between slashes. Rule: one short test line first, then the take.

**Pacing:** 50 seconds of Telugu is about 110-130 words, about **1,000 characters**. Keep lines short.

**Cost per Short:** about 1,000 credits.
- Free plan (10,000/month): up to 9 Shorts a month, but only **1,122** left until 4 January.
- Starter: 30,000/month, $6/month ($1 first month, offer ends 15 December): about 25 Shorts.
- Creator: 121,000/month, $22/month: enough for long videos too.

Other TTS (Higgsfield `seed_audio` and its ElevenLabs/MiniMax variants) exist but I have not checked their
Telugu quality; ElevenLabs is the proven path.

---

## 7. Music and sound effects

- **Default: synthesised in code**, like the Hindi project: no licence risk, timed to cues. New sounds for
  mythology: tanpura drone, temple bell, conch (shankha), mridangam-like drums, veena-like plucks, a
  "divine" shimmer for weapons and boons, thunder, chariot wheels, and the hush before the reveal.
- **Second option:** YouTube Audio Library (free, licence-safe on YouTube).
- **Paid options, only if needed:** Higgsfield SFX (`mirelo_text_to_audio`) and music models; ElevenLabs
  sound effects. All cost credits.
- **Never:** film songs, devotional-serial theme music, popular bhajans or recordings from TV and films.
  They trigger Content ID claims or strikes.

---

## 8. Content sources, accuracy and respect

### Texts to use (name the version in every script)

| Story world | Primary text | Telugu tradition |
| --- | --- | --- |
| Ramayana | Valmiki Ramayana | Ranganatha Ramayanam, Molla Ramayanam |
| Mahabharata | Vyasa Mahabharata (BORI Critical Edition; K. M. Ganguli's English translation is public domain) | Andhra Mahabharatam (Nannaya, Tikkana, Errana) |
| Vishnu's avatars, Prahlada, Gajendra, Dhruva | Bhagavata Purana | Pothana's Andhra Maha Bhagavatamu (much loved in Telugu homes) |
| Shiva, Devi, Ganesha, Kartikeya | Shiva, Linga, Skanda, Devi Bhagavata and other Puranas | Local temple legends (sthala puranas) |

### How to handle versions that differ

- Each `script.json` gets a `version` field ("వాల్మీకి రామాయణం ప్రకారం" / "according to Valmiki") plus
  fact notes and sources, as in the Hindi scripts.
- When popular belief differs from the text, say "in Valmiki's text..." and "later retellings add...".
  Never "this is fake". This can itself be a strong series (section 9), but always respectful.
- Folk additions (for example Barbarika, or Abhimanyu learning in the womb) are labelled as later tradition.
- Every fact checked against two sources before the voice take. Sources go in the description.

### Respect rules (written into every script review)

- No mockery, jokes or memes about deities, sages or sacred texts. No "facepalm" edits of gods.
- Correct iconography: Krishna/Vishnu dark blue, crown and peacock feather, four arms with conch, discus,
  mace and lotus for Vishnu; Shiva with crescent moon, Ganga, snake and trident; and so on. Check every AI
  picture for wrong arms, weapons and faces before it is used.
- No sexual or gory depiction; violence shown through light, shadow and effects.
- No caste, politics or "which religion is right" debates. Hard topics (Ekalavya, Shambuka) are left out of
  the launch batch.
- Never put a deity's face on a scary or distorted thumbnail for clicks.
- Comments: moderate actively; pin a respectful question.

---

## 9. Viral storytelling and packaging

**Angle (recommended):** little-known moments from well-known stories, told in the second person, with one
lesson at the end. "నువ్వు కర్ణుడివి. నీ తల్లి ఎవరో నీకు తెలియదు..." The Hindi Shorts proved this format.

**Hook formats (first 2 seconds, on screen and in the voice):**
- You are the character: "నువ్వు 1000 సంవత్సరాలుగా ఒక మొసలితో పోరాడుతున్నావు."
- Text vs belief: "లక్ష్మణ రేఖ... వాల్మీకి రామాయణంలో లేదు."
- The number: "18 రోజులు. 18 అక్షౌహిణులు."
- The question: "కర్ణుడి అసలు తండ్రి ఎవరు?"

**Loop endings:** the last line hands back to the first ("...అందుకే నువ్వు 1000 సంవత్సరాలు..."), and the
audio is built to loop without a click, as in Saragarhi v3.

**Comment prompts:** "నువ్వు కర్ణుడివైతే ఏం చేసేవాడివి?" Pinned, with the next part's tease.

**Series badges:** "పురాణ రహస్యం #1", "మహాభారతం 60 సెకన్లలో #3". Badges make people binge and follow.

**Titles (test all three styles):**
- Telugu: కర్ణుడి అసలు రహస్యం | మహాభారతం #Shorts
- Tenglish: Karna ki theliyani nijam | Mahabharatam Telugu #Shorts
- English keyword + Telugu: Karna's Secret | కర్ణుడి కథ #Shorts
`yt-package` checks length and truncation; Telugu titles truncate sooner on phones.

**Posting time:** Telugu audience is mostly Andhra Pradesh and Telangana, plus the US diaspora.
Start at **7-9 pm IST** (same as the Hindi test); test 7-8 am IST later. Festival tie-ins (Sankranti on
14 January, Maha Shivaratri, Ugadi, Sri Rama Navami): check exact dates in the Telugu panchangam.

**Research before launch:** run `yt-viral` on Telugu mythology Shorts (via Apify's YouTube scraper) to find
which formats beat their channel's average. Small Apify cost; I will ask before running it.

---

## 10. YouTube compliance

- **"Altered or synthetic content" label:** required for realistic-looking AI content that viewers could
  mistake for real. Clearly unrealistic content such as animation and fantasy usually does not need it.
  Stylised mythology (Routes B and C) generally does not; tick it if we use photoreal AI video (Route A),
  and when unsure, tick it (it does not reduce reach). Add "Narration is AI-generated. Pictures are
  illustrations." to every description, as the Hindi Shorts do.
  Source: https://support.google.com/youtube/answer/14328491
- **Copyright:** no clips, frames or music from TV serials (Mahabharat, Ramayan and others), films
  (Telugu or Hindi), or their posters. Do not prompt AI "in the style of" a named film, studio, artist or
  comic (Amar Chitra Katha art is copyrighted). Raja Ravi Varma's original paintings are public domain,
  but check the licence of any photo of them.
- **Reused content:** our narration, pictures and edit are original, so monetisation is not at risk.
- **Made for kids:** mythology attracts children, but the channel is for general audiences. Set "not made
  for kids" unless you want a kids channel (that turns off comments and some features).

---

## 11. Budget and launch plan

### Per Short (50 s, about 1,000 characters, about 11 pictures)

| Route | Higgsfield credits | ElevenLabs credits | Notes |
| --- | --- | --- | --- |
| A. Full AI video | 60-500 (model dependent, with retakes) | ~1,000 | Kling 3.0 middle case: 100-150 |
| B. Code-drawn | 0 | ~1,000 | First Shorts slower while new characters are built |
| C. Hybrid (recommended) | 25-40 | ~1,000 | 11 pictures + retries ≈ 12 credits; 3 hero clips ≈ 15-26 |

### Per month at 16 Shorts (4 a week)

| Route | Higgsfield | ElevenLabs | Rough cash |
| --- | --- | --- | --- |
| A | 1,600-2,400 credits (Kling), up to 8,000 (Seedance 2.5) | Starter ($6) | Largest; several credit packs |
| B | 0 | Starter ($6) | About $6 |
| C | 400-650 credits | Starter ($6) | $6 + one 500 or 1,000 credit pack |

### Launch plan

**Phase 0 (now): your decisions.** Route, channel name, voice (listen to the previews).
**Phase 1: style test.** One 10-15 s test scene in the chosen route; I review it with a contact sheet and
stills before showing you. Code changes from section 4. About 10-15 credits for Route C.
**Phase 2: test batch of 3 Shorts**, one take each, full fact notes, upload kits. Post every 2-3 days at
7-9 pm IST. After 48 hours compare: viewed vs swiped away (aim above 70%), average % viewed (aim above
80%), subscribers per 1,000 views. The winning theme sets the next batch.
**Phase 3: 4 Shorts a week**, `yt-plan` calendar, `yt-retention` on each export.
**Phase 4: long videos** once Shorts bring steady subscribers: 8-12 minute stories built with
`cinematic-film`, then cut back into Shorts with `yt-shorts`.

### First 5 Short ideas

| # | Story (source) | Hook |
| --- | --- | --- |
| 1 | Gajendra Moksham (Bhagavata, 8th canto; Pothana's Telugu verses) | నువ్వు 1000 సంవత్సరాలుగా ఒక మొసలితో పోరాడుతున్నావు. ఎవరూ రాలేదు. — You've fought a crocodile for 1,000 years. No one came. |
| 2 | Karna learns who his mother is (Mahabharata, Udyoga Parva) | నువ్వు రేపు నీ సొంత తమ్ముళ్లతో యుద్ధం చేయబోతున్నావు. — Tomorrow you fight your own brothers. |
| 3 | Hanuman forgets his own strength; Jambavan reminds him (Valmiki, Kishkindha Kanda) | నీ బలం నీకే గుర్తు లేదు. — You don't remember your own strength. |
| 4 | Lakshmana Rekha: not in Valmiki (text vs later retellings) | లక్ష్మణ రేఖ... వాల్మీకి రామాయణంలో అసలు లేదు. — The Lakshmana Rekha isn't in Valmiki's Ramayana. |
| 5 | Abhimanyu and the Chakravyuha (Mahabharata, Drona Parva) | లోపలికి వెళ్లడం నీకు తెలుసు. బయటికి రావడం తెలియదు. — You know how to get in. Not how to get out. |

Every claim in these hooks gets checked against the text before scripting (for example the 1,000-year
figure in the Gajendra story, and the exact parva for each Mahabharata scene).

### Channel name ideas (check availability of the name and handle)

| Name | Meaning | Handle idea |
| --- | --- | --- |
| తెలియని పురాణం (Teliyani Puranam) | The Purana you didn't know | @TeliyaniPuranam |
| కథా సాగరం (Katha Sagaram) | Ocean of stories | @KathaSagaramTelugu |
| నువ్వే అర్జునుడు (Nuvve Arjunudu) | You are Arjuna (fits the second-person style) | @NuvveArjunudu |
| 60 సెకన్ల పురాణం (60 Secondla Puranam) | A Purana in 60 seconds (Shorts-first, less good for long videos) | @60SecPuranam |
| ఇతిహాస (Itihasa) | "So it happened": the epics | @ItihasaTelugu |

Target audience: Telugu speakers 16-45 in AP, Telangana and abroad, who grew up with these stories but
don't know the details; parents who want stories to share with children.

---

## 12. Open questions for you

1. **Visual route:** A, B or C? (I recommend C with B as fallback.)
2. **Channel name and handle:** one of the ideas above, or your own.
3. **Voice:** male or female narrator? Please listen to 2-3 previews from section 6.
4. **Budget:** may we buy ElevenLabs Starter (about $6/month) and a small Higgsfield pack? Or start on
   Route B with the 1,122 free characters until 4 January?
5. **Canva:** which Canva plan do you have (so I know its AI picture limits)?
6. **Language mix:** pure Telugu narration, or Telugu with some English words (more natural for younger
   viewers)? Titles: Telugu, Tenglish or English keyword first?
7. **Stories to avoid:** any topics or deities you'd rather not cover, or treat in a particular way?
8. **Text tradition:** when Valmiki and Telugu tradition (Ranganatha, Pothana) differ, which leads?
9. **Face of the channel:** a recurring narrator character (for example a sage), or no on-screen narrator?
10. **Apify:** may I run a small trend scrape for `yt-viral` research before scripting?

Nothing will be generated or bought until you answer questions 1-4.

---

Sources checked for this plan:
- ElevenLabs languages and models: https://elevenlabs.io/docs/help-center/other/what-languages-do-you-support ,
  https://elevenlabs.io/docs/overview/models , https://elevenlabs.io/pricing
- YouTube disclosure policy: https://support.google.com/youtube/answer/14328491 ,
  https://blog.youtube/news-and-events/disclosing-ai-generated-content
- Live account calls: ElevenLabs `account_get_usage`, `creative_list_voices`; Higgsfield `balance`,
  `models_explore`, `estimate_video_cost`, `estimate_image_cost`; Canva `get-video-production-guide`.
