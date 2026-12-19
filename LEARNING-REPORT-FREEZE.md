# Learning Report Freeze — BIRD CHINESE CLASS AI THAILAND

**Status: FROZEN — preserve the current report until the owner explicitly authorizes a change.**

**Effective date:** 2026-12-19  
**Area:** รายงานผลการเรียน (Learning Report)  
**Runtime state:** The report remains visible and usable. This freeze does not hide, disable, or restrict access.

## What is frozen

Keep the Learning Report exactly as currently deployed until a narrowly scoped change is explicitly authorized:

- Page structure, layout, cards, charts, tables, typography, colors, spacing, labels, Thai/Chinese wording, and responsive behavior on desktop, tablet, and mobile.
- Filters, lesson selection, student selection, report navigation, buttons, drill-down details, exports, and interaction flow.
- Individual learner reports, class overview, skill summaries, learning recommendations, progress percentages, counts, and displayed calculations.
- Student identity matching and role visibility rules.
- Reading activity, listening activity, speaking activity, games, vocabulary, assessments, lesson completion, homework, and Zoom attendance data as consumed by the report.
- Database queries, row decoding, score aggregation, report data mapping, and connections to Supabase.
- Script loading order, cache/version references, CSS selectors, and shared page components that can alter the report.

Do not make cosmetic improvements, refactors, cleanup, copy changes, responsive adjustments, dependency changes, data model changes, or adjacent edits that can change the report while this freeze is active.

## Protected source and data paths

The PR freeze guard protects these paths:

- `dashboard.html` — the Learning Report UI, CSS, report calculations, page routing and shared page shell. This whole file is protected because the report and other dashboard areas share it.
- `student-activity.js` — activity record loading, decoding, score metadata, and persistence.
- `games.js`, `review.js`, and `tests.js` — activity results that feed the report.
- `course-lessons.js` and `course-lessons-schema.sql` — lesson/module definitions and report totals.
- `student-activity-schema.sql`, `supabase-schema.sql`, and `supabase/migrations/` — database structure, activity records, RPCs and report-related data.
- `zoom-attendance.js`, `zoom-attendance.css`, and `zoom-attendance-schema.sql` — attendance data and report presentation.
- `LEARNING-REPORT-FREEZE.md`, `.github/CODEOWNERS`, `.github/workflows/learning-report-freeze-guard.yml`, and `tests/learning-report-freeze.test.cjs` — policy and enforcement.

The report shares `dashboard.html` and some data services with other areas. A future approved change must remain limited to the explicitly requested report behavior and must not alter the separately frozen Listening & Speaking menu.

## Authorization and automatic re-lock

A change is allowed only after the owner explicitly requests it in the conversation. The allowed scope must be recorded in the pull request description.

For a pull request that changes a protected report path, the repository owner must author the PR and include this exact line:

`LEARNING-REPORT-FREEZE-OVERRIDE: approved by owner`

The Listening & Speaking freeze is separate. Because `dashboard.html` is shared by both areas, an approved change to that file also requires the Speaking override marker:

`SPEAKING-MENU-FREEZE-OVERRIDE: approved by owner`

These markers authorize only the scope that the owner explicitly requested; they are not blanket permission to modify the report or other frozen systems.

The guard remains enabled continuously. It does not turn off for an approved change, so once that specific change is merged, the report is automatically frozen again for all later pull requests without requiring a manual re-lock step.

## Safe work while frozen

Work may continue in unrelated modules only when it cannot change the Learning Report's appearance, behavior, calculations, data sources, permissions, or records. If a task would require touching a protected shared file or data source, do not make that change until the owner authorizes it.

## Enforcement limitation

The GitHub Actions guard blocks unapproved changes to protected paths in pull requests. Repository branch-protection/ruleset administration is not available to the connected integration, so the workflow alone cannot prevent a direct push to `main` or an administrator bypass. Require the Learning Report Freeze Guard status check in GitHub branch protection for full enforcement.
