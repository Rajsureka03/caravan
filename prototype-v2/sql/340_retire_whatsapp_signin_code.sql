-- Pass 340 (Dec 11, 2026, Raj): no WhatsApp code when signing in or signing up.
-- WhatsApp is verified (optionally) in Settings > Reply from WhatsApp or iMessage, and that's all it is used for:
-- Caravan message updates. Two-step sign-in is turned off for every account, so the database's sign-in gate
-- (mfa_gate / mfa_ok, sql/194) lets every signed-in member through. Nothing is deleted: verified WhatsApp numbers,
-- alert settings and the 2FA tables stay as they are. To undo for one account: set enabled = true for that user_id.
begin;
update public.account_2fa set enabled = false where enabled;
commit;
-- Check: should return 0
select count(*) as accounts_still_asking_for_a_signin_code from public.account_2fa where enabled;
