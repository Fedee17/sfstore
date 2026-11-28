-- Home banners edited from the admin (owner decision 28/11/2026): title, text, button, internal link, desktop and
-- mobile image, position, order, on/off switch and optional start/end dates. Only the server (service_role) reads and
-- writes it; the store reads it through a cached server read. Additive only: seeds the two banners that today live in
-- the code, so the home looks the same after applying it. Rollback: reports/home-banners-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.home_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  subtitle text not null default '' check (char_length(subtitle) <= 160),
  cta_label text not null check (char_length(btrim(cta_label)) between 1 and 40),
  cta_href text not null check (char_length(cta_href) <= 200 and cta_href ~ '^/([^/\\]|$)' and cta_href !~ '[[:space:]\\]'),
  image_desktop_url text not null check (char_length(image_desktop_url) <= 500 and image_desktop_url ~ '^(/home/|https://)'),
  image_mobile_url text check (image_mobile_url is null or (char_length(image_mobile_url) <= 500 and image_mobile_url ~ '^(/home/|https://)')),
  image_alt text not null check (char_length(btrim(image_alt)) between 1 and 120),
  desktop_position text not null default 'right' check (desktop_position in ('left', 'center', 'right', 'far-right')),
  sort_order integer not null default 0,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
alter table public.home_banners enable row level security;
revoke all on public.home_banners from public, anon, authenticated;
grant select, insert, update, delete on public.home_banners to service_role;

insert into public.home_banners (title, subtitle, cta_label, cta_href, image_desktop_url, image_mobile_url, image_alt, desktop_position, sort_order) values
  ('Un perfume que habla de vos.', 'Descubrí nuestra selección de perfumes árabes para mujer.', 'Ver perfumes árabes',
   '/perfumes?categoria=arabe&genero=femenino', '/home/femenino-desktop-1600.webp', '/home/femenino-mobile-768.webp', 'Perfumes árabes para mujer', 'far-right', 1),
  ('Perfumes para hacer sentir presencia.', 'Descubrí nuestra selección de perfumes árabes para hombre.', 'Ver perfumes árabes',
   '/perfumes?categoria=arabe&genero=masculino', '/home/masculino-desktop-1600.webp', '/home/masculino-mobile-768.webp', 'Perfumes árabes para hombre', 'right', 2);
commit;
