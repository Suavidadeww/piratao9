alter table public.players drop constraint torrent_source,
  add constraint torrent_source check(provider <> 'torrent' or (authorized and (
    url ~ '^/webtorrent/[0-9a-f]{40}$' or
    (url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[a-zA-Z0-9_/-]+[a-zA-Z0-9_.-]*[.]torrent$' and url not like '%..%')
  )));
