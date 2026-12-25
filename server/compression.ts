import compression from 'compression';
import zlib from 'node:zlib';
import type { RequestHandler } from 'express';
import { isValidMediaUrl, type SiteContentSnapshot } from '../src/data/cmsSchema.ts';

/**
 * Production HTTP compression middleware (Brotli + Gzip) backed by the battle-tested
 * Express `compression` package so streamed static files (`express.static` / `sendFile`)
 * and JSON/HTML responses handle backpressure, ETag, Range, and HEAD cleanly.
 */
export function createCompressionMiddleware(): RequestHandler {
  return compression({
    threshold: 512,
    level: 6,
    brotli: {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
      },
    },
  });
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
    const preloadTag = `<link rel="preload" as="image" href="${escapeHtmlAttr(heroImage)}" referrerpolicy="no-referrer" fetchpriority="high" />`;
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
