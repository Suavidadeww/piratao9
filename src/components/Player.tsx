import { useCallback, useEffect, useRef, useState } from 'react'
import { useCatalog } from '../hooks/useCatalog'
import type { Playback } from '../hooks/useDevice'
import type { Title } from '../types/title'

type YouTubeWindow = Window & { YT?: typeof YT; onYouTubeIframeAPIReady?: () => void }
let api: Promise<typeof YT> | undefined
function youtube() {
  const global = window as YouTubeWindow
  if (global.YT?.Player) return Promise.resolve(global.YT)
  if (!api)
    api = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      global.onYouTubeIframeAPIReady = () => {
        if (global.YT) resolve(global.YT)
      }
      script.onerror = () => {
        api = undefined
        script.remove()
        reject(new Error('API indisponível'))
      }
      document.head.append(script)
    })
  return api
}
interface Props {
  item: Title
  mode: Playback['mode']
  src: string
  episode: number
  youtubeSource?: boolean
  preview?: boolean
}
export function Player({ item, src, mode, episode, youtubeSource, preview }: Props) {
  const { device, record } = useCatalog()
  const id = item.id
  const iframe = useRef<HTMLIFrameElement>(null)
  const [limited, setLimited] = useState(false)
  const [start] = useState(() =>
    preview
      ? 0
      : Math.floor(
          device.history.find(
            (p) => p.id === id && p.episode === episode && p.mode === mode && !p.finished,
          )?.seconds ?? 0,
        ),
  )
  const last = useRef(0)
  const save = useCallback(
    (seconds: number, duration: number, ended = false, force = false) => {
      if (
        !Number.isFinite(seconds) ||
        !Number.isFinite(duration) ||
        duration <= 0 ||
        (seconds < 1 && !ended)
      )
        return
      if (!ended && !force && Math.abs(seconds - last.current) < 3) return
      last.current = seconds
      if (preview) return
      record({ id, mode, episode, seconds, duration, finished: ended || duration - seconds <= 1 })
    },
    [id, mode, episode, record, preview],
  )
  useEffect(() => {
    const frame = iframe.current
    if (!frame) return
    let active = true
    let player: YT.Player | undefined
    let interval: number | undefined
    const flush = (ended = false) => {
      if (player?.getCurrentTime && player.getDuration)
        save(player.getCurrentTime(), player.getDuration(), ended, true)
    }
    const leave = () => flush()
    window.addEventListener('pagehide', leave)
    void youtube()
      .then((yt) => {
        if (!active) return
        player = new yt.Player(frame, {
          events: {
            onStateChange: (event) => {
              if (!active) return
              window.clearInterval(interval)
              if (event.data === yt.PlayerState.PLAYING)
                interval = window.setInterval(() => flush(), 3000)
              if (event.data === yt.PlayerState.PAUSED || event.data === yt.PlayerState.ENDED)
                flush(event.data === yt.PlayerState.ENDED)
            },
            onError: () => {
              if (active) setLimited(true)
            },
          },
        })
      })
      .catch(() => {
        if (active) setLimited(true)
      })
    return () => {
      active = false
      window.removeEventListener('pagehide', leave)
      window.clearInterval(interval)
      flush()
      player?.destroy()
    }
  }, [save])
  if (!/^[\w-]{11}$/.test(src)) return <p role="alert">Vídeo indisponível.</p>
  return (
    <>
      <iframe
        ref={iframe}
        title={(youtubeSource ? 'Reproduzir ' : 'Trailer de ') + item.title}
        className="player"
        src={
          'https://www.youtube-nocookie.com/embed/' +
          src +
          '?autoplay=1&hl=pt-BR&cc_lang_pref=pt&enablejsapi=1&origin=' +
          encodeURIComponent(location.origin) +
          '&start=' +
          start
        }
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
      />
      {limited && (
        <p className="muted" role="status">
          O YouTube não disponibilizou a reprodução ou o acompanhamento deste vídeo.
        </p>
      )}
    </>
  )
}
