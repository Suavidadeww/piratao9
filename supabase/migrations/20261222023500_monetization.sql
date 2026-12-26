-- Direct campaigns. Keep existing analytics, retire the unverified ad event path.
alter table public.advertisements
 alter column image drop not null,alter column url drop not null,
 add column format text not null default 'banner' check(format in ('banner','responsive','card','sponsored','button','linked')),
 add column mobile_image public.media_url,
 add column headline public.short_text,
 add column copy_text text check(length(copy_text)<=500 and copy_text !~ '[<>]'),
 add column priority int not null default 0 check(priority between 0 and 9999),
 add column impression_limit bigint check(impression_limit>0),
 add column click_limit bigint check(click_limit>0),
 add column reviewed boolean not null default false,
 add constraint campaign_slot check(slot in ('home','between','details','player','sidebar','search','footer')) not valid,
 add constraint campaign_assets check(not reviewed or (
 advertiser_id is not null and ((format='banner' and url is null and click_limit is null) or (url is not null and url ~ '^https://[A-Za-z0-9.-]+(/|$)')) and
 (format='button' or image is not null) and (format<>'responsive' or mobile_image is not null) and
 (format not in ('sponsored','card','button') or headline is not null) and
 (format<>'sponsored' or copy_text is not null) and
 coalesce(headline,'') !~* '(assistir|download|baixar|reproduzir|play agora|clique aqui)' and
 (image is null or image ~ '^(/[A-Za-z0-9_./-]+|https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[A-Za-z0-9_./-]+)[.](webp|png|jpg|jpeg|avif)$') and
 (mobile_image is null or mobile_image ~ '^(/[A-Za-z0-9_./-]+|https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[A-Za-z0-9_./-]+)[.](webp|png|jpg|jpeg|avif)$')
 ));
create index campaign_placement on public.advertisements(slot,priority desc,id) where reviewed;
drop policy published_only on public.advertisements;
revoke select on public.advertisements from anon;
revoke insert,update,delete on public.analytics_events from authenticated;
create or replace view public.campaign_results with(security_invoker=true) as
 select ad_id,count(*) filter(where event='click') clicks,count(*) filter(where event='impression') impressions,
 coalesce(round(100.0*count(*) filter(where event='click')/nullif(count(*) filter(where event='impression'),0),2),0) ctr
 from public.analytics_events where ad_id is not null group by ad_id;

create table private.ad_receipts(
 id uuid primary key default gen_random_uuid(), ad_id uuid references public.advertisements on delete cascade not null,
 audience text not null, issued timestamptz not null default clock_timestamp(), seen boolean not null default false,
 clicked boolean not null default false, unique(ad_id,audience));
create index receipt_expiry on private.ad_receipts(issued);
alter table private.ad_receipts enable row level security;
revoke all on private.ad_receipts from public,anon,authenticated;
create table private.ad_salt(seed uuid not null default gen_random_uuid());
insert into private.ad_salt default values;
alter table private.ad_salt enable row level security;
revoke all on private.ad_salt from public,anon,authenticated;

-- Session fallback stays in memory. Only a short-lived keyed digest is stored.
create function private.audience(session_key uuid) returns text language sql stable security definer set search_path='' as $$
 select md5(seed::text||coalesce(nullif(nullif(current_setting('request.headers',true),'')::jsonb->>'cf-connecting-ip',''),session_key::text)) from private.ad_salt
$$;
revoke all on function private.audience(uuid) from public,anon,authenticated;
create function private.permitted(scope text,maximum int) returns boolean language sql security definer set search_path='' as $$
 insert into private.report_limits as r values(scope,now(),1) on conflict(bucket) do update
 set amount=case when r.started<now()-interval '1 minute' then 1 else r.amount+1 end,
 started=case when r.started<now()-interval '1 minute' then now() else r.started end returning amount<=maximum
$$;
revoke all on function private.permitted(text,int) from public,anon,authenticated;

create or replace function public.record_event(target text,action text) returns void language plpgsql security definer set search_path='' as $$
begin
 if action='view' and private.permitted('views-'||private.audience('00000000-0000-0000-0000-000000000000'),120) then
 insert into public.analytics_events(movie_id,series_id,event)
 select mid,sid,action from public.titles where id=target and published;
 end if;
end $$;

create function public.serve_ad(placement text,session_key uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.advertisements; fingerprint text:=private.audience(session_key); receipt uuid; sponsor text;
begin
 if session_key is null or not private.permitted('ad-'||fingerprint,45) or
 coalesce(nullif(current_setting('request.headers',true),'')::jsonb->>'user-agent','') ~* '(bot|crawler|spider|headless|curl/|wget/)' then return null;end if;
 delete from private.ad_receipts where issued<now()-interval '30 minutes';
 select * into a from public.advertisements d where d.slot=placement and d.reviewed
 and private.live(d.status,d.publish_at) and (d.publish_at is null or d.publish_at<=now()) and (d.expires_at is null or d.expires_at>now())
 and (d.impression_limit is null or d.impression_limit>(select count(*) from public.analytics_events where ad_id=d.id and event='impression'))
 and (d.click_limit is null or d.click_limit>(select count(*) from public.analytics_events where ad_id=d.id and event='click'))
 order by d.priority desc,d.updated_at desc,d.id limit 1;
 if not found then return null;end if;
 select label into sponsor from public.advertisers where id=a.advertiser_id;
 insert into private.ad_receipts(ad_id,audience) values(a.id,fingerprint)
 on conflict(ad_id,audience) do update set audience=excluded.audience returning id into receipt;
 return jsonb_build_object('receipt',receipt,'sponsor',sponsor,'url',a.url,'image',a.image,'mobile_image',a.mobile_image,
 'format',a.format,'headline',a.headline,'copy_text',a.copy_text,'expires_at',a.expires_at);
end $$;

create function public.measure_ad(receipt uuid,session_key uuid,action text) returns boolean language plpgsql security definer set search_path='' as $$
declare a public.advertisements; r private.ad_receipts; fingerprint text:=private.audience(session_key);
begin
 if session_key is null or action is null or action not in ('impression','click') or not private.permitted('track-'||fingerprint,60) then return false;end if;
 select * into r from private.ad_receipts where id=receipt and audience=fingerprint
 and issued between clock_timestamp()-interval '30 minutes' and clock_timestamp()-interval '1 second' for update;
 if not found or (action='click' and (r.clicked or not r.seen)) or (action='impression' and r.seen) then return false;end if;
 select * into a from public.advertisements where id=r.ad_id and reviewed and private.live(status,publish_at)
 and (publish_at is null or publish_at<=now()) and (expires_at is null or expires_at>now()) for update;
 if not found then return false;end if;
 if a.click_limit is not null and a.click_limit<=(select count(*) from public.analytics_events where ad_id=a.id and event='click') then return false;end if;
 if action='click' and a.url is null then return false;end if;
 if action='impression' and a.impression_limit is not null and a.impression_limit<=(select count(*) from public.analytics_events where ad_id=a.id and event='impression') then return false;end if;
 update private.ad_receipts set seen=true,clicked=(action='click') where id=receipt;
 insert into public.analytics_events(ad_id,event) values(a.id,action);
 return true;
end $$;
revoke all on function public.serve_ad(text,uuid), public.measure_ad(uuid,uuid,text) from public;
grant execute on function public.serve_ad(text,uuid), public.measure_ad(uuid,uuid,text) to anon,authenticated;

create table public.inquiries(
 id uuid primary key default gen_random_uuid(),
 category text not null check(category in ('contato','privacidade','direitos')),
 email text not null check(length(email)<=254 and email ~ '^[^@[:space:]<>]+@[^@[:space:]<>]+[.][^@[:space:]<>]+$'),
 message text not null check(length(trim(message)) between 10 and 2000 and message !~ '[<>]'),
 resolved boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
alter table public.inquiries enable row level security;
revoke all on public.inquiries from public,anon,authenticated;
grant select,delete,update(resolved) on public.inquiries to authenticated;
create policy manage on public.inquiries for all to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create trigger touch before insert or update on public.inquiries for each row execute function private.touch();
create trigger p9_audit after insert or update or delete on public.inquiries for each row execute function private.audit_change();
create function public.contact_site(topic text,reply_to text,body text) returns uuid language plpgsql security definer set search_path='' as $$
declare ticket uuid;
begin
 if not private.permitted('contact-'||private.audience('00000000-0000-0000-0000-000000000000'),4) then raise sqlstate 'PT429' using message='Aguarde um minuto.';end if;
 insert into public.inquiries(category,email,message) values(topic,trim(reply_to),trim(body)) returning id into ticket;
 return ticket;
end $$;
revoke all on function public.contact_site(text,text,text) from public;
grant execute on function public.contact_site(text,text,text) to anon,authenticated;
create function private.expire_engagement() returns void language plpgsql set search_path='' as $$
begin
 delete from private.ad_receipts where issued<now()-interval '30 minutes';
 delete from private.report_limits where started<now()-interval '1 hour';
 delete from public.inquiries where resolved and updated_at<now()-interval '90 days';
end $$;
revoke all on function private.expire_engagement() from public,anon,authenticated;
select cron.schedule('piratao9-privacy','*/10 * * * *','select private.expire_engagement()');
