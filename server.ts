import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  createClubDatabase,
  ENGAGEMENT_ACTION_TARGETS,
  ENGAGEMENT_SECTION_TARGETS,
  type AnalyticsPeriod,
  type AuditRollbackPayload,
  type ClubDatabase,
  type EngagementKind,
  type SocialClickPlacement,
} from './server/db.ts';
import {
  hashPassword,
  normalizeUsername,
  signSessionToken,
  validateDisplayName,
  validatePasswordStrength,
  validateUsername,
  verifyEnvPassword,
  verifyPassword,
  verifySessionToken,
  type AdminRole,
} from './server/auth.ts';
import {
  createSafeUploadFilename,
  getUploadMimeType,
  isSafeUploadFilename,
  listSafeUploadedFiles,
  optimizeUploadedImage,
  parseAndValidateImageUpload,
  resolveConfinedUploadPath,
  resolveConfinedWebpSiblingPath,
} from './server/uploads.ts';
import {
  createCompressionMiddleware,
  renderHydratedIndexHtml,
} from './server/compression.ts';
import {
  describeDirectionSave,
  describeEventSave,
  describeFaqSave,
  describeGallerySave,
  describePricingSave,
  describeReorderSummary,
  describeScheduleSave,
  describeSiteConfigChanges,
  describeSocialLinkSave,
  describeVenueSave,
  formatDayLabel,
  getGalleryDisplayLabel,
} from './server/auditDiff.ts';
import {
  CLUB_MEDIA_PRESETS,
  generateSafeId,
  isValidApplicationStatus,
  isValidDocId,
  validateClubEvent,
  validateDirection,
  validateFaqItem,
  validateFullContentSnapshot,
  validateGalleryItem,
  validateIntakeApplicationInput,
  validatePricingOption,
  validateScheduleSlot,
  validateSiteConfig,
  validateSocialLink,
  validateVenue,
  type ApplicationStatus,
  type ClubEventRecord,
  type DirectionRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type PricingOptionRecord,
  type ReorderCollectionKey,
  type ScheduleSlotRecord,
  type SiteConfigData,
  type SiteContentSnapshot,
  type SocialLinkRecord,
  type VenueRecord,
} from './src/data/cmsSchema.ts';

const REORDER_COLLECTIONS = new Set<ReorderCollectionKey>([
  'directions',
  'pricing',
  'venues',
  'events',
  'gallery',
  'faq',
  'social-links',
]);

const COLLECTION_LABELS: Record<ReorderCollectionKey, string> = {
  directions: 'Направления',
  pricing: 'Стоимость',
  venues: 'Залы',
  events: 'Вечеринки',
  gallery: 'Галерея',
  faq: 'Вопросы',
  'social-links': 'Соцсети',
};

const ENV_OWNER_ID = 'env-owner';

export interface ServerOptions {
  adminPasswordEnv?: string;
  adminUsernameEnv?: string;
  sessionSecret?: Buffer;
  dbPathLabel?: string;
  uploadsDir?: string;
}

interface AuthenticatedActor {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  envManaged: boolean;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 20;
const VISIT_WINDOW_MS = 15 * 60 * 1000;
const VISIT_MAX_PER_WINDOW = 60;
const SOCIAL_CLICK_WINDOW_MS = 15 * 60 * 1000;
const SOCIAL_CLICK_MAX_PER_WINDOW = 60;
const ENGAGEMENT_WINDOW_MS = 15 * 60 * 1000;
const ENGAGEMENT_MAX_PER_WINDOW = 120;
const APPLICATION_WINDOW_MS = 15 * 60 * 1000;
const APPLICATION_MAX_PER_WINDOW = 5;
const MAX_RATE_BUCKETS = 5000;

const VALID_SOCIAL_PLACEMENTS = new Set<SocialClickPlacement>(['header', 'footer', 'privacy', 'other']);
const VALID_ENGAGEMENT_SECTIONS = new Set<string>(ENGAGEMENT_SECTION_TARGETS);
const VALID_ENGAGEMENT_ACTIONS = new Set<string>(ENGAGEMENT_ACTION_TARGETS);

const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: 'Новая',
  contacted: 'Связались',
  enrolled: 'Записан(а)',
  archived: 'Архив',
};

const BOT_UA_RE =
  /bot|crawler|spider|slurp|bingpreview|mediapartners|facebookexternalhit|telegrambot|whatsapp|vkshare|lighthouse|headlesschrome|phantomjs|puppeteer|playwright|curl\/|wget\/|python-requests|go-http-client|uptime|monitor/i;
const MOBILE_UA_RE = /android|iphone|ipad|ipod|mobile|iemobile|opera mini/i;
const SAFE_HOST_RE = /^[a-z0-9.-]{1,120}$/i;

function sanitizeUtmValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}._ -]+/gu, '')
    .replace(/\s+/g, '_')
    .slice(0, 64);
  return cleaned;
}

function getPermTodayDay(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yekaterinburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function normalizeReferrerSource(rawReferrer: unknown, requestHost: string): string {
  if (typeof rawReferrer !== 'string') return 'Прямой заход';
  const trimmed = rawReferrer.trim();
  if (!trimmed || trimmed.length > 512) return 'Прямой заход';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'Прямой заход';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'Прямой заход';
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (!host || !SAFE_HOST_RE.test(host)) return 'Прямой заход';

  const ownHost = requestHost.toLowerCase().split(':')[0].replace(/^www\./, '');
  if (host === ownHost || host === 'localhost' || host === '127.0.0.1') {
    return 'Прямой заход';
  }
  if (host === 'vk.com' || host === 'm.vk.com' || host === 'vk.ru') return 'ВКонтакте (vk.com)';
  if (host === 't.me' || host === 'telegram.org' || host === 'web.telegram.org') return 'Telegram';
  if (host === 'ya.ru' || host === 'yandex.ru' || host === 'm.yandex.ru' || host === 'yandex.com') {
    return 'Яндекс';
  }
  if (/^(?:[a-z]+\.)?google\.[a-z.]+$/.test(host)) return 'Google';
  if (host === '2gis.ru' || host === '2gis.com') return '2ГИС';
  if (host === 'instagram.com' || host === 'l.instagram.com') return 'Instagram';
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') return 'YouTube';
  return host.slice(0, 64);
}

export function createApiApp(db: ClubDatabase, options: ServerOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (without X-Frame-Options so iframe preview remains allowed)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Compress text, HTML, CSS, JS, JSON, and SVG with Brotli (br) or Gzip
  app.use(createCompressionMiddleware());

  // Never cache auth or admin API responses in intermediate proxies or browser caches
  app.use(['/api/auth', '/api/admin'], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Route-specific larger limits MUST precede the 256kb global JSON parser
  app.use('/api/uploads', express.json({ limit: '15mb' }));
  app.use('/api/admin/restore', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '256kb' }));

  const envPassword = (options.adminPasswordEnv ?? process.env.ADMIN_PASSWORD ?? '').trim();
  const envUsername = normalizeUsername(
    options.adminUsernameEnv ?? process.env.ADMIN_USERNAME ?? 'admin',
  ) || 'admin';
  const sessionSecret =
    options.sessionSecret ??
    (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
      ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
      : crypto.randomBytes(32));
  const dbPathLabel = options.dbPathLabel ?? 'data/chattanooga.sqlite';
  const uploadsDir = path.resolve(
    options.uploadsDir ?? path.resolve(process.cwd(), 'data', 'uploads'),
  );

  // Bounded JTI revocation store (jti -> exp epoch seconds) to prevent unbounded memory growth
  const revokedJtis = new Map<string, number>();
  const loginAttempts = new Map<string, RateLimitBucket>();
  const visitAttempts = new Map<string, RateLimitBucket>();
  const socialClickAttempts = new Map<string, RateLimitBucket>();
  const engagementAttempts = new Map<string, RateLimitBucket>();
  const applicationAttempts = new Map<string, RateLimitBucket>();
  const analyticsSalt = db.getAnalyticsSalt();

  function revokeSessionJti(jti: string, expSec: number): void {
    const nowSec = Math.floor(Date.now() / 1000);
    if (revokedJtis.size >= 500) {
      for (const [key, exp] of revokedJtis.entries()) {
        if (exp <= nowSec) revokedJtis.delete(key);
      }
    }
    revokedJtis.set(jti, expSec);
  }

  function checkRateLimit(ip: string): boolean {
    const now = Date.now();
    const bucket = loginAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (loginAttempts.size >= MAX_RATE_BUCKETS) loginAttempts.clear();
      loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
      return true;
    }
    if (bucket.count >= LOGIN_MAX_ATTEMPTS) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  function checkVisitRateLimit(ip: string): boolean {
    const now = Date.now();
    const bucket = visitAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (visitAttempts.size >= MAX_RATE_BUCKETS) visitAttempts.clear();
      visitAttempts.set(ip, { count: 1, resetAt: now + VISIT_WINDOW_MS });
      return true;
    }
    if (bucket.count >= VISIT_MAX_PER_WINDOW) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  function checkSocialClickRateLimit(ip: string): boolean {
    const now = Date.now();
    const bucket = socialClickAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (socialClickAttempts.size >= MAX_RATE_BUCKETS) socialClickAttempts.clear();
      socialClickAttempts.set(ip, { count: 1, resetAt: now + SOCIAL_CLICK_WINDOW_MS });
      return true;
    }
    if (bucket.count >= SOCIAL_CLICK_MAX_PER_WINDOW) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  function checkEngagementRateLimit(ip: string): boolean {
    const now = Date.now();
    const bucket = engagementAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (engagementAttempts.size >= MAX_RATE_BUCKETS) engagementAttempts.clear();
      engagementAttempts.set(ip, { count: 1, resetAt: now + ENGAGEMENT_WINDOW_MS });
      return true;
    }
    if (bucket.count >= ENGAGEMENT_MAX_PER_WINDOW) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  function checkApplicationRateLimit(ip: string): boolean {
    const now = Date.now();
    const bucket = applicationAttempts.get(ip);
    if (!bucket || bucket.resetAt <= now) {
      if (applicationAttempts.size >= MAX_RATE_BUCKETS) applicationAttempts.clear();
      applicationAttempts.set(ip, { count: 1, resetAt: now + APPLICATION_WINDOW_MS });
      return true;
    }
    if (bucket.count >= APPLICATION_MAX_PER_WINDOW) {
      return false;
    }
    bucket.count += 1;
    return true;
  }

  function extractBearerToken(req: Request): string | null {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const token = header.slice('Bearer '.length).trim();
    return token.length > 0 ? token : null;
  }

  function isAuthConfigured(): boolean {
    return envPassword.length > 0 || db.hasOwnerUser();
  }

  function resolveActorFromToken(token: string | null): {
    actor: AuthenticatedActor;
    jti: string;
    exp: number;
  } | null {
    if (!token) return null;
    const payload = verifySessionToken(token, sessionSecret, revokedJtis);
    if (!payload) return null;

    // Env-configured owner account
    if (payload.sub === ENV_OWNER_ID) {
      if (envPassword.length === 0 || payload.username !== envUsername || payload.role !== 'owner') {
        return null;
      }
      return {
        actor: {
          id: ENV_OWNER_ID,
          username: envUsername,
          displayName: 'Владелец (.env)',
          role: 'owner',
          envManaged: true,
        },
        jti: payload.jti,
        exp: payload.exp,
      };
    }

    // Database-backed user (owner or admin): verify live record & token_version
    const user = db.getAdminUserById(payload.sub);
    if (!user) return null;
    if (user.tokenVersion !== payload.tv || user.role !== payload.role) {
      return null;
    }
    return {
      actor: {
        id: user.id,
        username: user.username,
        displayName: user.displayName || user.username,
        role: user.role,
        envManaged: false,
      },
      jti: payload.jti,
      exp: payload.exp,
    };
  }

  function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const token = extractBearerToken(req);
    const resolved = resolveActorFromToken(token);
    if (!resolved) {
      res.status(401).json({ error: 'Требуется вход администратора.' });
      return;
    }
    res.locals.adminActor = resolved.actor;
    res.locals.sessionJti = resolved.jti;
    res.locals.sessionExp = resolved.exp;
    next();
  }

  function requireOwner(req: Request, res: Response, next: NextFunction): void {
    requireAdmin(req, res, () => {
      const actor = res.locals.adminActor as AuthenticatedActor | undefined;
      if (!actor || actor.role !== 'owner') {
        if (actor) {
          logActorAction(
            res,
            'security.forbidden',
            'Доступ',
            `Попытка доступа без прав владельца (${req.method} ${req.path})`,
            req.path,
          );
        }
        res.status(403).json({
          error: 'Только владелец сайта может создавать и удалять администраторов.',
        });
        return;
      }
      next();
    });
  }

  function logActorAction(
    res: Response,
    action: string,
    section: string,
    summary: string,
    targetId = '',
    rollbackPayload?: AuditRollbackPayload,
  ): void {
    const actor = res.locals.adminActor as AuthenticatedActor | undefined;
    if (!actor) return;
    db.addAuditLog({
      actorId: actor.id,
      actorUsername: actor.username,
      actorRole: actor.role,
      action,
      section,
      targetId,
      summary,
      rollbackPayload,
    });
  }

  function getCollectionOrderedIds(
    snapshot: SiteContentSnapshot,
    collection: ReorderCollectionKey,
  ): string[] {
    switch (collection) {
      case 'directions':
        return snapshot.directions.map((item) => item.id);
      case 'pricing':
        return snapshot.pricingOptions.map((item) => item.id);
      case 'venues':
        return snapshot.venues.map((item) => item.id);
      case 'events':
        return snapshot.events.map((item) => item.id);
      case 'gallery':
        return snapshot.galleryItems.map((item) => item.id);
      case 'faq':
        return snapshot.faqItems.map((item) => item.id);
      case 'social-links':
        return snapshot.socialLinks.map((item) => item.id);
    }
  }

  // ── Public content, lightweight visit counter & safe local uploads ────────
  app.get('/api/content', (_req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-cache');
      res.json(db.getFullContent());
    } catch {
      res.status(500).json({ error: 'Не удалось загрузить данные сайта из базы данных.' });
    }
  });

  app.post('/api/analytics/visit', (req, res) => {
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300);
    if (!ua || BOT_UA_RE.test(ua)) {
      res.status(204).end();
      return;
    }
    // Skip visits made by authenticated admins
    const token = extractBearerToken(req);
    if (token && resolveActorFromToken(token)) {
      res.status(204).end();
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkVisitRateLimit(clientIp)) {
      res.status(204).end();
      return;
    }

    const day = getPermTodayDay();
    const visitorHash = crypto
      .createHmac('sha256', analyticsSalt)
      .update(`${day}|${clientIp}|${ua}`)
      .digest('hex')
      .slice(0, 24);
    const isMobile = MOBILE_UA_RE.test(ua);
    const rawReferrer =
      typeof req.body?.referrer === 'string'
        ? req.body.referrer
        : typeof req.headers.referer === 'string'
          ? req.headers.referer
          : '';
    const requestHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '');
    const source = normalizeReferrerSource(rawReferrer, requestHost);
    const utmSource = sanitizeUtmValue(req.body?.utmSource);
    const utmMedium = sanitizeUtmValue(req.body?.utmMedium);
    const utmCampaign = sanitizeUtmValue(req.body?.utmCampaign);

    try {
      db.recordPageVisit({
        day,
        visitorHash,
        isMobile,
        source,
        utmSource,
        utmMedium,
        utmCampaign,
      });
    } catch {
      // Never break page rendering on analytics write errors
    }
    res.status(204).end();
  });

  app.post('/api/analytics/social-click', (req, res) => {
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300);
    if (!ua || BOT_UA_RE.test(ua)) {
      res.status(204).end();
      return;
    }
    // Skip clicks made by authenticated admins
    const token = extractBearerToken(req);
    if (token && resolveActorFromToken(token)) {
      res.status(204).end();
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkSocialClickRateLimit(clientIp)) {
      res.status(204).end();
      return;
    }

    const rawSocialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim() : '';
    if (!isValidDocId(rawSocialId)) {
      res.status(204).end();
      return;
    }

    const rawPlacement = typeof req.body?.placement === 'string' ? req.body.placement.trim() : '';
    const placement: SocialClickPlacement = VALID_SOCIAL_PLACEMENTS.has(
      rawPlacement as SocialClickPlacement,
    )
      ? (rawPlacement as SocialClickPlacement)
      : 'other';

    const visitorHash = crypto
      .createHmac('sha256', analyticsSalt)
      .update(`social|${clientIp}|${ua}`)
      .digest('hex')
      .slice(0, 24);

    try {
      const socialLink = db.getSocialLinkById(rawSocialId);
      if (!socialLink) {
        res.status(204).end();
        return;
      }
      db.recordSocialClick({
        day: getPermTodayDay(),
        socialId: socialLink.id,
        socialName: socialLink.name,
        placement,
        visitorHash,
      });
    } catch {
      // Never break user navigation on analytics write errors
    }
    res.status(204).end();
  });

  app.post('/api/analytics/engagement', (req, res) => {
    const ua = String(req.headers['user-agent'] ?? '').slice(0, 300);
    if (!ua || BOT_UA_RE.test(ua)) {
      res.status(204).end();
      return;
    }
    // Skip events made by authenticated admins
    const token = extractBearerToken(req);
    if (token && resolveActorFromToken(token)) {
      res.status(204).end();
      return;
    }

    const clientIp = req.ip || 'unknown';
    if (!checkEngagementRateLimit(clientIp)) {
      res.status(204).end();
      return;
    }

    const rawKind = typeof req.body?.kind === 'string' ? req.body.kind.trim() : '';
    const rawTarget = typeof req.body?.target === 'string' ? req.body.target.trim() : '';
    let kind: EngagementKind | null = null;
    if (rawKind === 'section' && VALID_ENGAGEMENT_SECTIONS.has(rawTarget)) {
      kind = 'section';
    } else if (rawKind === 'action' && VALID_ENGAGEMENT_ACTIONS.has(rawTarget)) {
      kind = 'action';
    }
    if (!kind) {
      res.status(204).end();
      return;
    }

    const day = getPermTodayDay();
    const visitorHash = crypto
      .createHmac('sha256', analyticsSalt)
      .update(`${day}|${clientIp}|${ua}`)
      .digest('hex')
      .slice(0, 24);

    try {
      db.recordEngagement({
        day,
        kind,
        target: rawTarget,
        visitorHash,
      });
    } catch {
      // Never break page interaction on analytics write errors
    }
    res.status(204).end();
  });

  // Public intake application submission (rate-limited + anti-spam honeypot)
  app.post('/api/applications', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkApplicationRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Слишком много заявок за короткое время. Попробуйте снова через несколько минут.',
      });
      return;
    }

    // Silent anti-spam honeypot: bots filling hidden field get a clean 201 without storing spam
    const honeypot = typeof req.body?.website === 'string' ? req.body.website.trim() : '';
    if (honeypot.length > 0) {
      res.status(201).json({ ok: true });
      return;
    }

    const check = validateIntakeApplicationInput(req.body);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }

    const utmSource = sanitizeUtmValue(req.body?.utmSource);
    const utmMedium = sanitizeUtmValue(req.body?.utmMedium);
    const utmCampaign = sanitizeUtmValue(req.body?.utmCampaign);

    try {
      const id = generateSafeId('app');
      db.createIntakeApplication({
        id,
        name: check.data.name,
        contact: check.data.contact,
        direction: check.data.direction,
        partnerMode: check.data.partnerMode,
        comment: check.data.comment,
        utmSource,
        utmMedium,
        utmCampaign,
      });
      res.status(201).json({ ok: true, id });
    } catch {
      res.status(500).json({ error: 'Не удалось сохранить заявку. Попробуйте чуть позже.' });
    }
  });

  app.get('/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename ?? '');
    const filePath = resolveConfinedUploadPath(uploadsDir, filename);
    const mimeType = getUploadMimeType(filename);
    if (!filePath || !mimeType) {
      res.status(404).end();
      return;
    }
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    if (filename.endsWith('.svg')) {
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  // ── Auth endpoints ────────────────────────────────────────────────────────
  app.get('/api/auth/status', (req, res) => {
    const token = extractBearerToken(req);
    const resolved = resolveActorFromToken(token);
    res.json({
      configured: isAuthConfigured(),
      envManaged: envPassword.length > 0,
      authenticated: resolved !== null,
      user: resolved
        ? {
            id: resolved.actor.id,
            username: resolved.actor.username,
            displayName: resolved.actor.displayName,
            role: resolved.actor.role,
            envManaged: resolved.actor.envManaged,
          }
        : undefined,
      dbPathLabel: resolved !== null ? dbPathLabel : undefined,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
      return;
    }

    if (envPassword.length > 0) {
      res.status(409).json({
        error: 'Аккаунт владельца уже задан через переменную окружения ADMIN_PASSWORD.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const rawDisplayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const usernameErr = validateUsername(rawUsername);
    if (usernameErr) {
      res.status(400).json({ error: usernameErr });
      return;
    }
    const nameErr = validateDisplayName(rawDisplayName);
    if (nameErr) {
      res.status(400).json({ error: nameErr });
      return;
    }
    const strengthErr = validatePasswordStrength(password);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }

    const username = normalizeUsername(rawUsername);
    const displayName = rawDisplayName.trim() || 'Владелец';
    const userId = generateSafeId('owner');
    const hash = hashPassword(password);

    const claimed = db.claimOwnerUser({
      id: userId,
      username,
      displayName,
      passwordHash: hash,
    });
    if (!claimed) {
      res.status(409).json({
        error: 'Владелец уже настроен. Войдите с вашим логином и паролем.',
      });
      return;
    }

    db.addAuditLog({
      actorId: userId,
      actorUsername: username,
      actorRole: 'owner',
      action: 'auth.setup',
      section: 'Доступ',
      targetId: userId,
      summary: `Создан аккаунт владельца «${username}»`,
    });

    const { token, expiresAt } = signSessionToken(sessionSecret, {
      userId,
      username,
      role: 'owner',
      tokenVersion: 1,
    });
    res.status(201).json({
      token,
      expiresAt,
      envManaged: false,
      dbPathLabel,
      user: {
        id: userId,
        username,
        displayName,
        role: 'owner' as const,
        envManaged: false,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Слишком много попыток входа. Попробуйте позже.' });
      return;
    }

    if (!isAuthConfigured()) {
      res.status(409).json({ error: 'Сначала создайте аккаунт владельца.' });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const username = normalizeUsername(rawUsername);

    if (!username || !password) {
      res.status(401).json({ error: 'Неверный логин или пароль.' });
      return;
    }

    // 1. Env-configured owner takes precedence for envUsername
    if (envPassword.length > 0 && username === envUsername) {
      if (verifyEnvPassword(password, envPassword)) {
        loginAttempts.delete(clientIp);
        const { token, expiresAt } = signSessionToken(sessionSecret, {
          userId: ENV_OWNER_ID,
          username: envUsername,
          role: 'owner',
          tokenVersion: 1,
        });
        db.addAuditLog({
          actorId: ENV_OWNER_ID,
          actorUsername: envUsername,
          actorRole: 'owner',
          action: 'auth.login',
          section: 'Доступ',
          summary: `Вход в редактор (${envUsername})`,
        });
        res.json({
          token,
          expiresAt,
          envManaged: true,
          dbPathLabel,
          user: {
            id: ENV_OWNER_ID,
            username: envUsername,
            displayName: 'Владелец (.env)',
            role: 'owner' as const,
            envManaged: true,
          },
        });
        return;
      }
      db.addAuditLog({
        actorId: 'anonymous',
        actorUsername: username.slice(0, 32),
        actorRole: 'unknown',
        action: 'auth.login_failed',
        section: 'Доступ',
        summary: `Неудачная попытка входа для логина «${username.slice(0, 32)}»`,
      });
      res.status(401).json({ error: 'Неверный логин или пароль.' });
      return;
    }

    // 2. Database-backed user (owner or admin)
    const user = db.getAdminUserByUsername(username);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      db.addAuditLog({
        actorId: user?.id ?? 'anonymous',
        actorUsername: username.slice(0, 32),
        actorRole: user?.role ?? 'unknown',
        action: 'auth.login_failed',
        section: 'Доступ',
        summary: `Неудачная попытка входа для логина «${username.slice(0, 32)}»`,
      });
      res.status(401).json({ error: 'Неверный логин или пароль.' });
      return;
    }

    loginAttempts.delete(clientIp);
    db.touchUserLastLogin(user.id);
    db.addAuditLog({
      actorId: user.id,
      actorUsername: user.username,
      actorRole: user.role,
      action: 'auth.login',
      section: 'Доступ',
      summary: `Вход в редактор (${user.username})`,
    });

    const { token, expiresAt } = signSessionToken(sessionSecret, {
      userId: user.id,
      username: user.username,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });
    res.json({
      token,
      expiresAt,
      envManaged: envPassword.length > 0,
      dbPathLabel,
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName || user.username,
        role: user.role,
        envManaged: false,
      },
    });
  });

  app.post('/api/auth/logout', requireAdmin, (_req, res) => {
    const jti = res.locals.sessionJti as string | undefined;
    const exp = typeof res.locals.sessionExp === 'number' ? res.locals.sessionExp : Math.floor(Date.now() / 1000) + 86400;
    if (jti) revokeSessionJti(jti, exp);
    const actor = res.locals.adminActor as AuthenticatedActor;
    logActorAction(res, 'auth.logout', 'Доступ', `Выход из редактора (${actor.username})`);
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireAdmin, (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({ error: 'Слишком много попыток смены пароля. Попробуйте позже.' });
      return;
    }
    const actor = res.locals.adminActor as AuthenticatedActor;
    if (actor.envManaged) {
      res.status(409).json({
        error: 'Пароль владельца управляется через переменную окружения ADMIN_PASSWORD в файле .env.',
      });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    const user = db.getAdminUserById(actor.id);
    if (!user || !verifyPassword(currentPassword, user.passwordHash)) {
      logActorAction(
        res,
        'auth.change_password_failed',
        'Доступ',
        `Неудачная попытка смены пароля (${actor.username})`,
        actor.id,
      );
      res.status(401).json({ error: 'Текущий пароль указан неверно.' });
      return;
    }

    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }

    db.updateUserPassword(user.id, hashPassword(newPassword));
    const updatedUser = db.getAdminUserById(user.id);
    const nextTokenVersion = updatedUser ? updatedUser.tokenVersion : user.tokenVersion + 1;
    const { token, expiresAt } = signSessionToken(sessionSecret, {
      userId: user.id,
      username: user.username,
      role: user.role,
      tokenVersion: nextTokenVersion,
    });

    logActorAction(
      res,
      'auth.change_password',
      'Доступ',
      `Смена собственного пароля (${user.username})`,
      user.id,
    );
    res.json({ ok: true, token, expiresAt });
  });

  // ── Owner-only admin user management ──────────────────────────────────────
  app.get('/api/admin/users', requireOwner, (_req, res) => {
    res.json({ users: db.listAdminUsers() });
  });

  app.post('/api/admin/users', requireOwner, (req, res) => {
    const actor = res.locals.adminActor as AuthenticatedActor;
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const rawDisplayName = typeof req.body?.displayName === 'string' ? req.body.displayName : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    const usernameErr = validateUsername(rawUsername);
    if (usernameErr) {
      res.status(400).json({ error: usernameErr });
      return;
    }
    const nameErr = validateDisplayName(rawDisplayName);
    if (nameErr) {
      res.status(400).json({ error: nameErr });
      return;
    }
    const strengthErr = validatePasswordStrength(password);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }

    const username = normalizeUsername(rawUsername);
    if (envPassword.length > 0 && username === envUsername) {
      res.status(409).json({ error: 'Этот логин зарезервирован для владельца.' });
      return;
    }

    const displayName = rawDisplayName.trim() || username;
    const userId = generateSafeId('adm');
    const created = db.createAdminUser({
      id: userId,
      username,
      displayName,
      passwordHash: hashPassword(password),
      createdBy: actor.username,
    });

    if (!created) {
      res.status(409).json({ error: `Пользователь с логином «${username}» уже существует.` });
      return;
    }

    logActorAction(
      res,
      'user.create',
      'Пользователи',
      `Создан администратор «${created.username}» (${created.displayName})`,
      created.id,
    );
    res.status(201).json({ user: created, users: db.listAdminUsers() });
  });

  app.delete('/api/admin/users/:id', requireOwner, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор пользователя.' });
      return;
    }
    const actor = res.locals.adminActor as AuthenticatedActor;
    if (id === actor.id) {
      res.status(400).json({ error: 'Нельзя удалить собственный аккаунт владельца.' });
      return;
    }

    const target = db.getAdminUserById(id);
    if (!target) {
      res.status(404).json({ error: 'Пользователь не найден.' });
      return;
    }
    if (target.role === 'owner') {
      res.status(403).json({ error: 'Нельзя удалить аккаунт владельца.' });
      return;
    }

    const { deleted, username } = db.deleteAdminUser(id);
    if (!deleted) {
      res.status(404).json({ error: 'Пользователь не найден.' });
      return;
    }

    logActorAction(
      res,
      'user.delete',
      'Пользователи',
      `Удалён администратор «${username ?? id}»`,
      id,
    );
    res.json({ ok: true, users: db.listAdminUsers() });
  });

  app.post('/api/admin/users/:id/reset-password', requireOwner, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор пользователя.' });
      return;
    }
    const target = db.getAdminUserById(id);
    if (!target) {
      res.status(404).json({ error: 'Пользователь не найден.' });
      return;
    }
    if (target.role === 'owner') {
      res.status(403).json({ error: 'Для смены пароля владельца используйте вкладку «Доступ и БД».' });
      return;
    }

    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const strengthErr = validatePasswordStrength(newPassword);
    if (strengthErr) {
      res.status(400).json({ error: strengthErr });
      return;
    }

    db.updateUserPassword(target.id, hashPassword(newPassword));
    logActorAction(
      res,
      'user.reset_password',
      'Пользователи',
      `Сброшен пароль администратора «${target.username}»`,
      target.id,
    );
    res.json({ ok: true });
  });

  // ── Audit logs (read-only; owner sees all, regular admin sees only own) ───
  app.get('/api/admin/audit-logs', requireAdmin, (req, res) => {
    const actor = res.locals.adminActor as AuthenticatedActor;
    const rawLimit = Number(req.query.limit ?? 200);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 200;
    const requestedFilter =
      typeof req.query.username === 'string' ? normalizeUsername(req.query.username) : '';
    const requestedSection = typeof req.query.section === 'string' ? req.query.section.trim() : '';

    const actorFilter = actor.role === 'owner' ? requestedFilter || undefined : actor.username;
    const logs = db.listAuditLogs({
      limit,
      actorUsername: actorFilter,
      section: requestedSection || undefined,
    });
    res.json({ logs });
  });

  app.post('/api/admin/audit-logs/:id/rollback', requireAdmin, (req, res) => {
    const actor = res.locals.adminActor as AuthenticatedActor;
    const rawId = String(req.params.id ?? '').trim();
    if (!/^\d+$/.test(rawId)) {
      res.status(400).json({ error: 'Некорректный идентификатор записи журнала.' });
      return;
    }
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный идентификатор записи журнала.' });
      return;
    }

    const meta = db.getAuditLogMeta(id);
    if (!meta) {
      res.status(404).json({ error: 'Запись журнала не найдена.' });
      return;
    }

    if (
      actor.role !== 'owner' &&
      (meta.actorUsername.toLowerCase() !== actor.username.toLowerCase() ||
        meta.action === 'backup.restore')
    ) {
      logActorAction(
        res,
        'security.forbidden',
        'Доступ',
        `Попытка откатить чужую или защищённую запись журнала (#${id})`,
        String(id),
      );
      res.status(403).json({
        error: 'Обычный администратор может откатывать только собственные правки.',
      });
      return;
    }

    if (meta.rolledBackAt) {
      res.status(409).json({ error: 'Это изменение уже было откачено.' });
      return;
    }
    if (!meta.canRollback) {
      res.status(400).json({ error: 'Для этой записи журнала откат недоступен.' });
      return;
    }

    const result = db.rollbackAuditLog(id, {
      id: actor.id,
      username: actor.username,
      role: actor.role,
    });
    if (!result.ok) {
      if (result.code === 'not_found') {
        res.status(404).json({ error: 'Запись журнала не найдена.' });
        return;
      }
      if (result.code === 'already_rolled_back') {
        res.status(409).json({ error: 'Это изменение уже было откачено.' });
        return;
      }
      res.status(400).json({ error: 'Для этой записи журнала откат недоступен.' });
      return;
    }

    const requestedFilter =
      typeof req.query.username === 'string' ? normalizeUsername(req.query.username) : '';
    const actorFilter = actor.role === 'owner' ? requestedFilter || undefined : actor.username;
    const logs = db.listAuditLogs({
      limit: 250,
      actorUsername: actorFilter,
    });
    res.json({ content: db.getFullContent(), logs });
  });

  // ── Site visit analytics (admins can view; only owner can reset) ──────────
  app.get('/api/admin/analytics', requireAdmin, (req, res) => {
    const rawParam = typeof req.query.days === 'string' ? req.query.days.trim().toLowerCase() : '';
    const period: AnalyticsPeriod =
      rawParam === 'all'
        ? 'all'
        : Number.isFinite(Number(req.query.days ?? 30))
          ? Number(req.query.days ?? 30)
          : 30;
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getAnalyticsSummary(period));
  });

  app.delete('/api/admin/analytics', requireOwner, (_req, res) => {
    db.resetAnalytics();
    logActorAction(
      res,
      'analytics.reset',
      'Статистика',
      'Сброшена статистика посещений сайта',
    );
    res.json(db.getAnalyticsSummary(30));
  });

  // ── Intake applications management (authenticated admins only) ────────────
  app.get('/api/admin/applications', requireAdmin, (req, res) => {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const statusFilter = rawStatus && isValidApplicationStatus(rawStatus) ? rawStatus : undefined;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ applications: db.listIntakeApplications(statusFilter) });
  });

  app.patch('/api/admin/applications/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор заявки.' });
      return;
    }

    const patch: { status?: ApplicationStatus; adminNote?: string } = {};
    if (req.body?.status !== undefined) {
      if (!isValidApplicationStatus(req.body.status)) {
        res.status(400).json({ error: 'Некорректный статус заявки.' });
        return;
      }
      patch.status = req.body.status;
    }
    if (req.body?.adminNote !== undefined) {
      if (typeof req.body.adminNote !== 'string' || req.body.adminNote.length > 500) {
        res.status(400).json({ error: 'Заметка администратора не должна превышать 500 символов.' });
        return;
      }
      patch.adminNote = req.body.adminNote.trim();
    }
    if (patch.status === undefined && patch.adminNote === undefined) {
      res.status(400).json({ error: 'Не переданы поля для обновления.' });
      return;
    }

    const updated = db.updateIntakeApplication(id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Заявка не найдена.' });
      return;
    }

    const summary =
      patch.status !== undefined
        ? `Статус заявки от «${updated.name}» изменён: «${APPLICATION_STATUS_LABELS[patch.status]}»`
        : `Обновлена заметка к заявке от «${updated.name}»`;
    logActorAction(res, 'application.update', 'Заявки', summary, id);
    res.json({ application: updated, applications: db.listIntakeApplications() });
  });

  app.delete('/api/admin/applications/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор заявки.' });
      return;
    }
    const { deleted, name } = db.deleteIntakeApplication(id);
    if (!deleted) {
      res.status(404).json({ error: 'Заявка не найдена.' });
      return;
    }
    logActorAction(
      res,
      'application.delete',
      'Заявки',
      `Удалена заявка от «${name ?? id}»`,
      id,
    );
    res.json({ ok: true, applications: db.listIntakeApplications() });
  });

  // ── Owner-only JSON backup & restore (content only; never password hashes) ─
  app.get('/api/admin/backup', requireOwner, (_req, res) => {
    const exportedAt = new Date().toISOString();
    const content = db.getFullContent();
    logActorAction(
      res,
      'backup.export',
      'База данных',
      'Скачана резервная копия содержимого сайта (JSON)',
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version: 1,
      exportedAt,
      club: 'Chattanooga Swing Dance Club',
      content,
    });
  });

  app.post('/api/admin/restore', requireOwner, (req, res) => {
    const check = validateFullContentSnapshot(req.body);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const beforeSnapshot = db.getFullContent();
    db.restoreContentSnapshot(check.snapshot);
    logActorAction(
      res,
      'backup.restore',
      'База данных',
      'Восстановлено содержимое сайта из резервной копии (JSON)',
      'backup',
      { kind: 'snapshot', before: beforeSnapshot },
    );
    res.json(db.getFullContent());
  });

  // ── Authenticated local image uploads (magic-byte checked + auto-compressed)
  app.post('/api/uploads', requireAdmin, async (req, res) => {
    const parsed = parseAndValidateImageUpload(req.body?.dataUrl);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const optimized = await optimizeUploadedImage(parsed.data);
    if (!optimized.ok) {
      res.status(400).json({ error: optimized.error });
      return;
    }

    const finalImage = optimized.data;
    const filename = createSafeUploadFilename(finalImage.ext);
    const targetPath = resolveConfinedUploadPath(uploadsDir, filename);
    if (!targetPath) {
      res.status(500).json({ error: 'Не удалось сформировать безопасный путь для файла.' });
      return;
    }

    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(targetPath, finalImage.buffer);
    } catch {
      res.status(500).json({ error: 'Не удалось сохранить загруженное изображение на диск.' });
      return;
    }

    const url = `/uploads/${filename}`;
    const rawOriginalName = typeof req.body?.originalName === 'string' ? req.body.originalName : '';
    const cleanInitialLabel = rawOriginalName
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/_+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    if (cleanInitialLabel) {
      db.setMediaLabel(url, cleanInitialLabel);
    }

    const origKb = Math.max(1, Math.round(finalImage.originalBytes / 1024));
    const finalKb = Math.max(1, Math.round(finalImage.optimizedBytes / 1024));
    const savedPct =
      finalImage.originalBytes > finalImage.optimizedBytes
        ? Math.round((1 - finalImage.optimizedBytes / finalImage.originalBytes) * 100)
        : 0;
    const summary =
      finalImage.optimized && savedPct >= 5
        ? `Загружено и сжато изображение ${filename} (${origKb} КБ → ${finalKb} КБ, −${savedPct}%)`
        : `Загружено изображение ${filename} (${finalKb} КБ)`;

    logActorAction(res, 'media.upload', 'Медиа', summary, filename);
    res.status(201).json({
      url,
      filename,
      label: cleanInitialLabel || filename,
      originalBytes: finalImage.originalBytes,
      optimizedBytes: finalImage.optimizedBytes,
      width: finalImage.width,
      height: finalImage.height,
      format: finalImage.ext,
    });
  });

  // ── Admin Media Library (unified club media library, manual cleanup only) ──
  function buildMediaLibraryPayload() {
    const snapshot = db.getFullContent();
    const customLabels = snapshot.mediaLabels ?? db.getMediaLabels();
    const usageMap = new Map<string, Set<string>>();
    const addUsage = (rawUrl: string, where: string) => {
      const normalized = (rawUrl ?? '').trim();
      if (!normalized) return;
      let set = usageMap.get(normalized);
      if (!set) {
        set = new Set<string>();
        usageMap.set(normalized, set);
      }
      set.add(where);
    };

    addUsage(snapshot.siteConfig.heroImage, 'Главное фото');
    for (const heroUrl of snapshot.siteConfig.heroImages ?? []) {
      addUsage(heroUrl, 'Главное фото');
    }
    addUsage(snapshot.siteConfig.logo, 'Логотип');
    for (const dir of snapshot.directions) {
      addUsage(dir.teacherPhoto, `Направление: ${dir.name}`);
    }
    for (const ev of snapshot.events) {
      addUsage(ev.image, `Событие: ${ev.title}`);
    }
    for (const g of snapshot.galleryItems) {
      addUsage(g.src, 'Галерея');
    }

    const uploadedItems = listSafeUploadedFiles(uploadsDir).map((file) => ({
      id: file.filename,
      url: file.url,
      label: customLabels[file.url] || file.filename,
      source: 'upload' as const,
      format: file.format,
      bytes: file.bytes,
      createdAt: file.createdAt,
      usedIn: Array.from(usageMap.get(file.url) ?? []),
      deletable: true,
    }));

    const publicDir = path.resolve(process.cwd(), 'public');
    const builtinItems = CLUB_MEDIA_PRESETS.map((preset) => {
      const extMatch = /\.([a-z0-9]+)$/i.exec(preset.src);
      let bytes = 0;
      if (preset.src.startsWith('/assets/')) {
        const rel = preset.src.slice(1);
        const fullPath = path.resolve(publicDir, rel);
        if (fullPath.startsWith(publicDir + path.sep)) {
          try {
            bytes = fs.statSync(fullPath).size;
          } catch {
            bytes = 0;
          }
        }
      }
      return {
        id: preset.src,
        url: preset.src,
        label: customLabels[preset.src] || preset.label,
        source: 'builtin' as const,
        format: extMatch ? extMatch[1].toLowerCase() : 'img',
        bytes,
        createdAt: null as string | null,
        usedIn: Array.from(usageMap.get(preset.src) ?? []),
        deletable: false,
      };
    });

    return {
      items: [...uploadedItems, ...builtinItems],
      totalUploadedBytes: uploadedItems.reduce((sum, item) => sum + item.bytes, 0),
      uploadedCount: uploadedItems.length,
    };
  }

  app.get('/api/admin/media', requireAdmin, (_req, res) => {
    res.json(buildMediaLibraryPayload());
  });

  app.patch('/api/admin/media/label', requireAdmin, (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const rawLabel = typeof req.body?.label === 'string' ? req.body.label : '';
    const cleanLabel = rawLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim();

    if (
      !rawUrl ||
      rawUrl.includes('..') ||
      !/^\/(?:uploads|assets)\/[a-zA-Z0-9/_.-]+$/.test(rawUrl)
    ) {
      res.status(400).json({ error: 'Некорректный адрес изображения.' });
      return;
    }

    if (!cleanLabel) {
      res.status(400).json({ error: 'Название изображения не может быть пустым.' });
      return;
    }

    if (cleanLabel.length > 160) {
      res.status(400).json({ error: 'Название изображения не должно превышать 160 символов.' });
      return;
    }

    const currentPayload = buildMediaLibraryPayload();
    const existingItem = currentPayload.items.find((item) => item.url === rawUrl);
    if (!existingItem) {
      res.status(404).json({ error: 'Изображение не найдено в медиатеке.' });
      return;
    }

    db.setMediaLabel(rawUrl, cleanLabel);
    const updatedPayload = buildMediaLibraryPayload();
    const updatedItem = updatedPayload.items.find((item) => item.url === rawUrl);
    logActorAction(
      res,
      'media.rename',
      'Медиа',
      `Переименовано изображение: «${existingItem.label}» → «${updatedItem?.label ?? cleanLabel}»`,
      existingItem.id,
    );
    res.json({ ok: true, content: db.getFullContent(), ...updatedPayload });
  });

  app.delete('/api/admin/media/:filename', requireAdmin, (req, res) => {
    const filename = String(req.params.filename ?? '');
    if (!isSafeUploadFilename(filename)) {
      res.status(400).json({ error: 'Некорректное имя файла.' });
      return;
    }
    const targetPath = resolveConfinedUploadPath(uploadsDir, filename);
    if (!targetPath) {
      res.status(400).json({ error: 'Некорректный путь к файлу.' });
      return;
    }
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Файл не найден в медиатеке.' });
      return;
    }

    try {
      fs.unlinkSync(targetPath);
    } catch {
      res.status(500).json({ error: 'Не удалось удалить файл с диска.' });
      return;
    }

    db.deleteMediaLabel(`/uploads/${filename}`);

    logActorAction(
      res,
      'media.delete',
      'Медиа',
      `Удалён загруженный файл ${filename}`,
      filename,
    );
    res.json({ ok: true, ...buildMediaLibraryPayload() });
  });

  // ── Protected CMS mutations (all logged with before/after diffs & rollback) ─
  app.put('/api/site-config', requireAdmin, (req, res) => {
    const config = req.body as SiteConfigData;
    const check = validateSiteConfig(config);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().siteConfig;
    db.saveSiteConfig(config);
    const updated = db.getFullContent();
    const diff = describeSiteConfigChanges(before, updated.siteConfig);
    logActorAction(res, diff.action, 'Основное', diff.summary, 'main', {
      kind: 'site_config',
      before,
    });
    res.json(updated);
  });

  // Shared helper for CRUD collection endpoints to avoid duplicated validation/audit boilerplate
  function registerCollectionCrud<T extends { id: string }>(spec: {
    route: string;
    section: string;
    invalidIdError: string;
    deleteAction: string;
    validate: (item: unknown) => { ok: true } | { ok: false; error: string };
    findExisting: (snapshot: SiteContentSnapshot, id: string) => T | undefined;
    upsert: (item: T) => void;
    remove: (id: string) => boolean;
    describeSave: (before: T | undefined, after: T) => { action: string; summary: string };
    describeDelete: (existing: T | undefined, id: string) => string;
    makeRollback: (id: string, before: T | null) => AuditRollbackPayload;
  }): void {
    app.put(`${spec.route}/:id`, requireAdmin, (req, res) => {
      const id = String(req.params.id ?? '');
      if (!isValidDocId(id)) {
        res.status(400).json({ error: spec.invalidIdError });
        return;
      }
      const item = { ...(req.body as T), id };
      const check = spec.validate(item);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      const before = spec.findExisting(db.getFullContent(), id);
      spec.upsert(item);
      const diff = spec.describeSave(before, item);
      logActorAction(
        res,
        diff.action,
        spec.section,
        diff.summary,
        id,
        spec.makeRollback(id, before ?? null),
      );
      res.json(db.getFullContent());
    });

    app.delete(`${spec.route}/:id`, requireAdmin, (req, res) => {
      const id = String(req.params.id ?? '');
      if (!isValidDocId(id)) {
        res.status(400).json({ error: spec.invalidIdError });
        return;
      }
      const existing = spec.findExisting(db.getFullContent(), id);
      const deleted = spec.remove(id);
      if (deleted) {
        logActorAction(
          res,
          spec.deleteAction,
          spec.section,
          spec.describeDelete(existing, id),
          id,
          existing ? spec.makeRollback(id, existing) : undefined,
        );
      }
      res.json(db.getFullContent());
    });
  }

  registerCollectionCrud<DirectionRecord>({
    route: '/api/directions',
    section: 'Направления',
    invalidIdError: 'Некорректный идентификатор направления.',
    deleteAction: 'direction.delete',
    validate: validateDirection,
    findExisting: (snap, id) => snap.directions.find((d) => d.id === id),
    upsert: (item) => db.upsertDirection(item),
    remove: (id) => db.deleteDirection(id),
    describeSave: describeDirectionSave,
    describeDelete: (existing, id) => `Удалено направление «${existing?.name ?? id}»`,
    makeRollback: (id, before) => ({ kind: 'direction', id, before }),
  });

  registerCollectionCrud<ScheduleSlotRecord>({
    route: '/api/schedule',
    section: 'Расписание',
    invalidIdError: 'Некорректный идентификатор занятия.',
    deleteAction: 'schedule.delete',
    validate: validateScheduleSlot,
    findExisting: (snap, id) => snap.scheduleSlots.find((s) => s.id === id),
    upsert: (item) => db.upsertScheduleSlot(item),
    remove: (id) => db.deleteScheduleSlot(id),
    describeSave: describeScheduleSave,
    describeDelete: (existing, id) => {
      const label = existing
        ? `«${existing.title}» (${formatDayLabel(existing.day)} ${existing.hour})`
        : `(${id})`;
      return `Удалён слот расписания ${label}`;
    },
    makeRollback: (id, before) => ({ kind: 'schedule', id, before }),
  });

  registerCollectionCrud<PricingOptionRecord>({
    route: '/api/pricing',
    section: 'Цены',
    invalidIdError: 'Некорректный идентификатор тарифа.',
    deleteAction: 'pricing.delete',
    validate: validatePricingOption,
    findExisting: (snap, id) => snap.pricingOptions.find((p) => p.id === id),
    upsert: (item) => db.upsertPricingOption(item),
    remove: (id) => db.deletePricingOption(id),
    describeSave: describePricingSave,
    describeDelete: (existing, id) => `Удалён тариф «${existing?.title ?? id}»`,
    makeRollback: (id, before) => ({ kind: 'pricing', id, before }),
  });

  registerCollectionCrud<VenueRecord>({
    route: '/api/venues',
    section: 'Залы',
    invalidIdError: 'Некорректный идентификатор зала.',
    deleteAction: 'venue.delete',
    validate: validateVenue,
    findExisting: (snap, id) => snap.venues.find((v) => v.id === id),
    upsert: (item) => db.upsertVenue(item),
    remove: (id) => db.deleteVenue(id),
    describeSave: describeVenueSave,
    describeDelete: (existing, id) => `Удалён зал «${existing?.address ?? id}»`,
    makeRollback: (id, before) => ({ kind: 'venue', id, before }),
  });

  registerCollectionCrud<ClubEventRecord>({
    route: '/api/events',
    section: 'Вечеринки',
    invalidIdError: 'Некорректный идентификатор события.',
    deleteAction: 'event.delete',
    validate: validateClubEvent,
    findExisting: (snap, id) => snap.events.find((e) => e.id === id),
    upsert: (item) => db.upsertClubEvent(item),
    remove: (id) => db.deleteClubEvent(id),
    describeSave: describeEventSave,
    describeDelete: (existing, id) => `Удалено событие «${existing?.title ?? id}»`,
    makeRollback: (id, before) => ({ kind: 'event', id, before }),
  });

  registerCollectionCrud<GalleryItemRecord>({
    route: '/api/gallery',
    section: 'Галерея',
    invalidIdError: 'Некорректный идентификатор элемента галереи.',
    deleteAction: 'gallery.delete',
    validate: validateGalleryItem,
    findExisting: (snap, id) => snap.galleryItems.find((g) => g.id === id),
    upsert: (item) => db.upsertGalleryItem(item),
    remove: (id) => db.deleteGalleryItem(id),
    describeSave: describeGallerySave,
    describeDelete: (existing, id) =>
      `Удалено фото «${existing ? getGalleryDisplayLabel(existing) : id}»`,
    makeRollback: (id, before) => ({ kind: 'gallery', id, before }),
  });

  registerCollectionCrud<FaqItemRecord>({
    route: '/api/faq',
    section: 'Вопросы',
    invalidIdError: 'Некорректный идентификатор вопроса.',
    deleteAction: 'faq.delete',
    validate: validateFaqItem,
    findExisting: (snap, id) => snap.faqItems.find((f) => f.id === id),
    upsert: (item) => db.upsertFaqItem(item),
    remove: (id) => db.deleteFaqItem(id),
    describeSave: describeFaqSave,
    describeDelete: (existing, id) =>
      `Удалён вопрос «${existing ? existing.question.slice(0, 60) : id}»`,
    makeRollback: (id, before) => ({ kind: 'faq', id, before }),
  });

  registerCollectionCrud<SocialLinkRecord>({
    route: '/api/social-links',
    section: 'Соцсети',
    invalidIdError: 'Некорректный идентификатор соцсети.',
    deleteAction: 'social_link.delete',
    validate: validateSocialLink,
    findExisting: (snap, id) => snap.socialLinks.find((s) => s.id === id),
    upsert: (item) => db.upsertSocialLink(item),
    remove: (id) => db.deleteSocialLink(id),
    describeSave: describeSocialLinkSave,
    describeDelete: (existing, id) => `Удалена соцсеть «${existing?.name ?? id}»`,
    makeRollback: (id, before) => ({ kind: 'social_link', id, before }),
  });

  app.post('/api/reorder/:collection', requireAdmin, (req, res) => {
    const collection = String(req.params.collection ?? '') as ReorderCollectionKey;
    if (!REORDER_COLLECTIONS.has(collection)) {
      res.status(400).json({ error: 'Некорректный раздел для сортировки.' });
      return;
    }
    const orderedIds = req.body?.orderedIds;
    if (
      !Array.isArray(orderedIds) ||
      orderedIds.length === 0 ||
      orderedIds.length > 200 ||
      !orderedIds.every((id) => typeof id === 'string' && isValidDocId(id))
    ) {
      res.status(400).json({ error: 'Передайте корректный список идентификаторов.' });
      return;
    }
    const beforeSnapshot = db.getFullContent();
    const beforeIds = getCollectionOrderedIds(beforeSnapshot, collection);
    db.reorderCollection(collection, orderedIds);
    logActorAction(
      res,
      'collection.reorder',
      COLLECTION_LABELS[collection],
      describeReorderSummary(collection, beforeSnapshot, orderedIds),
      collection,
      { kind: 'reorder', collection, beforeIds },
    );
    res.json(db.getFullContent());
  });

  app.post('/api/reset-defaults', requireAdmin, (_req, res) => {
    const beforeSnapshot = db.getFullContent();
    db.resetToDefaults();
    logActorAction(
      res,
      'content.reset_defaults',
      'База данных',
      'Восстановлены исходные тексты и данные клуба',
      'defaults',
      { kind: 'snapshot', before: beforeSnapshot },
    );
    res.json(db.getFullContent());
  });

  // Unknown /api/* route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API-маршрут не найден.' });
  });

  return app;
}

async function startServer() {
  const rootDir = path.dirname(fileURLToPath(import.meta.url));
  const rawDbPath = (process.env.SQLITE_DB_PATH ?? '').trim();
  const dbPath = rawDbPath
    ? path.resolve(rootDir, rawDbPath)
    : path.resolve(rootDir, 'data', 'chattanooga.sqlite');
  const dbPathLabel = path.relative(rootDir, dbPath) || dbPath;

  const db = createClubDatabase(dbPath);
  const uploadsDir = path.resolve(rootDir, 'data', 'uploads');
  const app = createApiApp(db, { dbPathLabel, uploadsDir });
  const httpServer = http.createServer(app);

  const isProd = process.env.NODE_ENV === 'production';
  const hmrDisabled = process.env.DISABLE_HMR === 'true';
  const distDir = path.resolve(rootDir, 'dist');
  const bundledAssetsDir = path.resolve(
    isProd ? distDir : path.resolve(rootDir, 'public'),
    'assets',
    'aistudio',
  );

  // Transparently serve pre-compressed WebP siblings for bundled JPEG assets when browser supports WebP
  app.get('/assets/aistudio/:filename', (req, res, next) => {
    const filename = String(req.params.filename ?? '');
    if (!/\.jpe?g$/i.test(filename)) {
      next();
      return;
    }
    res.setHeader('Vary', 'Accept');
    const acceptHeader = String(req.headers.accept ?? '');
    if (!acceptHeader.includes('image/webp')) {
      next();
      return;
    }
    const webpPath = resolveConfinedWebpSiblingPath(bundledAssetsDir, filename);
    if (!webpPath) {
      next();
      return;
    }
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Cache-Control',
      isProd ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
    );
    res.sendFile(webpPath);
  });

  if (!isProd) {
    if (hmrDisabled) {
      const noWsViteClient = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`;
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(noWsViteClient);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    const distIndexPath = path.join(distDir, 'index.html');
    const cachedIndexTemplate = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf8')
      : null;

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      }),
    );
    app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      if (cachedIndexTemplate) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(renderHydratedIndexHtml(cachedIndexTemplate, db.getFullContent()));
        return;
      }
      res.sendFile(distIndexPath);
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Chattanooga Swing Dance Club server running at http://localhost:${port}`);
    console.log(`SQLite database: ${dbPathLabel}`);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  void startServer();
}
