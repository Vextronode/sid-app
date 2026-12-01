import sharp from 'sharp'

// Logo SIDUTama berlatar transparan. Ikon aplikasi (PWA, apple-touch-icon,
// notifikasi push) diberi latar putih agar tidak tampil hitam di launcher;
// favicon dibiarkan transparan mengikuti warna tab peramban.
const SRC = 'public/assets/image/Logo-SID.webp'
const OUT = 'public/assets/icons'
const WHITE = { r: 255, g: 255, b: 255, alpha: 1 }
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 }

const sizes = [
  { name: 'icon-192.png', size: 192, padding: 0 },
  { name: 'icon-512.png', size: 512, padding: 0 },
  // Zona aman maskable: logo di dalam lingkaran 80% kanvas.
  { name: 'icon-512-maskable.png', size: 512, padding: 64 },
]

for (const { name, size, padding } of sizes) {
  const inner = size - padding * 2
  await sharp(SRC)
    .resize(inner, inner, { fit: 'contain', background: WHITE })
    .extend({ top: padding, bottom: padding, left: padding, right: padding, background: WHITE })
    .flatten({ background: WHITE })
    .png()
    .toFile(`${OUT}/${name}`)
}

await sharp('public/assets/image/Logo-SID-mark.webp')
  .resize(64, 64, { fit: 'contain', background: TRANSPARENT })
  .png()
  .toFile('public/favicon.png')
