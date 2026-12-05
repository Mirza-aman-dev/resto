import { supabase } from '@/lib/supabase'

const FOOD_IMAGES_BUCKET = 'food-images'

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function sanitizeFileName(name = 'image') {
  const cleaned = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return cleaned || 'image.jpg'
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('Could not decode selected image file'))
    }
    img.src = objectUrl
  })
}

export async function generateSquareThumbnailBlob(file, targetSize = 320) {
  const img = await loadImageElement(file)
  const canvas = document.createElement('canvas')
  canvas.width = targetSize
  canvas.height = targetSize

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable')
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // Fill warm neutral backdrop for transparent PNGs
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, targetSize, targetSize)

  const srcW = img.naturalWidth || img.width
  const srcH = img.naturalHeight || img.height
  const minSide = Math.min(srcW, srcH)
  const sx = Math.max(0, (srcW - minSide) / 2)
  const sy = Math.max(0, (srcH - minSide) / 2)

  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize)

  const blob = await new Promise((resolve) => {
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob) {
          resolve(webpBlob)
          return
        }
        canvas.toBlob((jpegBlob) => resolve(jpegBlob), 'image/jpeg', 0.88)
      },
      'image/webp',
      0.86
    )
  })

  if (!blob) {
    throw new Error('Failed to encode resized thumbnail')
  }

  return blob
}

export async function uploadFoodMedia({ fullFile, customThumbFile }) {
  let imageUrl = null
  let thumbnailUrl = null

  const batchId = makeUuid()

  if (fullFile) {
    const safeName = sanitizeFileName(fullFile.name)
    const fullPath = `full/${batchId}-${safeName}`

    const { error: fullUploadError } = await supabase.storage
      .from(FOOD_IMAGES_BUCKET)
      .upload(fullPath, fullFile, {
        cacheControl: '3600',
        upsert: true,
        contentType: fullFile.type || 'image/jpeg',
      })

    if (fullUploadError) {
      throw new Error(`Full image upload failed: ${fullUploadError.message}`)
    }

    const { data: fullPublic } = supabase.storage
      .from(FOOD_IMAGES_BUCKET)
      .getPublicUrl(fullPath)

    imageUrl = fullPublic?.publicUrl || null

    if (!customThumbFile) {
      const autoThumbBlob = await generateSquareThumbnailBlob(fullFile, 320)
      const ext = autoThumbBlob.type === 'image/webp' ? 'webp' : 'jpg'
      const thumbPath = `thumbs/${batchId}-thumb.${ext}`

      const { error: thumbUploadError } = await supabase.storage
        .from(FOOD_IMAGES_BUCKET)
        .upload(thumbPath, autoThumbBlob, {
          cacheControl: '3600',
          upsert: true,
          contentType: autoThumbBlob.type,
        })

      if (thumbUploadError) {
        throw new Error(`Thumbnail upload failed: ${thumbUploadError.message}`)
      }

      const { data: thumbPublic } = supabase.storage
        .from(FOOD_IMAGES_BUCKET)
        .getPublicUrl(thumbPath)

      thumbnailUrl = thumbPublic?.publicUrl || imageUrl
    }
  }

  if (customThumbFile) {
    const customThumbBlob = await generateSquareThumbnailBlob(customThumbFile, 320)
    const ext = customThumbBlob.type === 'image/webp' ? 'webp' : 'jpg'
    const customThumbPath = `thumbs/${batchId}-custom-thumb.${ext}`

    const { error: customThumbError } = await supabase.storage
      .from(FOOD_IMAGES_BUCKET)
      .upload(customThumbPath, customThumbBlob, {
        cacheControl: '3600',
        upsert: true,
        contentType: customThumbBlob.type,
      })

    if (customThumbError) {
      throw new Error(`Custom thumbnail upload failed: ${customThumbError.message}`)
    }

    const { data: customThumbPublic } = supabase.storage
      .from(FOOD_IMAGES_BUCKET)
      .getPublicUrl(customThumbPath)

    thumbnailUrl = customThumbPublic?.publicUrl || null
  }

  return { imageUrl, thumbnailUrl }
}
