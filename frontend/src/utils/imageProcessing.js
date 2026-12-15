export const IMAGE_LIMITS = Object.freeze({
  maxBytes: 5 * 1024 * 1024,
  maxDimension: 4096,
  maxPixels: 16_000_000,
  maxBrowserInputBytes: 50 * 1024 * 1024,
  maxDecodePixels: 60_000_000,
})

export const PUBLICATION_IMAGE_LIMITS = Object.freeze({
  maxBytes: 2 * 1024 * 1024,
  maxDimension: 2560,
  maxPixels: 50_000_000,
  maxBrowserInputBytes: 25 * 1024 * 1024,
  maxDecodePixels: 50_000_000,
})

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const JPEG_SOFS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])

function matches(bytes, values, offset = 0) {
  return values.every((value, index) => bytes[offset + index] === value)
}

function parseJpeg(bytes) {
  let offset = 2
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error('This JPEG file is corrupt.')
    while (bytes[offset] === 0xff) offset += 1
    const marker = bytes[offset]
    offset += 1
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) break
    const length = (bytes[offset] << 8) | bytes[offset + 1]
    if (length < 2 || offset + length > bytes.length) throw new Error('This JPEG file is corrupt.')
    if (JPEG_SOFS.has(marker)) {
      if (length < 7) throw new Error('This JPEG file is corrupt.')
      return {
        format: 'JPEG',
        width: (bytes[offset + 5] << 8) | bytes[offset + 6],
        height: (bytes[offset + 3] << 8) | bytes[offset + 4],
        animated: false,
      }
    }
    offset += length
  }
  throw new Error('This JPEG file is corrupt or missing image dimensions.')
}

function parsePng(bytes) {
  if (bytes.length < 33 || !matches(bytes, PNG_SIGNATURE)) throw new Error('This PNG file is corrupt.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') throw new Error('This PNG file is corrupt.')
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  let offset = 8
  let animated = false
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (type === 'acTL') animated = true
    if (length > bytes.length - offset - 12) throw new Error('This PNG file is corrupt.')
    offset += length + 12
    if (type === 'IEND') break
  }
  return { format: 'PNG', width, height, animated }
}

function parseWebp(bytes) {
  if (bytes.length < 30 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF' || String.fromCharCode(...bytes.subarray(8, 12)) !== 'WEBP') {
    throw new Error('This WebP file is corrupt.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  let width = 0
  let height = 0
  let animated = false
  while (offset + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(offset, offset + 4))
    const size = view.getUint32(offset + 4, true)
    const data = offset + 8
    if (size > bytes.length - data) throw new Error('This WebP file is corrupt.')
    if (type === 'VP8X' && size >= 10) {
      animated ||= (bytes[data] & 0x02) !== 0
      width = 1 + bytes[data + 4] + (bytes[data + 5] << 8) + (bytes[data + 6] << 16)
      height = 1 + bytes[data + 7] + (bytes[data + 8] << 8) + (bytes[data + 9] << 16)
    } else if (type === 'VP8 ' && size >= 10 && bytes[data + 3] === 0x9d && bytes[data + 4] === 0x01 && bytes[data + 5] === 0x2a) {
      width ||= (bytes[data + 6] | (bytes[data + 7] << 8)) & 0x3fff
      height ||= (bytes[data + 8] | (bytes[data + 9] << 8)) & 0x3fff
    } else if (type === 'VP8L' && size >= 5 && bytes[data] === 0x2f) {
      width ||= 1 + bytes[data + 1] + ((bytes[data + 2] & 0x3f) << 8)
      height ||= 1 + (bytes[data + 2] >> 6) + (bytes[data + 3] << 2) + ((bytes[data + 4] & 0x0f) << 10)
    } else if (type === 'ANIM' || type === 'ANMF') {
      animated = true
    }
    offset = data + size + (size % 2)
  }
  if (!width || !height) throw new Error('This WebP file is corrupt or missing image dimensions.')
  return { format: 'WEBP', width, height, animated }
}

async function inspectImage(file, limits) {
  if (file.size <= 0) throw new Error('This file is empty.')
  if (file.size > limits.maxBrowserInputBytes) {
    throw new Error(`This image is larger than the ${formatFileSize(limits.maxBrowserInputBytes)} original-file limit.`)
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  let image
  if (matches(bytes, PNG_SIGNATURE)) image = parsePng(bytes)
  else if (bytes[0] === 0xff && bytes[1] === 0xd8) image = parseJpeg(bytes)
  else if (String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') image = parseWebp(bytes)
  else throw new Error('Only JPEG, PNG, and WebP image files are supported.')

  if (image.animated) throw new Error('Animated images are not accepted. Choose a still image; animation is never flattened automatically.')
  if (!image.width || !image.height) throw new Error('This image has invalid dimensions.')
  if (image.width * image.height > limits.maxDecodePixels) {
    throw new Error(`This image exceeds the ${limits.maxDecodePixels.toLocaleString()}-pixel decoding limit.`)
  }
  return image
}

async function decodeImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch (error) {
      if (error.name !== 'TypeError') throw new Error('The image could not be decoded. Choose a valid JPEG, PNG, or WebP file.', { cause: error })
      try { return await createImageBitmap(file) } catch (fallbackError) {
        throw new Error('The image could not be decoded. Choose a valid JPEG, PNG, or WebP file.', { cause: fallbackError })
      }
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: (context, width, height) => context.drawImage(image, 0, 0, width, height),
      close: () => {},
    }
  } catch {
    throw new Error('The image could not be decoded. Choose a valid JPEG, PNG, or WebP file.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || !blob.size) reject(new Error('The browser could not optimize this image. Try another file.'))
      else resolve(blob)
    }, type, quality)
  })
}

function makeOutputFile(blob, original) {
  const extension = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg'
  const baseName = original.name.replace(/\.[^.]+$/, '') || 'image'
  return new File([blob], `${baseName}-optimized.${extension}`, { type: blob.type, lastModified: original.lastModified })
}

export function formatFileSize(size) {
  if (!Number.isFinite(size) || size <= 0) return '0 B'
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export async function prepareImageFile(file, limits = IMAGE_LIMITS) {
  const header = await inspectImage(file, limits)
  const bitmap = await decodeImage(file)
  const width = bitmap.width
  const height = bitmap.height
  const pixels = width * height
  const needsResize = width > limits.maxDimension || height > limits.maxDimension || pixels > limits.maxPixels
  // Keep a small margin for the server's mandatory sanitation re-encode.
  const needsCompression = file.size > limits.maxBytes - Math.min(256 * 1024, Math.floor(limits.maxBytes * 0.1))

  if (!needsResize && !needsCompression) {
    bitmap.close?.()
    return { file, originalName: file.name, originalSize: file.size, optimized: false, width, height, format: header.format }
  }

  let scale = Math.min(
    1,
    limits.maxDimension / width,
    limits.maxDimension / height,
    Math.sqrt(limits.maxPixels / pixels),
  )
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { alpha: true })
  if (!context) {
    bitmap.close?.()
    throw new Error('This browser cannot process images. Try a supported browser or a smaller file.')
  }
  const targetType = header.format === 'PNG' ? 'image/webp' : header.format === 'JPEG' ? 'image/jpeg' : 'image/webp'
  const qualities = targetType === 'image/jpeg' ? [0.9, 0.84, 0.78, 0.72, 0.68] : [0.9, 0.84, 0.78, 0.72]

  try {
    for (let dimensionPass = 0; dimensionPass < 9; dimensionPass += 1) {
      const outputWidth = Math.max(1, Math.floor(width * scale))
      const outputHeight = Math.max(1, Math.floor(height * scale))
      canvas.width = outputWidth
      canvas.height = outputHeight
      context.clearRect(0, 0, outputWidth, outputHeight)
      if (bitmap.draw) bitmap.draw(context, outputWidth, outputHeight)
      else context.drawImage(bitmap, 0, 0, outputWidth, outputHeight)

      const types = targetType === 'image/webp' ? ['image/webp', 'image/png'] : [targetType]
      for (const type of types) {
        const attemptQualities = type === 'image/png' ? [undefined] : qualities
        for (const quality of attemptQualities) {
          const blob = await canvasBlob(canvas, type, quality)
          if (blob.size <= limits.maxBytes) {
            const optimizedFile = makeOutputFile(blob, file)
            return {
              file: optimizedFile,
              originalName: file.name,
              originalSize: file.size,
              optimized: true,
              width: outputWidth,
              height: outputHeight,
              format: header.format,
            }
          }
        }
      }
      scale *= 0.82
    }
  } finally {
    bitmap.close?.()
    canvas.width = 0
    canvas.height = 0
  }
  throw new Error(`This image could not be reduced below the ${formatFileSize(limits.maxBytes)} optimized-file limit. Choose a smaller image.`)
}
