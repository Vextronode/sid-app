// Foto KK/KTP dari kamera ponsel sering lebih dari 5 MB (batas server).
// Diperkecil ke sisi terpanjang MAX_SIDE dan dikompres JPEG sebelum dikirim;
// bila browser tidak mendukung, berkas asli yang dikirim.
const MAX_SIDE = 1600
const QUALITY = 0.85

export async function shrinkImage(file: File): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file

  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)

    const context = canvas.getContext('2d')
    if (!context) return file

    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY),
    )

    return blob ?? file
  } catch {
    return file
  }
}
