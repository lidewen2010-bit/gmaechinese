# BIRD CHINESE CLASS AI — Pinyin display and audio standard

This is a permanent shared rule for all lesson pages (lessons 01–20 and future lessons).

## Display rule
- In the phonetics section, display only the Pinyin unit being taught (for example: b, p, m, f, zh, ch, sh, a, ai, ü, -i).
- Do not display a complete example syllable next to the unit (for example: zhōu, chī, shī, dā). Do not display Chinese characters in these phonetics cards.
- Every supported Pinyin unit has an audio button.
- Keep the chapter-specific initials and finals from that lesson's learning.phon inventory. Do not copy another chapter's inventory into it.
- Separate notes and Chinese examples from the Pinyin-only phonetics cards.

## Audio rule
- Use human-recorded standard Mandarin examples from Audio-CMN 64k syllable recordings, pinned to commit `3b48e380c5eb5d23c1d3d815d52c182a812c81c8`.
- Map every Pinyin unit only to a verified syllable whose spelling and sound demonstrate that unit. Never substitute an unrelated consonant or vowel.
- Prefer tone 1 (ˉ) examples where a standard tone-1 syllable exists. Do not invent an invalid syllable just to force tone 1.
- For initial `r`, use the natural standard example `ri4` (tone 4), because there is no ordinary standard `ri1` syllable. Explain this exception in the lesson.
- Standalone finals written with `y` or `w` use their standard zero-initial forms (for example, standalone i, u, ü and their compounds).
- `ong` uses a valid syllable containing that final because it has no ordinary standalone syllable.
- The apical final `-i` must have two separate audio references: after z/c/s and after zh/ch/sh/r.
- The visible card shows only the Pinyin unit and audio button, never the full example syllable or Chinese character.
- For neutral-tone (轻声) syllables, do not request Audio-CMN `cmn-{pinyin}5.mp3`: upstream removed tone-5 syllable files because they were copies of tone 1. For supported items (including 头发, 那么, 哥哥, 妹妹, 哪个, 这个, 那个 and the particles 的/吧), use the exact HSK whole-word or character recording under `64k/hsk/`, through the allowlisted same-origin audio proxy. Do not substitute tone 1 when a genuine neutral-tone recording is unavailable.\n- Audio attribution in the lesson must credit both source sets: `Audio-CMN (CC BY-SA 4.0, 2015), Chen Wang, Hugo Pierre Lopez` for syllables and `Audio-CMN HSK (CC BY-SA 4.0, 2015), Yue Tan, Nicolas Vion, Hugo Pierre Lopez` for word/character neutral-tone clips, linking to the source repository.
## Implementation
- All lessons use the shared lesson.html + lesson-viewer.js + lesson-theme.css template.
- The Pinyin card component and audio inventory live in lesson-viewer.js. Never add per-lesson full syllable display markup.
- For new lessons, enter the lesson's genuine initials/finals in the central course content field learning.phon. The shared viewer extracts the Pinyin inventory and builds the cards.
- Validate that the visible cards contain only the Pinyin unit and the audio button, with no sample syllable or Chinese character.
