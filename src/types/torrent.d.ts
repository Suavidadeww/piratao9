declare module 'memory-chunk-store' {
  export default class Memory {
    constructor(size: number, options: object)
    chunks: Uint8Array[]
    put(index: number, data: Uint8Array, cb: (err?: Error) => void): void
  }
}
declare module 'bencode' {
  const codec: {
    decode(input: Uint8Array): Record<string, unknown>
    encode(value: unknown): Uint8Array
  }
  export default codec
}
