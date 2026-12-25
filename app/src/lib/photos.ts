/** A photograph as it is kept and sent: two sizes of JPEG. Bytes, because Safari can lose stored files. */
export type LocalPhoto = { id: string; full: ArrayBuffer; thumb: ArrayBuffer }

const FULL = 1600
const THUMB = 480

export function fit(width: number, height: number, longest: number) {
  const scale = Math.min(1, longest / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

async function jpeg(picture: ImageBitmap, longest: number, quality: number) {
  const { width, height } = fit(picture.width, picture.height, longest)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')
  if (!g) throw new Error('no canvas')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, width, height)
  g.drawImage(picture, 0, 0, width, height)
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
  // iPhones keep canvas memory until it is made small
  canvas.width = canvas.height = 0
  if (!blob) throw new Error('no jpeg')
  return blob.arrayBuffer()
}

/** Redrawing the picture makes it small enough to send, and drops the location and camera details inside it. */
export async function preparePhoto(file: Blob): Promise<LocalPhoto> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    return { id: crypto.randomUUID(), full: await jpeg(picture, FULL, 0.82), thumb: await jpeg(picture, THUMB, 0.76) }
  } finally {
    picture.close()
  }
}

export function toBase64(bytes: ArrayBuffer) {
  const view = new Uint8Array(bytes)
  let text = ''
  for (let i = 0; i < view.length; i += 0x8000) text += String.fromCharCode(...view.subarray(i, i + 0x8000))
  return btoa(text)
}
