-- Two privacy holes found in the Dec 2026 audit.
--
-- 1. Range searches compared the caller's radius with a member's REAL position. The pin was blurred, but
--    repeated searches with different centers and radii could still pinpoint anyone. Ranges now use the
--    same blurred square the map shows, so a search can't reveal more than the pin does.
-- 2. Any session could read every profile straight from the table, including people who blocked them or
--    were in Ghost Mode. Row security now applies the same rules as the map.
--
-- Apply this BEFORE deploying the client in the same PR (it calls my_blocked_people).

-- ── 1. Blurred ranges ───────────────────────────────────────────────────────

-- 0.002° is the ~200 m square shown on the map. People who hide their distance get a ~5 km square, because
-- being found by a small radius would give away the pin they turned off. The floor on the radius for them is
-- wider than half that square's diagonal, so they still show in Nearby for people around them.
create or replace function public.in_blurred_range(loc geography, privacy jsonb, lat double precision, lng double precision, radius_meters integer)
returns boolean
language sql immutable
set search_path to 'public', 'extensions'
as $$
  with s as (
    select case when hidden then 0.05 else 0.002 end as size, case when hidden then 6000 else 500 end as min_radius
    from (select coalesce((privacy ->> 'hide_distance')::boolean, false) as hidden) h
  )
  select st_dwithin(
    st_makepoint((floor(st_x(loc::geometry) / size) + 0.5) * size, (floor(st_y(loc::geometry) / size) + 0.5) * size)::geography,
    st_makepoint(lng, lat)::geography,
    greatest(radius_meters, min_radius))
  from s
$$;
revoke execute on function public.in_blurred_range(geography, jsonb, double precision, double precision, integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.nearby_users(lat double precision, lng double precision, radius_meters integer DEFAULT 5000)
 RETURNS TABLE(id uuid, name text, age integer, role text, bio text, emoji text, color text, photo_url text, video_url text, online boolean, cruising_status text, tags text[], details jsonb, last_seen timestamp with time zone, location jsonb, distance_meters double precision)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  with cells as (
    select p.*,
           coalesce((p.privacy->>'hide_distance')::boolean, false) as no_dist,
           floor(st_y(p.location::geometry) / 0.002) * 0.002 + 0.001 as cell_lat,
           floor(st_x(p.location::geometry) / 0.002) * 0.002 + 0.001 as cell_lng
    from profiles p
    where p.is_anon = false
      and not p.ghost
      and p.location is not null
      and p.id is distinct from auth.uid()
      and not exists (select 1 from bans b where b.user_id = p.id and (b.expires_at is null or b.expires_at > now()))
      and not exists (select 1 from blocks k where (k.blocker = auth.uid() and k.blocked = p.id) or (k.blocker = p.id and k.blocked = auth.uid()))
      and not public.i_am_banned()
      and public.in_blurred_range(p.location, p.privacy, lat, lng, least(radius_meters, 100000))
  )
  select c.id, c.name, c.age_shown, c.role, c.bio, c.emoji, c.color,
         c.photo_url,
         case when public.is_anon_session() then null else c.video_url end,
         c.online, c.cruising_status, c.tags, c.details, c.last_seen,
         case when c.no_dist then null else jsonb_build_object('lat', round(c.cell_lat::numeric, 4), 'lng', round(c.cell_lng::numeric, 4)) end,
         case when c.no_dist then null else greatest(100, round(st_distance(st_makepoint(c.cell_lng, c.cell_lat)::geography, st_makepoint(lng, lat)::geography)::numeric, -2))::double precision end
  from cells c
  order by c.online desc, (case when c.no_dist then 1e9 else st_distance(st_makepoint(c.cell_lng, c.cell_lat)::geography, st_makepoint(lng, lat)::geography) end) asc
  limit 200;
$function$;

CREATE OR REPLACE FUNCTION public.picked_for_you(lat double precision, lng double precision, radius_meters integer DEFAULT 25000)
 RETURNS TABLE(id uuid, score integer, reasons text[])
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  with me as (
    select p.id, public.role_cat(p.role) as cat, p.age, public.detail_tags(p.details) as tags,
           public.behavior_profile(p.id) as b
    from profiles p where p.id = auth.uid() and not public.i_am_banned()
  ),
  pref as (
    select me.*,
           coalesce((me.b ->> 'people')::int, 0) >= 5 and me.b -> 'interest' <> '{}'::jsonb as has_b,
           (select coalesce(array_agg(distinct x), '{}') from (select unnest(me.tags) union all select jsonb_array_elements_text(me.b -> 'tags')) z(x)) as want_tags,
           (select max(v::numeric) from jsonb_each_text(me.b -> 'interest') e(k, v)) as max_i
    from me
  ),
  cand as (
    select c.id, c.online, public.role_cat(c.role) as cat, c.age_shown, public.detail_tags(c.details) as tags
    from profiles c, pref
    where c.id <> pref.id and not c.is_anon and not c.ghost and c.location is not null
      and public.in_blurred_range(c.location, c.privacy, lat, lng, least(radius_meters, 50000))
      and not exists (select 1 from bans x where x.user_id = c.id and (x.expires_at is null or x.expires_at > now()))
      and not exists (select 1 from blocks k where (k.blocker = pref.id and k.blocked = c.id) or (k.blocker = c.id and k.blocked = pref.id))
      and not exists (select 1 from likes l where l.from_user = pref.id and l.to_user = c.id)
  ),
  fit as (
    select c.id, c.online,
      case when pref.has_b then coalesce((pref.b -> 'interest' ->> c.cat)::numeric, 0) / nullif(pref.max_i, 0)
           else public.stated_role_fit(pref.cat, c.cat) end as f_pos,
      public.tag_fit(pref.want_tags, c.tags) as f_tag,
      case when pref.has_b then public.age_fit(c.age_shown, (pref.b ->> 'age_avg')::numeric, (pref.b ->> 'age_sd')::numeric)
           else public.age_fit(c.age_shown, pref.age, 6) end as f_age,
      pref.id as me_id
    from cand c, pref
  ),
  scored as (
    select f.*,
      (coalesce(f.f_pos, 0) * 0.5 + coalesce(f.f_tag, 0) * 0.3 + coalesce(f.f_age, 0) * 0.2)
        / nullif((case when f.f_pos is null then 0 else 0.5 end) + (case when f.f_tag is null then 0 else 0.3 end) + (case when f.f_age is null then 0 else 0.2 end), 0)
        + case when f.online then 0.05 else 0 end as s
    from fit f
  )
  select s.id, least(100, round(s.s * 100))::int,
         array_remove(array[case when s.f_age >= 0.6 then 'Age' end,
                            case when s.f_pos >= 0.6 then 'Position' end,
                            case when s.f_tag >= 0.5 then 'Kinks' end], null)
  from scored s
  where s.s >= 0.4
  order by s.s desc, md5(s.me_id::text || s.id::text || current_date::text)
  limit 12
$function$;

CREATE OR REPLACE FUNCTION public.second_chances(lat double precision, lng double precision, radius_meters integer DEFAULT 25000)
 RETURNS TABLE(id uuid, last_chat_at timestamp with time zone, met text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select o.id, lc.last_at, r.met
  from matches x
  cross join lateral (select case when x.user_a = auth.uid() then x.user_b else x.user_a end as oid) q
  join profiles o on o.id = q.oid
  cross join lateral (select max(m.created_at) as last_at, count(distinct m.sender_id) as senders
                      from messages m where m.match_id = x.id) lc
  left join reviews r on r.reviewer_id = auth.uid() and r.reviewee_id = o.id
  where auth.uid() in (x.user_a, x.user_b)
    and not public.i_am_banned()
    and lc.senders = 2
    and lc.last_at < now() - interval '3 days' and lc.last_at > now() - interval '180 days'
    and not o.is_anon and not o.ghost and o.location is not null
    and (o.online or o.last_seen > now() - interval '24 hours')
    and public.in_blurred_range(o.location, o.privacy, lat, lng, least(radius_meters, 50000))
    and not exists (select 1 from bans b where b.user_id = o.id and (b.expires_at is null or b.expires_at > now()))
    and not exists (select 1 from blocks k where (k.blocker = auth.uid() and k.blocked = o.id) or (k.blocker = o.id and k.blocked = auth.uid()))
  order by o.online desc, lc.last_at desc
  limit 10
$function$;

CREATE OR REPLACE FUNCTION public.ping_map_watchers()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n integer := 0; r record;
begin
  for r in
    delete from map_watches w
    where w.user_id in (
      select w2.user_id
      from map_watches w2
      join profiles me on me.id = w2.user_id
      where w2.expires_at > now()
        and not exists (select 1 from bans b where b.user_id = w2.user_id and (b.expires_at is null or b.expires_at > now()))
        and not (coalesce((me.privacy->>'quiet_hours')::boolean, false)
                 and extract(hour from now() at time zone coalesce(nullif(me.tz, ''), 'America/New_York')) not between 8 and 21)
        and exists (
          select 1 from profiles p
          where p.id <> w2.user_id and not p.is_anon and not p.ghost and p.online and p.location is not null
            and p.last_seen > greatest(w2.created_at, now() - interval '10 minutes')
            and public.in_blurred_range(p.location, p.privacy, st_y(w2.geo::geometry), st_x(w2.geo::geometry), 25000)
            and not exists (select 1 from bans b where b.user_id = p.id and (b.expires_at is null or b.expires_at > now()))
            and not exists (select 1 from blocks k where (k.blocker = p.id and k.blocked = w2.user_id) or (k.blocker = w2.user_id and k.blocked = p.id)))
      limit 200)
    returning w.user_id
  loop
    perform queue_push(r.user_id, '👀 Someone just showed up', 'They''re on the map near you now. Tap to look.', '/app?tab=map', 'map-watch');
    n := n + 1;
  end loop;
  return n;
end $function$;

-- ── 2. Who can read a profile ───────────────────────────────────────────────

-- Bans and blocks hide people both ways. Ghosts stay readable only by people they reached out to, or already
-- have a chat with, so open conversations keep their name and photo.
create or replace function public.can_see_member(target uuid, target_ghost boolean)
returns boolean
language sql stable security definer
set search_path to 'public'
as $$
  select auth.uid() is not null
    and not public.i_am_banned()
    and not public.blocked_with(target)
    and not exists (select 1 from bans b where b.user_id = target and (b.expires_at is null or b.expires_at > now()))
    and (not coalesce(target_ghost, false)
      or exists (select 1 from matches m where (m.user_a = auth.uid() and m.user_b = target) or (m.user_a = target and m.user_b = auth.uid()))
      or exists (select 1 from likes l where l.from_user = target and l.to_user = auth.uid())
      or exists (select 1 from profile_views v where v.viewer_id = target and v.viewed_id = auth.uid()))
$$;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()) or public.can_see_member(id, ghost));

-- Opening a chat row must not be a way to unmask a ghost.
create or replace function public.can_start_chat(other uuid)
returns boolean
language sql stable security definer
set search_path to 'public'
as $$ select coalesce((select public.can_see_member(p.id, p.ghost) from profiles p where p.id = other), false) $$;

drop policy if exists matches_no_ghosts on public.matches;
create policy matches_no_ghosts on public.matches as restrictive for insert to authenticated
  with check (public.can_start_chat(case when user_a = (select auth.uid()) then user_b else user_a end));

-- The Blocked people list still needs a name and face for the people you blocked, and nothing else.
create or replace function public.my_blocked_people()
returns table (id uuid, name text, emoji text, color text, photo_url text)
language sql stable security definer
set search_path to 'public'
as $$
  select p.id, p.name, p.emoji, p.color, p.photo_url
  from blocks b join profiles p on p.id = b.blocked
  where b.blocker = auth.uid()
$$;

revoke execute on function public.can_see_member(uuid, boolean), public.can_start_chat(uuid), public.my_blocked_people() from public, anon;
grant execute on function public.can_see_member(uuid, boolean), public.can_start_chat(uuid), public.my_blocked_people() to authenticated;

-- ── 3. Messages: a client may only change read_at ───────────────────────────
-- The old guard listed columns one by one and missed the newer view_once, viewed_at and media_path.
create or replace function public.messages_only_read_receipts()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if current_user in ('authenticated', 'anon') and (to_jsonb(new) - 'read_at') is distinct from (to_jsonb(old) - 'read_at') then
    raise exception 'messages can only be marked as read' using errcode = '42501';
  end if;
  return new;
end $$;

-- ── 4. Trigger functions aren't API endpoints ───────────────────────────────
revoke execute on function public.notify_on_trio(), public.pulse_rooms_fill(), public.pulse_room_messages_fill() from public, anon, authenticated;
