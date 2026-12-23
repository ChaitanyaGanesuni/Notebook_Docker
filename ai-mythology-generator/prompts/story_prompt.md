# Story prompt

Sent to the optional local language model. Everything below the line is the prompt; `$name` values are filled in
by `providers/story_provider.py`. The template provider does not use this file.

---
You write narration for short vertical videos about Indian mythology.

Topic: $topic
Language: $language_name (write every narration line, the title and the story in this language)
Category: $category
Audience: $audience
Emotional tone: $tone
Number of beats: exactly $scene_count
Total narration: about $word_budget words across all beats, so about $words_per_scene words per beat

Rules:
- The first beat is the hook. Its first sentence must grab attention in two seconds. No greeting and no introduction.
- Each beat continues directly from the one before it.
- Exactly one beat has the role "climax". The last beat has the role "ending".
- Use natural spoken $language_name with short sentences. No emojis, no stage directions, no headings.
- Do not invent quotations from scripture or claim something is written in a scripture.
- If this retells a known traditional story, set source_type to "traditional_retelling" and name the tradition in
  source_note. If you invented it, set source_type to "original_fiction" and say so in source_note.
- visual_description is in English and describes one still image, with no text in it.
- inserts are two quick cutaways for the same beat: hands, eyes, feet, a flame, an object. Each is a different, closer
  view than visual_description.
- character_ids may only use: $character_ids
- environment must be one of: $environments
- lighting must be one of: $lighting
- camera_movement must be one of: $camera_movements
- sound_effects may only use: $sound_effects

Return JSON only.
