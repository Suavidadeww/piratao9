create table public.admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.titles (
 id text primary key check (id ~ '^[a-z0-9-]+$'),
 kind text not null check (kind in ('filme','serie')),
 title text not null check (length(trim(title))>0),
 year integer not null check (year between 1888 and 2200),
 duration text not null check(length(trim(duration))>0),
 age text not null check(age in ('L','10','12','14','16','18')),
 score numeric(3,1) not null check (score between 0 and 10),
 genres text[] not null check(cardinality(genres)>0),
 synopsis text not null check(length(trim(synopsis))>0),
 poster text not null,
 backdrop text not null,
 logo text,
 trailer text check (trailer ~ '^[a-zA-Z0-9_-]{11}$'),
 video text,
 episodes jsonb not null default '[]' check (jsonb_typeof(episodes)='array'),
 published boolean not null default false,
 position integer not null default 0 check (position>=0),
 featured integer not null default 0 check (featured>=0)
);
create index titles_order_idx on public.titles (position,id);
alter table public.admins enable row level security;
alter table public.titles enable row level security;
revoke all on public.admins,public.titles from public,anon,authenticated;
grant select on public.admins to authenticated;
grant select on public.titles to anon,authenticated;
grant insert,update,delete on public.titles to authenticated;

create policy own_admin_membership on public.admins for select to authenticated
 using (user_id=(select auth.uid()));
create policy published_catalog on public.titles for select to anon,authenticated using (published);
create policy manage_catalog on public.titles for all to authenticated
 using ((select exists(select 1 from public.admins where user_id=(select auth.uid()))))
 with check ((select exists(select 1 from public.admins where user_id=(select auth.uid()))));
