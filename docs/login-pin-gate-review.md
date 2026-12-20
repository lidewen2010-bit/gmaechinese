# Login PIN gate — implementation notes

This feature is intentionally isolated from `membership_codes` and `membership_subscriptions`.

## Safety status
- This branch contains a draft migration and Edge Function only.
- Do not apply the migration to production or deploy the function until reviewed and tested on a Supabase development branch.
- Do not disable email confirmation as part of this change.
- Existing member login and Dashboard routing are not changed by this commit.
- The locked “ฝึกฟังและพูด” feature is not modified.

## Data flow
1. Admin verifies a student's identity outside the system.
2. Admin assigns an available PIN to the student's Auth user ID and confirms their display name.
3. The PIN is stored as a bcrypt hash; no plaintext PIN is stored in the database.
4. The authenticated student submits the PIN through the Edge Function.
5. The database RPC checks the assigned hash and applies a five-attempt/15-minute limit.
6. The PIN remains bound to the same account; it cannot be reassigned.

## Important review items before activation
- Four-digit PINs have a small search space. The current design relies on strict server-side access control and attempt limits. Add a server-side secret pepper or a stronger second factor before using this for high-value accounts.
- The admin assignment function currently assumes the administrator already knows which individual is being verified. Do not bulk-assign PINs by roster order or guessed names.
- The workbook PIN inventory must be imported only as hashes, through a trusted one-time server-side import. Never commit plaintext PINs to Git.
- Existing members who already have an Auth session must be routed through the PIN gate after integration; new signup must also be gated before Dashboard access.
- Subsequent behavior must be explicitly tested: the first successful claim permanently binds the PIN; later logins should verify account-bound enrollment status, not consume another one-time PIN.
- Email confirmation settings are separate and remain unchanged.
