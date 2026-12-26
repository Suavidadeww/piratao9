import { readFile, writeFile } from 'node:fs/promises'
const catalog = JSON.parse(await readFile('src/modules/catalog.json', 'utf8'))
const payload = JSON.stringify(catalog).replaceAll("'", "''")
await writeFile(
  'tests/legacy-seed.sql',
  "insert into public.titles select * from jsonb_populate_recordset(null::public.titles, '" +
    payload +
    "'::jsonb) on conflict (id) do nothing;\n",
)
