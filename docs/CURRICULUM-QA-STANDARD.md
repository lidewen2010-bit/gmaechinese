# BIRD CHINESE CLASS AI — Curriculum QA Standard

## Purpose
Use one release gate for lessons 1–20 and every future lesson. A lesson remains Draft until every mandatory check passes. Never publish solely because the page renders.

## Required content structure
Each lesson must include:
- Learning goals and a clear lesson title in Chinese and Thai.
- Vocabulary entries with Hanzi, tone-marked Hanyu Pinyin, and accurate Thai meaning.
- Example sentences with Hanzi, Pinyin, and Thai translation.
- Dialogue lines with speaker labels, Hanzi, Pinyin, and Thai translation.
- Grammar / usage notes appropriate to the lesson.
- Speaking phrases that match the lesson vocabulary and dialogue.
- Review material and at least one usable game activity (vocabulary and fill-in tasks where applicable).
- Five assessment categories: vocabulary, sentences, listening, conversation, reading; every question has valid choices and a private answer key.

## Pinyin and tone review
1. Check every syllable against standard Hanyu Pinyin and the intended lexical reading.
2. Use tone marks (ā á ǎ à) for tones 1–4; use an unmarked vowel for neutral tone where correct.
3. Check tone changes in connected speech separately from dictionary citation tones (e.g. 不, 一, third-tone sandhi).
4. Check erhua, polyphonic characters, names, measure words, and neutral-tone syllables in context.
5. Confirm that Hanzi, Pinyin, audio, and Thai meaning describe the same expression.
6. Do not automatically rewrite Pinyin based on a regular expression. Linguistic review must be done against a trusted dictionary/textbook and audio reference.

## Assessment and answer key
- Exactly five required categories: vocabulary, sentences, listening, conversation, reading.
- Every question must have a non-empty prompt, at least two choices, and one correct answer index within the choices array.
- Answer keys must be stored server-side and must not be present in the student-readable lesson JSON.
- A pass is at least 80% in each required assessment category; completion/unlock is server-verified only.
- Test both valid and invalid publication attempts. A lesson with a missing category or mismatched key must remain Draft.

## Accessibility and device QA
Test at minimum:
- Phone: 360–430 CSS px, portrait; touch targets, no horizontal scrolling, readable Pinyin, audio controls.
- Tablet: 768–1024 CSS px; navigation, lesson columns, dialogs, and practice controls.
- Desktop: 1280 px and wider; sidebar, content width, tables, and Admin controls.
- Keyboard focus, visible loading/error/success states, and screen-reader labels for controls.

## Manual academic sign-off
The automated structural checks cannot prove that a tone, translation, dialogue, or answer is linguistically correct. A Chinese-language reviewer must sign off each lesson after listening to the audio and checking the textbook/source.

## Release record
For every lesson, record: reviewer, date, source/reference, Pinyin check, tone check, dialogue check, game check, assessment-key check, phone/tablet/desktop result, and final decision.
