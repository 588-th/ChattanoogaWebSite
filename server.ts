import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createClubDatabase, type ClubDatabase } from './server/db.ts';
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
  parseAndValidateImageUpload,
  resolveConfinedUploadPath,
} from './server/uploads.ts';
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
  generateSafeId,
  isValidDocId,
  validateClubEvent,
  validateDirection,
  validateFaqItem,
  validateFullContentSnapshot,
  validateGalleryItem,
  validatePricingOption,
  validateScheduleSlot,
  validateSiteConfig,
  validateSocialLink,
  validateVenue,
  type ClubEventRecord,
  type DirectionRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type PricingOptionRecord,
  type ReorderCollectionKey,
  type ScheduleSlotRecord,
  type SiteConfigData,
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
const MAX_RATE_BUCKETS = 5000;

const BOT_UA_RE =
  /bot|crawler|spider|slurp|bingpreview|mediapartners|facebookexternalhit|telegrambot|whatsapp|vkshare|lighthouse|headlesschrome|phantomjs|puppeteer|playwright|curl\/|wget\/|python-requests|go-http-client|uptime|monitor/i;
const MOBILE_UA_RE = /android|iphone|ipad|ipod|mobile|iemobile|opera mini/i;
const SAFE_HOST_RE = /^[a-z0-9.-]{1,120}$/i;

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
  app.set('trust proxy', 1);
  // Route-specific larger limits MUST precede the 256kb global JSON parser
  app.use('/api/uploads', express.json({ limit: '10mb' }));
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

  const revokedJtis = new Set<string>();
  const loginAttempts = new Map<string, RateLimitBucket>();
  const visitAttempts = new Map<string, RateLimitBucket>();
  const analyticsSalt = db.getAnalyticsSalt();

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
    });
  }

  // ── Public content, lightweight visit counter & safe local uploads ────────
  app.get('/api/content', (_req, res) => {
    try {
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

    try {
      db.recordPageVisit({ day, visitorHash, isMobile, source });
    } catch {
      // Never break page rendering on analytics write errors
    }
    res.status(204).end();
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
    if (jti) revokedJtis.add(jti);
    const actor = res.locals.adminActor as AuthenticatedActor;
    logActorAction(res, 'auth.logout', 'Доступ', `Выход из редактора (${actor.username})`);
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireAdmin, (req, res) => {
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

  // ── Site visit analytics (admins can view; only owner can reset) ──────────
  app.get('/api/admin/analytics', requireAdmin, (req, res) => {
    const rawDays = Number(req.query.days ?? 30);
    const days = Number.isFinite(rawDays) ? rawDays : 30;
    res.setHeader('Cache-Control', 'no-store');
    res.json(db.getAnalyticsSummary(days));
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
    db.restoreContentSnapshot(check.snapshot);
    logActorAction(
      res,
      'backup.restore',
      'База данных',
      'Восстановлено содержимое сайта из резервной копии (JSON)',
    );
    res.json(db.getFullContent());
  });

  // ── Authenticated local image uploads (JPG/PNG/WebP magic-byte checked) ───
  app.post('/api/uploads', requireAdmin, (req, res) => {
    const parsed = parseAndValidateImageUpload(req.body?.dataUrl);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const filename = createSafeUploadFilename(parsed.data.ext);
    const targetPath = resolveConfinedUploadPath(uploadsDir, filename);
    if (!targetPath) {
      res.status(500).json({ error: 'Не удалось сформировать безопасный путь для файла.' });
      return;
    }

    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(targetPath, parsed.data.buffer);
    } catch {
      res.status(500).json({ error: 'Не удалось сохранить загруженное изображение на диск.' });
      return;
    }

    const url = `/uploads/${filename}`;
    logActorAction(
      res,
      'media.upload',
      'Медиа',
      `Загружено изображение ${filename} (${Math.round(parsed.data.buffer.length / 1024)} КБ)`,
      filename,
    );
    res.status(201).json({ url, filename });
  });

  // ── Protected CMS mutations (all logged with before/after diffs) ──────────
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
    logActorAction(res, diff.action, 'Основное', diff.summary, 'main');
    res.json(updated);
  });

  app.put('/api/directions/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор направления.' });
      return;
    }
    const item = { ...(req.body as DirectionRecord), id };
    const check = validateDirection(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().directions.find((d) => d.id === id);
    db.upsertDirection(item);
    const diff = describeDirectionSave(before, item);
    logActorAction(res, diff.action, 'Направления', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/directions/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор направления.' });
      return;
    }
    const existing = db.getFullContent().directions.find((d) => d.id === id);
    const deleted = db.deleteDirection(id);
    if (deleted) {
      logActorAction(
        res,
        'direction.delete',
        'Направления',
        `Удалено направление «${existing?.name ?? id}»`,
        id,
      );
    }
    res.json(db.getFullContent());
  });

  app.put('/api/schedule/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор занятия.' });
      return;
    }
    const item = { ...(req.body as ScheduleSlotRecord), id };
    const check = validateScheduleSlot(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().scheduleSlots.find((s) => s.id === id);
    db.upsertScheduleSlot(item);
    const diff = describeScheduleSave(before, item);
    logActorAction(res, diff.action, 'Расписание', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/schedule/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор занятия.' });
      return;
    }
    const existing = db.getFullContent().scheduleSlots.find((s) => s.id === id);
    const deleted = db.deleteScheduleSlot(id);
    if (deleted) {
      const label = existing
        ? `«${existing.title}» (${formatDayLabel(existing.day)} ${existing.hour})`
        : `(${id})`;
      logActorAction(res, 'schedule.delete', 'Расписание', `Удалён слот расписания ${label}`, id);
    }
    res.json(db.getFullContent());
  });

  app.put('/api/pricing/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор тарифа.' });
      return;
    }
    const item = { ...(req.body as PricingOptionRecord), id };
    const check = validatePricingOption(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().pricingOptions.find((p) => p.id === id);
    db.upsertPricingOption(item);
    const diff = describePricingSave(before, item);
    logActorAction(res, diff.action, 'Цены', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/pricing/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор тарифа.' });
      return;
    }
    const existing = db.getFullContent().pricingOptions.find((p) => p.id === id);
    const deleted = db.deletePricingOption(id);
    if (deleted) {
      logActorAction(res, 'pricing.delete', 'Цены', `Удалён тариф «${existing?.title ?? id}»`, id);
    }
    res.json(db.getFullContent());
  });

  app.put('/api/venues/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор зала.' });
      return;
    }
    const item = { ...(req.body as VenueRecord), id };
    const check = validateVenue(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().venues.find((v) => v.id === id);
    db.upsertVenue(item);
    const diff = describeVenueSave(before, item);
    logActorAction(res, diff.action, 'Залы', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/venues/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор зала.' });
      return;
    }
    const existing = db.getFullContent().venues.find((v) => v.id === id);
    const deleted = db.deleteVenue(id);
    if (deleted) {
      logActorAction(res, 'venue.delete', 'Залы', `Удалён зал «${existing?.address ?? id}»`, id);
    }
    res.json(db.getFullContent());
  });

  app.put('/api/events/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор события.' });
      return;
    }
    const item = { ...(req.body as ClubEventRecord), id };
    const check = validateClubEvent(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().events.find((e) => e.id === id);
    db.upsertClubEvent(item);
    const diff = describeEventSave(before, item);
    logActorAction(res, diff.action, 'Вечеринки', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/events/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор события.' });
      return;
    }
    const existing = db.getFullContent().events.find((e) => e.id === id);
    const deleted = db.deleteClubEvent(id);
    if (deleted) {
      logActorAction(
        res,
        'event.delete',
        'Вечеринки',
        `Удалено событие «${existing?.title ?? id}»`,
        id,
      );
    }
    res.json(db.getFullContent());
  });

  app.put('/api/gallery/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор элемента галереи.' });
      return;
    }
    const item = { ...(req.body as GalleryItemRecord), id };
    const check = validateGalleryItem(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().galleryItems.find((g) => g.id === id);
    db.upsertGalleryItem(item);
    const diff = describeGallerySave(before, item);
    logActorAction(res, diff.action, 'Галерея', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/gallery/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор элемента галереи.' });
      return;
    }
    const existing = db.getFullContent().galleryItems.find((g) => g.id === id);
    const deleted = db.deleteGalleryItem(id);
    if (deleted) {
      const label = existing ? getGalleryDisplayLabel(existing) : id;
      logActorAction(res, 'gallery.delete', 'Галерея', `Удалено фото «${label}»`, id);
    }
    res.json(db.getFullContent());
  });

  app.put('/api/faq/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор вопроса.' });
      return;
    }
    const item = { ...(req.body as FaqItemRecord), id };
    const check = validateFaqItem(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().faqItems.find((f) => f.id === id);
    db.upsertFaqItem(item);
    const diff = describeFaqSave(before, item);
    logActorAction(res, diff.action, 'Вопросы', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/faq/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор вопроса.' });
      return;
    }
    const existing = db.getFullContent().faqItems.find((f) => f.id === id);
    const deleted = db.deleteFaqItem(id);
    if (deleted) {
      logActorAction(
        res,
        'faq.delete',
        'Вопросы',
        `Удалён вопрос «${existing ? existing.question.slice(0, 60) : id}»`,
        id,
      );
    }
    res.json(db.getFullContent());
  });

  app.put('/api/social-links/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор соцсети.' });
      return;
    }
    const item = { ...(req.body as SocialLinkRecord), id };
    const check = validateSocialLink(item);
    if (!check.ok) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = db.getFullContent().socialLinks.find((s) => s.id === id);
    db.upsertSocialLink(item);
    const diff = describeSocialLinkSave(before, item);
    logActorAction(res, diff.action, 'Соцсети', diff.summary, id);
    res.json(db.getFullContent());
  });

  app.delete('/api/social-links/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id ?? '');
    if (!isValidDocId(id)) {
      res.status(400).json({ error: 'Некорректный идентификатор соцсети.' });
      return;
    }
    const existing = db.getFullContent().socialLinks.find((s) => s.id === id);
    const deleted = db.deleteSocialLink(id);
    if (deleted) {
      logActorAction(
        res,
        'social_link.delete',
        'Соцсети',
        `Удалена соцсеть «${existing?.name ?? id}»`,
        id,
      );
    }
    res.json(db.getFullContent());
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
    db.reorderCollection(collection, orderedIds);
    logActorAction(
      res,
      'collection.reorder',
      COLLECTION_LABELS[collection],
      describeReorderSummary(collection, beforeSnapshot, orderedIds),
      collection,
    );
    res.json(db.getFullContent());
  });

  app.post('/api/reset-defaults', requireAdmin, (_req, res) => {
    db.resetToDefaults();
    logActorAction(
      res,
      'content.reset_defaults',
      'База данных',
      'Восстановлены исходные тексты и данные клуба',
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
    app.use(express.static(distDir));
    app.get(/^\/(?!api\/|uploads\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Chattanooga Swing Dance Club server running at http://localhost:${port}`);
    console.log(`SQLite database: ${dbPathLabel}`);
  });
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  void startServer();
}
