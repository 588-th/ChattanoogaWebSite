import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB decoded image limit before compression
export const MAX_IMAGE_DIMENSION = 2200;
export const MAX_INPUT_PIXELS = 40_000_000; // 40 MP guard against decompression bombs
export const UPLOAD_WEBP_QUALITY = 90;

export type AllowedImageExt = 'jpg' | 'png' | 'webp';

export interface ParsedImageUpload {
  ext: AllowedImageExt;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  buffer: Buffer;
}

export interface OptimizedImageUpload extends ParsedImageUpload {
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  optimized: boolean;
}

const DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;
const SAFE_UPLOAD_FILENAME_REGEX = /^upload-[a-z0-9-]{6,80}\.(jpg|png|webp)$/;
const SAFE_ASSET_JPEG_REGEX = /^[a-zA-Z0-9_-]{1,100}\.jpe?g$/i;

type SharpFactory = typeof import('sharp').default;
let cachedSharp: SharpFactory | null | undefined;

async function getSharp(): Promise<SharpFactory | null> {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const mod = await import('sharp');
    cachedSharp = mod.default;
  } catch {
    cachedSharp = null;
  }
  return cachedSharp;
}

function detectMagicImageFormat(
  buf: Buffer,
): { ext: AllowedImageExt; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

export function parseAndValidateImageUpload(
  dataUrl: unknown,
): { ok: true; data: ParsedImageUpload } | { ok: false; error: string } {
  if (typeof dataUrl !== 'string' || dataUrl.length === 0) {
    return { ok: false, error: 'Файл изображения не передан.' };
  }

  // Upper bound before regex to avoid excessive processing on giant strings
  if (dataUrl.length > Math.ceil(MAX_UPLOAD_BYTES * 1.45) + 128) {
    return { ok: false, error: 'Размер изображения превышает 10 МБ.' };
  }

  const match = DATA_URL_REGEX.exec(dataUrl.trim());
  if (!match) {
    return {
      ok: false,
      error: 'Поддерживаются только изображения JPG, PNG и WebP.',
    };
  }

  const declaredMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Body = match[2].replace(/\s+/g, '');
  if (base64Body.length === 0) {
    return { ok: false, error: 'Передан пустой файл изображения.' };
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    return { ok: false, error: 'Не удалось прочитать файл изображения.' };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'Размер изображения превышает 10 МБ.' };
  }

  const detected = detectMagicImageFormat(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'Содержимое файла не соответствует формату JPG, PNG или WebP.',
    };
  }

  if (detected.mime !== declaredMime) {
    return {
      ok: false,
      error: 'Формат файла не совпадает с его содержимым.',
    };
  }

  return {
    ok: true,
    data: {
      ext: detected.ext,
      mime: detected.mime,
      buffer,
    },
  };
}

/**
 * Automatically resizes oversized uploads (max 2200px), bakes EXIF orientation,
 * strips metadata (GPS/camera EXIF), and converts to high-quality WebP with smart chroma subsampling.
 */
export async function optimizeUploadedImage(
  parsed: ParsedImageUpload,
): Promise<{ ok: true; data: OptimizedImageUpload } | { ok: false; error: string }> {
  const originalBytes = parsed.buffer.length;
  const sharp = await getSharp();

  if (!sharp) {
    return {
      ok: true,
      data: {
        ...parsed,
        originalBytes,
        optimizedBytes: originalBytes,
        width: 0,
        height: 0,
        optimized: false,
      },
    };
  }

  try {
    const metadata = await sharp(parsed.buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    }).metadata();

    const srcWidth = metadata.width ?? 0;
    const srcHeight = metadata.height ?? 0;
    if (srcWidth <= 0 || srcHeight <= 0) {
      return {
        ok: false,
        error: 'Не удалось определить размеры изображения. Файл может быть повреждён.',
      };
    }

    const needsResize = srcWidth > MAX_IMAGE_DIMENSION || srcHeight > MAX_IMAGE_DIMENSION;
    const needsRotate = Boolean(metadata.orientation && metadata.orientation !== 1);
    const isSmallTransparentGraphic =
      Boolean(metadata.hasAlpha) && Math.max(srcWidth, srcHeight) <= 512;

    const { data: webpBuffer, info } = await sharp(parsed.buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      failOn: 'error',
    })
      .rotate() // Auto-orient and strip EXIF/GPS metadata by default
      .resize(MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({
        quality: isSmallTransparentGraphic ? 94 : UPLOAD_WEBP_QUALITY,
        alphaQuality: 95,
        smartSubsample: true,
        effort: 6,
      })
      .toBuffer({ resolveWithObject: true });

    // Never inflate an already tiny / minimal image (e.g., 1x1 icon or pre-compressed tiny asset)
    if (!needsResize && !needsRotate && webpBuffer.length >= originalBytes) {
      return {
        ok: true,
        data: {
          ...parsed,
          originalBytes,
          optimizedBytes: originalBytes,
          width: srcWidth,
          height: srcHeight,
          optimized: false,
        },
      };
    }

    return {
      ok: true,
      data: {
        ext: 'webp',
        mime: 'image/webp',
        buffer: webpBuffer,
        originalBytes,
        optimizedBytes: webpBuffer.length,
        width: info.width,
        height: info.height,
        optimized: true,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Не удалось обработать изображение. Проверьте, что файл не повреждён.',
    };
  }
}

export function createSafeUploadFilename(ext: AllowedImageExt): string {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(8).toString('hex');
  return `upload-${ts}-${rand}.${ext}`;
}

export function isSafeUploadFilename(filename: string): boolean {
  return typeof filename === 'string' && SAFE_UPLOAD_FILENAME_REGEX.test(filename);
}

export function resolveConfinedUploadPath(uploadsDir: string, filename: string): string | null {
  if (!isSafeUploadFilename(filename)) return null;
  const resolvedRoot = path.resolve(uploadsDir);
  const targetPath = path.resolve(resolvedRoot, filename);
  if (!targetPath.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  return targetPath;
}

export function resolveConfinedWebpSiblingPath(
  assetsDir: string,
  jpegFilename: string,
): string | null {
  if (typeof jpegFilename !== 'string' || !SAFE_ASSET_JPEG_REGEX.test(jpegFilename)) {
    return null;
  }
  const webpFilename = jpegFilename.replace(/\.jpe?g$/i, '.webp');
  const resolvedRoot = path.resolve(assetsDir);
  const targetPath = path.resolve(resolvedRoot, webpFilename);
  if (!targetPath.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  if (!fs.existsSync(targetPath)) {
    return null;
  }
  return targetPath;
}

export function getUploadMimeType(filename: string): string | null {
  if (!isSafeUploadFilename(filename)) return null;
  if (filename.endsWith('.jpg')) return 'image/jpeg';
  if (filename.endsWith('.png')) return 'image/png';
  if (filename.endsWith('.webp')) return 'image/webp';
  return null;
}
