# Phase 5 — AI and professional operations roadmap

## Delivered in this branch
- Email password-recovery request and reset-password form on member sign-in page. The reset flow uses Supabase Auth and does not expose passwords to application logs.
- In-app membership expiry notice for student accounts with 30 days or fewer remaining. The notice directs learners to Admin for a renewal code.
- Playwright browser smoke-test project for desktop, tablet, and mobile Chromium.
- GitHub Actions workflow to run browser smoke tests on pushes and pull requests.
- Operations runbook and curriculum QA standard.

## Not yet delivered — requires provider or operational approval

### Acoustic pronunciation assessment
The current browser feature is speech-to-text similarity. It cannot reliably grade tones, initials, finals, or acoustic pronunciation. A real scoring service should:
1. Capture learner audio only after explicit microphone consent.
2. Upload short-lived audio to a private storage bucket using a signed upload path.
3. Call a server-side Edge Function or Worker; provider credentials must remain in server secrets.
4. Return separate dimensions (initials, finals, tones, fluency) with confidence and actionable feedback.
5. Keep the existing text-similarity result clearly labelled as practice-only until acoustic scoring is enabled.
6. Define audio retention/deletion, consent text, provider region, per-user rate limits, and spending caps before launch.

### Scheduled email membership reminders
The dashboard now shows an in-app warning within 30 days of expiry. Email delivery still needs a selected provider, verified sender domain, approved message template, scheduled job, unsubscribe/notification preferences, retry handling, and delivery logs. Do not send bulk email until these are configured.

### Student self-service membership
Password recovery is available. Active students can see the expiry notice, but self-service renewal, payment, invoice history, and subscription cancellation are not implemented. Current renewal still requires an Admin-issued one-time code.

### Backup and restore
No restore drill has been performed. Confirm the project's backup/PITR entitlement, retention period, and restore-point controls in Supabase. Test restoration into a separate project before treating recovery as ready.

## Release gate
A passing Playwright smoke test is necessary but not sufficient. Before Production release, also complete authenticated tests for sign-up, email confirmation, password recovery, membership redemption, expired access, server-side assessment, lesson completion, and Admin publishing; then record a separate Production approval.
