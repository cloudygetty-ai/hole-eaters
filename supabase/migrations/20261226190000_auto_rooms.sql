-- Auto rooms: a Pulse Room opens by itself where a crowd gathers and ends when the crowd leaves.
-- Rooms people start themselves are unchanged (spot_id is null for those).
--
--   Opens:  enough different members seen within the radius of an approved spot in the last 15 minutes.
--           Rooms attach to approved spots, never to raw coordinates, so one can't open at a home.
--   Lives:  a 15-minute lease, renewed every 5 minutes while the crowd is there. Nothing "closes" a room;
--           an unrenewed lease runs out. Looser rule to stay than to open, so rooms don't flicker, and a
--           30-minute window, because phones go back in pockets.
--   Privacy: only members near the spot can see it, and nobody's presence is recorded or shown.
-- Pause:    select cron.unschedule('auto-rooms');  (open rooms run out within 15 minutes)
-- Rollback: also delete from pulse_rooms where spot_id is not null; then drop the functions below, restore
--           the pulse_rooms_read policy, pulse_rooms_fill() and join_pulse_room() from
--           20261111110000, drop the three columns and set creator_id not null again.

alter table public.pulse_rooms alter column creator_id drop not null; -- nobody starts an auto room
alter table public.pulse_rooms
  add column if not exists spot_id uuid references public.spots(id) on delete cascade,
  add column if not exists lat double precision,
  add column if not exists lng double precision;
create unique index if not exists pulse_rooms_one_per_spot on public.pulse_rooms (spot_id) where spot_id is not null;

-- People needed to open a room. Outdoor places need a bigger crowd: they have no door or staff, and a
-- public "3 people are here" there points a stranger straight at them.
create or replace function public.auto_room_min(p_kind text) returns integer
language sql immutable set search_path = public as $$
  select case when p_kind in ('bar','club','sauna','bathhouse','adult_store','theater','gym') then 3 else 8 end
$$;

-- How many people count toward a spot's crowd. Leaves out everyone the map wouldn't place there:
-- ghosts, hidden distance, banned. Accounts under an hour old don't count, so a crowd is harder to fake.
create or replace function public.crowd_at(p_geo geography, p_kind text, p_window interval) returns integer
language sql stable security definer set search_path = public, extensions as $$
  select count(*)::int from profiles p
  where not p.is_anon and not p.ghost and p.location is not null
    and not coalesce((p.privacy->>'hide_distance')::boolean, false)
    and p.last_seen > now() - p_window
    and p.created_at < now() - interval '1 hour'
    and st_dwithin(p.location, p_geo, case when p_kind in ('park','trail','beach') then 250 else 120 end)
    and not exists (select 1 from bans b where b.user_id = p.id and (b.expires_at is null or b.expires_at > now()))
$$;

create or replace function public.run_auto_rooms() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare s record; opened integer := 0; renewed integer := 0; ended integer := 0;
begin
  -- 1) Renew while two or more are still around. 12 hours is the most one room can last.
  update pulse_rooms r set expires_at = now() + interval '15 minutes'
  from spots sp
  where sp.id = r.spot_id and sp.status = 'approved' and r.expires_at > now()
    and r.created_at > now() - interval '12 hours'
    and crowd_at(sp.geo, sp.kind, interval '30 minutes') >= 2;
  get diagnostics renewed = row_count;

  -- 2) Clear ended rooms now rather than at the hourly prune (messages cascade)
  delete from pulse_rooms where spot_id is not null and expires_at <= now();
  get diagnostics ended = row_count;

  -- 3) Open new ones, biggest crowd first. One crowd gets one room: skip any spot within 250 m of a live
  --    auto room or a night's room, since bars on one block share the same people.
  for s in
    select c.* from (
      select sp.id, sp.name, sp.kind, sp.lat, sp.lng, sp.geo, crowd_at(sp.geo, sp.kind, interval '15 minutes') as n
      from spots sp
      where sp.status = 'approved'
        and exists (select 1 from profiles p where p.last_seen > now() - interval '15 minutes' and st_dwithin(p.location, sp.geo, 250))
    ) c
    where c.n >= auto_room_min(c.kind)
    order by c.n desc, c.id
  loop
    continue when exists (
      select 1 from pulse_rooms r
      left join spot_nights sn on sn.room_id = r.id
      join spots sp on sp.id = coalesce(r.spot_id, sn.spot_id)
      where r.expires_at > now() and st_dwithin(sp.geo, s.geo, 250));
    insert into pulse_rooms (name, color, creator_id, creator_name, member_ids, expires_at, spot_id, lat, lng)
    values (left('Near ' || btrim(s.name), 40), '#B18A55', null, '', '{}', now() + interval '15 minutes', s.id, s.lat, s.lng);
    opened := opened + 1;
  end loop;
  return jsonb_build_object('opened', opened, 'renewed', renewed, 'ended', ended);
end $$;

-- "Near" for seeing and joining: about a 15-minute walk
create or replace function public.near_spot(p_spot uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from profiles me join spots sp on sp.id = p_spot
                 where me.id = auth.uid() and me.location is not null and st_dwithin(me.location, sp.geo, 1200))
$$;

-- Messages inherit this: their policies look the room up under these same rules.
drop policy if exists pulse_rooms_read on public.pulse_rooms;
create policy pulse_rooms_read on public.pulse_rooms for select to authenticated
  using (expires_at > now() and not public.i_am_banned() and not public.blocked_with(creator_id)
         and (spot_id is null or public.near_spot(spot_id)));

-- Same as before, plus: a member can't pass their own room off as an auto room or pin it to a place
create or replace function public.pulse_rooms_fill()
returns trigger language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;
  if (select count(*) from pulse_rooms r where r.creator_id = me and r.expires_at > now()) >= 3 then
    perform too_fast('pulse rooms');
  end if;
  new.creator_id := me;
  new.creator_name := coalesce((select p.name from profiles p where p.id = me), '');
  new.member_ids := array[me];
  new.created_at := now();
  new.expires_at := now() + interval '60 minutes';
  new.spot_id := null;
  new.lat := null;
  new.lng := null;
  return new;
end $$;

-- Auto rooms never record who came in: member_ids is readable, and here it would say who is at a place
create or replace function public.join_pulse_room(p_room uuid)
returns integer language sql security definer set search_path = public as $$
  update pulse_rooms
     set member_ids = array_append(member_ids, auth.uid())
   where id = p_room and spot_id is null and expires_at > now() and auth.uid() is not null
     and not (auth.uid() = any(member_ids)) and cardinality(member_ids) < 500
     and not public.i_am_banned() and not public.blocked_with(creator_id)
  returning cardinality(member_ids)
$$;

revoke all on function public.auto_room_min(text), public.crowd_at(geography, text, interval), public.run_auto_rooms() from public, anon, authenticated;
revoke all on function public.near_spot(uuid) from public, anon;
grant execute on function public.near_spot(uuid) to authenticated;

select cron.schedule('auto-rooms', '*/5 * * * *', 'select public.run_auto_rooms()');
