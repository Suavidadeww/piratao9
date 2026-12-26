create or replace view public.titles with (security_invoker=true) as
select c.id,c.title,c.year,c.duration,c.age,c.score,c.synopsis,c.poster,c.backdrop,c.logo,c.position,c.featured,c.release_date,c.votes,c.status,c.publish_at,c.kind,c.mid,c.sid,private.live(c.status,c.publish_at) published,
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
 and private.live(p.status,p.publish_at) and p.authorized and p.available order by p.position=0 desc,p.sort_order,p.position,p.id limit 1 ) main_source,
 (select uploaded_on from public.trailers tr where (tr.movie_id=c.mid or tr.series_id=c.sid) and tr.position=0 and private.live(tr.status,tr.publish_at)) trailer_date,
 c.created_at
from (
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'filme'::text kind,id mid,null::text sid,created_at from public.movies
 union all
 select id,title,year,duration,age,score,synopsis,poster,backdrop,logo,position,featured,release_date,votes,status,publish_at,'serie'::text kind,null::text mid,id sid,created_at from public.series
) c left join public.title_credits cr on cr.movie_id=c.mid or cr.series_id=c.sid;
