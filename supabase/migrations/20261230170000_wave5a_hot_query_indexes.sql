-- Wave 5A: Additive composite & partial indexes for hot staging queries
-- Addresses high sequential scan ratios observed in pg_stat_user_tables:
--   outbox_messages (160k seq_scans), refunds (42k), events (34k), ticket_holds (14k), tickets (4k)

CREATE INDEX IF NOT EXISTS events_status_starts_at_idx
  ON public.events (status, starts_at);

CREATE INDEX IF NOT EXISTS outbox_messages_status_next_try_idx
  ON public.outbox_messages (status, next_try_at);

CREATE INDEX IF NOT EXISTS outbox_messages_status_lease_expires_idx
  ON public.outbox_messages (status, lease_expires_at)
  WHERE lease_expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS ticket_holds_active_expires_at_idx
  ON public.ticket_holds (expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS tickets_event_active_idx
  ON public.tickets (event_id, tier_id)
  WHERE voided_at IS NULL;

CREATE INDEX IF NOT EXISTS refunds_status_created_at_idx
  ON public.refunds (status, created_at);
