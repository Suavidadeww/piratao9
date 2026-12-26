insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('p9-torrents','p9-torrents',true,2097152,array['application/x-bittorrent']);
create policy p9_torrent_management on storage.objects for all to authenticated
using(bucket_id='p9-torrents' and (select private.is_admin()))
with check(bucket_id='p9-torrents' and (select private.is_admin())
  and name ~ '^[a-f0-9-]{36}[.]torrent$');
