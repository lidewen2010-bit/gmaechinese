drop policy if exists "Membership redemption attempts no direct client access" on public.membership_redemption_attempts;
create policy "Membership redemption attempts no direct client access"
on public.membership_redemption_attempts
for all
to authenticated
using (false)
with check (false);
