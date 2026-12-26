import type { Database } from '../types/database'
import { PostgrestClient } from '@supabase/postgrest-js'
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const configured = Boolean(url || key)
let client: PostgrestClient<Database> | undefined
export function database() {
  if (
    !url ||
    !(
      url.startsWith('https://') ||
      ((import.meta.env.DEV || location.hostname === '127.0.0.1') &&
        /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
    ) ||
    !key?.startsWith('sb_publishable_')
  )
    throw Error('Configuração do Supabase inválida.')
  return (client ??= new PostgrestClient<Database>(url + '/rest/v1', { headers: { apikey: key } }))
}
