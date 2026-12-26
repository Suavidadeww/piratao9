import { useEffect, useRef, useState } from 'react'
import { Link2, Plus } from 'lucide-react'
import { database } from '../services/client'
import { providers, type Source } from '../services/sources'
import type { Options, Row } from './schema'
import { parseLinks } from './playerLinks'

type Props = {
  destination: string
  targets: Options
  rows: Row[]
  busy: boolean
  commit: (save: () => Promise<void>, message: string) => Promise<void>
}

export default function QuickPlayers({ destination, targets, rows, busy, commit }: Props) {
  const panel = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (destination) panel.current?.scrollIntoView({ block: 'start' })
  }, [destination])
  const [value, setValue] = useState('')
  const [selected, select] = useState(destination)
  const [accepted, confirm] = useState(false)
  const [owner, id] = selected.split(':')
  const existing = selected ? rows.filter((r) => r[owner] === id) : []
  const { links, errors } = parseLinks(
    value,
    existing.map((r) => String(r.url)),
  )
  const torrent = links.some((l) => l.provider === 'torrent')
  const valid = !!targets[selected] && links.length > 0 && !errors.length && accepted
  const action = links.length > 1 ? 'Publicar ' + links.length + ' players' : 'Publicar player'
  return (
    <form
      ref={panel}
      className="form studioform quickPlayers scroll-mt-52"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid || busy) return
        const form = event.currentTarget
        const data = new FormData(form)
        const field = (key: string) => String(data.get(key) ?? '').trim()
        const order = existing.reduce((max, r) => Math.max(max, Number(r.sort_order) || 0), 0)
        const primary = !existing.some((r) => r.position === 0)
        const records = links.map(({ provider, url }, index): Partial<Source> => {
          const name = field('label') || providers[provider]
          const number =
            existing.filter((r) => r.provider === provider).length +
            links.slice(0, index).filter((l) => l.provider === provider).length +
            1
          return {
            [owner]: id,
            provider,
            url,
            position: primary && index === 0 ? 0 : 1,
            sort_order: order + index + 1,
            label: field('label')
              ? links.length === 1
                ? name
                : name + ' ' + (index + 1)
              : name + (number > 1 ? ' ' + number : ''),
            quality: field('quality') || 'Automática',
            language: field('language') || 'pt-BR',
            status: 'publicado',
            available: true,
            authorized: true,
            rights:
              provider === 'torrent'
                ? 'Distribuição P2P confirmada pelo administrador'
                : 'Autorização confirmada pelo administrador',
          }
        })
        void commit(
          async () => {
            await database().from('players').insert(records).select('id').throwOnError()
            form.reset()
            setValue('')
            confirm(false)
          },
          (links.length === 1 ? 'Player publicado' : 'Players publicados') +
            ' em ' +
            targets[selected] +
            '.',
        )
      }}
    >
      <fieldset disabled={busy} className="grid gap-4 col-span-full min-w-0">
        <h2 className="flex items-center gap-2">
          <Link2 size={21} className="accent" />
          Adicionar por link
        </h2>
        {!destination && (
          <label>
            Destino
            <select
              required
              value={selected}
              onChange={(e) => {
                select(e.target.value)
                confirm(false)
              }}
            >
              <option value="">Escolha o filme, série ou episódio</option>
              {Object.entries(targets).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Link do player
          <textarea
            rows={2}
            spellCheck={false}
            autoCapitalize="none"
            placeholder="Cole links HTTPS ou magnet, um por linha"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              confirm(false)
            }}
            required
          />
        </label>
        <div aria-live="polite">
          {errors.map((error) => (
            <p key={error} className="error">
              {error}
            </p>
          ))}
          {links.length > 0 && !errors.length ? (
            <small>
              {links.map((l) => providers[l.provider]).join(' · ')} —{' '}
              {existing.some((r) => r.position === 0)
                ? 'O player principal será mantido.'
                : 'O primeiro link será o principal.'}
            </small>
          ) : (
            <small>
              Magnet, YouTube, Vimeo, Bunny Stream, plataformas oficiais e links do Supabase Storage
              para MP4, M3U8 ou .torrent.
            </small>
          )}
        </div>
        {links.some((l) => l.url.startsWith('/webtorrent/')) && (
          <small>
            Somente torrents públicos autorizados. Usaremos o identificador BTIH com
            tracker.openwebtorrent.com. É preciso haver participantes WebRTC com o vídeo.
          </small>
        )}
        <details>
          <summary className="cursor-pointer text-sm">
            Personalizar nome, idioma e qualidade
          </summary>
          <div className="grid gap-3 mt-3 md:grid-cols-3">
            <label>
              Nome
              <input name="label" placeholder="Automático" maxLength={210} />
            </label>
            <label>
              Idioma
              <input name="language" placeholder="pt-BR" maxLength={80} />
            </label>
            <label>
              Qualidade
              <input name="quality" placeholder="Automática" maxLength={80} />
            </label>
          </div>
        </details>
        <div className="bar">
          <label className="flex! items-center gap-2! grow">
            <input
              type="checkbox"
              className="shrink-0"
              checked={accepted}
              onChange={(e) => confirm(e.target.checked)}
              required
            />
            {torrent
              ? 'Tenho autorização para reprodução e distribuição P2P.'
              : 'Tenho autorização para usar estes links.'}
          </label>
          <button className="btn primary" disabled={!valid || busy}>
            <Plus size={18} />
            {action}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
