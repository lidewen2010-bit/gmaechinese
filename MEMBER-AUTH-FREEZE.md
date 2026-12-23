# Member Page and Authentication Freeze — BIRD CHINESE CLASS AI THAILAND

**Status: FROZEN — preserve the current member page layout and authentication behavior until the owner explicitly authorizes an unlock.**

**Effective date:** 2026-12-19  
**Owner-approved narrow exception:** 2026-12-23 — the student-only six-digit Login PIN prompt and its duplicate Dashboard guard are removed. Students continue to sign in with their registered email and password. After sign-in, `dashboard.html` checks `membership_access_status`; accounts without active membership see the existing four-digit member-code activation screen in `membership.js`. This does not alter PIN records, student data, account credentials, or the member recovery flow. The rest of this freeze remains in force.  
**Page:** `member.html`  
**Scope:** Sign in, forgot-password recovery, password reset, and new-member registration.

## Locked visual layout

Preserve the currently deployed member page exactly as its accepted design:

- The **เข้าสู่ระบบ (Sign in)** card must appear first, above the **สมัครสมาชิก (Sign up)** card on desktop and mobile.
- Keep the existing warm cream / white card / sage green visual style, typography, spacing, rounded corners, responsive behavior, and page hierarchy.
- Keep the BIRD CHINESE CLASS AI THAILAND brand/header and current logo asset.
- Keep the login email and password fields, the sign-in button, and the **ลืมรหัสผ่าน?** link inside the sign-in card.
- Keep the registration card below the sign-in card, including all existing registration fields, password confirmation, show-password control, and the signup button.
- Preserve the current status-message area and centered signup-success confirmation dialog.

Do not reorder the cards, move the recovery link, redesign the forms, change labels, replace the logo, or make cosmetic, responsive, CSS, markup, or copy changes while this freeze is active.

## Locked sign-in behavior

The existing sign-in flow must remain intact:

- Students sign in with the registered email address and password using Supabase Auth `signInWithPassword`.
- Do not replace email/password authentication with membership codes, a magic link, a social provider, or another login method.
- Keep existing session detection and the redirect to `dashboard.html` after a successful normal sign-in. Do not require the retired six-digit Login PIN step.
- Keep existing error handling and status messages.

## Locked forgot-password and recovery behavior

Keep the current email-based account recovery flow and its conditions exactly as implemented:

1. The student chooses **ลืมรหัสผ่าน?** from the sign-in card.
2. The student enters the email address used to register the account.
3. Supabase Auth sends the recovery email through `resetPasswordForEmail`.
4. The recovery redirect remains the same member-page URL generated from `location.origin + location.pathname`. Do not redirect recovery emails to GitHub Pages, an unrelated deployment URL, or a different page.
5. The request response remains generic and must not reveal whether an email address belongs to an account.
6. When the recovery link returns to the site, handle both the URL recovery type and Supabase's `PASSWORD_RECOVERY` auth event. Show the **ตั้งรหัสผ่านใหม่** form instead of automatically redirecting the student to the Dashboard.
7. The new password must contain at least 8 characters. The confirmation field must match the new password.
8. Save the new password with Supabase Auth `updateUser({ password })`.
9. After a successful update, sign out the recovery session and return the student to the sign-in form to log in with the new password.
10. Keep errors visible to the student. Do not silently claim that an email was sent or a password was changed when Supabase returns an error.

Do not weaken password length or confirmation checks, change the recovery redirect, remove handling for `PASSWORD_RECOVERY`, or change the post-reset sign-out / return-to-login behavior.

## Locked registration behavior

- Preserve the existing signup form and Supabase Auth `signUp` behavior.
- Keep the existing minimum password length and password confirmation.
- Keep the existing email-confirmation redirect to the current member-page URL.
- Keep the signup-success dialog and its instruction to check email and confirm the account.
- A new member still needs to confirm the registered email where Supabase requires confirmation. After signing in, membership access is checked separately; when no active membership exists, the existing four-digit member code is requested on the Dashboard.

## Data and adjacent systems

This freeze is limited to the member page and its authentication UI/behavior. It does not authorize changes to:

- Student accounts, profiles, roles, subscriptions, membership codes, or existing student data.
- Supabase Auth project settings, email templates, URL allow-list, redirect settings, or database schema.
- The membership-code activation logic in `membership.js`.
- Any Dashboard feature other than the specifically authorized removal of the duplicate six-digit PIN enforcement described above; the existing four-digit membership entitlement gate must remain unchanged.
- The Learning Report or the separately frozen Listening & Speaking menu.

Do not touch any of these adjacent systems as part of a member-page change.

## Protected source and regression files

The member-page PR freeze guard protects:

- `member.html` — complete member page layout, registration, sign-in, recovery, and password reset.
- `MEMBER-AUTH-FREEZE.md` — this policy.
- `.github/workflows/member-auth-freeze-guard.yml` — automatic PR enforcement.
- `.github/workflows/password-recovery.yml` — CI workflow that runs the recovery and freeze regression tests.
- `tests/member-auth-freeze.test.cjs` — layout and authentication regression checks.

## Authorization to unfreeze

A change to a protected file is allowed only after the owner explicitly authorizes the specific change in the conversation.

The owner must author the pull request and include this exact line in the PR description:

`MEMBER-AUTH-FREEZE-OVERRIDE: approved by owner`

The GitHub Actions guard checks for that marker. The marker permits only the narrow scope explicitly authorized by the owner; it is not blanket permission to redesign or change unrelated authentication behavior.

The guard remains active after an approved merge and automatically protects the member page again for future pull requests.

## Enforcement limitation

The workflow blocks unapproved changes to protected files in pull requests. GitHub branch-protection / ruleset administration is not available to the connected integration, so this workflow alone cannot technically prevent direct pushes to `main` or an administrator bypass. Require the **Member Authentication Freeze Guard** status check in GitHub branch protection for full enforcement.
