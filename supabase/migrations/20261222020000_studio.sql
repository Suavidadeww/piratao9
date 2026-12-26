-- All existing sources require explicit clearance before being served.
alter table public.players
 add column provider text not null default 'mp4' check(provider in ('mp4','hls','youtube','vimeo','iframe','external')),
 add column language public.short_text not null default 'pt-BR',
 add column quality public.short_text not null default 'Automática',
 add column sort_order int not null default 1 check(sort_order>=0),
 add column available boolean not null default true,
 add column authorized boolean not null default false,
 add column rights public.short_text,
 add column availability public.short_text,
 add column subtitles public.media_url,
 add constraint valid_source check(not authorized or (rights is not null and
 (subtitles is null or subtitles ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]vtt$') and
 case provider
 when 'mp4' then url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]mp4$'
 when 'hls' then url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]m3u8$'
 when 'youtube' then url ~ '^https://(www[.]youtube[.]com/watch[?]v=|youtu[.]be/|www[.]youtube-nocookie[.]com/embed/)[A-Za-z0-9_-]{11}$'
 when 'vimeo' then url ~ '^https://(vimeo[.]com/|player[.]vimeo[.]com/video/)[0-9]+$'
 when 'iframe' then url ~ '^https://iframe[.]mediadelivery[.]net/embed/[0-9]+/[a-f0-9-]{36}$'
 when 'external' then url ~ '^https://(www[.]netflix[.]com|www[.]disneyplus[.]com|www[.]primevideo[.]com|tv[.]apple[.]com|www[.]max[.]com|play[.]hbomax[.]com|globoplay[.]globo[.]com)/'
 else false end));
update public.players set sort_order=position;
create policy clearance on public.players as restrictive for select to anon,authenticated
using ((current_user='authenticated' and (select private.is_admin())) or (authorized and available));

create function private.switch_primary() returns trigger language plpgsql set search_path='' as $$
begin
 if new.position=0 and (tg_op='INSERT' or old.position<>0 or
 (old.movie_id,old.series_id,old.episode_id) is distinct from (new.movie_id,new.series_id,new.episode_id)) then
 perform pg_advisory_xact_lock(hashtextextended(tg_table_name||coalesce(new.movie_id,new.series_id,new.episode_id::text),0));
 execute format('update public.%I set position=1 where position=0 and id<>$1 and (movie_id=$2 or series_id=$3 or episode_id=$4)',tg_table_name)
 using new.id,new.movie_id,new.series_id,new.episode_id;
 end if;
 return new;
end $$;
create trigger choose_primary before insert or update on public.players for each row execute function private.switch_primary();
create trigger choose_primary before insert or update on public.trailers for each row execute function private.switch_primary();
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
 where s.series_id=c.sid and exists(select from public.players p where p.episode_id=e.id and private.live(p.status,p.publish_at) and p.authorized and p.available)
 and private.live(s.status,s.publish_at) and private.live(e.status,e.publish_at)
 order by s.number=0,s.number,e.number) playable_ids,
 (select p.url from public.players p where (p.movie_id=c.mid or p.series_id=c.sid)
 and private.live(p.status,p.publish_at) and p.authorized and p.available order by p.position=0 desc,p.sort_order,p.position,p.id limit 1) main_source
from (
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'filme'::text kind,id mid,null::text sid from public.movies
 union all
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'serie'::text kind,null::text mid,id sid from public.series
) c left join public.title_credits cr on cr.movie_id=c.mid or cr.series_id=c.sid;


create or replace view public.episode_guide with(security_invoker=true) as
select e.id,e.number,e.title,e.synopsis,e.air_date,e.runtime,e.still,s.series_id,s.number as season,s.title as season_name,
 (select p.url from public.players p where p.episode_id=e.id and private.live(p.status,p.publish_at) and p.authorized and p.available
 order by p.position=0 desc,p.sort_order,p.position,p.id limit 1) as url
from public.seasons s join public.episodes e on e.season_id=s.id
where private.live(s.status,s.publish_at) and private.live(e.status,e.publish_at);

alter table public.banners add column mobile_image public.media_url,add column title public.short_text,
 add column description text check(length(description)<=1000 and description !~ '[<>]'),
 add column expires_at timestamptz,add column cta public.short_text,add column destination public.media_url,
 add constraint banner_dates check(expires_at>publish_at);
create policy banner_dates on public.banners as restrictive for select to anon,authenticated using
 ((current_user='authenticated' and (select private.is_admin())) or ((expires_at is null or expires_at>now()) and (publish_at is null or publish_at<=now())));
create table public.advertisers(
 id uuid primary key default gen_random_uuid(),label public.short_text not null unique,contact public.short_text,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now());
alter table public.advertisers enable row level security;
revoke all on public.advertisers from public,anon,authenticated;
grant select,insert,update,delete on public.advertisers to authenticated;
create policy authorized on public.advertisers for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create trigger touch before insert or update on public.advertisers for each row execute function private.touch();
create trigger p9_audit after insert or update or delete on public.advertisers for each row execute function private.audit_change();
alter table public.advertisements add column advertiser_id uuid references public.advertisers on delete restrict,add constraint campaign_dates check(expires_at>publish_at) not valid;
create index campaign_owner on public.advertisements(advertiser_id);
create policy campaign_start on public.advertisements as restrictive for select to anon,authenticated using
 ((current_user='authenticated' and (select private.is_admin())) or publish_at is null or publish_at<=now());
alter table public.site_settings drop constraint site_settings_key_check,
 add constraint supported_keys check(key in ('logo','site_name','description','support_url','favicon','accent','action','instagram','facebook','contact','seo_title')),
 add constraint safe_settings check(case when key in ('favicon','instagram','facebook') then value::public.media_url is not null
 when key in ('accent','action') then value ~ '^#[0-9a-fA-F]{6}$' else true end);
alter table public.content_reports add column player_id uuid references public.players on delete set null,
 add column category text not null default 'outro' check(category in ('reproducao','remocao','indisponivel','outro'));
create index report_source on public.content_reports(player_id);
alter table public.analytics_events drop constraint analytics_events_check, drop constraint analytics_events_event_check,
 add column ad_id uuid references public.advertisements on delete cascade,
 add constraint event_target check(num_nonnulls(movie_id,series_id,episode_id,ad_id)=1 and
 ((ad_id is null and event in ('view','play','complete','favorite')) or (ad_id is not null and event in ('impression','click'))));
create index campaign_events on public.analytics_events(ad_id,event);
create index event_summary on public.analytics_events(event,movie_id,series_id);
create function public.record_event(target text,action text) returns void language plpgsql security definer set search_path='' as $$
declare n int; bucket_id text:='events-'||md5(coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip','unknown'));
begin
 insert into private.report_limits as r values(bucket_id,now(),1) on conflict(bucket) do update
 set amount=case when r.started<now()-interval '1 minute' then 1 else r.amount+1 end,
 started=case when r.started<now()-interval '1 minute' then now() else r.started end returning amount into n;
 if n>120 then return;end if;
 if action='view' then
 insert into public.analytics_events(movie_id,series_id,event)
 select mid,sid,action from public.titles where id=target and published;
 elsif action in ('click','impression') then
 insert into public.analytics_events(ad_id,event) select id,action from public.advertisements where id=target::uuid
 and private.live(status,publish_at) and (publish_at is null or publish_at<=now()) and (expires_at is null or expires_at>now());
 end if;
end $$;
revoke all on function public.record_event(text,text) from public;
grant execute on function public.record_event(text,text) to anon,authenticated;

create function public.send_report(slug text,description text,reason text,source_id uuid) returns void language plpgsql security definer set search_path='' as $$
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
 if source_id is not null and not exists(select from public.players p where p.id=source_id and p.authorized and p.available and private.live(p.status,p.publish_at)
 and (p.movie_id=m or p.series_id=s or exists(select from public.episode_guide g where g.id=p.episode_id and g.series_id=s))) then raise exception 'Fonte inválida';end if;
 insert into public.content_reports(movie_id,series_id,message,category,player_id) values(m,s,trim(description),reason,source_id);
end $$;
revoke all on function public.send_report(text,text,text,uuid) from public;
grant execute on function public.send_report(text,text,text,uuid) to anon,authenticated;



create view public.campaign_results with(security_invoker=true) as select ad_id,count(*) filter(where event='click') clicks,count(*) filter(where event='impression') impressions from public.analytics_events where ad_id is not null group by ad_id;
create view public.top_titles with(security_invoker=true) as select coalesce(movie_id,series_id) id,count(*) views from public.analytics_events where event='view' group by 1;
revoke all on public.top_titles,public.campaign_results from public,anon;
grant select on public.top_titles,public.campaign_results to authenticated;
