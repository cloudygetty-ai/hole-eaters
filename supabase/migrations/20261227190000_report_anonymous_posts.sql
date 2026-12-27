-- Report and hide anonymous posts: Afterglow glows and ghost posts in The Buffet.
-- Both hide their author from everyone, so the usual Report (which names the person) can't reach them.
-- The server looks the author up and files an ordinary report for moderators. The reports row keeps
-- reporter_id null, because reports_own_read would otherwise let the reporter read the hidden author back.
-- Who reported what lives in anon_post_reports, which no client can read.
-- Three separate reports take a post down for everyone; moderators still have the text in the report.

create table if not exists public.anon_post_reports (
  kind text not null check (kind in ('glow', 'ghost_post')),
  post_id uuid not null,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  report_id uuid references public.reports(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (kind, post_id, reporter_id)
);
create index if not exists anon_post_reports_reporter on public.anon_post_reports (reporter_id, created_at);
create index if not exists anon_post_reports_report on public.anon_post_reports (report_id);

-- Glows a member chose not to see again (after Hide or Report)
create table if not exists public.glow_hides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  glow_id uuid not null references public.glows(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, glow_id)
);
create index if not exists glow_hides_glow on public.glow_hides (glow_id);

alter table public.anon_post_reports enable row level security;
alter table public.glow_hides enable row level security;
revoke all on public.anon_post_reports, public.glow_hides from anon, authenticated;

-- Hide a glow for me only. False when the glow faded or isn't one I can see.
create or replace function public.hide_glow(p_glow uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.glow_author_if_visible(p_glow) is null then return false; end if;
  insert into glow_hides (user_id, glow_id) values (auth.uid(), p_glow) on conflict do nothing;
  return true;
end $$;

-- Report an anonymous post. Returns false when there's nothing I can report (faded, deleted, my own, or blocked).
create or replace function public.report_anon_post(p_kind text, p_post uuid, p_reason text, p_details text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  author uuid;
  said text;
  where_from text;
  reason text := case when p_reason in ('fake_profile', 'harassment', 'underage', 'spam', 'inappropriate_photo', 'other') then p_reason else 'other' end;
  details text;
  rid uuid;
  n integer;
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from anon_post_reports r where r.reporter_id = me and r.created_at > now() - interval '1 day') >= 20 then
    perform too_fast('reports');
  end if;

  if p_kind = 'glow' then
    author := public.glow_author_if_visible(p_post);
    select g.note into said from glows g where g.id = p_post;
    where_from := 'Anonymous Afterglow note';
  elsif p_kind = 'ghost_post' then
    select a.author_id, g.content into author, said
      from global_messages g join global_message_authors a on a.message_id = g.id
     where g.id = p_post and g.sender_id is null and a.author_id <> me
       and not public.blocked_with(a.author_id) and not public.i_am_banned();
    where_from := 'Anonymous ghost post in The Buffet';
  else
    raise exception 'Unknown post kind' using errcode = '22023';
  end if;
  if author is null then return false; end if;

  -- Reporting twice only hides it again
  if not exists (select 1 from anon_post_reports r where r.kind = p_kind and r.post_id = p_post and r.reporter_id = me) then
    details := left(format('%s: "%s"', where_from, left(coalesce(said, ''), 300))
                    || coalesce(' · ' || nullif(btrim(p_details), ''), ''), 2000);
    if public.has_unsafe_chars(details) then details := where_from; end if;
    insert into reports (reporter_id, reported_id, reason, details) values (null, author, reason, details) returning id into rid;
    insert into anon_post_reports (kind, post_id, reporter_id, report_id) values (p_kind, p_post, me, rid);
  end if;

  select count(*) into n from anon_post_reports r where r.kind = p_kind and r.post_id = p_post;
  if p_kind = 'glow' then
    insert into glow_hides (user_id, glow_id) values (me, p_post) on conflict do nothing;
    if n >= 3 then update glows set expires_at = now() where id = p_post and expires_at > now(); end if;
  elsif n >= 3 then
    delete from global_messages where id = p_post;
  end if;
  return true;
end $$;

-- glows_in_view, unchanged except that glows I hid or reported are left out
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
       and not exists (select 1 from glow_hides h where h.glow_id = g.id and h.user_id = auth.uid())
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

revoke all on function public.hide_glow(uuid), public.report_anon_post(text, uuid, text, text) from public, anon;
grant execute on function public.hide_glow(uuid), public.report_anon_post(text, uuid, text, text) to authenticated;
