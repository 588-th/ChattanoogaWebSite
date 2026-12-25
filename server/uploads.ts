import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB decoded image limit before compression
export const MAX_SVG_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB limit for vector SVG uploads
export const MAX_IMAGE_DIMENSION = 2200;
export const MAX_INPUT_PIXELS = 40_000_000; // 40 MP guard against decompression bombs
export const UPLOAD_WEBP_QUALITY = 90;

export type AllowedImageExt = 'jpg' | 'png' | 'webp' | 'svg';
export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/svg+xml';

export interface ParsedImageUpload {
  ext: AllowedImageExt;
  mime: AllowedImageMime;
  buffer: Buffer;
}

export interface OptimizedImageUpload extends ParsedImageUpload {
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  optimized: boolean;
}

const DATA_URL_REGEX =
  /^data:(image\/(?:jpeg|jpg|png|webp|svg\+xml))(?:;charset=utf-8)?;base64,([A-Za-z0-9+/=\s]+)$/i;
const SAFE_UPLOAD_FILENAME_REGEX = /^upload-[a-z0-9-]{6,80}\.(jpg|png|webp|svg)$/;
const SAFE_ASSET_JPEG_REGEX = /^[a-zA-Z0-9_-]{1,100}\.jpe?g$/i;

// Active/dangerous SVG elements (with optional XML namespace prefix)
const FORBIDDEN_SVG_TAG_REGEX =
  /<\s*\/?\s*(?:[a-z0-9_-]+:)?(?:script|foreignobject|iframe|object|embed|applet|audio|video|meta|link|base|handler|listener|noscript)\b/i;

// Inline event handlers (onload=, onerror=, onclick=, onbegin=, etc.)
const FORBIDDEN_SVG_EVENT_ATTR_REGEX = /(?:^|[\s/"'])on[a-z]{2,32}\s*=/i;

// Dangerous URI schemes (evaluated both raw and after decoding numeric XML entities)
const FORBIDDEN_URI_SCHEME_REGEX =
  /(?:javascript|vbscript)\s*:|data\s*:\s*(?:text\/|application\/|image\/svg)/i;

// External href / xlink:href references (only local #id fragments are allowed inside SVG)
const EXTERNAL_SVG_HREF_REGEX =
  /\b(?:xlink:)?href\s*=\s*(?:"\s*(?!#)|'\s*(?!#)|(?![#"'\s]))/i;

// Dangerous CSS constructs inside <style> or style=""
const FORBIDDEN_SVG_CSS_REGEX =
  /@import\b|expression\s*\(|behavior\s*:|-moz-binding\s*:|url\s*\(\s*["']?\s*(?!#)/i;

// SMIL animation targeting href or event attributes
const FORBIDDEN_SMIL_TARGET_REGEX =
  /\battributeName\s*=\s*["']?\s*(?:(?:xlink:)?href|on[a-z]+)/i;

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

function decodeNumericXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
}

function extractSvgDimensions(svgText: string): { width: number; height: number } {
  const openTagMatch = /<svg\b[^>]*>/i.exec(svgText);
  if (!openTagMatch) return { width: 0, height: 0 };
  const tag = openTagMatch[0];

  const viewBoxMatch = /\bviewBox\s*=\s*["']\s*[-+]?\d*\.?\d+[\s,]+[-+]?\d*\.?\d+[\s,]+(\d*\.?\d+)[\s,]+(\d*\.?\d+)\s*["']/i.exec(
    tag,
  );
  if (viewBoxMatch) {
    const w = Math.round(Number(viewBoxMatch[1]));
    const h = Math.round(Number(viewBoxMatch[2]));
    if (w > 0 && h > 0) return { width: w, height: h };
  }

  const widthMatch = /\bwidth\s*=\s*["']\s*(\d*\.?\d+)(?:px)?\s*["']/i.exec(tag);
  const heightMatch = /\bheight\s*=\s*["']\s*(\d*\.?\d+)(?:px)?\s*["']/i.exec(tag);
  if (widthMatch && heightMatch) {
    const w = Math.round(Number(widthMatch[1]));
    const h = Math.round(Number(heightMatch[1]));
    if (w > 0 && h > 0) return { width: w, height: h };
  }

  return { width: 0, height: 0 };
}

/**
 * Validates and sanitizes an SVG upload: rejects XXE/DOCTYPE, scripts, event handlers,
 * foreignObject, external URLs, and unsafe CSS/SMIL constructs while preserving clean vector artwork.
 */
export function validateAndSanitizeSvgBuffer(
  buffer: Buffer,
): { ok: true; buffer: Buffer } | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: 'Передан пустой SVG-файл.' };
  }
  if (buffer.length > MAX_SVG_UPLOAD_BYTES) {
    return { ok: false, error: 'Размер SVG-файла превышает 2 МБ.' };
  }
  if (buffer.includes(0)) {
    return { ok: false, error: 'SVG-файл повреждён или содержит недопустимые бинарные данные.' };
  }

  let rawText: string;
  try {
    rawText = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return { ok: false, error: 'SVG-файл должен быть сохранён в кодировке UTF-8.' };
  }

  // Strip optional UTF-8 BOM and XML comments
  const withoutBom = rawText.replace(/^\uFEFF/, '');
  if (/<!\s*(?:DOCTYPE|ENTITY|ELEMENT|ATTLIST)\b/i.test(withoutBom)) {
    return { ok: false, error: 'SVG с объявлениями DOCTYPE/ENTITY не поддерживается по соображениям безопасности.' };
  }

  const cleaned = withoutBom.replace(/<!--[\s\S]*?-->/g, '').trim();
  const bodyWithoutXmlDecl = cleaned.replace(/^<\?xml\b[\s\S]*?\?>\s*/i, '').trim();

  if (!/^<svg\b[\s\S]*<\/svg>$/i.test(bodyWithoutXmlDecl)) {
    return {
      ok: false,
      error: 'Файл не является корректным SVG-изображением (ожидается корневой тег <svg>).',
    };
  }

  // Check both raw content and numeric-entity-decoded content to block obfuscated payloads
  const decodedForCheck = decodeNumericXmlEntities(bodyWithoutXmlDecl);
  const candidates = [bodyWithoutXmlDecl, decodedForCheck];

  for (const text of candidates) {
    if (FORBIDDEN_SVG_TAG_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG содержит запрещённые активные элементы (например, script или foreignObject).',
      };
    }
    if (FORBIDDEN_SVG_EVENT_ATTR_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG содержит обработчики событий (onload/onclick и т.п.) и отклонён для безопасности.',
      };
    }
    if (FORBIDDEN_URI_SCHEME_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG содержит небезопасные ссылки (javascript:/data:) и отклонён.',
      };
    }
    if (EXTERNAL_SVG_HREF_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG не должен содержать ссылки на внешние ресурсы (разрешены только внутренние #id).',
      };
    }
    if (FORBIDDEN_SVG_CSS_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG содержит запрещённые CSS-конструкции (@import, внешние url() или expression).',
      };
    }
    if (FORBIDDEN_SMIL_TARGET_REGEX.test(text)) {
      return {
        ok: false,
        error: 'SVG содержит небезопасные анимации атрибутов и отклонён.',
      };
    }
  }

  return {
    ok: true,
    buffer: Buffer.from(bodyWithoutXmlDecl, 'utf8'),
  };
}

function detectMagicImageFormat(
  buf: Buffer,
): { ext: 'jpg' | 'png' | 'webp'; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | null {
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
      error: 'Поддерживаются только изображения JPG, PNG, WebP и SVG.',
    };
  }

  const declaredMime = (
    match[1] === 'image/jpg' ? 'image/jpeg' : match[1]
  ) as AllowedImageMime;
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

  // Vector SVG path: strict structural + security validation (never accepted under raster MIME)
  if (declaredMime === 'image/svg+xml') {
    const svgCheck = validateAndSanitizeSvgBuffer(buffer);
    if (!svgCheck.ok) {
      return svgCheck;
    }
    return {
      ok: true,
      data: {
        ext: 'svg',
        mime: 'image/svg+xml',
        buffer: svgCheck.buffer,
      },
    };
  }

  const detected = detectMagicImageFormat(buffer);
  if (!detected) {
    return {
      ok: false,
      error: 'Содержимое файла не соответствует формату JPG, PNG, WebP или SVG.',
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
 * Automatically resizes oversized raster uploads (max 2200px), bakes EXIF orientation,
 * strips metadata (GPS/camera EXIF), and converts to high-quality WebP with smart chroma subsampling.
 * Clean SVG uploads are preserved as vector graphics without rasterization.
 */
export async function optimizeUploadedImage(
  parsed: ParsedImageUpload,
): Promise<{ ok: true; data: OptimizedImageUpload } | { ok: false; error: string }> {
  const originalBytes = parsed.buffer.length;

  // Preserve vector SVG without rasterization
  if (parsed.ext === 'svg') {
    const svgText = parsed.buffer.toString('utf8');
    const { width, height } = extractSvgDimensions(svgText);
    return {
      ok: true,
      data: {
        ...parsed,
        originalBytes,
        optimizedBytes: originalBytes,
        width,
        height,
        optimized: false,
      },
    };
  }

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
  if (filename.endsWith('.svg')) return 'image/svg+xml; charset=utf-8';
  return null;
}

export interface UploadedFileEntry {
  filename: string;
  url: string;
  format: AllowedImageExt;
  bytes: number;
  createdAt: string;
}

export function listSafeUploadedFiles(uploadsDir: string): UploadedFileEntry[] {
  const resolvedRoot = path.resolve(uploadsDir);
  if (!fs.existsSync(resolvedRoot)) return [];

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(resolvedRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  const items: UploadedFileEntry[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!isSafeUploadFilename(entry.name)) continue;
    const confined = resolveConfinedUploadPath(resolvedRoot, entry.name);
    if (!confined) continue;
    try {
      const stat = fs.statSync(confined);
      if (!stat.isFile()) continue;
      const extMatch = /\.(jpg|png|webp|svg)$/i.exec(entry.name);
      if (!extMatch) continue;
      items.push({
        filename: entry.name,
        url: `/uploads/${entry.name}`,
        format: extMatch[1].toLowerCase() as AllowedImageExt,
        bytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      });
    } catch {
      // Skip files that disappeared concurrently
    }
  }

  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  return items;
}
