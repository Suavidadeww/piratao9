export interface TorrentFile {
  length: number
  name: string
  stream(range: { start: number; end: number }): ReadableStream<Uint8Array>
}
export default class WebTorrent {
  constructor(options: Record<string, unknown>)
  add(
    bytes: Uint8Array | string,
    options: Record<string, unknown>,
    ready: (torrent: {
      files: TorrentFile[]
      private?: boolean
      pieceLength: number
      infoHash: string
    }) => void,
  ): {
    on(event: 'wire' | 'trackerAnnounce' | 'metadata', callback: () => void): void
    numPeers: number
  }
  on(event: 'error', callback: () => void): void
  destroy(): void
  destroyed: boolean
}
