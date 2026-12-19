# Speaking Menu Freeze — BIRD CHINESE CLASS AI THAILAND

**Status: FROZEN — do not modify until the owner explicitly authorizes an unlock.**

**Effective date:** 2026-12-19  
**Menu:** ฝึกฟังและพูด (Listening & Speaking)  
**Runtime state:** The menu remains enabled and usable. This freeze does not hide, disable, or restrict access to the menu.

## What is frozen

Until the repository owner explicitly authorizes changes, preserve the currently deployed menu exactly as it is:

- Layout, visual design, responsive behavior, wording, labels, buttons, navigation and interaction flow.
- Lesson selection, phrase lists as consumed by the menu, listening examples, speaking practice, microphone/recording flow, recognition and quizzes.
- Desktop and mobile Mandarin playback, voice selection, pronunciation processing, tone-sandhi processing, recorded audio sequences and audio proxy behavior.
- Mobile speed controls, selected playback rate, pause/resume/stop behavior and related persisted settings.
- Activity history, listening/speaking records, assessment submission and the menu's existing data connections.
- Script loading order, version/cache references and any integration point needed by the menu.

Do not make “small”, “cleanup”, “refactor”, dependency, CSS, cache-busting or adjacent changes to this menu while it is frozen. Do not change a shared file in a way that can alter this menu as a side effect.

## Protected source and regression files

The PR freeze guard protects these paths:

- `dashboard.html` — menu entry, layout host, styles, script order and cache references.
- `speaking.js` — complete listening/speaking menu module and its interactions.
- `chinese-audio.js` — Desktop/shared Mandarin audio engine.
- `mobile-pinyin-audio.js` — mobile audio engine, speed control and playback controls.
- `mandarin-pronunciation.js` — Pinyin normalization and pronunciation/tone rules.
- `pinyin-audio-sequences.js` — recorded Pinyin audio sequence mapping.
- `functions/api/audio-cmn/[syllable].js` — recorded audio proxy used by pronunciation playback.
- `course-lessons.js` — shared lesson data/module loader used by the menu.
- `student-activity.js` — persistence and retrieval of speaking/listening activity and history.
- `PINYIN-PRONUNCIATION-STANDARD.md` — pronunciation standard reference.
- `tests/mobile-speech-voice-lock.test.cjs`, `tests/mandarin-pronunciation.test.cjs` and `tests/speaking-assessment-persistence.test.cjs` — regression coverage.
- `supabase/migrations/` — all database migrations and stored-procedure changes.
- `SPEAKING-MENU-FREEZE.md`, `.github/CODEOWNERS` and `.github/workflows/speaking-menu-freeze-guard.yml` — freeze policy and its guard. These must not be weakened or removed without explicit authorization.

The full `dashboard.html` file is protected because the menu is mounted inside this shared page and its HTML/CSS/script references are coupled. Changes to unrelated Dashboard sections in that same file also require explicit authorization while this freeze is active.

## Database and external-content freeze

Do not change Supabase tables, RLS policies, RPCs, migrations, published lesson module data, speaking phrases, listening phrases, answer keys or stored audio assets when the change could affect this menu. Do not edit existing speaking/listening activity records or user playback settings.

## Authorization to unfreeze

A change is allowed only after the owner explicitly authorizes it in the conversation. The authorized change must be narrow and must preserve every unrelated frozen behavior.

For a pull request that changes a protected path, the repository owner must author the PR and include this exact line in its description:

`SPEAKING-MENU-FREEZE-OVERRIDE: approved by owner`

The GitHub Actions freeze guard checks for that authorization marker. The marker is a change-approval signal, not permission to make broader changes than those explicitly approved.

## Safe work while frozen

Work may continue on unrelated pages and modules, provided those changes do not alter the protected files, shared audio behavior, speaking/listening data, or the visible/runtime behavior of this menu. If an unrelated task would require touching a protected shared file, stop that change and keep the speaking menu untouched until authorization is given.

## Enforcement limitation

The workflow blocks unapproved changes to protected paths in pull requests. Repository branch-protection/ruleset administration is not available to the connected GitHub integration, so this workflow alone cannot technically prevent a direct push to the production branch or a repository administrator bypass. Keep production changes on reviewed pull requests and enable a required status check/branch rule in GitHub repository settings for full enforcement.
