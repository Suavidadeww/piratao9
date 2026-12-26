import sharp from 'sharp'
import fs from 'node:fs/promises'
const mark = await fs.readFile('public/favicon.svg', 'utf8')
for (const [file, size, pad] of [
  ['icon-192', 192, 6],
  ['icon-512', 512, 6],
  ['apple-touch-icon', 180, 6],
  ['maskable-512', 512, 10],
]) {
  const side = 44 + pad * 2
  const svg = mark.replace('0 0 44 44', [-pad, -pad, side, side].join(' '))
  await sharp(Buffer.from(svg))
    .resize(size)
    .flatten({ background: '#09090B' })
    .png()
    .toFile('public/' + file + '.png')
}
