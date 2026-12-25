import crypto from 'node:crypto';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB decoded image limit

export type AllowedImageExt = 'jpg' | 'png' | 'webp';

export interface ParsedImageUpload {
  ext: AllowedImageExt;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  buffer: Buffer;
}

const DATA_URL_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;
const SAFE_UPLOAD_FILENAME_REGEX = /^upload-[a-z0-9-]{6,80}\.(jpg|png|webp)$/;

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
    return { ok: false, error: 'Размер изображения превышает 5 МБ.' };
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
    return { ok: false, error: 'Размер изображения превышает 5 МБ.' };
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

export function getUploadMimeType(filename: string): string | null {
  if (!isSafeUploadFilename(filename)) return null;
  if (filename.endsWith('.jpg')) return 'image/jpeg';
  if (filename.endsWith('.png')) return 'image/png';
  if (filename.endsWith('.webp')) return 'image/webp';
  return null;
}
