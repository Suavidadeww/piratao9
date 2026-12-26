import { z } from 'zod'
const url = z.union([z.url({ protocol: /^https$/ }), z.string().regex(/^\/(?!\/)[\w./-]+$/)])
const text = z
  .string()
  .trim()
  .min(1)
  .max(240)
  .regex(/^[^<>]+$/)
export const titleSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  kind: z.enum(['filme', 'serie']),
  rankings: z.record(z.string(), z.object({ position: z.int(), expires: z.string() })).nullish(),
  title: text,
  original_title: text.nullish(),
  release_status: text.nullish(),
  platforms: z
    .array(z.object({ name: text, url: z.url({ protocol: /^https$/ }) }))
    .max(40)
    .optional(),
  main_source: url.nullish(),
  playable_ids: z.array(z.string()).optional(),
  cast_names: z.array(text).optional(),
  directors: z.array(text).optional(),
  release_date: z.iso.date().nullable().default(null),
  votes: z.int().nonnegative().default(0),
  year: z.int().min(1888).max(2200),
  duration: text,
  age: z.enum(['L', '10', '12', '14', '16', '18', 'ND']),
  score: z.number().min(0).max(10),
  genres: z.array(text).min(1),
  synopsis: z
    .string()
    .trim()
    .min(1)
    .max(8000)
    .regex(/^[^<>]+$/),
  poster: url,
  backdrop: url,
  logo: url.nullable(),
  trailer_date: z.iso.date().nullish(),
  trailer: z
    .string()
    .regex(/^[\w-]{11}$/)
    .nullable(),
  video: url.nullable(),
  episodes: z.array(z.object({ title: text, url })),
  published: z.boolean(),
  created_at: z.iso.datetime({ offset: true }).optional(),
  status: z.enum(['rascunho', 'publicado', 'agendado', 'arquivado']).optional(),
  publish_at: z.iso.datetime({ offset: true }).nullable().optional(),
  position: z.int().nonnegative(),
  featured: z.int().nonnegative(),
})
export const episodeSchema = z.object({
  id: z.string(),
  season: z.int(),
  number: z.int(),
  season_name: z.string().nullish(),
  title: text,
  synopsis: z.string().nullish(),
  air_date: z.iso.date().nullish(),
  runtime: z.int().nullish(),
  still: url.nullish(),
  url: url.nullable(),
})
export type Episode = z.infer<typeof episodeSchema>
export type Title = z.infer<typeof titleSchema>
