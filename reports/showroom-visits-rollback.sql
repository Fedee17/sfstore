-- Rollback of 202612300001_showroom_visits.sql. Roll the application back first. Deletes the saved visits.
begin;
drop function if exists public.book_showroom_visit(timestamptz, text, text);
drop table if exists public.showroom_visits;
commit;
