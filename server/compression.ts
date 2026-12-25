import zlib from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';
import { isValidMediaUrl, type SiteContentSnapshot } from '../src/data/cmsSchema.ts';

const COMPRESSIBLE_CONTENT_TYPE_RE =
  /^(?:text\/|application\/(?:javascript|json|manifest\+json|xml|xhtml\+xml)|image\/svg\+xml)/i;

const MIN_COMPRESS_BYTES = 512;

type CompressionEncoding = 'br' | 'gzip';

function pickAcceptedEncoding(req: Request): CompressionEncoding | null {
  if (req.method === 'HEAD') return null;
  if (req.headers.range) return null;
  const accept = String(req.headers['accept-encoding'] ?? '').toLowerCase();
  if (!accept) return null;
  if (/\bbr\b/.test(accept)) return 'br';
  if (/\bgzip\b/.test(accept)) return 'gzip';
  return null;
}

function appendVaryAcceptEncoding(res: Response): void {
  const existing = res.getHeader('Vary');
  if (!existing) {
    res.setHeader('Vary', 'Accept-Encoding');
    return;
  }
  const value = Array.isArray(existing) ? existing.join(', ') : String(existing);
  if (!/\baccept-encoding\b/i.test(value)) {
    res.setHeader('Vary', `${value}, Accept-Encoding`);
  }
}

function shouldCompressResponse(res: Response, firstChunkBytes: number | null): boolean {
  if (res.statusCode < 200 || res.statusCode >= 300 || res.statusCode === 204 || res.statusCode === 206) {
    return false;
  }
  if (res.getHeader('Content-Encoding')) {
    return false;
  }
  const contentType = String(res.getHeader('Content-Type') ?? '').trim();
  if (!COMPRESSIBLE_CONTENT_TYPE_RE.test(contentType)) {
    return false;
  }
  const contentLengthHeader = res.getHeader('Content-Length');
  const declaredLength =
    contentLengthHeader !== undefined ? Number(contentLengthHeader) : Number.NaN;
  if (Number.isFinite(declaredLength) && declaredLength < MIN_COMPRESS_BYTES) {
    return false;
  }
  if (!Number.isFinite(declaredLength) && firstChunkBytes !== null && firstChunkBytes < MIN_COMPRESS_BYTES) {
    return false;
  }
  return true;
}

/**
 * Lightweight, zero-dependency Brotli/Gzip Express middleware using Node's built-in node:zlib.
 * Works seamlessly for res.send, res.json, res.sendFile, and express.static.
 */
export function createCompressionMiddleware() {
  return function compressionMiddleware(req: Request, res: Response, next: NextFunction): void {
    const encoding = pickAcceptedEncoding(req);
    if (!encoding) {
      next();
      return;
    }

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const origOn = res.on.bind(res);

    let decided = false;
    let stream: zlib.BrotliCompress | zlib.Gzip | null = null;
    let ended = false;

    const initStream = (isFinalSingleChunk: boolean, chunkSize: number | null) => {
      if (decided) return;
      decided = true;

      // Always add Vary: Accept-Encoding on compressible content types
      const ct = String(res.getHeader('Content-Type') ?? '');
      if (COMPRESSIBLE_CONTENT_TYPE_RE.test(ct)) {
        appendVaryAcceptEncoding(res);
      }

      if (!shouldCompressResponse(res, isFinalSingleChunk ? chunkSize : null)) {
        return;
      }

      res.removeHeader('Content-Length');
      res.setHeader('Content-Encoding', encoding);

      stream =
        encoding === 'br'
          ? zlib.createBrotliCompress({
              params: {
                [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
              },
            })
          : zlib.createGzip({ level: 6 });

      stream.on('data', (compressedChunk: Buffer) => {
        if (!origWrite(compressedChunk)) {
          stream?.pause();
        }
      });

      stream.on('end', () => {
        if (!ended) {
          ended = true;
          origEnd();
        }
      });

      stream.on('error', () => {
        if (!ended) {
          ended = true;
          origEnd();
        }
      });

      origOn('drain', () => {
        stream?.resume();
      });
    };

    const toBuffer = (chunk: unknown, enc?: BufferEncoding): Buffer | null => {
      if (chunk === undefined || chunk === null) return null;
      if (Buffer.isBuffer(chunk)) return chunk;
      if (typeof chunk === 'string') return Buffer.from(chunk, enc ?? 'utf8');
      if (chunk instanceof Uint8Array) return Buffer.from(chunk);
      return Buffer.from(String(chunk), 'utf8');
    };

    res.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void,
    ): boolean => {
      const enc = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
      const buf = toBuffer(chunk, enc);

      initStream(false, buf ? buf.length : null);

      if (stream) {
        if (!buf || buf.length === 0) {
          callback?.(null);
          return true;
        }
        return stream.write(buf, callback ?? undefined);
      }

      if (enc) {
        return origWrite(chunk as string, enc, callback);
      }
      return origWrite(chunk as Buffer, callback);
    }) as Response['write'];

    res.end = ((
      chunkOrCb?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void,
    ): Response => {
      const hasChunk = typeof chunkOrCb !== 'function' && chunkOrCb !== undefined;
      const enc = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      const callback =
        typeof chunkOrCb === 'function'
          ? (chunkOrCb as () => void)
          : typeof encodingOrCb === 'function'
            ? encodingOrCb
            : cb;

      const buf = hasChunk ? toBuffer(chunkOrCb, enc) : null;
      initStream(true, buf ? buf.length : 0);

      if (stream) {
        if (callback) {
          res.once('finish', callback);
        }
        if (buf && buf.length > 0) {
          stream.end(buf);
        } else {
          stream.end();
        }
        return res;
      }

      ended = true;
      if (!hasChunk) {
        return origEnd(callback);
      }
      if (enc) {
        return origEnd(chunkOrCb as string, enc, callback);
      }
      return origEnd(chunkOrCb as Buffer, callback);
    }) as Response['end'];

    next();
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeSafeInlineJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Injects the active hero image LCP preload and initial SQLite CMS snapshot into index.html
 * so the browser starts fetching the LCP image immediately and renders fresh content without
 * waiting on a follow-up /api/content round-trip.
 */
export function renderHydratedIndexHtml(
  templateHtml: string,
  snapshot: SiteContentSnapshot,
): string {
  let html = templateHtml;

  const heroImage = (snapshot.siteConfig.heroImage ?? '').trim();
  if (isValidMediaUrl(heroImage)) {
    const preloadTag = `<link rel="preload" as="image" href="${escapeHtmlAttr(heroImage)}" fetchpriority="high" />`;
    html = html.replace(
      /<!--LCP_HERO_PRELOAD-->[\s\S]*?<!--\/LCP_HERO_PRELOAD-->/,
      preloadTag,
    );
  }

  const inlineScript = `<script id="__INITIAL_CONTENT__" type="application/json">${serializeSafeInlineJson(snapshot)}</script>`;
  if (html.includes('<!--INITIAL_CONTENT-->')) {
    html = html.replace('<!--INITIAL_CONTENT-->', inlineScript);
  } else {
    html = html.replace('</body>', `${inlineScript}\n  </body>`);
  }

  return html;
}
