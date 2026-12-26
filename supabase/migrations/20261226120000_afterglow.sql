-- Afterglow: anonymous, fading traces people leave where they've been ("Here for the DJ", a mood).
-- Others crossing the area see the glow and can say "felt this"; nobody's live position is shown.
-- Privacy: only a ~150 m geohash cell is stored (never the raw point), glows appear to others 10 minutes
-- after they're left, and the author is never returned. Strength fades exponentially until expiry.
-- Revealing yourself to a glow's author sends them an ordinary like, so mutual likes match as usual.

create table if not exists public.glows (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  cell text not null check (cell ~ '^[0-9b-hjkmnp-z]{7}$'),
  -- Centre of the cell (not the point the author was at), kept as columns for the view-box index
  lat double precision not null,
  lng double precision not null,
  mood text not null check (mood in ('looking', 'chill', 'party', 'curious', 'leaving')),
  note text not null default '' check (char_length(note) <= 80 and not has_unsafe_chars(note)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists glows_view on public.glows (lat, lng) include (expires_at);
create index if not exists glows_author_live on public.glows (author_id, expires_at);

create table if not exists public.glow_resonances (
  glow_id uuid not null references public.glows(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (glow_id, user_id)
);

-- Everything goes through the functions below; no direct table access.
alter table public.glows enable row level security;
alter table public.glow_resonances enable row level security;
revoke all on public.glows, public.glow_resonances from anon, authenticated;

-- Leave a glow. The point is snapped to its geohash cell here, so the exact spot never reaches a table.
create or replace function public.drop_glow(p_lat double precision, p_lng double precision, p_mood text, p_note text, p_hours integer)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare me uuid := auth.uid(); new_id uuid; cell_id text; centre geometry;
begin
  if me is null or public.i_am_banned() or public.is_anon_session() then
    raise exception 'Sign up with an email to leave glows' using errcode = '42501';
  end if;
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Bad location' using errcode = '22023';
  end if;
  if (select count(*) from glows g where g.author_id = me and g.expires_at > now()) >= 3 then
    perform too_fast('glows');
  end if;
  cell_id := st_geohash(st_setsrid(st_makepoint(p_lng, p_lat), 4326), 7);
  centre := st_pointfromgeohash(cell_id);
  insert into glows (author_id, cell, lat, lng, mood, note, expires_at)
  values (me, cell_id, st_y(centre), st_x(centre), p_mood, btrim(coalesce(p_note, '')),
          now() + make_interval(hours => greatest(1, least(coalesce(p_hours, 6), 24))))
  returning id into new_id;
  return new_id;
end $$;

-- Glows in the map view: cell centre, mood, note and a 0..1 strength. Others' glows only after a 10-minute
-- delay; resonance counts only on my own. Capped so a zoomed-out city view stays cheap.
create or replace function public.glows_in_view(p_south double precision, p_west double precision, p_north double precision, p_east double precision)
returns table (id uuid, lat double precision, lng double precision, mood text, note text, strength double precision,
               mine boolean, resonated boolean, resonances integer)
language sql stable security definer set search_path = public, extensions as $$
  with live as (
    select g.*,
           extract(epoch from (now() - g.created_at)) / extract(epoch from (g.expires_at - g.created_at)) as age
      from glows g
     where g.lat between p_south and p_north and g.lng between p_west and p_east
       and g.expires_at > now() and auth.uid() is not null and not public.i_am_banned()
       and (g.author_id = auth.uid() or (g.created_at <= now() - interval '10 minutes' and not public.blocked_with(g.author_id)))
  )
  select l.id, l.lat, l.lng, l.mood, l.note,
         round(exp(-3 * l.age)::numeric, 3)::double precision,
         l.author_id = auth.uid(),
         exists (select 1 from glow_resonances r where r.glow_id = l.id and r.user_id = auth.uid()),
         case when l.author_id = auth.uid() then (select count(*)::integer from glow_resonances r where r.glow_id = l.id) end
    from live l
   order by l.created_at desc
   limit 200
$$;

-- Same visibility rule as glows_in_view, for the actions on one glow.
create or replace function public.glow_author_if_visible(p_glow uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select g.author_id from glows g
   where g.id = p_glow and g.expires_at > now() and g.author_id <> auth.uid()
     and g.created_at <= now() - interval '10 minutes'
     and not public.i_am_banned() and not public.blocked_with(g.author_id)
$$;
revoke all on function public.glow_author_if_visible(uuid) from public, anon, authenticated;

-- "Felt this": anonymous; the author only sees a count. Returns false when the glow isn't reachable.
create or replace function public.resonate_glow(p_glow uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.glow_author_if_visible(p_glow) is null then return false; end if;
  if (select count(*) from glow_resonances r where r.user_id = auth.uid() and r.created_at > now() - interval '1 hour') >= 60 then
    perform too_fast('glow reactions');
  end if;
  insert into glow_resonances (glow_id, user_id) values (p_glow, auth.uid()) on conflict do nothing;
  return true;
end $$;

-- "Let them know it was me": a like to the author (likes' own limits, push and mutual-match triggers apply).
-- The author's identity is still not returned; the caller only learns it if the author likes back.
create or replace function public.reveal_to_glow(p_glow uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare author uuid := public.glow_author_if_visible(p_glow);
begin
  if auth.uid() is null or author is null or public.is_anon_session() then return false; end if;
  insert into glow_resonances (glow_id, user_id) values (p_glow, auth.uid()) on conflict do nothing;
  insert into likes (from_user, to_user) values (auth.uid(), author) on conflict do nothing;
  return true;
end $$;

-- Take my own glow down early.
create or replace function public.remove_glow(p_glow uuid)
returns boolean language sql security definer set search_path = public as $$
  with d as (delete from glows where id = p_glow and author_id = auth.uid() returning 1) select exists (select 1 from d)
$$;

revoke all on function public.drop_glow(double precision, double precision, text, text, integer),
  public.glows_in_view(double precision, double precision, double precision, double precision),
  public.resonate_glow(uuid), public.reveal_to_glow(uuid), public.remove_glow(uuid) from public, anon;
grant execute on function public.drop_glow(double precision, double precision, text, text, integer),
  public.glows_in_view(double precision, double precision, double precision, double precision),
  public.resonate_glow(uuid), public.reveal_to_glow(uuid), public.remove_glow(uuid) to authenticated;

select cron.schedule('prune-glows', '23 * * * *', $$delete from public.glows where expires_at < now() - interval '1 hour'$$);
