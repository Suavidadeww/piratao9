alter table public.players
 drop constraint players_provider_check,
 drop constraint valid_source,
 add constraint players_provider_check check(provider in ('mp4','hls','youtube','vimeo','iframe','external','torrent')),
 add constraint torrent_source check(provider <> 'torrent' or (authorized and url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[a-zA-Z0-9_/-]+[a-zA-Z0-9_.-]*[.]torrent$' and url not like '%..%')),
 add constraint valid_source check(not authorized or (rights is not null and
 (subtitles is null or subtitles ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]vtt$') and
 case provider
 when 'torrent' then true
 when 'mp4' then url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]mp4$'
 when 'hls' then url ~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^?#]+[.]m3u8$'
 when 'youtube' then url ~ '^https://(www[.]youtube[.]com/watch[?]v=|youtu[.]be/|www[.]youtube-nocookie[.]com/embed/)[A-Za-z0-9_-]{11}$'
 when 'vimeo' then url ~ '^https://(vimeo[.]com/|player[.]vimeo[.]com/video/)[0-9]+$'
 when 'iframe' then url ~ '^https://iframe[.]mediadelivery[.]net/embed/[0-9]+/[a-f0-9-]{36}$'
 when 'external' then url ~ '^https://(www[.]netflix[.]com|www[.]disneyplus[.]com|www[.]primevideo[.]com|tv[.]apple[.]com|www[.]max[.]com|play[.]hbomax[.]com|globoplay[.]globo[.]com)/'
 else false end));
