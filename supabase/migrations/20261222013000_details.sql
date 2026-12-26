alter table public.title_credits add column original_title public.short_text,add column release_status public.short_text,
 add column platforms jsonb not null default '[]' check(jsonb_typeof(platforms)='array' and jsonb_array_length(platforms)<=40);
alter table public.episodes add column still public.media_url;
create or replace view public.titles with (security_invoker=true) as
select c.*,private.live(c.status,c.publish_at) published,
 array(select g.name::text from public.content_genres cg join public.genres g on g.id=cg.genre_id
 where cg.movie_id=c.mid or cg.series_id=c.sid order by cg.position,g.name) genres,
 (select youtube_id from public.trailers t where (t.movie_id=c.mid or t.series_id=c.sid) and t.position=0) trailer,
 (select url from public.players p where p.movie_id=c.mid and p.position=0) video,
 coalesce((select jsonb_agg(jsonb_build_object('title',e.title,'url',p.url) order by e.number)
 from public.seasons s join public.episodes e on e.season_id=s.id
 join public.players p on p.episode_id=e.id and p.position=0
 where s.series_id=c.sid and s.number=1),'[]'::jsonb) episodes,coalesce(cr.cast_names,'{}')::text[] cast_names,coalesce(cr.directors,'{}')::text[] directors,cr.rankings,
 cr.original_title,cr.release_status,cr.platforms,
 array(select e.id from public.seasons s join public.episodes e on e.season_id=s.id
 where s.series_id=c.sid and exists(select from public.players p where p.episode_id=e.id and private.live(p.status,p.publish_at))
 and private.live(s.status,s.publish_at) and private.live(e.status,e.publish_at)
 order by s.number=0,s.number,e.number) playable_ids,
 (select p.url from public.players p where (p.movie_id=c.mid or p.series_id=c.sid)
 and private.live(p.status,p.publish_at) order by p.position,p.id limit 1) main_source
from (
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'filme'::text kind,id mid,null::text sid from public.movies
 union all
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'serie'::text kind,null::text mid,id sid from public.series
) c left join public.title_credits cr on cr.movie_id=c.mid or cr.series_id=c.sid;


create function private.save_details() returns trigger language plpgsql set search_path='' as $$
declare link jsonb;
begin
 if tg_op='UPDATE' and (new.original_title,new.release_status,new.platforms) is not distinct from (old.original_title,old.release_status,old.platforms) then return new;end if;
 for link in select jsonb_array_elements(new.platforms) loop
  if jsonb_typeof(link->'name') is distinct from 'string' or jsonb_typeof(link->'url') is distinct from 'string'
  or (link->>'name')::public.short_text is null or (link->>'url')::public.media_url !~ '^https://' then raise exception 'Plataforma inválida';end if;
 end loop;
 update public.title_credits set original_title=new.original_title,release_status=new.release_status,platforms=coalesce(new.platforms,'[]')
 where movie_id=new.id or series_id=new.id;
 return new;
end $$;
create trigger details instead of insert or update on public.titles for each row execute function private.save_details();

create view public.episode_guide with(security_invoker=true) as
select e.id,e.number,e.title,e.synopsis,e.air_date,e.runtime,e.still,s.series_id,s.number as season,s.title as season_name,
 (select p.url from public.players p where p.episode_id=e.id and private.live(p.status,p.publish_at)
 order by p.position,p.id limit 1) as url
from public.seasons s join public.episodes e on e.season_id=s.id
where private.live(s.status,s.publish_at) and private.live(e.status,e.publish_at);
grant select on public.episode_guide to anon,authenticated;

-- Keep the original atomic importer and its advisory lock inside the new transaction.
alter function public.tmdb_apply(jsonb,boolean) set schema private;
revoke execute on function private.tmdb_apply(jsonb,boolean) from service_role;
create function public.tmdb_apply(payload jsonb,auto_publish boolean) returns text language plpgsql security definer set search_path='' as $$
declare slug text; previous jsonb; k text:=payload->>'kind'; ext bigint:=(payload->>'id')::bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(k||ext,0));
 select snapshot into previous from private.tmdb_sources where kind=k and tmdb_id=ext;
 slug:=private.tmdb_apply(payload,auto_publish);
 update public.title_credits set
 original_title=case when original_title is not distinct from (previous->>'original_title') then payload->>'original_title' else original_title end,
 release_status=case when release_status is not distinct from (previous->>'release_status') then payload->>'release_status' else release_status end
 where movie_id=slug or series_id=slug;
 if k='tv' then
 update public.episodes e set still=part->>'still'
 from jsonb_array_elements(payload->'seasons') se cross join lateral jsonb_array_elements(se->'episodes') part
 where e.tmdb_id=(part->>'id')::bigint and e.still is null and part->>'still' is not null
 and exists(select from public.seasons s where s.id=e.season_id and s.series_id=slug);
 end if;
 return slug;
end $$;
revoke all on function public.tmdb_apply(jsonb,boolean) from public,anon,authenticated;
grant execute on function public.tmdb_apply(jsonb,boolean) to service_role;

alter table public.custom_buttons drop constraint custom_buttons_check,
 add column page_path text check(page_path ~ '^/[a-z0-9/-]{0,400}$'),
 add column icon text not null default 'link' check(icon in ('link','play','ticket','star','globe','info','tv','gift')),
 add column color text not null default '#7C3AED' check(color ~ '^#[a-fA-F0-9]{6}$'),
 add column behavior text not null default 'new' check(behavior in ('new','same','copy')),
 add constraint one_destination check(num_nonnulls(movie_id,series_id,episode_id,page_path)=1);
create index custom_buttons_page on public.custom_buttons(page_path,position);
create policy published_page on public.custom_buttons for select to anon,authenticated
 using (page_path is not null and private.live(status,publish_at));

create table private.report_limits(bucket text primary key, started timestamptz not null, amount int not null);
alter table private.report_limits enable row level security;
create function public.report_problem(slug text,description text) returns void language plpgsql security definer set search_path='' as $$
declare m text;s text; n int; client text;
begin
 if description is null or length(trim(description)) not between 3 and 2000 or description ~ '[<>]' then raise exception 'Mensagem inválida'; end if;
 select mid,sid into m,s from public.titles where id=slug and published;
 if not found then raise exception 'Título indisponível';end if;
 client:=coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip','unknown');
 delete from private.report_limits where started<now()-interval '1 hour';
 insert into private.report_limits as r values(md5(client||date_trunc('hour',now())::text),now(),1)
 on conflict(bucket) do update set amount=r.amount+1 returning amount into n;
 if n>10 then raise sqlstate 'PT429' using message='Limite de relatos atingido';end if;
 insert into public.content_reports(movie_id,series_id,message) values(m,s,trim(description));
end $$;
revoke all on function public.report_problem(text,text) from public;
grant execute on function public.report_problem(text,text) to anon,authenticated;
