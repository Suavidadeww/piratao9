import { useState, useEffect, useRef } from 'react'
import type { Title, Episode } from '../types/title'
import { useCatalog } from '../hooks/useCatalog'
import { Player } from './Player'
import { code } from '../services/guide'
import { sources, cleared, providers, type Source } from '../services/sources'
import type Hls from 'hls.js'
import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'

function Failure() {
  return (
    <p role="alert" className="my-5 rounded-xl bg-[#15151b] p-6">
      Esta fonte está indisponível. Tente outro player ou reporte o problema.
    </p>
  )
}
export function Engine({
  item,
  source,
  episode = 0,
  preview = false,
}: {
  item: Title
  source: Source
  episode?: number
  preview?: boolean
}) {
  const { device, record } = useCatalog()
  const [start] = useState(() =>
    preview
      ? 0
      : (device.history.find(
          (p) => p.mode === 'assistir' && p.id === item.id && p.episode === episode && !p.finished,
        )?.seconds ?? 0),
  )
  const host = useRef<HTMLDivElement>(null)
  const [failed, fail] = useState(false)
  const [levels, setLevels] = useState<string[]>([])
  const hls = useRef<Hls | null>(null)
  const { provider, url, subtitles } = source
  const valid = cleared(source)
  const [accepted, consent] = useState(false)
  const [connecting, connect] = useState(false)
  useEffect(() => {
    const container = host.current
    if (!container || !valid) return
    let alive = true,
      last = 0
    let dispose = () => {}
    let flush = () => {}
    const save = (seconds: number, duration: number, force = false) => {
      if (
        preview ||
        seconds < 1 ||
        !Number.isFinite(duration) ||
        !duration ||
        (!force && Math.abs(seconds - last) < 3)
      )
        return
      last = seconds
      record({
        id: item.id,
        mode: 'assistir',
        episode,
        seconds,
        duration,
        finished: duration - seconds <= 1,
      })
    }
    const bad = () => {
      if (alive) fail(true)
    }
    async function mount(node: HTMLDivElement) {
      if (provider === 'vimeo') {
        const { default: Vimeo } = await import('@vimeo/player')
        if (!alive) return
        const frame = document.createElement('iframe')
        frame.src = 'https://player.vimeo.com/video/' + url.split('/').pop() + '?dnt=1'
        frame.title = item.title
        frame.className = 'player'
        frame.allow = 'fullscreen; picture-in-picture'
        node.append(frame)
        const player = new Vimeo(frame)
        dispose = () => {
          void player.destroy().catch(() => {})
        }
        player.on('error', bad)
        player.on('timeupdate', (p) => save(p.seconds, p.duration))
        player.on('pause', (p) => save(p.seconds, p.duration, true))
        player.on('ended', (p) => save(p.duration, p.duration, true))
        await player.ready()
        if (start && alive) await player.setCurrentTime(start).catch(() => {})
        return
      }
      const video = document.createElement('video')
      video.controls = true
      video.playsInline = true
      video.preload = 'metadata'
      video.poster = item.backdrop
      video.className = 'player'
      if (subtitles) {
        video.crossOrigin = 'anonymous'
        const track = document.createElement('track')
        track.kind = 'subtitles'
        track.src = subtitles
        track.label = source.language
        track.srclang = source.language
        track.default = true
        video.append(track)
      }
      node.append(video)
      const sync = () => {
        if (alive) save(video.currentTime, video.duration, true)
      }
      flush = sync
      video.onloadedmetadata = () => {
        if (start && start < video.duration) video.currentTime = start
      }
      video.ontimeupdate = () => {
        if (alive) save(video.currentTime, video.duration)
      }
      video.onpause = sync
      video.onended = sync
      video.onerror = bad
      function hotkeys(e: KeyboardEvent) {
        if (e.ctrlKey || e.altKey || e.metaKey || e.target instanceof HTMLInputElement) return
        switch (e.key.toLowerCase()) {
          case 'k':
            if (video.paused) void video.play().catch(bad)
            else video.pause()
            break
          case 'j':
            video.currentTime = Math.max(0, video.currentTime - 10)
            break
          case 'l':
            video.currentTime += 10
            break
          case 'm':
            video.muted = !video.muted
            break
          case 'f':
            if (document.fullscreenElement) void document.exitFullscreen()
            else void node.requestFullscreen?.().catch(() => {})
            break
          default:
            return
        }
        e.preventDefault()
        e.stopPropagation()
      }
      node.onkeydown = hotkeys
      if (provider === 'torrent') {
        const controller = new AbortController()
        const timeout = setTimeout(unavailable, 45000)
        function unavailable() {
          if (controller.signal.aborted) return
          bad()
          controller.abort()
        }
        video.onerror = unavailable
        video.addEventListener(
          'loadedmetadata',
          () => {
            clearTimeout(timeout)
            connect(false)
          },
          { signal: controller.signal },
        )
        controller.signal.addEventListener('abort', () => clearTimeout(timeout))
        dispose = () => controller.abort()
        window.addEventListener('pagehide', dispose, { signal: controller.signal })
        try {
          const { playTorrent } = await import('../services/torrent')
          if (alive) await playTorrent(video, url, controller.signal, unavailable)
        } catch {
          unavailable()
        }
      } else if (provider === 'hls' && !video.canPlayType('application/vnd.apple.mpegurl')) {
        const { default: Hls } = await import('hls.js')
        if (!alive) return
        if (!Hls.isSupported()) return bad()
        const stream = new Hls({
          xhrSetup(_xhr, path) {
            if (new URL(path, url).origin !== new URL(url).origin)
              throw Error('Origem não permitida')
          },
        })
        hls.current = stream
        dispose = () => {
          stream.destroy()
          hls.current = null
        }
        stream.on(Hls.Events.ERROR, (_, d) => {
          if (d.fatal) bad()
        })
        stream.on(Hls.Events.MANIFEST_PARSED, () =>
          setLevels(
            stream.levels.map((l) =>
              l.height ? l.height + 'p' : Math.round(l.bitrate / 1000) + ' kbps',
            ),
          ),
        )
        stream.loadSource(url)
        stream.attachMedia(video)
      } else if (provider === 'mp4' && !/iPhone|iPad/.test(navigator.userAgent)) {
        const [{ default: vjs }, , { default: pt }] = await Promise.all([
          import('video.js'),
          import('video.js/dist/video-js.css'),
          import('video.js/dist/lang/pt-BR.json'),
        ])
        if (!alive) return
        vjs.addLanguage('pt-BR', pt)
        video.className = 'video-js vjs-big-play-centered'
        const p = vjs(video, {
          controls: true,
          language: 'pt-BR',
          fluid: true,
          aspectRatio: '16:9',
          playbackRates: [0.5, 0.75, 1, 1.25, 1.5, 2],
          sources: [{ src: url, type: 'video/mp4' }],
        })
        p.on('error', bad)
        dispose = () => p.dispose()
      } else video.src = url
    }
    void mount(container).catch(bad)
    const leave = () => flush()
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      flush()
      alive = false
      dispose()
      container.onkeydown = null
      container.replaceChildren()
    }
  }, [
    accepted,
    provider,
    url,
    valid,
    item,
    episode,
    record,
    start,
    preview,
    source.language,
    subtitles,
  ])
  if (!valid) return <Failure />
  if (provider === 'torrent' && !accepted)
    return (
      <div className="my-5 rounded-xl bg-[#15151b] p-5">
        <h2>Reproduzir com WebTorrent</h2>
        <p className="muted my-4">
          Ao conectar, seu IP pode ficar visível para outros participantes e para o rastreador. Seu
          dispositivo poderá enviar partes deste vídeo e consumir dados, mesmo em pausa. Para sair
          da rede, desconecte ou troque de player.
        </p>
        <button
          className="btn primary"
          onClick={() => {
            fail(false)
            connect(true)
            consent(true)
          }}
        >
          Aceitar e reproduzir
        </button>
      </div>
    )
  if (provider === 'external')
    return (
      <a className="btn primary my-4 w-fit" href={url} target="_blank" rel="noopener noreferrer">
        Abrir plataforma oficial <ExternalLink size={18} />
      </a>
    )
  if (provider === 'youtube')
    return (
      <Player
        mode="assistir"
        episode={episode}
        youtubeSource
        preview={preview}
        item={item}
        src={url.slice(-11)}
      />
    )
  if (provider === 'iframe')
    return (
      <iframe
        src={url}
        title={source.label || item.title}
        className="player"
        allow="fullscreen; picture-in-picture"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        allowFullScreen
      />
    )
  return (
    <>
      <div
        ref={host}
        tabIndex={0}
        role="group"
        aria-label="Reprodutor"
        className="my-4 bg-black"
        hidden={failed}
      />
      {provider === 'torrent' && (
        <div className="flex gap-3 items-center flex-wrap my-3">
          {!failed && (
            <span role="status">
              {connecting
                ? 'Procurando participantes e carregando o vídeo…'
                : 'WebTorrent conectado'}
            </span>
          )}
          <button className="btn glass" onClick={() => consent(false)}>
            {failed ? 'Voltar' : 'Desconectar'}
          </button>
        </div>
      )}
      {failed ? (
        provider === 'torrent' ? (
          <p role="alert">
            Não foi possível iniciar o torrent. Confira se há participantes WebRTC ou uma fonte
            HTTPS ativa e se o vídeo é MP4 ou WebM. Tente outro player.
          </p>
        ) : (
          <Failure />
        )
      ) : (
        provider !== 'vimeo' && (
          <div className="flex gap-4 flex-wrap items-center text-sm muted">
            {levels.length > 1 && (
              <label>
                Qualidade{' '}
                <select
                  onChange={(e) => {
                    if (hls.current) hls.current.currentLevel = Number(e.target.value)
                  }}
                >
                  <option value="-1">Automática</option>
                  {levels.map((l, i) => (
                    <option key={i} value={i}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span>
              Com o player em foco · K reproduzir ou pausar · J/L voltar ou avançar · M som · F tela
              cheia
            </span>
          </div>
        )
      )}
    </>
  )
}
export function Playback({
  item,
  ep,
  report,
}: {
  item: Title
  ep?: Episode
  report: (id: string) => ReactNode
}) {
  const [rows, set] = useState<Source[]>()
  const [choice, choose] = useState('')
  useEffect(() => {
    let live = true
    sources(ep ? 'episode_id' : item.kind === 'filme' ? 'movie_id' : 'series_id', ep?.id ?? item.id)
      .then((r) => {
        if (live) set(r)
      })
      .catch(() => {
        if (live) set([])
      })
    return () => {
      live = false
    }
  }, [item, ep])
  if (!rows) return <p role="status">Consultando fontes…</p>
  const active = rows.find((s) => s.id === choice) ?? rows.find((s) => !s.position) ?? rows[0]
  if (!active) return <Failure />
  return (
    <section>
      <Engine key={active.id} item={item} source={active} episode={ep ? code(ep) : 0} />
      <div className="flex flex-wrap gap-3 items-center my-5">
        {rows.map((s) => (
          <button
            aria-pressed={active === s}
            key={s.id}
            onClick={() => choose(s.id)}
            className={
              'btn max-w-full flex-wrap py-2 wrap-anywhere ' + (active === s ? 'primary' : 'glass')
            }
          >
            {s.label || providers[s.provider]} · {s.language} · {s.quality}
            {!s.position ? ' · Principal' : ''}
          </button>
        ))}
        {report(active.id)}
      </div>
      <p className="muted">
        {providers[active.provider]} · {active.availability || 'Disponível'} · Reprodução autorizada
      </p>
    </section>
  )
}
