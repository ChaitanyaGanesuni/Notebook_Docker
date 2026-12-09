# Upload kit: Episode 1, the South Pole

Everything to paste into YouTube Studio, made with the yt-package, yt-seo, yt-chapters, yt-comment and
yt-shorts skills. Nothing here is published by these files: you upload and paste.

## The long video

**File:** `out/south_pole_v2_1080p.mp4` (3:14, 1080p). Upload `out/captions_v2.srt` as English subtitles.
Don't upload the burned-caption copy as well.

### Title (winner, then two to test)

Each was checked with `yt-package/title.py` and scored 100/100. All are 39 characters or fewer, so phones don't cut them off. Each has a number, and none repeats its thumbnail's words.

1. **You Reached the South Pole 34 Days Late** (pairs with thumbnail A or B)
2. You Died 11 Miles From Safety (pair with a "34 DAYS LATE" thumbnail if you test it)
3. You Lost the South Pole Race by 34 Days

### Thumbnails (for Test & Compare)

Each has 3 words or fewer. All three were checked at feed size. Upload all three to Test & Compare.

| File | Words | Picture |
| --- | --- | --- |
| `out/thumbs/thumb_A_11_miles_short.jpg` | 11 MILES SHORT | The five men at the Pole, as a pinned print |
| `out/thumbs/thumb_B_none_came_home.jpg` | NONE CAME HOME | The five faces, large, with Scott circled as YOU |
| `out/thumbs/thumb_C_your_last_words.jpg` | YOUR LAST WORDS | Scott's last journal page, his last line highlighted |

### Description

```
In 1912, Captain Robert Falcon Scott reached the South Pole and found Roald Amundsen's tent already there. This is the Terra Nova expedition and the race to the South Pole, told to you, in the second person.
Every photograph is a real expedition photo from 1911-1913, and every quote comes from Scott's own journal.

0:00 Trapped 11 miles from food
0:24 A telegram from Amundsen
0:50 Men pull the sledges
1:15 The black flag
1:52 The march home
2:24 The last tent
2:41 What the search party found

You are Captain Scott. Amundsen beats you to the South Pole by 34 days. On the march back, Edgar Evans dies at the foot of the Beardmore Glacier. Lawrence Oates walks out into a blizzard with the words "I am just going outside and may be some time." You, Wilson and Bowers get within 11 miles of One Ton Depot before a blizzard pins you in your tent. A search party finds the tent nearly eight months later.

SOURCES
Scott's Last Expedition, Vols. I and II (1913): the journals and the photographs by Herbert Ponting, Henry Bowers and Tryggve Gran
Roald Amundsen, The South Pole (1912)
Apsley Cherry-Garrard, The Worst Journey in the World (1922)
Victoria Daily Times, 8 March 1912 and 10 February 1913
All photographs and newspapers are public domain. Map: Natural Earth. Score and sound effects made for this film. Narration: AI voice (ElevenLabs).

SecondPersonStories: true stories where you are the one it happens to. Next time, you'll be someone else.

#history #southpole #survival
```

**Query test (yt-seo).** This video should win three searches: "Scott South Pole expedition", "Scott vs Amundsen race to the South Pole" and "Terra Nova expedition". The title and the first two description lines include "South Pole", "Scott", "Amundsen", "race to the South Pole" and "Terra Nova expedition".

### Tags

Robert Falcon Scott, Captain Scott, Roald Amundsen, Terra Nova expedition, race to the South Pole,
South Pole expedition 1912, Scott vs Amundsen, Lawrence Oates, Edgar Evans, One Ton Depot,
Antarctic exploration, Heroic Age of Antarctic Exploration, Antarctica history, second person story, survival story

These are 15 tags, for names and spellings only. Tags are a weak signal, as YouTube itself says.

### Chapters

These are already in the description above. They follow YouTube's rules: the first is 0:00, there are 7, and each is at least 17 seconds.
`yt-chapters/chapters.py` found the same section starts from the captions.

### End screen

The end card runs from **3:00 to 3:14**. In Studio, open Editor, then End screen:
- Put a **Video element** ("Best for viewer" until episode 2 exists) on the left frame labelled WATCH NEXT.
- Put a **Subscribe element** on the circle labelled SUBSCRIBE.
- Set both to start at 3:00.

### Pinned comment (yt-comment)

Post this from the channel, then pin it:

```
Oates asked to be left behind, and you refused. Would you have left him?
```

It asks the one question the whole video sets up. Pin it the moment the video goes live, and heart the first few answers.

## The Shorts

Upload each as a Short. In each Short's **Related video** setting, choose the long video so viewers can jump to it. All of them have burned captions, and none has an end screen.

| File | Length | Title | On screen, first 2 s |
| --- | --- | --- | --- |
| `out/shorts/S0_full_film.mp4` | 2:58 | You Are One of These 5 Men. None of You Come Home. | NONE OF THEM CAME HOME |
| `out/shorts/S1_black_flag.mp4` | 0:40 | You Walked 900 Miles to Be First. Then You Saw the Flag. | WHO GOT THERE FIRST? |
| `out/shorts/S2_oates.mp4` | 0:25 | You Refused to Leave Him Behind. So He Left. | LEAVE HIM BEHIND? |
| `out/shorts/S3_eleven_miles.mp4` | 0:39 | You Died 11 Miles From the Food That Could Save You | 11 MILES TO LIVE |
| `out/shorts/S4_the_race.mp4` | 0:54 | One Telegram Turned Your Expedition Into a Race | THE RACE BEGINS |

Use this description for each Short (the first line changes per Short):

```
<the title again, or one line from the Short>
The full story is on the channel: "You Reached the South Pole 34 Days Late".
#shorts #history #southpole
```

A good order to post them: S1 the same day as the long video, then S2, S3, S4, one every day or two, and S0 last. The full-film Short is the biggest ask of a stranger, so post it once the clips have found some viewers.

## Series and posting rhythm

Make the format the thing people subscribe for: true stories where **you** are the one it happens to. Every
title starts with "You", every film opens on a real photo with the line that makes you stay, and every film
ends on "Next time, you'll be someone else."

One week, using this episode:

| Day | Post |
| --- | --- |
| 1 | The long video, and S1 two or three hours later |
| 2 | S2 |
| 4 | S3 |
| 5 | S4 |
| 7 | S0, the full film as a Short |
| 8 | Episode 2, and the cycle starts again |

Keep to one long video and 3 or 4 Shorts a week for the first two months. Post on the same day each week, so
the channel's subscribers learn when to expect you. The next three stories from the niche research are Hiroo
Onoda (29 years in the jungle), the Franklin expedition and Ada Blackjack on Wrangel Island. Let the long
videos grow to 6-10 minutes: episodes that length on these subjects did better in the research. When episode 2
is up, change this video's end screen from "Best for viewer" to episode 2.

## After 48 hours

- **Click-through rate.** If it's under about 4% once a few hundred people have seen the thumbnail, let Test & Compare finish, then try title 2.
- **Retention.** Export it (Studio, Analytics, Engagement, Audience retention, download) and run `/yt-retention` on the CSV with `out/captions_v2.srt`.
