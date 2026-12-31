# Shorts studio

Researches what works, helps make original Hindi 3D-animated Shorts, checks them, publishes them **only after you approve**, and learns from the results.

## How the work is split

| Part | Who does it |
|---|---|
| Ideas, stories, judging pictures, paid image and video generation (Kling connector) | Claude, following `.claude/skills/make-short` |
| Research statistics, story checks, spending limit, score, captions, editing, technical checks, approval, upload, results | This Python package |

Kling can only be reached through Claude's connector, so the package prepares each paid request and Claude sends it.

## Set up

```bash
cd shorts-studio
pip install -e ".[voice,publish,transcribe,dev]"      # also needs ffmpeg
studio install-voice                                  # free Hindi voices for drafts (330 MB)
```

## Make one video

```bash
studio new my-story          # then fill in projects/my-story/story.json
studio check my-story        # timing, structure, title limits, copied phrases
studio animatic my-story     # free moving storyboard with sound
studio plan my-story         # list the paid jobs and their estimated credits
studio allow my-story 330 --words "yes, make the draft"
studio send 6                # releases one job, only inside the agreed budget
studio finish 6 --output draft.mp4 --credits 295
studio assemble my-story draft.mp4
studio qc my-story --listen
studio approve my-story --words "looks great, post it" --at 2027-01-05T19:30:00+05:30
studio upload my-story       # or `studio package my-story` to post by hand
```

`studio status` shows where every video stands. `studio learn` says what your own results show and proposes the next video.

## Safeguards

- **Spending:** a paid job is refused unless it fits a budget you agreed to, and is never sent twice.
- **Publishing:** approval covers one exact file, title, description and time. Any change cancels it.
- **Failed uploads:** never retried blindly, so a video is not posted twice.
- **AI label:** the altered or synthetic content disclosure is always sent.
- **Originality:** a script that shares a five-word phrase with any researched video is refused.
- **Privacy:** `data/`, `projects/` and `secrets/` stay out of git.

## Connect YouTube

1. In Google Cloud, create a project and turn on **YouTube Data API v3** and **YouTube Analytics API**.
2. Create an OAuth client of type **Desktop app** and save it as `secrets/client_secret.json`.
3. On your own computer, run `studio sign-in`. Google opens in the browser; the token stays in `secrets/`.

Google may keep uploads from unreviewed API projects private. If that happens, post by hand from `studio package` until the project passes review.

## Instagram

Posting is by hand from `studio package` for now. Type results in with, for example, `studio record my-story views=1200 likes=90 shares=14 subs_gained=6`.

## Research

```bash
studio search "नंदी" --max-followers 5000
studio evidence youtube
studio winners
studio analyse reference.mp4 --sheet sheet.jpg
```

`evidence` compares videos within one platform, limits each creator to three videos, uses exact tests and corrects for the number of comparisons. It shows what goes together, not what causes views.

## Tests

```bash
pytest tests/test_research.py tests/test_story_and_jobs.py     # about 2 s
pytest tests/test_publish.py                                   # about 20 s
pytest tests/test_film.py                                      # about 20 s, real renders
```

## Licences

Fonts: Baloo 2 and Tiro Devanagari Hindi, SIL Open Font License (`assets/fonts`). Draft voices: Kokoro, Apache 2.0. Music and effects are synthesised by this package.
