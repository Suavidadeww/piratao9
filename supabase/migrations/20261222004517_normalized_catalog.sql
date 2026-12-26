-- PostgreSQL 15+. Keep the original rows outside the API until verified.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon,authenticated;
alter table public.titles set schema private;
alter table private.titles rename to legacy_titles;
revoke all on private.legacy_titles from anon,authenticated,public;

create type public.content_status as enum ('rascunho','publicado','agendado','arquivado');
create domain public.short_text as text check(length(trim(value)) between 1 and 240 and value !~ '[<>[:cntrl:]]');
create domain public.media_url as text check(
 length(value)<=2048 and value !~ '[[:space:]<>"]' and strpos(value,chr(92))=0
 and (value ~ '^https://[a-zA-Z0-9.-]+(:[0-9]{1,5})?(/[^[:space:]]*)?$'
 or (value ~ '^/[a-zA-Z0-9_./-]+$' and value !~ '^//|[.][.]')));

create function private.touch() returns trigger language plpgsql set search_path='' as $$
begin
 new.created_at := case when tg_op='INSERT' then now() else old.created_at end;
 new.updated_at := clock_timestamp();
 return new;
end $$;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name public.short_text, active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public,anon,authenticated;
create trigger touch before insert or update on public.profiles for each row execute function private.touch();

create table public.movies (
  id text primary key check(id ~ '^[a-z0-9-]{1,160}$'),
  title public.short_text not null,
  synopsis text not null check(length(trim(synopsis)) between 1 and 8000 and synopsis !~ '[<>]'),
  year int not null check(year between 1888 and 2200),
  release_date date,
  duration public.short_text not null,
  score numeric(3,1) not null default 0 check(score between 0 and 10),
  votes int not null default 0 check(votes>=0),
  age text not null default 'ND' check(age in ('ND','L','10','12','14','16','18')),
  poster public.media_url not null,
  backdrop public.media_url not null,
  logo public.media_url,
  position int not null default 0 check(position>=0),
  featured int not null default 0 check(featured>=0),
  status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.movies enable row level security;
revoke all on public.movies from public,anon,authenticated;
create trigger touch before insert or update on public.movies for each row execute function private.touch();
create index movies_feed on public.movies(status,position,id);
create index movies_date on public.movies(release_date desc);

create table public.series (
  id text primary key check(id ~ '^[a-z0-9-]{1,160}$'),
  title public.short_text not null,
  synopsis text not null check(length(trim(synopsis)) between 1 and 8000 and synopsis !~ '[<>]'),
  year int not null check(year between 1888 and 2200),
  release_date date,
  duration public.short_text not null,
  score numeric(3,1) not null default 0 check(score between 0 and 10),
  votes int not null default 0 check(votes>=0),
  age text not null default 'ND' check(age in ('ND','L','10','12','14','16','18')),
  poster public.media_url not null,
  backdrop public.media_url not null,
  logo public.media_url,
  position int not null default 0 check(position>=0),
  featured int not null default 0 check(featured>=0),
  status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.series enable row level security;
revoke all on public.series from public,anon,authenticated;
create trigger touch before insert or update on public.series for each row execute function private.touch();
create index series_feed on public.series(status,position,id);
create index series_date on public.series(release_date desc);

create table public.seasons (
  id uuid primary key default gen_random_uuid(), series_id text not null references public.series on delete cascade,
  number int not null check(number>=0), title public.short_text, unique(series_id,number), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.seasons enable row level security;
revoke all on public.seasons from public,anon,authenticated;
create trigger touch before insert or update on public.seasons for each row execute function private.touch();

create table public.episodes (
  id uuid primary key default gen_random_uuid(), season_id uuid not null references public.seasons on delete cascade,
  number int not null check(number>0), title public.short_text not null, unique(season_id,number),
  synopsis text check(length(synopsis)<=8000 and synopsis !~ '[<>]'), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.episodes enable row level security;
revoke all on public.episodes from public,anon,authenticated;
create trigger touch before insert or update on public.episodes for each row execute function private.touch();

create table public.genres (
  id uuid primary key default gen_random_uuid(), name public.short_text unique not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.genres enable row level security;
revoke all on public.genres from public,anon,authenticated;
create trigger touch before insert or update on public.genres for each row execute function private.touch();

create table public.content_genres (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1),
  genre_id uuid not null references public.genres on delete cascade,
  position int not null default 0 check(position>=0),
  unique nulls not distinct(movie_id,series_id,episode_id,genre_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.content_genres enable row level security;
revoke all on public.content_genres from public,anon,authenticated;
create trigger touch before insert or update on public.content_genres for each row execute function private.touch();
create index content_genres_movie_id on public.content_genres(movie_id) where movie_id is not null;
create index content_genres_series_id on public.content_genres(series_id) where series_id is not null;
create index content_genres_episode_id on public.content_genres(episode_id) where episode_id is not null;

create table public.trailers (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), youtube_id text not null check(youtube_id ~ '^[a-zA-Z0-9_-]{11}$'),
  label public.short_text, position int not null default 1 check(position>=0), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.trailers enable row level security;
revoke all on public.trailers from public,anon,authenticated;
create trigger touch before insert or update on public.trailers for each row execute function private.touch();
create index trailers_movie_id on public.trailers(movie_id) where movie_id is not null;
create unique index trailers_primary_movie_id on public.trailers(movie_id) where position=0;
create index trailers_series_id on public.trailers(series_id) where series_id is not null;
create unique index trailers_primary_series_id on public.trailers(series_id) where position=0;
create index trailers_episode_id on public.trailers(episode_id) where episode_id is not null;
create unique index trailers_primary_episode_id on public.trailers(episode_id) where position=0;

create table public.players (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), url public.media_url not null, label public.short_text,
  position int not null default 1 check(position>=0), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.players enable row level security;
revoke all on public.players from public,anon,authenticated;
create trigger touch before insert or update on public.players for each row execute function private.touch();
create index players_movie_id on public.players(movie_id) where movie_id is not null;
create unique index players_primary_movie_id on public.players(movie_id) where position=0;
create index players_series_id on public.players(series_id) where series_id is not null;
create unique index players_primary_series_id on public.players(series_id) where position=0;
create index players_episode_id on public.players(episode_id) where episode_id is not null;
create unique index players_primary_episode_id on public.players(episode_id) where position=0;

create table public.custom_buttons (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), label public.short_text not null, url public.media_url not null,
  position int not null default 1 check(position>=0), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.custom_buttons enable row level security;
revoke all on public.custom_buttons from public,anon,authenticated;
create trigger touch before insert or update on public.custom_buttons for each row execute function private.touch();
create index custom_buttons_movie_id on public.custom_buttons(movie_id) where movie_id is not null;
create index custom_buttons_series_id on public.custom_buttons(series_id) where series_id is not null;
create index custom_buttons_episode_id on public.custom_buttons(episode_id) where episode_id is not null;

create table public.banners (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), image public.media_url not null, position int not null default 0 check(position>=0), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.banners enable row level security;
revoke all on public.banners from public,anon,authenticated;
create trigger touch before insert or update on public.banners for each row execute function private.touch();
create index banners_movie_id on public.banners(movie_id) where movie_id is not null;
create index banners_series_id on public.banners(series_id) where series_id is not null;
create index banners_episode_id on public.banners(episode_id) where episode_id is not null;

create table public.advertisements (
  id uuid primary key default gen_random_uuid(), label public.short_text not null, slot public.short_text not null, image public.media_url not null,
  url public.media_url not null, expires_at timestamptz, status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.advertisements enable row level security;
revoke all on public.advertisements from public,anon,authenticated;
create trigger touch before insert or update on public.advertisements for each row execute function private.touch();

create table public.site_settings (
  id uuid primary key default gen_random_uuid(), key text not null unique check(key in ('logo','site_name','description','support_url')),
  value text not null check(length(trim(value)) between 1 and 2048 and value !~ '[<>]'),
  check(case when key in ('logo','support_url') then value::public.media_url is not null else true end), status public.content_status not null default 'rascunho',
  publish_at timestamptz,
  check (status <> 'agendado' or publish_at is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public,anon,authenticated;
create trigger touch before insert or update on public.site_settings for each row execute function private.touch();

create table public.content_reports (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), message text not null check(length(trim(message)) between 1 and 2000 and message !~ '[<>]'),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from public,anon,authenticated;
create trigger touch before insert or update on public.content_reports for each row execute function private.touch();
create index content_reports_movie_id on public.content_reports(movie_id) where movie_id is not null;
create index content_reports_series_id on public.content_reports(series_id) where series_id is not null;
create index content_reports_episode_id on public.content_reports(episode_id) where episode_id is not null;

create table public.analytics_events (
  id uuid primary key default gen_random_uuid(), movie_id text references public.movies on delete cascade,
  series_id text references public.series on delete cascade,
  episode_id uuid references public.episodes on delete cascade,
  check (num_nonnulls(movie_id,series_id,episode_id)=1), event text not null check(event in ('view','play','complete','favorite')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.analytics_events enable row level security;
revoke all on public.analytics_events from public,anon,authenticated;
create trigger touch before insert or update on public.analytics_events for each row execute function private.touch();
create index analytics_events_movie_id on public.analytics_events(movie_id) where movie_id is not null;
create index analytics_events_series_id on public.analytics_events(series_id) where series_id is not null;
create index analytics_events_episode_id on public.analytics_events(episode_id) where episode_id is not null;

create table public.import_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users on delete set null default auth.uid(),
  source public.short_text not null, result text not null check(result in ('running','success','error')),
  total int not null default 0 check(total>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.import_logs enable row level security;
revoke all on public.import_logs from public,anon,authenticated;
create trigger touch before insert or update on public.import_logs for each row execute function private.touch();

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(), actor_id uuid, action text not null check(action in ('INSERT','UPDATE','DELETE')),
  resource text not null, record_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public,anon,authenticated;
create trigger touch before insert or update on public.admin_audit_logs for each row execute function private.touch();

create index cg_genre on public.content_genres(genre_id);
create index audit_actor on public.admin_audit_logs(actor_id,created_at desc);
create index import_actor on public.import_logs(actor_id,created_at desc);
create index events_date on public.analytics_events(created_at desc);
create index reports_open on public.content_reports(created_at) where not resolved;
create index ad_slot on public.advertisements(slot,status);
create index banner_position on public.banners(status,position);

insert into public.profiles(id) select user_id from public.admins;
create function private.provision_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id) values(new.user_id) on conflict do nothing;
 return new;
end $$;
revoke execute on function private.provision_profile() from public,anon,authenticated;
create trigger provision_profile after insert on public.admins for each row execute function private.provision_profile();

create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.admins a join public.profiles p on p.id=a.user_id
 where p.active and a.user_id=auth.uid())
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon,authenticated;
alter policy own_admin_membership on public.admins using(user_id=(select auth.uid()) and (select private.is_admin()));

create function private.live(s public.content_status, at_time timestamptz) returns boolean
language sql stable set search_path='' as $$
 select s='publicado' or (s='agendado' and at_time<=now())
$$;

grant select on public.profiles to authenticated;
create policy authorized on public.profiles for select to authenticated
 using ((select private.is_admin()));
grant select,insert,update,delete on public.movies to authenticated;
create policy authorized on public.movies for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.movies to anon;
create policy published_only on public.movies for select to anon,authenticated
 using (private.live(status,publish_at));

grant select,insert,update,delete on public.series to authenticated;
create policy authorized on public.series for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.series to anon;
create policy published_only on public.series for select to anon,authenticated
 using (private.live(status,publish_at));

grant select,insert,update,delete on public.seasons to authenticated;
create policy authorized on public.seasons for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.seasons to anon;
create policy published_only on public.seasons for select to anon,authenticated
 using (private.live(status,publish_at) and exists(select from public.series s where s.id=series_id));

grant select,insert,update,delete on public.episodes to authenticated;
create policy authorized on public.episodes for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.episodes to anon;
create policy published_only on public.episodes for select to anon,authenticated
 using (private.live(status,publish_at) and exists(select from public.seasons s where s.id=season_id));

grant select,insert,update,delete on public.genres to authenticated;
create policy authorized on public.genres for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.genres to anon;
create policy published_only on public.genres for select to anon,authenticated
 using (exists(select from public.content_genres c where c.genre_id=genres.id));

grant select,insert,update,delete on public.content_genres to authenticated;
create policy authorized on public.content_genres for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.content_genres to anon;
create policy published_only on public.content_genres for select to anon,authenticated
 using ((exists(select from public.movies m where m.id=movie_id)
 or exists(select from public.series s where s.id=series_id)
 or exists(select from public.episodes e where e.id=episode_id)));

grant select,insert,update,delete on public.trailers to authenticated;
create policy authorized on public.trailers for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.trailers to anon;
create policy published_only on public.trailers for select to anon,authenticated
 using (private.live(status,publish_at) and (exists(select from public.movies m where m.id=movie_id)
 or exists(select from public.series s where s.id=series_id)
 or exists(select from public.episodes e where e.id=episode_id)));

grant select,insert,update,delete on public.players to authenticated;
create policy authorized on public.players for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.players to anon;
create policy published_only on public.players for select to anon,authenticated
 using (private.live(status,publish_at) and (exists(select from public.movies m where m.id=movie_id)
 or exists(select from public.series s where s.id=series_id)
 or exists(select from public.episodes e where e.id=episode_id)));

grant select,insert,update,delete on public.custom_buttons to authenticated;
create policy authorized on public.custom_buttons for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.custom_buttons to anon;
create policy published_only on public.custom_buttons for select to anon,authenticated
 using (private.live(status,publish_at) and (exists(select from public.movies m where m.id=movie_id)
 or exists(select from public.series s where s.id=series_id)
 or exists(select from public.episodes e where e.id=episode_id)));

grant select,insert,update,delete on public.banners to authenticated;
create policy authorized on public.banners for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.banners to anon;
create policy published_only on public.banners for select to anon,authenticated
 using (private.live(status,publish_at) and (exists(select from public.movies m where m.id=movie_id)
 or exists(select from public.series s where s.id=series_id)
 or exists(select from public.episodes e where e.id=episode_id)));

grant select,insert,update,delete on public.advertisements to authenticated;
create policy authorized on public.advertisements for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.advertisements to anon;
create policy published_only on public.advertisements for select to anon,authenticated
 using (private.live(status,publish_at) and (expires_at is null or expires_at>now()));

grant select,insert,update,delete on public.site_settings to authenticated;
create policy authorized on public.site_settings for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.site_settings to anon;
create policy published_only on public.site_settings for select to anon,authenticated
 using (private.live(status,publish_at));

grant select,insert,update,delete on public.content_reports to authenticated;
create policy authorized on public.content_reports for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select,insert,update,delete on public.analytics_events to authenticated;
create policy authorized on public.analytics_events for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select,insert,update,delete on public.import_logs to authenticated;
create policy authorized on public.import_logs for all to authenticated
 using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.admin_audit_logs to authenticated;
create policy authorized on public.admin_audit_logs for select to authenticated
 using ((select private.is_admin()));

create view public.titles with (security_invoker=true) as
select c.*,private.live(c.status,c.publish_at) published,
 array(select g.name::text from public.content_genres cg join public.genres g on g.id=cg.genre_id
 where cg.movie_id=c.mid or cg.series_id=c.sid order by cg.position,g.name) genres,
 (select youtube_id from public.trailers t where (t.movie_id=c.mid or t.series_id=c.sid) and t.position=0) trailer,
 (select url from public.players p where p.movie_id=c.mid and p.position=0) video,
 coalesce((select jsonb_agg(jsonb_build_object('title',e.title,'url',p.url) order by e.number)
 from public.seasons s join public.episodes e on e.season_id=s.id
 join public.players p on p.episode_id=e.id and p.position=0
 where s.series_id=c.sid and s.number=1),'[]'::jsonb) episodes
from (
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'filme'::text kind,id mid,null::text sid from public.movies
 union all
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'serie'::text kind,null::text mid,id sid from public.series
) c;
revoke all on public.titles from public,anon,authenticated;
grant select on public.titles to anon,authenticated;
grant insert,update,delete on public.titles to authenticated;

create table private.slugs(id text primary key);
create function private.claim_slug() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then delete from private.slugs where id=old.id;return old;end if;
 if tg_op='UPDATE' then
  if old.id<>new.id then raise exception 'Identificador imutável'; end if;
 else insert into private.slugs values(new.id);end if;
 return new;
end $$;
revoke all on function private.claim_slug() from public,anon,authenticated;
create trigger slug after insert or update of id or delete on public.movies for each row execute function private.claim_slug();
create trigger slug after insert or update of id or delete on public.series for each row execute function private.claim_slug();

create function private.write_title() returns trigger language plpgsql security invoker set search_path='' as $$
declare
 m text; s text; g text; gid uuid; season uuid; ep uuid; part jsonb; n int:=0;
begin
 if current_user in ('anon','authenticated') and not private.is_admin() then
  raise insufficient_privilege using message='Acesso restrito';
 end if;
 if tg_op='DELETE' then
  if old.kind='filme' then delete from public.movies where id=old.id;
  else delete from public.series where id=old.id;end if;
  return old;
 end if;
 if tg_op='UPDATE' and (old.id<>new.id or old.kind<>new.kind) then raise exception 'Tipo e identificador imutáveis';end if;
 new.status:=coalesce(new.status,case when new.published then 'publicado'::public.content_status else 'rascunho' end);
 new.published:=private.live(new.status,new.publish_at);
 if new.kind='filme' then m:=new.id;
 elsif new.kind='serie' then s:=new.id;
 else raise exception 'Tipo inválido';end if;
 if coalesce(cardinality(new.genres),0) not between 1 and 40 or jsonb_typeof(new.episodes)<>'array' or jsonb_array_length(new.episodes)>500 then
  raise exception 'Lista inválida';
 end if;
 if m is not null then
  if tg_op='INSERT' then
   insert into public.movies(id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at) values (new.id,new.title,new.year,new.duration,new.age,new.score,new.synopsis,new.poster,new.backdrop,new.logo,new.position,new.featured,new.release_date,new.votes,new.status,new.publish_at);
  else
   update public.movies set title=new.title,
    year=new.year,
    duration=new.duration,
    age=new.age,
    score=new.score,
    synopsis=new.synopsis,
    poster=new.poster,
    backdrop=new.backdrop,
    logo=new.logo,
    position=new.position,
    featured=new.featured,
    release_date=new.release_date,
    votes=new.votes,
    status=new.status,
    publish_at=new.publish_at where id=old.id;
  end if;
 end if;
 if s is not null then
  if tg_op='INSERT' then
   insert into public.series(id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at) values (new.id,new.title,new.year,new.duration,new.age,new.score,new.synopsis,new.poster,new.backdrop,new.logo,new.position,new.featured,new.release_date,new.votes,new.status,new.publish_at);
  else
   update public.series set title=new.title,
    year=new.year,
    duration=new.duration,
    age=new.age,
    score=new.score,
    synopsis=new.synopsis,
    poster=new.poster,
    backdrop=new.backdrop,
    logo=new.logo,
    position=new.position,
    featured=new.featured,
    release_date=new.release_date,
    votes=new.votes,
    status=new.status,
    publish_at=new.publish_at where id=old.id;
  end if;
 end if;
 if tg_op='INSERT' or old.genres is distinct from new.genres then
  delete from public.content_genres where movie_id=m or series_id=s;
  foreach g in array new.genres loop
   g:=trim(g);
   insert into public.genres(name) values(g) on conflict(name) do nothing;
   select id into gid from public.genres where name=g;
   insert into public.content_genres(movie_id,series_id,genre_id,position) values(m,s,gid,n);
   n:=n+1;
  end loop;
 end if;
 if tg_op='INSERT' or old.trailer is distinct from new.trailer then
  delete from public.trailers where (movie_id=m or series_id=s) and position=0;
  if new.trailer is not null then
   insert into public.trailers(movie_id,series_id,youtube_id,position,status) values(m,s,new.trailer,0,'publicado');
  end if;
 end if;
 if m is not null and (tg_op='INSERT' or old.video is distinct from new.video) then
  delete from public.players where movie_id=m and position=0;
  if new.video is not null then
   insert into public.players(movie_id,url,position,status) values(m,new.video,0,'publicado');
  end if;
 end if;
 if s is not null and (tg_op='INSERT' or old.episodes is distinct from new.episodes) and
 (jsonb_array_length(new.episodes)>0 or tg_op='UPDATE') then
  insert into public.seasons(series_id,number,status) values(s,1,'publicado') on conflict do nothing;
  select id into season from public.seasons where series_id=s and number=1;
  n:=0;
  for part in select jsonb_array_elements(new.episodes) loop
   n:=n+1;
   insert into public.episodes(season_id,number,title,status) values(season,n,part->>'title','publicado')
   on conflict(season_id,number) do update set title=excluded.title returning id into ep;
   insert into public.players(episode_id,url,position,status) values(ep,part->>'url',0,'publicado')
   on conflict(episode_id) where position=0 do update set url=excluded.url;
  end loop;
  delete from public.players p using public.episodes e where p.episode_id=e.id and e.season_id=season
   and e.number>n and p.position=0;
 end if;
 return new;
end $$;
create trigger adapt_titles instead of insert or update or delete on public.titles
 for each row execute function private.write_title();

insert into public.titles(id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,kind,genres,trailer,video,episodes,published)
select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,kind,genres,trailer,video,episodes,published from private.legacy_titles;
