-- Lock the payout controls row before the transfer in decide_transfer_approval.
-- Claim already locks controls, then the transfer. Approval uses the same order
-- (FOR SHARE, then the transfer) so a pause cannot land in the gap and cannot deadlock.
-- Stuck-transfer functions lock only the transfer and never this row.

create or replace function public.decide_transfer_approval(
  p_reference text, p_amount int, p_recipient text, p_organizer_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_row public.payout_transfers%rowtype;
  v_controls public.payout_release_controls%rowtype;
  v_event uuid;
  v_paused boolean;
  v_enabled boolean;
  v_frozen boolean;
begin
  select * into v_controls
  from public.payout_release_controls
  where id = 1
  for share;
  v_paused := coalesce(v_controls.paused, true);
  v_enabled := coalesce(v_controls.release_enabled, false);

  select * into v_row
  from public.payout_transfers
  where reference = p_reference
  for update;

  if v_row.id is null
     or v_row.status not in ('scheduled', 'sending')
     or v_row.amount_pesewas is distinct from p_amount
     or v_row.recipient_code is distinct from p_recipient then
    begin
      insert into public.outbox_messages (channel, template_id, payload, dedupe_key)
      values (
        'email',
        'transfer_approval_rejected',
        pg_catalog.jsonb_build_object(
          'subject', 'Transfer approval rejected',
          'text', 'A transfer approval did not match a payout. Nothing was paid.',
          'reference', p_reference
        ),
        'transfer-approval-rejected:' || p_reference
      );
    exception
      when unique_violation then
        null;
    end;
    return pg_catalog.jsonb_build_object('ok', false, 'reason', 'rejected', 'status', 400);
  end if;

  select p.event_id into v_event from public.payouts p where p.id = v_row.payout_id;
  v_frozen := exists (
    select 1 from public.payout_freezes f
    where f.lifted_at is null
      and f.organizer_id = v_row.organizer_id
      and (f.event_id is null or f.event_id = v_event)
  );
  -- A row already 'sending' is approved. A scheduled row is not, and this path sends no rejection email.
  if v_row.status = 'scheduled' and (v_paused or not v_enabled or v_frozen) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', case
        when v_paused then 'payouts_paused'
        when not v_enabled then 'release_switch_off'
        else 'payouts_frozen'
      end,
      'status', 400
    );
  end if;

  perform private.audit_log_insert_svc(
    null, 'system', 'payout.transfer_approved', p_reference,
    pg_catalog.jsonb_build_object(
      'reference', p_reference,
      'amount_pesewas', p_amount,
      'organizer_id', v_row.organizer_id
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'reason', 'approved', 'status', 200);
end;
$fn$;
