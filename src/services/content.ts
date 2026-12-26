import { database } from './client'
import type { Records } from '../types/database'
import { z } from 'zod'

export async function readRows<K extends keyof Records>(table: K, offset = 0, limit = 50) {
  const response = await database()
    .from(table)
    .select('*')
    .order('id')
    .range(offset, offset + limit - 1)
  if (response.error) throw response.error
  return response.data
}
const owner = z.union([
  z.object({ movie_id: z.string().regex(/^[a-z0-9-]+$/) }),
  z.object({ series_id: z.string().regex(/^[a-z0-9-]+$/) }),
  z.object({ episode_id: z.uuid() }),
])
const label = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[^<>]+$/)
const url = z.url({ protocol: /^https$/ })
const asset = z.discriminatedUnion('type', [
  z.object({ type: z.literal('trailers'), youtube_id: z.string().regex(/^[\w-]{11}$/), label }),
  z.object({ type: z.literal('players'), url, label }),
  z.object({ type: z.literal('custom_buttons'), url, label }),
  z.object({ type: z.literal('banners'), image: url }),
])
export async function addAsset(
  target: z.input<typeof owner>,
  input: z.input<typeof asset>,
  position = 1,
) {
  const dataIn = asset.parse(input)
  const row = { ...owner.parse(target), position: z.int().positive().parse(position) }
  const db = database()
  const query =
    dataIn.type === 'trailers'
      ? db.from('trailers').insert({ ...row, label: dataIn.label, youtube_id: dataIn.youtube_id })
      : dataIn.type === 'players'
        ? db.from('players').insert({ ...row, label: dataIn.label, url: dataIn.url })
        : dataIn.type === 'custom_buttons'
          ? db.from('custom_buttons').insert({ ...row, label: dataIn.label, url: dataIn.url })
          : db.from('banners').insert({ ...row, image: dataIn.image })
  const { data, error } = await query.select('id').single()
  if (error) throw error
  return data.id
}
export async function deleteTitle(id: string) {
  const { error } = await database().from('titles').delete().eq('id', id).select('id').single()
  if (error) throw error
}
export async function uploadImage(bucket: 'p9-logos' | 'p9-banners' | 'p9-images', file: File) {
  const ext = new Map([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
    ['image/avif', 'avif'],
  ]).get(file.type)
  if (!ext || !file.size || file.size > 5242880)
    throw Error('Envie uma imagem JPG, PNG, WebP ou AVIF de até 5 MB.')
  const store = database().storage.from(bucket)
  const result = await store.upload(crypto.randomUUID() + '.' + ext, file, { upsert: false })
  if (result.error) throw result.error
  return store.getPublicUrl(result.data.path).data.publicUrl
}
