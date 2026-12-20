# Login PIN gate — implementation notes

This feature is isolated from `membership_codes` and subscription entitlements.

## Current status
- The feature is on the separate branch `feature/login-pin-gate-20261220` and draft PR #48.
- The SQL migration was repaired and now uses an HMAC pepper retrieved from Supabase Vault before bcrypt hashing.
- No migration has been applied; no Edge Function has been deployed; no Pages files have been changed.
- The production Supabase project currently has no Edge Functions and no login-PIN migration.
- Do not merge, deploy, or apply the migration until it has passed on a separate Supabase development project/branch.
- Do not disable email confirmation.
- The locked “ฝึกฟังและพูด” feature is not modified.

## Required setup before migration
1. Create a Vault secret named `bird_login_pin_pepper` with a cryptographically random value of at least 32 bytes.
2. Confirm the migration runner can read `vault.decrypted_secrets` as the function owner.
3. Apply the migration only to a disposable development database first.
4. Test admin authorization, unique PIN assignment, duplicate rejection, one-time redemption, subsequent enrollment status, and the five-attempt/15-minute limit.
5. Confirm no plaintext PIN is written to logs, browser storage, source control, or database rows.

## Data flow
1. Admin verifies the student's identity independently.
2. Admin assigns a PIN to the verified Auth user ID and confirms the student's display name.
3. The database derives an HMAC digest using the Vault pepper, then bcrypt-hashes that digest. The raw PIN and pepper are never stored in the inventory table.
4. The authenticated user submits the PIN to the verification RPC through the Edge Function.
5. The PIN is bound to one account and redeemed once. Later sessions check account-bound enrollment status; they do not redeem the PIN again.

## Rollout blockers
- The current Supabase project is the production project; no separate development branch/project has been confirmed. Never test by applying this migration to production.
- The Edge Function exists only in GitHub and has not been deployed.
- `member.html` and `dashboard.html` have not been integrated. Therefore the gate is NOT active and direct Dashboard access is not yet protected by PIN.
- The workbook PIN inventory has not been imported. Import only after each identity is verified by the administrator; never bulk-assign by row order.
- Keep email confirmation unchanged. New users must confirm email first if the existing Auth configuration requires it.
- Test every login/signup and direct-URL bypass scenario before production release.
- The membership code/subscription system and the locked speaking feature must remain untouched.
