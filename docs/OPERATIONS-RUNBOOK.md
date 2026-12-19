# BIRD CHINESE CLASS AI — Operations Runbook

## Environments
- Production: Cloudflare Pages production branch main.
- Preview: branch fix/home-hd-logo-20261218 and its Cloudflare Pages preview URL.
- Supabase project is currently shared by Preview and Production. Database migrations therefore affect the live database even when the frontend is Preview. Do not apply destructive schema/data changes without an approved backup and a compatibility plan.

## Release procedure
1. Run npm ci and npm run test:e2e.
2. Check Supabase migrations and security/performance/health issues.
3. Verify the preview deployment and test phone, tablet, desktop.
4. Verify sign-in, membership gate, lesson access, assessment scoring, lesson unlock, homework, and Admin functions with test accounts.
5. Record commit SHA, deployment ID, database migration versions, and test evidence.
6. Promote to Production only after explicit release approval.

## Backup and recovery
- Before any data migration, take a Supabase backup/PITR restore point using the project plan's supported controls.
- Restore into a separate project first and verify profiles, course lessons, student activity, membership subscriptions/codes, and Zoom attendance counts.
- Never test restore by overwriting Production.
- Cloudflare Pages rollback restores frontend assets only; it does not roll back Supabase schema or data.

## Logs and monitoring
- Review Cloudflare Pages deployment/build logs after every release.
- Review Supabase Auth logs, Postgres logs, API errors, and database issues after schema or auth changes.
- Monitor membership redemption failures, expired accounts, assessment RPC errors, and lesson-unlock failures.
- Do not log passwords, access tokens, membership codes, or full student personal data.

## Known external dependencies / not yet complete
- Real acoustic pronunciation scoring needs an approved speech assessment provider, server-side secret management, privacy/consent wording, and cost limits. Browser SpeechRecognition text similarity is not acoustic pronunciation scoring.
- Email reminders need an approved email provider, verified sender/domain, templates, and scheduled delivery. In-app expiry notices can be implemented independently.
- Supabase project backup/PITR availability and restore readiness must be verified in the Supabase dashboard; a successful migration is not proof of a tested restore.
