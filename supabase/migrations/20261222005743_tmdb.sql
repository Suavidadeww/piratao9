create table public.tmdb_ranks(
 kind text not null,tmdb_id bigint not null,category text check(category in ('popular','day','week')),
 position integer not null,expires timestamptz not null,primary key(kind,tmdb_id,category)
);
alter table public.tmdb_ranks enable row level security;
revoke all on public.tmdb_ranks from public,anon,authenticated;
grant select,insert,update on public.tmdb_ranks to service_role;
create table public.title_credits(
 rankings jsonb not null default '{}',
 movie_id text unique references public.movies on delete cascade,
 series_id text unique references public.series on delete cascade,
 id uuid primary key default gen_random_uuid(),
 cast_names public.short_text[] not null default '{}', directors public.short_text[] not null default '{}',
 check(num_nonnulls(movie_id,series_id)=1)
);
alter table public.title_credits enable row level security;
revoke all on public.title_credits from public,anon,authenticated;
grant select on public.title_credits to anon, authenticated;
grant insert,update,delete on public.title_credits to authenticated;
create trigger p9_audit after insert or update or delete on public.title_credits for each row execute function private.audit_change();
create policy visible on public.title_credits for select using(
 exists(select from public.movies where id=movie_id) or exists(select from public.series where id=series_id));
create policy edit on public.title_credits for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create or replace view public.titles with (security_invoker=true) as
select c.*,private.live(c.status,c.publish_at) published,
 array(select g.name::text from public.content_genres cg join public.genres g on g.id=cg.genre_id
 where cg.movie_id=c.mid or cg.series_id=c.sid order by cg.position,g.name) genres,
 (select youtube_id from public.trailers t where (t.movie_id=c.mid or t.series_id=c.sid) and t.position=0) trailer,
 (select url from public.players p where p.movie_id=c.mid and p.position=0) video,
 coalesce((select jsonb_agg(jsonb_build_object('title',e.title,'url',p.url) order by e.number)
 from public.seasons s join public.episodes e on e.season_id=s.id
 join public.players p on p.episode_id=e.id and p.position=0
 where s.series_id=c.sid and s.number=1),'[]'::jsonb) episodes,coalesce(cr.cast_names,'{}')::text[] cast_names,coalesce(cr.directors,'{}')::text[] directors,cr.rankings
from (
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'filme'::text kind,id mid,null::text sid from public.movies
 union all
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'serie'::text kind,null::text mid,id sid from public.series
) c left join public.title_credits cr on cr.movie_id=c.mid or cr.series_id=c.sid;

create function private.save_credits() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.cast_names is not distinct from old.cast_names and new.directors is not distinct from old.directors then return new;end if;
 if new.kind='filme' then
 insert into public.title_credits(movie_id,cast_names,directors) values(new.id,coalesce(new.cast_names,'{}'),coalesce(new.directors,'{}'))
 on conflict(movie_id) do update set cast_names=excluded.cast_names,directors=excluded.directors;
 else
 insert into public.title_credits(series_id,cast_names,directors) values(new.id,coalesce(new.cast_names,'{}'),coalesce(new.directors,'{}'))
 on conflict(series_id) do update set cast_names=excluded.cast_names,directors=excluded.directors;
 end if;
 return new;
end $$;
create trigger credits instead of insert or update on public.titles for each row execute function private.save_credits();

alter table public.episodes add column tmdb_id bigint unique, add column runtime int check(runtime>=0), add column air_date date, add column directors public.short_text[];
alter table public.seasons add column tmdb_id bigint unique;
alter table public.import_logs add column detail text;
create index import_recent on public.import_logs(created_at desc);
create table private.tmdb_sources(
 kind text check(kind in ('movie','tv')), tmdb_id bigint check(tmdb_id>0),
 movie_id text unique references public.movies on delete cascade,
 series_id text unique references public.series on delete cascade,
 check(num_nonnulls(movie_id,series_id)=1 and (kind='movie')=(movie_id is not null)),
 snapshot jsonb not null,locked text[] not null default '{}', primary key(kind,tmdb_id)
);
alter table private.tmdb_sources enable row level security;
create function public.tmdb_apply(payload jsonb,auto_publish boolean) returns text
language plpgsql security definer set search_path='' as $$
declare
 k text:=payload->>'kind'; external_id bigint:=(payload->>'id')::bigint;
 movie boolean:=k='movie'; slug text; src private.tmdb_sources; current_row jsonb;
 incoming jsonb:=(payload-'seasons')||jsonb_build_object('trailer',payload#>>'{trailers,0}');
 merged jsonb:=incoming; key text; rec public.titles; season jsonb; ep jsonb; season_key uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(k||external_id,0));
 select * into src from private.tmdb_sources where kind=k and tmdb_id=external_id;
 slug:=coalesce(src.movie_id,src.series_id);
 if slug is null then
  -- Legacy catalog slugs use a numeric TMDB prefix.
  select id into slug from public.titles where kind=case when movie then 'filme' else 'serie' end
   and split_part(id,'-',1)=external_id::text order by id limit 1;
  src.locked:='{}';
 end if;
 if slug is not null then
  if movie then perform from public.movies where id=slug for update;
  else perform from public.series where id=slug for update; end if;
  select to_jsonb(t) into strict current_row from public.titles t where id=slug;
  foreach key in array array['title','synopsis','duration','year','release_date','age','votes','score','poster','backdrop','genres','trailer','cast_names','directors'] loop
   if key=any(src.locked) or (src.snapshot is null and key not in ('cast_names','directors') )
      or (src.snapshot is null and current_row->key<>'[]'::jsonb)
      or (src.snapshot is not null and current_row->key is distinct from src.snapshot->key) then
    merged:=jsonb_set(merged,array[key],current_row->key);
    if not key=any(src.locked) then src.locked:=array_append(src.locked,key);end if;
   end if;
  end loop;
 end if;
 rec:=jsonb_populate_record(null::public.titles,merged-'id'-'kind');
 if slug is null then
  slug:='tmdb-'||k||'-'||external_id;
  insert into public.titles(id,kind,title,synopsis,duration,year,release_date,age,votes,score,poster,backdrop,genres,trailer,cast_names,directors,episodes,position,featured,status)
  values(slug,case when movie then 'filme' else 'serie' end,rec.title,rec.synopsis,rec.duration,rec.year,rec.release_date,rec.age,rec.votes,rec.score,rec.poster,rec.backdrop,rec.genres,rec.trailer,rec.cast_names,rec.directors,'[]',0,0,
   case when auto_publish then 'publicado'::public.content_status else 'rascunho' end);
 else
  update public.titles set title=rec.title,synopsis=rec.synopsis,duration=rec.duration,year=rec.year,release_date=rec.release_date,
  age=rec.age,votes=rec.votes,score=rec.score,poster=rec.poster,backdrop=rec.backdrop,genres=rec.genres,trailer=rec.trailer,
  cast_names=rec.cast_names,directors=rec.directors where id=slug;
 end if;
 insert into private.tmdb_sources(kind,tmdb_id,movie_id,series_id,snapshot,locked)
 values(k,external_id,case when movie then slug end,case when not movie then slug end,incoming,src.locked)
 on conflict(kind,tmdb_id) do update set snapshot=excluded.snapshot,locked=excluded.locked;
 update public.title_credits set rankings=coalesce((
 select jsonb_object_agg(category,jsonb_build_object('position',position,'expires',expires)) from public.tmdb_ranks
 where kind=k and tmdb_id=external_id and expires>now()),'{}') where movie_id=slug or series_id=slug;
 insert into public.trailers(movie_id,series_id,youtube_id,position,status)
 select case when movie then slug end,case when not movie then slug end,v,i-1,'publicado'
 from jsonb_array_elements_text(payload->'trailers') with ordinality a(v,i)
 where i>1 and not exists(select from public.trailers where (movie_id=slug or series_id=slug) and youtube_id=v)
 and not coalesce(src.snapshot->'trailers' ? v,false);
 if not movie then
 for season in select jsonb_array_elements(payload->'seasons') loop
  insert into public.seasons(series_id,number,tmdb_id,title,status)
  values(slug,(season->>'number')::int,(season->>'id')::bigint,season->>'title','publicado') on conflict do nothing;
  select id into strict season_key from public.seasons where series_id=slug and number=(season->>'number')::int;
  for ep in select jsonb_array_elements(season->'episodes') loop
   insert into public.episodes(season_id,number,tmdb_id,title,synopsis,runtime,air_date,directors,status)
   values(season_key,(ep->>'number')::int,(ep->>'id')::bigint,ep->>'title',ep->>'synopsis',(ep->>'duration')::int,(ep->>'date')::date,array(select jsonb_array_elements_text(ep->'directors')),'publicado')
   on conflict(season_id,number) do nothing;
  end loop;
 end loop;
 end if;
 return slug;
end $$;
revoke all on function public.tmdb_apply(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.tmdb_apply(jsonb,boolean) to service_role;
