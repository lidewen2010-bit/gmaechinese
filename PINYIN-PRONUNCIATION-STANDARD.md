# BIRD CHINESE CLASS AI — Pinyin display and audio standard

This is a permanent shared rule for all lesson pages (lessons 01–20 and future lessons).

## Display rule
- In the phonetics section, display only the Pinyin unit being taught (for example: b, p, m, f, zh, ch, sh, a, ai, ü, -i).
- Do not display a complete example syllable next to the unit (for example: zhōu, chī, shī, dā). Do not display Chinese characters in these phonetics cards.
- Every supported Pinyin unit has an audio button.
- Keep the chapter-specific initials and finals from that lesson's learning.phon inventory. Do not copy another chapter's inventory into it.
- Separate notes and Chinese examples from the Pinyin-only phonetics cards.

## Audio rule
- Use standard Mandarin Hanyu Pinyin tone 1 (ˉ) example audio for all phonetics buttons.
- Use only verified audio assets from the pinned mp3-chinese-pinyin-sound version configured in the shared viewer.
- Do not use another tone to fill a missing tone-1 recording. If no suitable tone-1 recording exists, do not fabricate one.
- The visible card still shows only the Pinyin unit, not the full audio example syllable.

## Implementation
- All lessons use the shared lesson.html + lesson-viewer.js + lesson-theme.css template.
- The Pinyin card component and audio inventory live in lesson-viewer.js. Never add per-lesson full syllable display markup.
- For new lessons, enter the lesson's genuine initials/finals in the central course content field learning.phon. The shared viewer extracts the Pinyin inventory and builds the cards.
- Validate that the visible cards contain only the Pinyin unit and the audio button, with no sample syllable or Chinese character.
