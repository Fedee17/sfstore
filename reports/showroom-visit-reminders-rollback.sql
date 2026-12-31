-- Rollback of 202612300002_showroom_visit_reminders.sql. Roll the application back first.
begin;
alter table public.showroom_visits drop column if exists reminded_at;
commit;
