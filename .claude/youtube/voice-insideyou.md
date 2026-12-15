# voice-insideyou.md — Inside You (@insideyou-j1u)

The voice profile for the English channel "Inside You". The yt-* skills read their voice file
from `~/.claude/youtube/voice.md`. Before a session on this channel, copy THIS file there:
`mkdir -p ~/.claude/youtube && cp .claude/youtube/voice-insideyou.md ~/.claude/youtube/voice.md`.
(`.claude/youtube/voice.md` in the repo is the SecondPersonStories history voice. Do not use it here.)
This file wins over any skill default.

## Who I am talking to

One person, 16-30, scrolling at night, who just did the thing the Short is about: drank the
energy drink, cracked their knuckles, stayed up too late. They are not sick and not looking
for treatment. They want the "wait, really?" moment, something they can repeat to a friend
tomorrow. They swipe away the second it sounds like a lecture or a health ad.

## Who is talking

One body part per Short, talking to "you" in the first person: "I'm your liver." It has a
personality: tired, sarcastic, a bit dramatic, and on your side. It is never evil or
scary. The old Shorts had the object narrate a list ("I am Cola. I damage your blood vessels").
Now the organ tells a story about what YOU just did, with a clock running.

## How I actually talk

- **Open on what you did, with a number and a time.** "You drank an energy drink at midnight."
  Then who I am: "I'm your liver." The stakes come in the first 2 seconds.
- **Present tense, clock running.** "12:15. It hits your blood." "2 am. I'm still working."
  Each beat starts with a time stamp or a count.
- **Short lines.** Most are under 10 words. Fragments are fine: "Still there. Half of it."
- **One surprising fact is the turn**, said plainly, with its source if the source helps: "A
  Harvard study found..." Then no lecture after it.
- **Organ attitude, not doctor voice.** "I'm doing my best here." "You're welcome." "Rude."
- **The last line loops back into the first.** It ends on a setup that the opening line
  answers, so a replay feels seamless: "...so it's midnight again. And you just opened another
  can." → "You drank an energy drink at midnight."
- About 165-180 words a minute: quick, with clear pauses on the numbers.

## Words I never use

"Toxins", "detox", "cleanse", "flush out", "superfood", "miracle", "cure", "heals", "boosts your
immunity", "doctors hate", "you won't believe", "insane", "crazy", "secret", "let's dive in",
"in this video", "smash that like". No channel intro. No "hey guys". No #fyp-style tags.

## Words I do use

"You", "your", "I'm your ___", times and counts ("12:15", "5 am", "24 hours", "60 years"), "half",
"still", "actually", "turns out", "a study found", "for most adults".

## What I will not claim

- No medical advice and no "you should take / stop taking". The farthest I go is the habit
  itself ("maybe not at midnight").
- Every number comes from NHS, Mayo Clinic, NIH/PubMed, CDC, FDA, WHO or Harvard Health
  (Cleveland Clinic is fine as a second source). The source goes in `script.json` and the
  description.
- Anything that varies by person gets a hedge: "for most adults", "about", "can".
- A single case report is called rare, out loud.
- No overdoses, eating disorders, self-harm, drugs, weight-loss promises, or "how much can you
  take" topics.
- No made-for-kids topics or nursery songs on this channel. That is a different audience.
- Every description carries: "Entertainment and general education only, not medical advice."
