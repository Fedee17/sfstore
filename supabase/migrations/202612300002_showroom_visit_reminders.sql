-- Showroom reminders (owner request 30/12/2026): when the owner opened the reminder WhatsApp for a visit, so the panel
-- home stops asking for it. Additive. Rollback: reports/showroom-visit-reminders-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
alter table public.showroom_visits add column reminded_at timestamptz;
grant update (reminded_at) on public.showroom_visits to service_role;
commit;
