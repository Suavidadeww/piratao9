create table public.tmdb_config(
 id boolean primary key default true check(id),enabled boolean not null default false,
 hour int not null default 6 check(hour between 0 and 23),
 pages int not null default 1 check(pages between 1 and 5),
 feeds text[] not null default '{}', auto_publish boolean not null default false,
 last_sync date
);
insert into public.tmdb_config default values;
create table public.tmdb_queue(
 key text primary key,job jsonb not null,available timestamptz not null default now(),
 attempts int not null default 0,created_at timestamptz not null default now()
);
create index tmdb_due on public.tmdb_queue(available);
create table public.tmdb_cache(key text primary key,value jsonb not null,expires timestamptz not null);
create index tmdb_expiry on public.tmdb_cache(expires);
create table private.tmdb_limits(bucket text primary key,amount int,window_start timestamptz);
alter table private.tmdb_limits enable row level security;
alter table public.tmdb_queue enable row level security;
alter table public.tmdb_config enable row level security;
alter table public.tmdb_cache enable row level security;
revoke all on public.tmdb_queue,public.tmdb_config,public.tmdb_cache from public,anon,authenticated;
grant select,insert,update,delete on public.tmdb_queue,public.tmdb_config,public.tmdb_cache to service_role;
grant select,insert,update on public.import_logs to service_role;

create function public.tmdb_reserve(scope text) returns boolean language sql security definer set search_path='' as $$
 insert into private.tmdb_limits as l values(scope,1,date_trunc('minute',now()))
 on conflict(bucket) do update set amount=case when l.window_start=excluded.window_start then l.amount+1 else 1 end, window_start=excluded.window_start
 returning amount<=case when scope='api' then 180 else 60 end;
$$;
create function public.tmdb_take() returns setof public.tmdb_queue language sql security definer set search_path='' as $$
 update public.tmdb_queue set attempts=attempts+1,available=now()+interval '5 minutes'
 where key=(select key from public.tmdb_queue where available<=now() and attempts<3
 and (select enabled from public.tmdb_config)
 order by created_at,key limit 1 for update skip locked) returning *;
$$;
revoke all on function public.tmdb_take(),public.tmdb_reserve(text) from public,anon,authenticated;
grant execute on function public.tmdb_take(),public.tmdb_reserve(text) to service_role;

create function private.tmdb_prepare() returns boolean language plpgsql set search_path='' as $$
declare cfg public.tmdb_config; utc_now timestamp:=now() at time zone 'UTC';
begin
 delete from public.tmdb_ranks where expires<=now();
 delete from public.tmdb_cache where expires<=now();
 update public.import_logs set result='error',detail='Execução interrompida' where source like 'TMDB %' and result='running' and created_at<now()-interval '10 minutes';
 delete from public.tmdb_queue where attempts>=3 and available<=now();
 select * into cfg from public.tmdb_config for update;
 if not cfg.enabled then return false; end if;
 if cfg.last_sync is distinct from utc_now::date and extract(hour from utc_now)>=cfg.hour then
  insert into public.tmdb_queue(key,job)
  select 'feed/'||f||'/'||p,jsonb_build_object('feed',f,'page',p) from unnest(cfg.feeds) f cross join generate_series(1,cfg.pages) p
  union all select kind||'/'||tmdb_id,jsonb_build_object('kind',kind,'id',tmdb_id) from private.tmdb_sources
  on conflict do nothing;
  update public.tmdb_config set last_sync=utc_now::date;
 end if;
 return exists(select from public.tmdb_queue where available<=now());
end $$;
revoke all on function private.tmdb_prepare() from public,anon,authenticated;

-- Supabase hosted extensions
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;
create function private.tmdb_tick() returns void language plpgsql set search_path='' as $$
declare base text; secret text;
begin
 if not private.tmdb_prepare() then return; end if;
 select decrypted_secret into base from vault.decrypted_secrets where name='project_url';
 select decrypted_secret into secret from vault.decrypted_secrets where name='tmdb_cron_secret';
 if base is null or base !~ '^https://[a-z0-9-]+[.]supabase[.]co$' or coalesce(length(secret),0)<32 then raise exception 'Configure o Vault para TMDB';end if;
 perform net.http_post(url:=base||'/functions/v1/tmdb',headers:=jsonb_build_object('Content-Type','application/json','x-p9-cron',secret),
 body:='{"action":"sync"}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function private.tmdb_tick() from public,anon,authenticated;
select cron.schedule('piratao9-tmdb','* * * * *','select private.tmdb_tick()');
