# Fitness Shorts channel: plan

A new channel of 40-50 s vertical Shorts: "What happens to your body if you do X every day for 30 days?"
We copy the **format and craft** of the reference (`reference/REFERENCE.md`), not its character, name, set or script.
Everything is rendered in three.js (`three3d/`) with the Inside You headless pipeline (Chromium on SwiftShader,
deterministic frames).

**Update after Gate 1 feedback ("much better, very realistic"):** the hero is now a realistic 3D athlete
(MakeHuman CC0 body with a Day 1 -> Day 30 morph, real skin texture) in a photoreal HDR gym (Poly Haven CC0).
See `three3d/gate1r/` and `VIRAL.md`. The toon Rook test stays in `three3d/gate1/` for comparison.

## 1. Channel name

| # | Name | Handle | Why |
|---|------|--------|-----|
| 1 | **Day 30 Club** | @Day30Club | Says the promise (stick to Day 30) and builds a "club" for comments and a series feel. |
| 2 | Daily Rep | @DailyRepShorts | Short; fits every exercise idea; weaker for the non-exercise ideas (sugar, cold showers). |
| 3 | Body Receipts | @BodyReceipts | "Proof of what you did": fun, but it reads less clearly as fitness. |
| 4 | 30 Days In | @ThirtyDaysIn | Clear, but generic and hard to search for. |
| 5 | Rep Lab | @RepLabFit | Has a "science" feel; "Lab" names are common in fitness. |

**Recommended: Day 30 Club (@Day30Club).** Before you register it, check the handle is free on YouTube, TikTok and
Instagram, and search YouTube for the name (I can't check handle availability from here).

## 2. Brand and mascot

- **Colours:** night navy `#141a33`, club teal `#1fd1b9`, coral `#ff5d6c`, keyword yellow `#ffd23f`, ink `#121426`.
  Teal and coral are ours (the reference uses orange and a white cap).
- **Logo:** a round teal badge with "30" set in a calendar ring with a coral tick through it. No caps, no animal.
- **Hero mascot: "Rook".** A chunky toon athlete with a big round head, a coral sweatband, a teal tank top with
  the 30 badge, navy joggers and lime trainers, big expressive eyes and brows. Rook is the "you" of every story:
  starts each Short a bit soft and shaky (Day 1) and ends stronger and proud (Day 30). Every shot has Rook in it.
- **Sidekicks:**
  - **Fibi**, a little coral muscle-fibre bundle with eyes and stubby arms. She pops up for the "your muscle is
    working" beat and the joke.
  - **Thump**, a small red heart with a teal plaster, for heart and cardio facts (steps, jump rope, push-ups and the heart).
- **Set:** a rooftop gym deck at night: wooden deck, teal mat, string lights, a lit city skyline and a moon.
  Variant sets per Short: street at night (walking), park (jump rope), bathroom (cold shower), kitchen (sugar).

## 3. Format template (45 s)

| Time | Beat | On screen |
|------|------|-----------|
| 0.0-3.5 | **Hook**: "What happens to your [body part] if you do [dose] every day for 30 days?" | Body part close-up from frame 1, calendar badge DAY 1 -> 30 |
| 3.5-7 | **Form check**: the most common mistake | Red cross on the wrong form, green check on the fix, arrow |
| 7-17 | **Week 1-2**: the plan in doses, a cue per line | Calendar ticks (Day 1, 5, 10, 14), dose chip ("3 x 10") |
| 17-23 | **The muscle**: name the main muscle in plain words | X-ray muscle overlay, dashed circle, Fibi cameo |
| 23-27 | **Myth line**: what it does NOT do (never spot-reduce fat) | Red cross, then a check on what it really does |
| 27-34 | **Week 3-4**: progress, what may change for most people | Calendar Day 21 -> 30, rep counter |
| 34-38 | **Payoff**: Day 1 vs Day 30 | Split screen, two Rooks |
| 38-40 | **Joke** | A sidekick reacts ("Who's been training?") |
| 40-45 | **Turn fact** with the citation on screen | Big number card, "Author, Year, Journal, PMID" |
| 45-47 | **CTA / loop**: "Want [goal]? Join the Day 30 Club." | Logo badge; last line leads back into the hook |

Rules: a cut or a change every ~2.5 s; two-line top text on every shot (small white setup line, big yellow keyword);
no word-by-word captions; calm clear voice; light music; small SFX on every check, cross and calendar flip; about -14 LUFS.

## 4. Ten Shorts

Each turn fact must be on screen with its citation. "Verified" = I read the abstract or an official page in this session.

| # | Short | Hook | Turn fact and source |
|---|-------|------|----------------------|
| 1 | **Push-ups** | What happens to your chest if you do push-ups every day for 30 days? | In a 10-year study of 1,104 active men (firefighters), those who could do 40+ push-ups had far fewer heart events than those who managed under 10. An association, not proof. Yang et al. 2019, JAMA Netw Open, PMID 30768197. **Verified.** Also: push-ups and bench press gave similar strength gains when effort was matched (Calatayud 2015, J Strength Cond Res, PMID 24983847). **Verified.** |
| 2 | **Walking more** | What happens to your body if you walk 8,000 steps a day for 30 days? | Across 15 studies, more steps went with lower death risk, levelling off around 6,000-8,000 a day for over-60s and 8,000-10,000 for younger adults. "10,000" isn't magic. Paluch et al. 2022, Lancet Public Health, PMID 35247352. **Verified.** |
| 3 | **Squats** | What happens to your legs if you do 20 squats after every meal for 30 days? | Short bodyweight exercise (squats, lunges, push-ups) right after a meal lowered blood-sugar swings vs. sitting. PubMed 31396757 (randomised, 48 adults). **Verified abstract; I'll check the full paper before scripting.** |
| 4 | **Dead hangs** | What happens to your grip if you dead hang every day for 30 days? | Each 5 kg less grip strength went with ~16% higher death risk in 140,000 adults (an association). Leong et al. 2015, Lancet (PURE), PMID 25982160. **Verified.** |
| 5 | **Cold showers** | What happens to your body if you end every shower cold for 30 days? | In a trial of 3,018 workers, a 30-90 s cold finish meant 29% fewer self-reported sick days, but people didn't get ill less often. Buijze et al. 2016, PLOS One. **Verified.** |
| 6 | **Quitting added sugar** | What happens to your body if you stop added sugar for 30 days? | NHS: adults should have no more than 30 g of free sugars a day (about 7 cubes); one can of cola can be over that. NHS "How does sugar in our diet affect our health?". **Verified.** |
| 7 | **Plank (our way)** | What happens to your core if you do a side plank every day for 30 days? | Ab exercises alone didn't shrink belly fat in 6 weeks, but core endurance went up. Vispute et al. 2011, J Strength Cond Res. **Need the PMID.** |
| 8 | **Jump rope** | What happens to your bones if you jump rope every day for 30 days? | High-impact jumping can raise bone mineral in children and teens (2025 meta-analysis); adult evidence is weaker. **Needs a stronger adult source before we make it.** |
| 9 | **Wall sits** | What happens to your blood pressure if you wall sit every day for 30 days? | Isometric exercise (wall squats, handgrip) lowered resting blood pressure most in a big meta-analysis. Edwards et al. 2023, Br J Sports Med. **To verify.** |
| 10 | **Stretching / mobility** | What happens to your hips if you stretch them every day for 30 days? | Source to find (ACSM flexibility guidance). **To verify.** |

Safety: every description carries a light note ("General info, not medical advice. If you have a health condition,
an injury or pain, check with a doctor or physio first. Stop if it hurts."). We never promise results or
spot fat loss, and we use "may", "can" and "for most people" wherever the evidence varies.
Audience setting: **not made for kids**.

## 5. Posting plan

- One series, "Day 30 Club", **3 a week: Mon, Wed, Fri**, the same time each day (try 17:00 your local time; adjust after 2 weeks of analytics).
- Order: 1 Push-ups, 2 Walking, 4 Dead hangs, 3 Squats, 5 Cold showers, 6 Sugar. The first three are the
  best-sourced and the most visual.
- Pinned comment on each: "What should Rook do for 30 days next?" — the comments choose the series.
- Build two weeks ahead (6 Shorts) before Short #1 goes live, so the schedule never slips.
