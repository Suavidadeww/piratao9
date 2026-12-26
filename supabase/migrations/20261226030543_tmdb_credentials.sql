-- Read only the two TMDB settings needed by the import worker.
create function public.tmdb_credentials() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name in ('tmdb_api_key', 'tmdb_usage');
$$;
revoke all on function public.tmdb_credentials() from public, anon, authenticated;
grant execute on function public.tmdb_credentials() to service_role;
