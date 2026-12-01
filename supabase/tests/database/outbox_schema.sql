begin;
select plan(2);

select has_column('public', 'outbox_messages', 'lease_owner', 'outbox lease_owner exists');
select has_column('public', 'outbox_messages', 'lease_expires_at', 'outbox lease_expires_at exists');

select * from finish();
rollback;