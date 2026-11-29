/**
 * Shrink a photo in the browser before upload (max side 1800px, WebP, JPEG fallback),
 * so a 6 MB phone photo becomes ~250 KB and the server needs no image library.
 *
 * Decode chain (older iPhones reject the options object): createImageBitmap(file, opts)
 * → createImageBitmap(file) → <img> + object URL. If everything fails, the original
 * file is uploaded as-is (the server still validates type and size).
 */
const MAX_SIDE = 1800

async function decode(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* try next */ }
    try { return await createImageBitmap(file) } catch { /* try next */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 1000) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')) }
    img.src = url
  })
}

const toBlob = (canvas, type, q) => new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, q))

export async function resizeImage(file) {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) return file
  try {
    const src = await decode(file)
    const w = src.width || src.naturalWidth
    const h = src.height || src.naturalHeight
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h))
    // Already small and light: keep the original
    if (scale === 1 && file.size < 600 * 1024) return file

    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
    src.close?.()

    // PNG with transparency (cut-outs) must keep it: WebP keeps alpha, JPEG doesn't
    let blob = await toBlob(canvas, 'image/webp', 0.86)
    let ext = 'webp'
    if (!blob || blob.type !== 'image/webp') {
      if (file.type === 'image/png') return file // browser can't make WebP: keep the PNG and its transparency
      blob = await toBlob(canvas, 'image/jpeg', 0.86)
      ext = 'jpg'
    }
    if (!blob || blob.size >= file.size) return file
    const base = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${base}.${ext}`, { type: blob.type })
  } catch {
    return file
  }
}
