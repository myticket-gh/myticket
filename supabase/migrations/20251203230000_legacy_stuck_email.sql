-- One-shot repair for email rows left leased before backoff existed.
-- Safe to run again, and safe when the table is empty: only leased email
-- rows with no next try and at least 5 tries change.

update public.outbox_messages
   set status = 'dead',
       lease_owner = null,
       lease_expires_at = null,
       last_error = 'legacy_stuck_before_backoff'
 where channel = 'email'
   and status = 'leased'
   and next_try_at is null
   and tries >= 5;
