import WebTorrent, { type TorrentFile } from '../vendor/webtorrent/index.js'
import Memory from 'memory-chunk-store'
import codec from 'bencode'
import { allowed } from './sources'

import { isMagnetPath, magnetUri, torrentTracker as tracker } from './magnet'
const mb = 1024 * 1024
const decode = (v: unknown) => (v instanceof Uint8Array ? new TextDecoder().decode(v) : '')
function list(input: unknown): string[] {
  return (Array.isArray(input) ? input.flat(1) : [input]).map(decode)
}

async function manifest(url: string, signal: AbortSignal) {
  if (!allowed('torrent', url)) throw Error()
  const response = await fetch(url, {
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    signal,
  })
  const reader = response.body?.getReader()
  if (!response.ok || !reader) throw Error()
  const bytes = new Uint8Array(2 * mb)
  let offset = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    if (offset + value.length > bytes.length) {
      await reader.cancel()
      throw Error()
    }
    bytes.set(value, offset)
    offset += value.length
  }
  return prepareTorrent(bytes.subarray(0, offset))
}

export function prepareTorrent(bytes: Uint8Array) {
  if (!bytes.length || bytes.length > 2 * mb) throw Error()
  const raw = codec.decode(bytes)
  const info = raw.info as Record<string, unknown>
  const piece = Number(info['piece length'])
  const length = Number(info.length)
  if (
    info.files ||
    info.private ||
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    !Number.isSafeInteger(piece) ||
    piece < 16384 ||
    piece > 8 * mb ||
    !(info.pieces instanceof Uint8Array) ||
    info.pieces.length !== 20 * Math.ceil(length / piece) ||
    !/^[^/\\]+\.(mp4|webm)$/i.test(decode(info.name))
  )
    throw Error()
  const trackers = [decode(raw.announce), ...list(raw['announce-list'])]
  const announce = trackers.some((s) => s === tracker || s === tracker + '/') ? [tracker] : []
  const seeds = list(raw['url-list'])
    .filter((s) => allowed('mp4', s) || allowed('webm', s))
    .slice(0, 3)
  if (!announce.length && !seeds.length) throw Error()
  return {
    bytes: codec.encode({ info, 'announce-list': announce.map((s) => [s]), 'url-list': seeds }),
    p2p: !!announce.length,
  }
}

// WebTorrent 3.0.21 must forget evicted pieces so seeking can fetch them again.
class WindowStore extends Memory {
  private readonly order = new Set<number>()
  private readonly capacity: number
  private readonly torrent: { _markUnverified: (index: number) => void }
  constructor(size: number, opts: { torrent: { _markUnverified: (index: number) => void } }) {
    super(size, opts)
    this.capacity = Math.floor((64 * mb) / size)
    this.torrent = opts.torrent
  }
  override put(i: number, bytes: Uint8Array, cb: (err?: Error) => void) {
    super.put(i, bytes, cb)
    this.order.add(i)
    if (this.order.size > this.capacity) {
      const oldest = this.order.values().next().value!
      this.order.delete(oldest)
      delete this.chunks[oldest]
      this.torrent._markUnverified(oldest)
    }
  }
}

// Limit selection ahead of the playhead, including requests for the rest of a movie.
function read(file: TorrentFile, start: number, end: number) {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (start <= end) {
        reader ??= file
          .stream({ start, end: Math.max(1, Math.min(end, start + 4 * mb - 1)) })
          .getReader()
        const { value, done } = await reader.read()
        if (done) {
          reader = undefined
          continue
        }
        const chunk = value.subarray(0, end - start + 1)
        start += chunk.length
        controller.enqueue(chunk)
        return
      }
      await reader?.cancel()
      controller.close()
    },
    cancel() {
      return reader?.cancel()
    },
  })
}

export async function playTorrent(
  video: HTMLVideoElement,
  url: string,
  signal: AbortSignal,
  fail: (message?: string) => void,
  status: (message: string, waiting?: boolean) => void,
) {
  const sw = navigator.serviceWorker
  if (!sw)
    return fail(
      'Este navegador não permite o serviço de reprodução. Use outro navegador ou player.',
    )
  if (import.meta.env.DEV) await sw.register('/p9-dev-stream.js')
  else if (!sw.controller) await sw.register('/sw.js')
  const magnet = isMagnetPath(url)
  const data = magnet ? { bytes: magnetUri(url), p2p: true } : await manifest(url, signal)
  await sw.ready
  if (!sw.controller)
    await new Promise<void>((resolve) =>
      sw.addEventListener('controllerchange', () => resolve(), { once: true, signal }),
    )
  signal.throwIfAborted()
  const id = crypto.randomUUID()
  const client = new WebTorrent({
    tracker: data.p2p ? {} : false,
    webSeeds: !magnet,
    dht: false,
    lsd: false,
    maxConns: 12,
  })
  signal.addEventListener(
    'abort',
    () => {
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (!client.destroyed) client.destroy()
    },
    { once: true },
  )
  client.on('error', () => fail('A conexão com a rede WebTorrent falhou. Tente outro player.'))
  const torrent = client.add(
    data.bytes,
    { store: WindowStore, destroyStoreOnDestroy: true, storeCacheSlots: 0, deselect: true },
    ({ files, private: restricted, pieceLength, infoHash }) => {
      if (signal.aborted) return
      const file = files[0]
      const ext = file?.name.split('.').pop()?.toLowerCase()
      if (restricted || (magnet && url !== '/webtorrent/' + infoHash))
        return fail('Torrent privado ou identificador inválido.')
      if (pieceLength < 16384 || pieceLength > 8 * mb)
        return fail('O tamanho dos blocos é incompatível com este player.')
      if (files.length !== 1 || !file || (ext !== 'webm' && ext !== 'mp4'))
        return fail('O torrent precisa conter apenas um arquivo MP4 ou WebM.')
      if (!video.canPlayType('video/' + ext))
        return fail('Este navegador não oferece suporte ao formato do vídeo.')
      status('Carregando o vídeo…')
      sw.addEventListener(
        'message',
        (event) => {
          const msg = event.data
          if (event.source !== sw.controller || msg?.type !== 'p9-stream' || msg.id !== id) return
          const stream = read(file, msg.start, msg.end)
          try {
            event.ports[0].postMessage(stream, [stream])
          } catch {
            fail('O navegador não permite transmitir o vídeo para o player.')
          }
        },
        { signal },
      )
      video.src = '/_p9_stream/' + id + '/' + file.length + '.' + ext
      // Browsers may require a second tap on the native controls after discovery.
      void video.play().catch(() => {})
    },
  )
  if (magnet) {
    let connected = false
    const update = (text: string, waiting = false) => {
      if (!signal.aborted && video.readyState === 0) status(text, waiting)
    }
    torrent.on('trackerAnnounce', () => {
      if (!connected && !torrent.numPeers)
        update('Ainda não há participantes WebRTC conectados. Aguardando uma fonte…', true)
    })
    torrent.on('wire', () => {
      connected = true
      update('Participante conectado. Recebendo os dados do torrent…')
    })
    torrent.on('metadata', () => update('Dados do torrent recebidos. Preparando o vídeo…'))
  }
}
