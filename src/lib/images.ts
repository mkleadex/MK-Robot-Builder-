import { supabase } from './supabase'

export const MAX_SCREENSHOTS = 5
export const MAX_BYTES = 5 * 1024 * 1024 // 5 MB
export const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp']

/** Returns an error message, or null if the file is OK. */
export function checkImage(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return `"${file.name}" is not a PNG, JPG or WEBP image.`
  if (file.size > MAX_BYTES) return `"${file.name}" is bigger than 5 MB.`
  return null
}

/**
 * Shrinks a chart screenshot before upload (max 1568px, what the AI can use
 * anyway). Saves upload time and AI cost. Falls back to the original file.
 */
async function shrink(file: File): Promise<{ blob: Blob; type: string; ext: string }> {
  const original = { blob: file as Blob, type: file.type, ext: file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg' }
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1568 / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return original
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!blob || blob.size >= file.size) return original
    return { blob, type: 'image/jpeg', ext: 'jpg' }
  } catch {
    return original
  }
}

/** Uploads one screenshot to the private bucket and records it. Returns the screenshot id. */
export async function uploadScreenshot(userId: string, robotId: string, file: File): Promise<string> {
  const err = checkImage(file)
  if (err) throw new Error(err)
  const { blob, type, ext } = await shrink(file)
  const path = `${userId}/${robotId}/${crypto.randomUUID()}.${ext}`

  const { error: upErr } = await supabase.storage.from('screenshots').upload(path, blob, { contentType: type, upsert: false })
  if (upErr) throw new Error(`Upload failed for "${file.name}": ${upErr.message}`)

  const { data, error } = await supabase
    .from('screenshots')
    .insert({ robot_id: robotId, user_id: userId, storage_path: path, mime_type: type, size_bytes: blob.size })
    .select('id')
    .single()
  if (error || !data) {
    await supabase.storage.from('screenshots').remove([path])
    if (error?.message.includes('MAX_5_SCREENSHOTS')) throw new Error('Each robot can have at most 5 screenshots.')
    throw new Error(`Could not save "${file.name}": ${error?.message}`)
  }
  return data.id as string
}

/** Short-lived links to view private screenshots. */
export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {}
  const { data } = await supabase.storage.from('screenshots').createSignedUrls(paths, 60 * 60)
  const out: Record<string, string> = {}
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl
  return out
}
