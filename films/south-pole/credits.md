# Credits: "You Reached the South Pole 34 Days Late"

A SecondPersonStories film (3:14; the on-screen title card reads "You Walked to the South Pole. Someone Got There First."), plus five Shorts cut from it. Every photograph and newspaper in it is a real 1911-1913 document in the public domain.

## Photographs and documents

Wikimedia Commons was rate-limiting downloads, so every plate was cropped from the original books and newspapers as the Internet Archive scanned them. Cropping and rotation for each one are recorded in `assets/photos/crops_from_scans.json`.

| In the film | What it is | Photographer / author | Source (public domain) |
| --- | --- | --- | --- |
| Scott at his desk (line 7) | "Captain Scott in his 'Den'", Cape Evans, 1911 | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I (1913), [archive.org/details/scottslastexpedi01scot](https://archive.org/details/scottslastexpedi01scot) |
| Roald Amundsen (line 6) | Frontispiece portrait | Not credited | Amundsen, *The South Pole*, Vol. I (John Murray, 1912), [archive.org/details/southpoleaccount01amunuoft](https://archive.org/details/southpoleaccount01amunuoft) |
| The hut (line 8) | "Winter Quarters at Cape Evans" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Motor sledge (line 11) | "One of the Motor Sledges" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Ponies (line 11) | "Captain Oates and Ponies on the 'Terra Nova'" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Dog teams (line 12) | "Meares and Demetri with their Dog-teams leaving Hut Point" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Beardmore Glacier (line 13) | "Mount Kyffin" | Lieut. H. R. Bowers | *Scott's Last Expedition*, Vol. I |
| Wilson (line 15) | "Dr. Wilson" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Bowers (line 15) | "Lieut. H. R. Bowers, 'Birdie'" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Oates (lines 15, 27) | "Captain L. E. G. Oates by the Stable Door" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Evans (lines 15, 24) | "Petty Officer Edgar Evans, R.N." | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| "YOU" (line 15) | "Captain Scott wearing the Wallet in which he carried his Sledging Journals" | Herbert G. Ponting | *Scott's Last Expedition*, Vol. I |
| Amundsen's team at the Pole (line 17) | "At the South Pole, December 16 and 17, 1911" | Norwegian expedition | Amundsen, *The South Pole*, Vol. II (1912), [archive.org/details/southpoleaccount02amunuoft](https://archive.org/details/southpoleaccount02amunuoft) |
| Amundsen's tent (lines 20-21) | "Amundsen's Tent at the South Pole" | Lieut. H. R. Bowers | *Scott's Last Expedition*, Vol. I |
| The polar party (opening line 0, and line 22; also thumbnails A and B) | "At the South Pole" (Bowers pulls the string) | Lieut. H. R. Bowers | *Scott's Last Expedition*, Vol. I |
| Newspaper (line 25) | *Victoria Daily Times*, 8 March 1912, front page | Victoria Daily Times | [archive.org/details/victoriadailytimes19120308](https://archive.org/details/victoriadailytimes19120308) |
| Last diary page (lines 32-33; also thumbnail C) | "Facsimile of the Last Words of the Journal" | Robert Falcon Scott | *Scott's Last Expedition*, Vol. I |
| The cairn (line 34) | "The Last Rest (The Grave of Scott, Wilson and Bowers)" | Lieut. T. Gran | *Scott's Last Expedition*, Vol. II (1913), [archive.org/details/scottslastexpedi02scot](https://archive.org/details/scottslastexpedi02scot) |
| Newspaper (line 35) | *Victoria Daily Times*, 10 February 1913, front page | Victoria Daily Times | [archive.org/details/victoriadailytimes19130210](https://archive.org/details/victoriadailytimes19130210) |

Photographer credits come from each book's own list of illustrations. Vol. I says its full-page plates are by Ponting unless another photographer is named.

## Recreations (typeset in code, labelled here)

- **The telegram card (line 5)** shows only "FRAM PROCEEDING ANTARCTIC". The full wording of Amundsen's telegram differs between sources. The card's layout is designed, not a copy of the real form.
- **Scott's diary page, 17 January 1912 (line 19)** quotes "Great God! this is an awful place and terrible enough for us to have laboured to it without the reward of priority." The words are from his journal; the page is typeset.
- **Scott's diary page, 16-17 March 1912 (line 28)** quotes "He said, 'I am just going outside and may be some time.' He went out into the blizzard and we have not seen him since." The words are as Scott recorded them; the page is typeset.

## End card and Shorts

- The end card (3:00-3:14) is drawn in code: two empty frames for YouTube's end-screen elements, no images.
- The Shorts are cut from the same film rendered at 9:16 (`shorts/make_shorts.py`); the captions and the on-screen hook text are typeset in Bebas Neue.

## Map

- Antarctic coastline and ice shelves: [Natural Earth](https://www.naturalearthdata.com/) 1:50m (public domain).
- Projection and routes are drawn in code (`make_polar.py`, `scene.py`). The routes are approximate.

## Sound

- **Narration:** ElevenLabs text-to-speech, voice "David - Deep, Cinematic, Documentary", generated for this film. The opening line, the end-card line and the four Shorts hooks are one later take in the same voice (`audio/eleven/T08_new_lines.mp3`). Check your ElevenLabs plan's terms before monetising the video. Free-tier output may not be licensed for commercial use, or may need attribution.
- **Score:** original, synthesised in code for this film (`make_score.py`). No samples.
- **Sound effects:** synthesised in code from the film's cue list (`build_sfx.py` from the cinematic-film skill). No samples.
- **Mix:** -15 LUFS integrated, true peak below -1.5 dBTP.

## Type

- Bebas Neue (SIL Open Font License 1.1)
- Libre Baskerville (SIL Open Font License 1.1)
- Homemade Apple (Apache License 2.0)

## Text sources for the facts

- Robert Falcon Scott's journals, *Scott's Last Expedition* (1913). [Project Gutenberg](https://www.gutenberg.org/ebooks/11579) has the full text.
- Apsley Cherry-Garrard, *The Worst Journey in the World* (1922).
- Roald Amundsen, *The South Pole* (1912).
- `script.json` (`fact_notes`) has a note behind every line.

Made with the cinematic-film skill (github.com/Moh4696/cinematic-skill).
