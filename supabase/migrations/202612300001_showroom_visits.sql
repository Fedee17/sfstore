-- Showroom visits (owner request 30/12/2026): the store opens by appointment and buyers pick a time on the home page.
-- One row per taken time: a visit (name and WhatsApp) or a time the owner closed. Cancelling or reopening deletes the
-- row, so the time is offered again. The calendar itself lives in lib/brand.ts and is checked by the server.
-- Server only (service_role). Visits older than 180 days are removed on write. Additive.
-- Rollback: reports/showroom-visits-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.showroom_visits (
  starts_at timestamptz primary key,
  closed boolean not null default false,
  name text,
  phone text,
  created_at timestamptz not null default now(),
  constraint showroom_visits_kind_check check (
    (closed and name is null and phone is null)
    or (not closed and name is not null and phone is not null and length(name) between 2 and 80 and phone ~ '^\+[0-9]{11,15}$')
  )
);
alter table public.showroom_visits enable row level security;
revoke all on public.showroom_visits from public, anon, authenticated;
grant select, insert, delete on public.showroom_visits to service_role;

-- booked: saved (or already saved by the same person). taken: someone else has it, or it is closed or past.
-- limit: two upcoming visits with that WhatsApp. busy: ten new visits in an hour, so nobody can fill the calendar.
create function public.book_showroom_visit(p_starts_at timestamptz, p_name text, p_phone text) returns text
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_taken public.showroom_visits;
begin
  perform pg_advisory_xact_lock(hashtextextended('showroom_visits', 0));
  delete from public.showroom_visits where starts_at < now() - interval '180 days';
  if p_starts_at is null or p_starts_at <= now() then return 'taken'; end if;
  select * into v_taken from public.showroom_visits where starts_at = p_starts_at;
  if found then return case when v_taken.phone = p_phone then 'booked' else 'taken' end; end if;
  if (select count(*) from public.showroom_visits where phone = p_phone and starts_at > now()) >= 2 then return 'limit'; end if;
  if (select count(*) from public.showroom_visits where not closed and created_at > now() - interval '1 hour') >= 10 then return 'busy'; end if;
  insert into public.showroom_visits(starts_at, name, phone) values (p_starts_at, p_name, p_phone);
  return 'booked';
end $$;
revoke all on function public.book_showroom_visit(timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.book_showroom_visit(timestamptz, text, text) to service_role;
commit;
