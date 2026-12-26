-- Only Auth can call this hook. No editable user metadata participates.
create function private.admin_token(event jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.admins a join public.profiles p on p.id=a.user_id
  where p.active and a.user_id=(event->>'user_id')::uuid) then
  return '{"error":{"http_code":403,"message":"Acesso restrito à administração."}}'::jsonb;
 end if;
 return jsonb_build_object('claims',event->'claims');
end $$;
revoke all on function private.admin_token(jsonb) from public,anon,authenticated;
grant usage on schema private to supabase_auth_admin;
grant execute on function private.admin_token(jsonb) to supabase_auth_admin;

create table private.write_limits(
 actor uuid primary key, window_start timestamptz not null, operations int not null
);
revoke all on private.write_limits,private.slugs from public,anon,authenticated;
alter table private.write_limits enable row level security;
alter table private.slugs enable row level security;

-- Atomic per-user limit on committed changes, including cascades.
create function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare
 actor_uuid uuid:=auth.uid();
 row_data jsonb;
 count_now int;
begin
 row_data:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if tg_table_schema='storage' and (row_data->>'bucket_id') not in ('p9-logos','p9-banners','p9-images') then return null;end if;
 if actor_uuid is not null then
  insert into private.write_limits as l values(actor_uuid,date_trunc('minute',clock_timestamp()),1)
   on conflict(actor) do update set
    operations=case when l.window_start<excluded.window_start then 1 else l.operations+1 end,
    window_start=greatest(l.window_start,excluded.window_start)
   returning operations into count_now;
  if count_now>240 then raise sqlstate 'PT429' using message='Aguarde o próximo minuto.';end if;
 end if;
 insert into public.admin_audit_logs(actor_id,action,resource,record_id)
 values(actor_uuid,tg_op,tg_table_name,coalesce(row_data->>'id',row_data->>'user_id'));
 return null;
end $$;
revoke all on function private.audit_change() from public,anon,authenticated;

do $$
declare t text;
begin
 foreach t in array array['admins','profiles','movies','series','seasons','episodes','genres',
 'content_genres','trailers','players','custom_buttons','banners','advertisements','site_settings',
 'content_reports','import_logs'] loop
  execute format('create trigger p9_audit after insert or update or delete on public.%I for each row execute function private.audit_change()',t);
 end loop;
end $$;

-- Public distribution only. No drafts or confidential data in these buckets.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
select bucket,bucket,true,5242880,array['image/png','image/jpeg','image/webp','image/avif']
from unnest(array['p9-logos','p9-banners','p9-images']) bucket;
create policy p9_media_management on storage.objects for all to authenticated
using(bucket_id in ('p9-logos','p9-banners','p9-images') and (select private.is_admin()))
with check(bucket_id in ('p9-logos','p9-banners','p9-images') and (select private.is_admin())
 and name ~ '^[a-zA-Z0-9_-]+[.](jpg|jpeg|webp|png|avif)$');
