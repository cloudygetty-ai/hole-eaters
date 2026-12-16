-- Available now (persisted cruising status with expiry) + trio (3-way) invites.
-- Applied 2026-12-16 after 20261216180000_phase1_tags_availability_trios.sql.
-- TODO[P2]: that migration's tag_catalog / profile_tags / nearby_available duplicate profiles.details
-- and are unused by the app; drop them once approved (not applied yet):
--   drop function if exists public.nearby_available(double precision, double precision, int, text[]);
--   drop table if exists public.profile_tags; drop function if exists public.profile_tags_cap();
--   drop table if exists public.tag_catalog;

-- ── Status values = the app's CRUISING list (src/App.tsx) ────────────────────
alter table public.profiles drop constraint if exists profiles_cruising_status_chk;
alter table public.profiles add constraint profiles_cruising_status_chk
  check (cruising_status is null or cruising_status in
    ('Hosting now','In my car','Come find me','Down for whatever','Just looking'));

-- A status never lives forever: client writes without an expiry get 60 min, longer ones are capped at 4 h.
create or replace function public.profiles_clamp_available() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.cruising_status is null then
    new.available_until := null;
  elsif current_user in ('authenticated','anon') then
    if new.available_until is null or new.available_until <= now() then
      new.available_until := now() + interval '60 minutes';
    elsif new.available_until > now() + interval '240 minutes' then
      new.available_until := now() + interval '240 minutes';
    end if;
  end if;
  return new;
end $$;

-- ── Trio notifications ────────────────────────────────────────────────────────
create or replace function public.notify_on_trio() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if tg_op = 'INSERT' then
    select coalesce(nullif(trim(name), ''), 'Someone') into who from profiles where id = new.initiator_id;
    perform queue_push(new.partner_id, '👥 3-way invite', who || ' wants to bring in a third. Approve?', '/app?tab=inbox', 'trio-' || new.id);
    perform queue_push(new.third_id,   '👥 3-way invite', who || ' and a friend want you to join.', '/app?tab=inbox', 'trio-' || new.id);
  elsif new.status = 'approved' and old.status <> 'approved' then
    perform queue_push(new.initiator_id, '🔥 3-way is on', 'Everyone said yes.', '/app?tab=inbox', 'trio-' || new.id);
    perform queue_push(new.partner_id,   '🔥 3-way is on', 'Everyone said yes.', '/app?tab=inbox', 'trio-' || new.id);
    perform queue_push(new.third_id,     '🔥 3-way is on', 'Everyone said yes.', '/app?tab=inbox', 'trio-' || new.id);
  end if;
  return new;
exception when others then return new;
end $$;

drop trigger if exists trio_notify on public.trio_requests;
create trigger trio_notify after insert or update on public.trio_requests
  for each row execute function public.notify_on_trio();

-- Initiator can withdraw a request
drop policy if exists trio_delete on public.trio_requests;
create policy trio_delete on public.trio_requests for delete using (initiator_id = auth.uid());
