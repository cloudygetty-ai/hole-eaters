-- The tag layer from 20261216180000 duplicated profiles.details (structured interests) and was never used by the app.
drop function if exists public.nearby_available(double precision, double precision, int, text[]);
drop table if exists public.profile_tags;
drop function if exists public.profile_tags_cap();
drop table if exists public.tag_catalog;
