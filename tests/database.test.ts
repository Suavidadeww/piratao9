import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
it('restringe rascunhos e alterações aos administradores da tabela de acesso restrito', async () => {
  const db = new PGlite()
  const admin = '11111111-1111-4111-8111-111111111111'
  const other = '22222222-2222-4222-8222-222222222222'
  const total = async () =>
    Number((await db.query<{ n: number }>('select count(*) as n from public.titles')).rows[0].n)
  try {
    await db.exec(`create role service_role bypassrls; create role supabase_auth_admin; create role anon; create role authenticated;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated,anon;
    grant all on storage.objects to authenticated;
 create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${admin}'),('${other}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.user_id',true)::uuid$$;
 grant usage on schema auth to authenticated;
 `)
    await db.exec(readFileSync('supabase/migrations/20261222000543_catalog.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261222002538_discovery.sql', 'utf8'))
    const seed = readFileSync('tests/legacy-seed.sql', 'utf8')
    await db.exec(seed)
    await db.exec(seed)
    await db.exec(readFileSync('supabase/migrations/20261222004517_normalized_catalog.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261222004520_security_storage.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261222005743_tmdb.sql', 'utf8'))
    await db.exec(`create schema cron;create schema vault;create schema net;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 insert into vault.decrypted_secrets values ('project_url','https://example.supabase.co'),('tmdb_cron_secret',repeat('a',32));
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as 'select 1::bigint';
 create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';`)
    await db.exec(
      readFileSync('supabase/migrations/20261222005747_tmdb_schedule.sql', 'utf8').replace(
        /^create extension .*$/gm,
        '',
      ),
    )
    await db.exec(readFileSync('supabase/migrations/20261222013000_details.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261222020000_studio.sql', 'utf8'))
    expect(await total()).toBe(57)
    await db.exec(`insert into public.admins values ('${admin}');
 update public.titles set status='rascunho' where position=0;
 set role anon;`)
    expect(await total()).toBe(56)
    await db.query(
      "select public.report_problem((select id from public.titles limit 1),'Vídeo travando')",
    )
    await expect(db.query("select public.report_problem('inexistente','Teste')")).rejects.toThrow()
    await expect(db.query('delete from public.titles')).rejects.toThrow()
    await db.exec(`reset role;set role authenticated; set test.user_id='${other}'`)
    expect(await total()).toBe(56)
    await expect(
      db.query("update public.titles set status='publicado' returning id"),
    ).rejects.toThrow()
    await expect(db.query(`insert into public.admins values ('${other}')`)).rejects.toThrow()
    await db.exec(`set test.user_id='${admin}'`)
    expect(await total()).toBe(57)
    expect(
      (
        await db.query(
          "update public.titles set status='publicado' where not published returning id",
        )
      ).rows,
    ).toHaveLength(1)
    await db.exec(`
      insert into public.titles(id,title,kind,genres,year,duration,score,age,synopsis,poster,backdrop,position,featured,votes,episodes,status)
      values ('novo','Novo','filme',array['Drama'],2025,'1h',7,'L','Descrição','/a.jpg','/b.jpg',1,0,0,'[]','arquivado');
      delete from public.titles where id='novo';
      update public.titles set episodes='[{"title":"Piloto","url":"https://media.example/p.mp4"}]' where position=1;
      insert into public.trailers(episode_id,youtube_id,status) select id,'12345678901','publicado' from public.episodes;
      insert into public.trailers(episode_id,youtube_id,status) select id,'12345678902','publicado' from public.episodes;
      insert into public.custom_buttons(episode_id,label,url,status) select id,'A','https://example.org','publicado' from public.episodes;
      insert into public.players(episode_id,url,status) select id,'https://example.org/2','publicado' from public.episodes;
      insert into storage.objects(bucket_id,name) values('p9-images','test.png');
      update public.series set status='agendado',publish_at=now()+interval '1 day' where position=1;
    `)
    await expect(
      db.exec("insert into public.players(url) values('https://example.org')"),
    ).rejects.toThrow()
    await expect(db.exec("update public.players set url='javascript:alert(1)'")).rejects.toThrow()
    await expect(db.exec('delete from public.admin_audit_logs')).rejects.toThrow()
    await expect(
      db.exec("insert into public.genres(name) select 'g'||i from generate_series(1,241) i"),
    ).rejects.toThrow(/minuto/)
    expect((await db.query('select * from public.admin_audit_logs')).rows.length).toBeGreaterThan(0)
    await db.exec('reset role;set role anon')
    expect((await db.query('select * from public.episodes')).rows).toHaveLength(0)
    expect((await db.query('select * from public.players')).rows).toHaveLength(0)
    await expect(db.query('select * from public.analytics_events')).rejects.toThrow()
    await db.exec(
      "reset role;update public.series set publish_at=now()-interval '1 minute' where position=1;set role anon",
    )
    expect(
      (await db.query('select * from public.trailers where episode_id is not null')).rows,
    ).toHaveLength(2)
    expect((await db.query('select * from public.players')).rows).toHaveLength(0)
    await db.exec('reset role;set role authenticated')
    await expect(
      db.exec("update public.players set authorized=true,rights='própria'"),
    ).rejects.toThrow()
    await db.exec(
      "update public.players set url='https://project.supabase.co/storage/v1/object/public/media/f.mp4',authorized=true,rights='Própria'; update public.players set position=0 where position=1;reset role;set role anon",
    )
    expect((await db.query('select * from public.players')).rows).toHaveLength(2)
    await db.exec(
      "select public.record_event((select id from public.titles limit 1),'view');select public.send_report((select id from public.titles limit 1),'Revisar conteúdo','remocao',null)",
    )
    await expect(db.exec('delete from public.advertisers')).rejects.toThrow()
    await db.exec(
      "reset role;set role authenticated;insert into public.advertisers(label) values ('Cliente');insert into public.advertisements(label,advertiser_id,image,slot,url,status) select 'Campanha',id,'/a.jpg','home','https://example.org','publicado' from public.advertisers;reset role;set role anon",
    )
    await db.exec(
      "select public.record_event(id::text,'impression') from public.advertisements;select public.record_event(id::text,'click') from public.advertisements",
    )
    await expect(db.query('select * from public.campaign_results')).rejects.toThrow()
    await db.exec('reset role;set role authenticated')
    expect(
      (await db.query('select clicks::int,impressions::int from public.campaign_results')).rows,
    ).toEqual([{ clicks: 1, impressions: 1 }])
    await db.exec('reset role')
    await db.exec(readFileSync('supabase/migrations/20261222023500_monetization.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261222025000_public_seo.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261226031012_catalog_arrivals.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261226031902_torrent_player.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261226031959_torrent_storage.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261226033752_magnet_links.sql', 'utf8'))
    await db.exec(
      'update public.advertisements set reviewed=true, impression_limit=2,click_limit=2;set role anon',
    )
    await expect(db.query('select * from public.inquiries')).rejects.toThrow()
    await db.query(
      "select public.contact_site('direitos','teste@example.org','Revisar autorização da obra')",
    )
    const request = async () =>
      (
        await db.query<{ receipt: string | null }>(
          "select public.serve_ad('home',$1::uuid)->>'receipt' as receipt",
          [admin],
        )
      ).rows[0].receipt
    const receipt = await request()
    expect(receipt).toBeTruthy()
    expect(await request()).toBe(receipt)
    const measure = async (action: string) =>
      (
        await db.query<{ ok: boolean }>('select public.measure_ad($1,$2,$3) ok', [
          receipt,
          admin,
          action,
        ])
      ).rows[0].ok
    expect(await measure('impression')).toBe(false)
    await db.exec(
      "reset role;update private.ad_receipts set issued=now()-interval '2 seconds';set role anon",
    )
    expect(await measure('click')).toBe(false)
    expect(await measure('impression')).toBe(true)
    expect(await measure('impression')).toBe(false)
    expect(await measure('click')).toBe(true)
    expect(await measure('click')).toBe(false)
    expect(await request()).toBeNull()
    await db.exec('reset role;set role authenticated')
    expect(
      (await db.query('select clicks::int,impressions::int,ctr::int from campaign_results')).rows,
    ).toEqual([{ clicks: 2, impressions: 2, ctr: 100 }])
    await db.exec('reset role;set role supabase_auth_admin')
    const token = async (id: string) =>
      (
        await db.query<{ result: { claims?: object } }>(
          "select private.admin_token(jsonb_build_object('user_id',$1::text,'claims','{}'::jsonb)) result",
          [id],
        )
      ).rows[0].result
    expect((await token(admin)).claims).toBeDefined()
    expect((await token(other)).claims).toBeUndefined()
    await db.exec('reset role;delete from public.admins;set role authenticated')
    await expect(
      db.exec("insert into storage.objects(bucket_id,name) values('p9-images','test.png')"),
    ).rejects.toThrow()
    await expect(db.query('delete from public.titles returning id')).rejects.toThrow()
    await expect(db.query("select public.tmdb_apply('{}',true)")).rejects.toThrow()
    await db.exec('reset role;set role service_role')
    const payload = {
      id: 9999999,
      title: 'Importado',
      poster: '/a.jpg',
      backdrop: '/b.jpg',
      year: 2025,
      release_date: '2025-02-12',
      genres: ['Drama'],
      age: 'ND',
      votes: 12,
      score: 7,
      synopsis: 'Teste',
      duration: '122 min',
      cast_names: ['Ana'],
      directors: ['Alex'],
      trailers: ['abcdefghijk', 'abcdefghij2'],
      seasons: [
        {
          id: 1,
          number: 1,
          title: 'Um',
          episodes: [{ id: 3, number: 1, title: 'Piloto', directors: [] }],
        },
      ],
    }
    const apply = (kind: string) =>
      db.query('select public.tmdb_apply($1::jsonb,false)', [JSON.stringify({ ...payload, kind })])
    await apply('movie')
    await apply('tv')
    await db.exec(
      "reset role;update public.titles set title='Editado',video='/video.mp4' where id='tmdb-movie-9999999';set role service_role",
    )
    payload.votes = 28
    await apply('movie')
    await apply('tv')
    await db.exec('reset role')
    expect(
      (
        await db.query(
          "select title,votes,cast_names,video,status from public.titles where id like 'tmdb-%' order by id",
        )
      ).rows,
    ).toEqual([
      { title: 'Editado', votes: 28, cast_names: ['Ana'], video: '/video.mp4', status: 'rascunho' },
      { title: 'Importado', votes: 28, cast_names: ['Ana'], video: null, status: 'rascunho' },
    ])
    expect((await db.query('select * from public.episodes where tmdb_id=3')).rows).toHaveLength(1)
    await db.exec(
      "update public.tmdb_config set enabled=true,hour=0,feeds=array['movie/popular'];select private.tmdb_tick();select private.tmdb_tick()",
    )
    expect((await db.query('select * from public.tmdb_queue')).rows).toHaveLength(3)
    expect((await db.query('select * from public.tmdb_take()')).rows).toHaveLength(1)
  } finally {
    await db.close()
  }
}, 30000)
