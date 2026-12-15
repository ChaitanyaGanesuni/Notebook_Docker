# Production route (for GATE 2)

Balances checked on 2026-12-15 with read-only calls:

- **ElevenLabs:** Starter plan, 28,696 of 30,176 credits used, so **1,480 left** until the reset on
  **10 Jan 2027**.
- **Higgsfield:** **0 credits**, free plan, no free generations.
- **Higgsfield quotes** (estimate only, nothing generated): one 9:16 still (gpt_image_2_6) costs 1 credit;
  one 5 s image-to-video clip (seedance_2_5) costs 35 credits.

| Route | Cost per 30 s Short (8 scenes) | Motion | Character consistency | Can we do it now? |
| --- | --- | --- | --- | --- |
| (a) AI 3D-style stills + code motion (push, parallax, punch, shake) | Higgsfield about 8-10 credits. ElevenLabs Seedream about 100-130 credits per image, so about 1,000. Canva: only a small preview can be fetched, so it can't give final art. | Camera moves and 2.5D parallax. The character itself doesn't move. | Good if every scene uses a character sheet as reference. | **Not with ElevenLabs** (images would use up the voice budget). **Higgsfield needs credits bought first.** |
| (b) Image-to-video clip per scene | Higgsfield about 8 x 35 = **280 credits**, plus stills | Best: real character animation | Medium: faces and colours drift between clips | **No**: 0 Higgsfield credits |
| (c) Code-drawn, toon-short engine | **0** | Full character animation (blink, talk, sweat, bounce, squash) plus every camera move and transition | Perfect: the same drawing code every frame | **Yes, today** |

## Recommendation

**Route (c) now, drawn in a "soft 3D" style**: glossy gradient-shaded organ characters with
specular highlights, rim light and big eyes. It keeps what worked in the old Shorts (a readable
3D-ish character at feed size) and adds what they lacked (the character actually moves). It costs
nothing, so all 1,480 ElevenLabs credits go to voice.

**Upgrade path:** if you buy a small Higgsfield credit pack, route (a) costs about 10 credits per Short
for stills. The same scripts and timing then work with AI art in place of the drawn scenes.

## Voice budget

About 90-105 spoken words is about 500-600 characters per Short. At about 1 credit per character
(the standard multilingual/v3 models), three Shorts cost about 1,500-1,800 credits, which is *more than the 1,480 left*. A
flash/turbo model at about 0.5 credits per character costs about 750-900 for three, which leaves room for one
fix. **Plan: one take per Short, generations_count 1, no retries.** I'll price each take with
estimate_only before generating, and tell you before going over.

## Voice

**Clover – Youthful, Expressive, Engaging** (voice_id `xJRXl2nYduTd7GdX8s7Q`, from creative_list_voices,
English, American, built for "cartoons, animated films and character dialogue"). The organ narrator needs
cheek and quick changes of mood (smug, panicked, tired), and Clover is designed for that range.
One recurring narrator voice across every Short also becomes part of the channel's identity.
Backup: **Callum – Husky Trickster** (`N2lVS1w4EtoT3dr4eOWO`, premade), if you want a grumpier, lower organ.
