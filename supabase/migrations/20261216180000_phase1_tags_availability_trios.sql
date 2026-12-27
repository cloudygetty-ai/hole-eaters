-- Hole Eaters — Phase 1: curated tags, "available now" status, trio (threesome) approval
-- Target: Supabase project xebwdvtaivqjwbwbzdpv
-- Reuses existing helpers: is_admin(), i_am_banned(), blocked_with(uuid)
-- Safe to re-run: all objects are IF NOT EXISTS / OR REPLACE.


-- ─────────────────────────────────────────────────────────────
-- 1. CURATED TAGS
-- profiles.tags (free text) is kept for back-compat; new UI writes profile_tags.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.tag_catalog (
  slug       text primary key check (slug ~ '^[a-z0-9_]{2,32}$'),
  label      text not null,
  category   text not null check (category in ('into','body','looking_for','session')),
  sort       int2 not null default 100,
  active     bool not null default true
);

insert into public.tag_catalog (slug, label, category, sort) values
  ('rimming',       'Rimming',            'into',        10),
  ('rimming_only',  'Rimming only',       'into',        11),
  ('raw',           'Raw',                'into',        20),
  ('fisting',       'Fisting',            'into',        30),
  ('size_queen',    'Size matters',       'into',        40),
  ('long_sessions', 'Long sessions',      'into',        50),
  ('thick',         'Thick',              'body',        10),
  ('soft_smooth',   'Soft & smooth',      'body',        20),
  ('hairy',         'Hairy',              'body',        30),
  ('muscle',        'Muscle',             'body',        40),
  ('trans_fem',     'Into trans/fem',     'looking_for', 10),
  ('couples',       'Into couples',       'looking_for', 20),
  ('third',         'Looking for a third','looking_for', 30),
  ('quick',         'Quick',              'session',     10),
  ('all_day',       'All day',            'session',     20),
  ('cam',           'Cam',                'session',     30),
  ('threesome',     'Threesome',          'session',     40)
on conflict (slug) do nothing;

create table if not exists public.profile_tags (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  tag        text not null references public.tag_catalog(slug) on update cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, tag)
);
create index if not exists profile_tags_tag_idx on public.profile_tags (tag);

-- Cap: 15 tags per profile
create or replace function public.profile_tags_cap() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.profile_tags where profile_id = new.profile_id) >= 15 then
    raise exception 'tag_limit' using hint = 'Max 15 tags per profile';
  end if;
  return new;
end $$;

drop trigger if exists profile_tags_cap on public.profile_tags;
create trigger profile_tags_cap before insert on public.profile_tags
  for each row execute function public.profile_tags_cap();

alter table public.tag_catalog  enable row level security;
alter table public.profile_tags enable row level security;

drop policy if exists tag_catalog_read  on public.tag_catalog;
drop policy if exists tag_catalog_admin on public.tag_catalog;
create policy tag_catalog_read  on public.tag_catalog for select using (true);
create policy tag_catalog_admin on public.tag_catalog for all using (is_admin()) with check (is_admin());

drop policy if exists profile_tags_read   on public.profile_tags;
drop policy if exists profile_tags_insert on public.profile_tags;
drop policy if exists profile_tags_delete on public.profile_tags;
create policy profile_tags_read   on public.profile_tags for select to authenticated using (true);
create policy profile_tags_insert on public.profile_tags for insert
  with check (profile_id = auth.uid() and not i_am_banned());
create policy profile_tags_delete on public.profile_tags for delete
  using (profile_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- 2. "AVAILABLE NOW" STATUS
-- Self-expiring: a status is live only while available_until > now().
-- Reuses the unused cruising_status column as the kind.
-- ─────────────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists available_until timestamptz;

alter table public.profiles drop constraint if exists profiles_cruising_status_chk;
alter table public.profiles add constraint profiles_cruising_status_chk
  check (cruising_status is null or cruising_status in ('hosting','can_travel','either','cam'));

create index if not exists profiles_available_idx
  on public.profiles using gist (location)
  where available_until is not null;

-- Set status for 15–240 minutes
create or replace function public.set_available(p_kind text, p_minutes int default 60)
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if i_am_banned() then raise exception 'banned'; end if;
  if p_minutes not between 15 and 240 then raise exception 'bad_duration'; end if;
  v_until := now() + make_interval(mins => p_minutes);
  update profiles
     set cruising_status = p_kind, available_until = v_until, last_seen = now()
   where id = auth.uid();
  return v_until;
end $$;

create or replace function public.clear_available()
returns void
language sql security definer set search_path = public as $$
  update profiles set cruising_status = null, available_until = null where id = auth.uid();
$$;

-- Clients hold column-level grants on profiles: expose the new column for reads.
grant select (available_until) on public.profiles to authenticated;

-- Clients have table-level UPDATE: cap direct writes to 4h so the RPC limit can't be bypassed.
create or replace function public.profiles_clamp_available() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated','anon')
     and new.available_until is distinct from old.available_until
     and new.available_until > now() + interval '240 minutes' then
    new.available_until := now() + interval '240 minutes';
  end if;
  return new;
end $$;

drop trigger if exists profiles_clamp_available on public.profiles;
create trigger profiles_clamp_available before update on public.profiles
  for each row execute function public.profiles_clamp_available();

-- Nearby available users. Mirrors nearby_users(): ~200 m grid cells,
-- honors privacy.hide_distance, hides anon/ghost/banned/blocked.
create or replace function public.nearby_available(
  p_lat double precision, p_lng double precision, p_radius_m int default 8000, p_tags text[] default null
)
returns table (id uuid, name text, age int, role text, emoji text, color text, photo_url text,
               cruising_status text, available_until timestamptz, location jsonb, distance_meters double precision)
language sql stable security definer set search_path = public, extensions as $$
  with cells as (
    select p.*,
           coalesce((p.privacy->>'hide_distance')::boolean, false) as no_dist,
           floor(st_y(p.location::geometry) / 0.002) * 0.002 + 0.001 as cell_lat,
           floor(st_x(p.location::geometry) / 0.002) * 0.002 + 0.001 as cell_lng
    from profiles p
    where auth.uid() is not null
      and not public.i_am_banned()
      and p.is_anon = false
      and not p.ghost
      and p.available_until > now()
      and p.location is not null
      and p.id is distinct from auth.uid()
      and not public.blocked_with(p.id)
      and not exists (select 1 from bans b where b.user_id = p.id
                      and (b.expires_at is null or b.expires_at > now()))
      and st_dwithin(p.location, st_makepoint(p_lng, p_lat)::geography, least(p_radius_m, 40000))
      and (p_tags is null or exists (select 1 from profile_tags t
                                     where t.profile_id = p.id and t.tag = any(p_tags)))
  )
  select c.id, c.name, c.age_shown, c.role, c.emoji, c.color, c.photo_url,
         c.cruising_status, c.available_until,
         case when c.no_dist then null
              else jsonb_build_object('lat', round(c.cell_lat::numeric, 4), 'lng', round(c.cell_lng::numeric, 4)) end,
         case when c.no_dist then null
              else greatest(100, round(st_distance(st_makepoint(c.cell_lng, c.cell_lat)::geography,
                                                   st_makepoint(p_lng, p_lat)::geography)::numeric, -2))::double precision end
  from cells c
  order by c.available_until desc
  limit 100;
$$;

revoke all on function public.nearby_available(double precision,double precision,int,text[]) from anon;
grant execute on function public.set_available(text,int), public.clear_available(),
  public.nearby_available(double precision,double precision,int,text[]) to authenticated;

-- Every-15-min cleanup of expired statuses (keeps the partial index small)
select cron.unschedule('expire_available') where exists
  (select 1 from cron.job where jobname = 'expire_available');
select cron.schedule('expire_available', '*/15 * * * *',
  $$update public.profiles set cruising_status = null, available_until = null
    where available_until < now()$$);

-- ─────────────────────────────────────────────────────────────
-- 3. TRIO APPROVAL (couple invites a third; all three must say yes)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.trio_requests (
  id           uuid primary key default gen_random_uuid(),
  initiator_id uuid not null references public.profiles(id) on delete cascade,
  partner_id   uuid not null references public.profiles(id) on delete cascade,
  third_id     uuid not null references public.profiles(id) on delete cascade,
  initiator_ok bool not null default true,
  partner_ok   bool,          -- null = pending, false = declined
  third_ok     bool,
  note         text check (char_length(note) <= 280),
  status       text generated always as (
                 case when partner_ok = false or third_ok = false then 'declined'
                      when partner_ok and third_ok then 'approved'
                      else 'pending' end) stored,
  expires_at   timestamptz not null default now() + interval '48 hours',
  created_at   timestamptz not null default now(),
  check (initiator_id <> partner_id and initiator_id <> third_id and partner_id <> third_id)
);
create index if not exists trio_requests_partner_idx on public.trio_requests (partner_id);
create index if not exists trio_requests_third_idx   on public.trio_requests (third_id);

alter table public.trio_requests enable row level security;

drop policy if exists trio_read   on public.trio_requests;
drop policy if exists trio_insert on public.trio_requests;
create policy trio_read on public.trio_requests for select
  using (auth.uid() in (initiator_id, partner_id, third_id) or is_admin());
-- Initiator creates; partner must already be a match (proves the couple link)
create policy trio_insert on public.trio_requests for insert with check (
  initiator_id = auth.uid()
  and initiator_ok = true and partner_ok is null and third_ok is null
  and not i_am_banned()
  and not blocked_with(third_id) and not blocked_with(partner_id)
  and exists (select 1 from matches m
              where (m.user_a = auth.uid() and m.user_b = partner_id)
                 or (m.user_b = auth.uid() and m.user_a = partner_id))
);
-- No direct UPDATE: responses go through the RPC below.

create or replace function public.respond_trio(p_id uuid, p_accept bool)
returns text
language plpgsql security definer set search_path = public as $$
declare r trio_requests;
begin
  select * into r from trio_requests where id = p_id for update;
  if not found or r.expires_at < now() then raise exception 'not_found_or_expired'; end if;
  if r.status <> 'pending' then return r.status; end if;

  if auth.uid() = r.partner_id then
    update trio_requests set partner_ok = p_accept where id = p_id;
  elsif auth.uid() = r.third_id then
    update trio_requests set third_ok = p_accept where id = p_id;
  else
    raise exception 'not_a_participant';
  end if;

  return (select status from trio_requests where id = p_id);
end $$;

grant execute on function public.respond_trio(uuid,bool) to authenticated;

