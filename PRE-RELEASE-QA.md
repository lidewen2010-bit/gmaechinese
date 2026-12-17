# Pre-release QA — BIRD CHINESE CLASS AI THAILAND

## Release rule

Do not merge changes into `main` until the GitHub Actions check named **Regression gate before release** is green. Cloudflare Pages uses `main` as its production branch, so production updates must flow through a pull request after this check passes.

## One-time GitHub Actions Secrets

Create dedicated QA accounts in the same Supabase project used by the application, or preferably a separate staging Supabase project with the same schema and RLS policies:

- A trusted QA staff account with role `teacher` or `admin`.
- QA Student A with role `student`.
- QA Student B with role `student`.

Use **test-only accounts**, not real learners. The integration test creates a temporary assignment and two roster/submission rows, clicks the actual homework-save button in a browser, checks persistence and student isolation, then deletes its temporary assignment and roster rows.

Add these repository secrets under **Settings → Secrets and variables → Actions**:

| Secret | Value |
|---|---|
| `QA_SUPABASE_URL` | Supabase project URL |
| `QA_SUPABASE_ANON_KEY` | The same publishable/anon key used by `supabase-config.js` |
| `QA_SUPABASE_SERVICE_ROLE_KEY` | Service-role/secret key used only by the test runner |
| `QA_STAFF_EMAIL` | Email of the QA teacher/admin account |
| `QA_STAFF_PASSWORD` | Password for the QA teacher/admin account |
| `QA_STUDENT_A_EMAIL` | Email of QA Student A |
| `QA_STUDENT_A_PASSWORD` | Password for QA Student A |
| `QA_STUDENT_B_EMAIL` | Email of QA Student B |
| `QA_STUDENT_B_PASSWORD` | Password for QA Student B |

Never put the service-role key in a browser file, repository file, commit, issue, or log. The test exits with failure when these secrets are missing; this intentionally prevents an unverified release.

## One-time branch protection

In **Settings → Rules → Rulesets** (or Branches → Branch protection rules), create a ruleset for `main`:

1. Require a pull request before merging.
2. Require the status check **Regression gate before release**.
3. Require the branch to be up to date before merging.
4. Restrict direct pushes to `main` where available.

This setting is what turns the workflow into a true pre-release gate. A workflow alone cannot stop a direct push to an unprotected production branch.

## Tests run on every pull request

1. Unit tests use the same shared production functions for the 19:00 Asia/Bangkok cutoff, date-only parsing, interval clipping, and overlap/deduplication.
2. Browser integration test signs in as QA staff, opens the actual Zoom homework screen, marks QA Student A as submitted, clicks **บันทึกผลการตรวจการบ้าน**, and verifies the row was written and read back from Supabase.
3. Student A and B sign in separately. Each must read their own homework row and must not read the other student's submission row. The test assignment itself is a class assignment and is intentionally visible to both test students.
4. Student A signs out and signs in again; the submitted result must still exist.
5. Playwright checks the Zoom and learning-report pages at 375 px (mobile), 768 px (tablet), and 1440 px (desktop), failing on horizontal page overflow or JavaScript page errors.

## Local commands

```bash
npm install
npm run test:unit
npx playwright install chromium
npm run test:integration
```

The integration command requires all nine `QA_*` environment variables listed above.
