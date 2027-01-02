-- Database performance warnings from the Supabase advisor (Dec 27). No change to who can see or do what.
-- 1. 41 policies called auth.uid() once per row. Wrapping it as (select auth.uid()) makes Postgres work it
--    out once per query. Each expression below is the live policy's own text with only that change
--    (messages_update_read keeps its existing `with check (true)`; the update itself is limited by a trigger).
-- 2. 16 foreign keys had no index, which makes deletes on profiles and joins slower as tables grow.
-- 3. profile_views had two identical indexes; the unused one goes.

alter policy bans_own_read on public.bans
  using (((select auth.uid()) = user_id));
alter policy blocks_own_insert on public.blocks
  with check ((blocker = (select auth.uid())));
alter policy blocks_own_read on public.blocks
  using ((blocker = (select auth.uid())));
alter policy blocks_own_remove on public.blocks
  using ((blocker = (select auth.uid())));
alter policy global_insert on public.global_messages
  with check (((select auth.uid()) = sender_id));
alter policy likes_all on public.likes
  using (((select auth.uid()) = from_user));
alter policy likes_insert on public.likes
  with check (((select auth.uid()) = from_user));
alter policy likes_select on public.likes
  using ((((select auth.uid()) = from_user) OR ((select auth.uid()) = to_user)));
alter policy matches_guard on public.matches
  with check (((NOT i_am_banned()) AND (NOT blocked_with(
CASE
    WHEN (user_a = (select auth.uid())) THEN user_b
    ELSE user_a
END))));
alter policy matches_insert on public.matches
  with check ((((select auth.uid()) = user_a) OR ((select auth.uid()) = user_b)));
alter policy matches_select on public.matches
  using ((((select auth.uid()) = user_a) OR ((select auth.uid()) = user_b)));
alter policy messages_all on public.messages
  using ((EXISTS ( SELECT 1
   FROM matches
  WHERE ((matches.id = messages.match_id) AND ((matches.user_a = (select auth.uid())) OR (matches.user_b = (select auth.uid())))))));
alter policy messages_delete_own on public.messages
  using ((sender_id = (select auth.uid())));
alter policy messages_send_as_self on public.messages
  with check ((sender_id = (select auth.uid())));
alter policy messages_update_read on public.messages
  using ((EXISTS ( SELECT 1
   FROM matches
  WHERE ((matches.id = messages.match_id) AND ((matches.user_a = (select auth.uid())) OR (matches.user_b = (select auth.uid())))))))
  with check (true);
alter policy socials_owner_all on public.profile_socials
  using ((profile_id = (select auth.uid())))
  with check ((profile_id = (select auth.uid())));
alter policy profile_views_select on public.profile_views
  using (((select auth.uid()) = viewed_id));
alter policy profile_views_viewer_is_self on public.profile_views
  with check ((viewer_id = (select auth.uid())));
alter policy profiles_delete on public.profiles
  using (((select auth.uid()) = id));
alter policy profiles_insert on public.profiles
  with check (((select auth.uid()) = id));
alter policy profiles_update on public.profiles
  using (((select auth.uid()) = id));
alter policy pulse_msgs_send on public.pulse_room_messages
  with check (((sender_id = (select auth.uid())) AND (EXISTS ( SELECT 1
   FROM pulse_rooms r
  WHERE (r.id = pulse_room_messages.room_id)))));
alter policy pulse_rooms_create on public.pulse_rooms
  with check (((creator_id = (select auth.uid())) AND (NOT i_am_banned())));
alter policy push_subs_delete_own on public.push_subscriptions
  using ((user_id = (select auth.uid())));
alter policy push_subs_insert_own on public.push_subscriptions
  with check ((user_id = (select auth.uid())));
alter policy push_subs_select_own on public.push_subscriptions
  using ((user_id = (select auth.uid())));
alter policy push_subs_update_own on public.push_subscriptions
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy reports_insert on public.reports
  with check (((select auth.uid()) = reporter_id));
alter policy reports_own_read on public.reports
  using (((select auth.uid()) = reporter_id));
alter policy reviews_delete_own on public.reviews
  using ((reviewer_id = (select auth.uid())));
alter policy reviews_insert_own on public.reviews
  with check (((reviewer_id = (select auth.uid())) AND (reviewee_id <> (select auth.uid())) AND chatted_with(reviewee_id) AND (flagged = false) AND (hidden = false)));
alter policy reviews_select_own on public.reviews
  using ((reviewer_id = (select auth.uid())));
alter policy reviews_update_own on public.reviews
  using ((reviewer_id = (select auth.uid())))
  with check ((reviewer_id = (select auth.uid())));
alter policy trio_delete on public.trio_requests
  using ((initiator_id = (select auth.uid())));
alter policy trio_insert on public.trio_requests
  with check (((initiator_id = (select auth.uid())) AND (initiator_ok = true) AND (partner_ok IS NULL) AND (third_ok IS NULL) AND (NOT i_am_banned()) AND (NOT blocked_with(third_id)) AND (NOT blocked_with(partner_id)) AND (EXISTS ( SELECT 1
   FROM matches m
  WHERE (((m.user_a = (select auth.uid())) AND (m.user_b = trio_requests.partner_id)) OR ((m.user_b = (select auth.uid())) AND (m.user_a = trio_requests.partner_id)))))));
alter policy trio_read on public.trio_requests
  using ((((((select auth.uid()) = initiator_id) OR ((select auth.uid()) = partner_id)) OR ((select auth.uid()) = third_id)) OR is_admin()));
alter policy user_keys_add_own on public.user_keys
  with check ((user_id = (select auth.uid())));
alter policy user_keys_remove_own on public.user_keys
  using ((user_id = (select auth.uid())));
alter policy user_keys_touch_own on public.user_keys
  using ((user_id = (select auth.uid())))
  with check ((user_id = (select auth.uid())));
alter policy vibes_all on public.vibe_checks
  using ((((select auth.uid()) = from_user) OR ((select auth.uid()) = to_user)));
alter policy vibes_writer_only on public.vibe_checks
  using ((from_user = (select auth.uid())))
  with check ((from_user = (select auth.uid())));

create index if not exists blocks_blocked_idx on public.blocks (blocked);
create index if not exists glow_resonances_user_idx on public.glow_resonances (user_id);
create index if not exists matches_user_b_idx on public.matches (user_b);
create index if not exists pulse_room_messages_sender_idx on public.pulse_room_messages (sender_id);
create index if not exists pulse_rooms_creator_idx on public.pulse_rooms (creator_id);
create index if not exists reports_reported_idx on public.reports (reported_id);
create index if not exists spot_checkins_user_idx on public.spot_checkins (user_id);
create index if not exists spot_nights_created_by_idx on public.spot_nights (created_by);
create index if not exists spot_nights_room_idx on public.spot_nights (room_id);
create index if not exists spot_reports_user_idx on public.spot_reports (user_id);
create index if not exists spot_votes_user_idx on public.spot_votes (user_id);
create index if not exists spots_created_by_idx on public.spots (created_by);
create index if not exists spots_reviewed_by_idx on public.spots (reviewed_by);
create index if not exists trio_requests_initiator_idx on public.trio_requests (initiator_id);
create index if not exists vibe_checks_to_user_idx on public.vibe_checks (to_user);
create index if not exists video_reports_reporter_idx on public.video_reports (reporter_id);

drop index if exists public.profile_views_viewed_id_viewed_at_idx;
