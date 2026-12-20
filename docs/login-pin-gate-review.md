# Login PIN gate — implementation notes

This feature is isolated from `membership_codes` and subscription entitlements.

## Current status
- The feature is on the separate branch `feature/login-pin-gate-20261220` and draft PR #48.
- The SQL migration was repaired and now uses an HMAC pepper retrieved from Supabase Vault before bcrypt hashing.
- No migration has been applied and no Edge Function has been deployed. Production database and Auth settings remain unchanged.
- `member.html` now contains the signup/login PIN gate UI and invokes the `login-pin` Edge Function; `dashboard.html` checks student PIN enrollment before loading student data.
- These front-end changes are committed only to the feature branch and are not live on Pages.
- Do not merge, deploy, or apply the migration until the migration and Edge Function have passed in a disposable development database/branch.
- Email confirmation has NOT been disabled. The user's desired configuration is signup -> active session -> PIN, so the Supabase Auth Email confirmation setting must be disabled by an authorized project administrator before this flow can work without email verification.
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
- The Edge Function exists only in GitHub and has not been deployed. The client-side integration is present on the feature branch only.
- The PIN gate is NOT active in production. Direct Dashboard protection will only be effective after the migration and Edge Function are deployed and the Pages branch is released.
- The workbook PIN inventory has not been imported. Import only after each identity is verified by the administrator; never bulk-assign by row order.
- Keep the production Auth configuration unchanged until an authorized administrator applies the explicitly approved setting change. After disabling email confirmation, test signup creates an immediate session; otherwise the signup UI will clearly report that Auth configuration is not ready.
- Test every login/signup and direct-URL bypass scenario before production release.
- The membership code/subscription system and the locked speaking feature must remain untouched.
