import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import {
  buildDefaultVenueMapUrl,
  DEFAULT_DIRECTIONS,
  DEFAULT_EVENTS,
  DEFAULT_FAQ_ITEMS,
  DEFAULT_GALLERY_ITEMS,
  DEFAULT_PRICING_OPTIONS,
  DEFAULT_SCHEDULE_SLOTS,
  DEFAULT_SITE_CONFIG,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_VENUES,
  normalizeHeroImages,
  normalizeHiddenSections,
  type ApplicationPartnerMode,
  type ApplicationStatus,
  type ClubEventRecord,
  type DirectionRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type IntakeApplicationRecord,
  type PricingOptionRecord,
  type ReorderCollectionKey,
  type ScheduleSlotRecord,
  type SiteConfigData,
  type SiteContentSnapshot,
  type SocialLinkRecord,
  type VenueRecord,
} from '../src/data/cmsSchema.ts';
import type { DayKey } from '../src/data/clubData.ts';
import type { AdminRole } from './auth.ts';

export interface AdminUserRecord {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  passwordHash: string;
  tokenVersion: number;
  createdAt: string;
  createdBy: string;
  lastLoginAt: string | null;
}

export interface PublicAdminUser {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  createdAt: string;
  createdBy: string;
  lastLoginAt: string | null;
}

export type AuditRollbackPayload =
  | { kind: 'site_config'; before: SiteConfigData }
  | { kind: 'direction'; id: string; before: DirectionRecord | null }
  | { kind: 'schedule'; id: string; before: ScheduleSlotRecord | null }
  | { kind: 'pricing'; id: string; before: PricingOptionRecord | null }
  | { kind: 'venue'; id: string; before: VenueRecord | null }
  | { kind: 'event'; id: string; before: ClubEventRecord | null }
  | { kind: 'gallery'; id: string; before: GalleryItemRecord | null }
  | { kind: 'faq'; id: string; before: FaqItemRecord | null }
  | { kind: 'social_link'; id: string; before: SocialLinkRecord | null }
  | { kind: 'reorder'; collection: ReorderCollectionKey; beforeIds: string[] }
  | { kind: 'snapshot'; before: SiteContentSnapshot };

export interface AuditLogEntry {
  id: number;
  createdAt: string;
  actorId: string;
  actorUsername: string;
  actorRole: string;
  action: string;
  section: string;
  targetId: string;
  summary: string;
  canRollback: boolean;
  rolledBackAt: string | null;
  rolledBackBy: string | null;
}

export interface AuditLogMeta {
  id: number;
  actorUsername: string;
  action: string;
  section: string;
  summary: string;
  canRollback: boolean;
  rolledBackAt: string | null;
}

export type AuditRollbackResult =
  | { ok: true }
  | { ok: false; code: 'not_found' | 'not_rollbackable' | 'already_rolled_back' };

export type SocialClickPlacement = 'header' | 'footer' | 'privacy' | 'other';
export type AnalyticsPeriod = number | 'all';
export type EngagementKind = 'section' | 'action';

export const ENGAGEMENT_SECTION_TARGETS = [
  'intake',
  'schedule',
  'venues',
  'events',
  'gallery',
  'faq',
  'signup',
] as const;

export const ENGAGEMENT_ACTION_TARGETS = [
  'venue_map',
  'gallery_open',
  'faq_open',
  'announcement_click',
] as const;

export interface AnalyticsDayPoint {
  day: string;
  views: number;
  uniqueVisitors: number;
  mobileViews: number;
  desktopViews: number;
  socialClicks: number;
  applications: number;
}

export interface AnalyticsSourceItem {
  source: string;
  views: number;
}

export interface AnalyticsSocialClickItem {
  socialId: string;
  name: string;
  clicks: number;
  headerClicks: number;
  footerClicks: number;
  otherClicks: number;
}

export interface AnalyticsSocialSummary {
  today: number;
  last7Days: number;
  last30Days: number;
  windowTotal: number;
  allTime: number;
  firstDay: string | null;
  byPlacement: {
    header: number;
    footer: number;
    other: number;
  };
  items: AnalyticsSocialClickItem[];
}

export interface AnalyticsApplicationsSummary {
  today: number;
  last7Days: number;
  last30Days: number;
  windowTotal: number;
  allTime: number;
  firstDay: string | null;
  windowUniqueVisitors: number;
  conversionRatePct: number;
  socialConversionRatePct: number;
  partnerSplit: {
    solo: number;
    pair: number;
  };
  byDirection: Array<{ direction: string; count: number }>;
}

export interface AnalyticsUtmItem {
  source: string;
  medium: string;
  campaign: string;
  views: number;
  uniqueVisitors: number;
  applications: number;
  conversionRatePct: number;
}

export interface AnalyticsEngagementItem {
  target: string;
  uniqueVisitors: number;
  totalEvents: number;
  reachPct: number;
}

export interface AnalyticsEngagementSummary {
  sections: AnalyticsEngagementItem[];
  actions: AnalyticsEngagementItem[];
}

export interface AnalyticsSummary {
  daysWindow: number;
  isAllTime: boolean;
  today: { views: number; uniqueVisitors: number };
  last7Days: { views: number; uniqueVisitors: number };
  last30Days: { views: number; uniqueVisitors: number };
  allTime: { views: number; uniqueVisitors: number; firstDay: string | null };
  devices: { mobileViews: number; desktopViews: number };
  daily: AnalyticsDayPoint[];
  topSources: AnalyticsSourceItem[];
  socialClicks: AnalyticsSocialSummary;
  applications: AnalyticsApplicationsSummary;
  utmCampaigns: AnalyticsUtmItem[];
  engagement: AnalyticsEngagementSummary;
}

export interface ClubDatabase {
  getFullContent(): SiteContentSnapshot;
  saveSiteConfig(config: SiteConfigData): void;
  upsertDirection(item: DirectionRecord): void;
  deleteDirection(id: string): boolean;
  upsertScheduleSlot(item: ScheduleSlotRecord): void;
  deleteScheduleSlot(id: string): boolean;
  upsertPricingOption(item: PricingOptionRecord): void;
  deletePricingOption(id: string): boolean;
  upsertVenue(item: VenueRecord): void;
  deleteVenue(id: string): boolean;
  upsertClubEvent(item: ClubEventRecord): void;
  deleteClubEvent(id: string): boolean;
  upsertGalleryItem(item: GalleryItemRecord): void;
  deleteGalleryItem(id: string): boolean;
  upsertFaqItem(item: FaqItemRecord): void;
  deleteFaqItem(id: string): boolean;
  upsertSocialLink(item: SocialLinkRecord): void;
  deleteSocialLink(id: string): boolean;
  reorderCollection(collection: ReorderCollectionKey, orderedIds: string[]): void;
  getMediaLabels(): Record<string, string>;
  setMediaLabel(url: string, label: string): void;
  deleteMediaLabel(url: string): void;
  restoreContentSnapshot(snapshot: SiteContentSnapshot): void;
  resetToDefaults(): void;
  hasOwnerUser(): boolean;
  claimOwnerUser(input: {
    id: string;
    username: string;
    displayName: string;
    passwordHash: string;
  }): boolean;
  getAdminUserByUsername(username: string): AdminUserRecord | null;
  getAdminUserById(id: string): AdminUserRecord | null;
  listAdminUsers(): PublicAdminUser[];
  createAdminUser(input: {
    id: string;
    username: string;
    displayName: string;
    passwordHash: string;
    createdBy: string;
  }): PublicAdminUser | null;
  deleteAdminUser(id: string): { deleted: boolean; username?: string };
  updateUserPassword(id: string, passwordHash: string): boolean;
  touchUserLastLogin(id: string): void;
  addAuditLog(entry: {
    actorId: string;
    actorUsername: string;
    actorRole: string;
    action: string;
    section: string;
    targetId?: string;
    summary: string;
    rollbackPayload?: AuditRollbackPayload;
  }): void;
  listAuditLogs(options?: { limit?: number; actorUsername?: string; section?: string }): AuditLogEntry[];
  getAuditLogMeta(id: number): AuditLogMeta | null;
  rollbackAuditLog(
    id: number,
    actor: { id: string; username: string; role: string },
  ): AuditRollbackResult;
  getSocialLinkById(id: string): { id: string; name: string } | null;
  getAnalyticsSalt(): string;
  recordPageVisit(input: {
    day: string;
    visitorHash: string;
    isMobile: boolean;
    source: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
  }): void;
  recordSocialClick(input: {
    day: string;
    socialId: string;
    socialName: string;
    placement: SocialClickPlacement;
    visitorHash: string;
  }): void;
  recordEngagement(input: {
    day: string;
    kind: EngagementKind;
    target: string;
    visitorHash: string;
  }): void;
  getAnalyticsSummary(period?: AnalyticsPeriod, todayDay?: string): AnalyticsSummary;
  resetAnalytics(): void;
  createIntakeApplication(input: {
    id: string;
    name: string;
    contact: string;
    direction: string;
    partnerMode: ApplicationPartnerMode;
    comment: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
  }): IntakeApplicationRecord;
  listIntakeApplications(status?: ApplicationStatus): IntakeApplicationRecord[];
  getIntakeApplicationById(id: string): IntakeApplicationRecord | null;
  updateIntakeApplication(
    id: string,
    patch: { status?: ApplicationStatus; adminNote?: string },
  ): IntakeApplicationRecord | null;
  deleteIntakeApplication(id: string): { deleted: boolean; name?: string };
  close(): void;
}

export function createClubDatabase(dbPath: string): ClubDatabase {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(path.resolve(dbPath));
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS site_config (
      id TEXT PRIMARY KEY CHECK (id = 'main'),
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      city TEXT NOT NULL,
      hero_eyebrow TEXT NOT NULL,
      hero_description TEXT NOT NULL,
      hero_image TEXT NOT NULL,
      hero_images TEXT NOT NULL DEFAULT '[]',
      entry_phrase TEXT NOT NULL,
      partner_phrase TEXT NOT NULL,
      intake_description TEXT NOT NULL,
      schedule_eyebrow TEXT NOT NULL,
      schedule_description TEXT NOT NULL,
      pricing_description TEXT NOT NULL,
      venues_description TEXT NOT NULL,
      events_description TEXT NOT NULL,
      gallery_description TEXT NOT NULL,
      faq_description TEXT NOT NULL,
      signup_description TEXT NOT NULL DEFAULT '',
      footer_description TEXT NOT NULL,
      footer_social_prompt TEXT NOT NULL,
      vk_url TEXT NOT NULL,
      telegram_url TEXT NOT NULL,
      logo TEXT NOT NULL,
      announcement_enabled INTEGER NOT NULL DEFAULT 0,
      announcement_text TEXT NOT NULL DEFAULT '',
      announcement_link_label TEXT NOT NULL DEFAULT '',
      announcement_link_url TEXT NOT NULL DEFAULT '',
      hidden_sections TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS directions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      start_date TEXT NOT NULL,
      description TEXT NOT NULL,
      teacher_name TEXT NOT NULL,
      teacher_role TEXT NOT NULL,
      teacher_bio TEXT NOT NULL,
      teacher_photo TEXT NOT NULL,
      teacher_photo_position TEXT NOT NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS schedule_slots (
      id TEXT PRIMARY KEY,
      day TEXT NOT NULL,
      hour TEXT NOT NULL,
      title TEXT NOT NULL,
      level TEXT NOT NULL,
      teacher TEXT NOT NULL,
      row_span INTEGER NOT NULL DEFAULT 1,
      is_party INTEGER NOT NULL DEFAULT 0,
      time_range TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pricing_options (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      price_rub INTEGER NOT NULL,
      price_formatted TEXT NOT NULL,
      unit TEXT NOT NULL,
      highlight TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      is_highlighted INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS venues (
      id TEXT PRIMARY KEY,
      address TEXT NOT NULL,
      studio TEXT NOT NULL DEFAULT '',
      days TEXT NOT NULL,
      schedule_summary TEXT NOT NULL,
      map_url TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      scale TEXT NOT NULL,
      cadence TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      image TEXT NOT NULL,
      image_fit TEXT NOT NULL DEFAULT 'cover',
      image_position TEXT NOT NULL DEFAULT '',
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id TEXT PRIMARY KEY,
      src TEXT NOT NULL,
      alt TEXT NOT NULL,
      caption TEXT NOT NULL,
      caption_mode TEXT NOT NULL DEFAULT 'custom',
      kind TEXT NOT NULL,
      aspect TEXT NOT NULL DEFAULT 'wide',
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS media_metadata (
      url TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faq_items (
      id TEXT PRIMARY KEY,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      is_visible INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS social_links (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_label TEXT NOT NULL,
      url TEXT NOT NULL,
      show_in_header INTEGER NOT NULL DEFAULT 0,
      is_primary INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('owner', 'admin')),
      password_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL DEFAULT '',
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_username TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      section TEXT NOT NULL,
      target_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      rollback_payload TEXT NOT NULL DEFAULT '',
      rolled_back_at TEXT,
      rolled_back_by TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC, id DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_username, id DESC);

    CREATE TABLE IF NOT EXISTS visit_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS visit_daily_stats (
      day TEXT PRIMARY KEY,
      views INTEGER NOT NULL DEFAULT 0,
      unique_visitors INTEGER NOT NULL DEFAULT 0,
      mobile_views INTEGER NOT NULL DEFAULT 0,
      desktop_views INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS visit_daily_visitors (
      day TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      PRIMARY KEY (day, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS visit_daily_referrers (
      day TEXT NOT NULL,
      source TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, source)
    );

    CREATE TABLE IF NOT EXISTS social_unique_clicks (
      social_id TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      social_name TEXT NOT NULL,
      placement TEXT NOT NULL,
      first_day TEXT NOT NULL,
      PRIMARY KEY (social_id, visitor_hash)
    );

    CREATE INDEX IF NOT EXISTS idx_social_unique_clicks_first_day
      ON social_unique_clicks (first_day);

    CREATE TABLE IF NOT EXISTS visit_daily_utm (
      day TEXT NOT NULL,
      utm_source TEXT NOT NULL,
      utm_medium TEXT NOT NULL,
      utm_campaign TEXT NOT NULL,
      views INTEGER NOT NULL DEFAULT 0,
      unique_visitors INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, utm_source, utm_medium, utm_campaign)
    );

    CREATE TABLE IF NOT EXISTS visit_daily_utm_visitors (
      day TEXT NOT NULL,
      utm_key TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      PRIMARY KEY (day, utm_key, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS engagement_daily_stats (
      day TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('section', 'action')),
      target TEXT NOT NULL,
      unique_visitors INTEGER NOT NULL DEFAULT 0,
      total_events INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (day, kind, target)
    );

    CREATE TABLE IF NOT EXISTS engagement_daily_visitors (
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      target TEXT NOT NULL,
      visitor_hash TEXT NOT NULL,
      PRIMARY KEY (day, kind, target, visitor_hash)
    );

    CREATE TABLE IF NOT EXISTS intake_applications (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contact TEXT NOT NULL,
      direction TEXT NOT NULL,
      partner_mode TEXT NOT NULL DEFAULT 'solo',
      comment TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'new',
      admin_note TEXT NOT NULL DEFAULT '',
      utm_source TEXT NOT NULL DEFAULT '',
      utm_medium TEXT NOT NULL DEFAULT '',
      utm_campaign TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_intake_applications_created_at
      ON intake_applications (created_at DESC);

    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  // Idempotent schema migrations for pre-existing local SQLite databases
  const ensureColumn = (table: string, column: string, definition: string): boolean => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (cols.some((c) => c.name === column)) return false;
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    return true;
  };

  ensureColumn('site_config', 'announcement_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('site_config', 'announcement_text', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('site_config', 'announcement_link_label', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('site_config', 'announcement_link_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('site_config', 'hidden_sections', "TEXT NOT NULL DEFAULT '[]'");
  const addedHeroImages = ensureColumn(
    'site_config',
    'hero_images',
    "TEXT NOT NULL DEFAULT '[]'",
  );
  const addedSignupDescription = ensureColumn(
    'site_config',
    'signup_description',
    "TEXT NOT NULL DEFAULT ''",
  );
  ensureColumn('directions', 'is_visible', 'INTEGER NOT NULL DEFAULT 1');
  const addedVenueMapUrl = ensureColumn('venues', 'map_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('events', 'is_visible', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('gallery_items', 'caption_mode', "TEXT NOT NULL DEFAULT 'custom'");
  ensureColumn('faq_items', 'is_visible', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('audit_logs', 'rollback_payload', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('audit_logs', 'rolled_back_at', 'TEXT');
  ensureColumn('audit_logs', 'rolled_back_by', 'TEXT');
  ensureColumn('intake_applications', 'utm_source', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('intake_applications', 'utm_medium', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('intake_applications', 'utm_campaign', "TEXT NOT NULL DEFAULT ''");

  if (addedHeroImages) {
    const existingCfg = db
      .prepare(`SELECT hero_image FROM site_config WHERE id = 'main'`)
      .get() as { hero_image?: string } | undefined;
    if (existingCfg) {
      const merged = normalizeHeroImages(
        [existingCfg.hero_image ?? DEFAULT_SITE_CONFIG.heroImage, ...(DEFAULT_SITE_CONFIG.heroImages ?? [])],
        existingCfg.hero_image ?? DEFAULT_SITE_CONFIG.heroImage,
      );
      db.prepare(`UPDATE site_config SET hero_images = ? WHERE id = 'main'`).run(
        JSON.stringify(merged),
      );
    }
  }

  if (addedSignupDescription) {
    db.prepare(
      `UPDATE site_config SET signup_description = ? WHERE id = 'main' AND signup_description = ''`,
    ).run(DEFAULT_SITE_CONFIG.signupDescription);
  }

  if (addedVenueMapUrl) {
    const existingVenues = db
      .prepare(`SELECT id, address FROM venues WHERE map_url = ''`)
      .all() as Array<{ id: string; address: string }>;
    const updateMapStmt = db.prepare(`UPDATE venues SET map_url = ? WHERE id = ?`);
    for (const venue of existingVenues) {
      updateMapStmt.run(buildDefaultVenueMapUrl(venue.address), venue.id);
    }
  }

  // Upgrade legacy default JPG logo to the new vector SVG logo (preserves any custom uploaded logo)
  db.prepare(
    `UPDATE site_config SET logo = ? WHERE id = 'main' AND logo = '/assets/aistudio/logo_69f5e109.jpg'`,
  ).run(DEFAULT_SITE_CONFIG.logo);

  const nowIso = () => new Date().toISOString();

  const upsertSiteConfigStmt = db.prepare(`
    INSERT INTO site_config (
      id, name, short_name, city, hero_eyebrow, hero_description, hero_image, hero_images,
      entry_phrase, partner_phrase, intake_description,
      schedule_eyebrow, schedule_description, pricing_description, venues_description,
      events_description, gallery_description, faq_description, signup_description,
      footer_description, footer_social_prompt, vk_url, telegram_url, logo,
      announcement_enabled, announcement_text, announcement_link_label, announcement_link_url,
      hidden_sections, updated_at
    ) VALUES (
      'main', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      short_name = excluded.short_name,
      city = excluded.city,
      hero_eyebrow = excluded.hero_eyebrow,
      hero_description = excluded.hero_description,
      hero_image = excluded.hero_image,
      hero_images = excluded.hero_images,
      entry_phrase = excluded.entry_phrase,
      partner_phrase = excluded.partner_phrase,
      intake_description = excluded.intake_description,
      schedule_eyebrow = excluded.schedule_eyebrow,
      schedule_description = excluded.schedule_description,
      pricing_description = excluded.pricing_description,
      venues_description = excluded.venues_description,
      events_description = excluded.events_description,
      gallery_description = excluded.gallery_description,
      faq_description = excluded.faq_description,
      signup_description = excluded.signup_description,
      footer_description = excluded.footer_description,
      footer_social_prompt = excluded.footer_social_prompt,
      vk_url = excluded.vk_url,
      telegram_url = excluded.telegram_url,
      logo = excluded.logo,
      announcement_enabled = excluded.announcement_enabled,
      announcement_text = excluded.announcement_text,
      announcement_link_label = excluded.announcement_link_label,
      announcement_link_url = excluded.announcement_link_url,
      hidden_sections = excluded.hidden_sections,
      updated_at = excluded.updated_at
  `);

  const upsertDirectionStmt = db.prepare(`
    INSERT INTO directions (
      id, name, start_date, description, teacher_name, teacher_role,
      teacher_bio, teacher_photo, teacher_photo_position, is_visible, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      start_date = excluded.start_date,
      description = excluded.description,
      teacher_name = excluded.teacher_name,
      teacher_role = excluded.teacher_role,
      teacher_bio = excluded.teacher_bio,
      teacher_photo = excluded.teacher_photo,
      teacher_photo_position = excluded.teacher_photo_position,
      is_visible = excluded.is_visible,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const upsertScheduleStmt = db.prepare(`
    INSERT INTO schedule_slots (
      id, day, hour, title, level, teacher, row_span, is_party, time_range, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      day = excluded.day,
      hour = excluded.hour,
      title = excluded.title,
      level = excluded.level,
      teacher = excluded.teacher,
      row_span = excluded.row_span,
      is_party = excluded.is_party,
      time_range = excluded.time_range,
      updated_at = excluded.updated_at
  `);

  const upsertPricingStmt = db.prepare(`
    INSERT INTO pricing_options (
      id, title, price_rub, price_formatted, unit, highlight, description,
      is_highlighted, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      price_rub = excluded.price_rub,
      price_formatted = excluded.price_formatted,
      unit = excluded.unit,
      highlight = excluded.highlight,
      description = excluded.description,
      is_highlighted = excluded.is_highlighted,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const upsertVenueStmt = db.prepare(`
    INSERT INTO venues (
      id, address, studio, days, schedule_summary, map_url, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      address = excluded.address,
      studio = excluded.studio,
      days = excluded.days,
      schedule_summary = excluded.schedule_summary,
      map_url = excluded.map_url,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const upsertEventStmt = db.prepare(`
    INSERT INTO events (
      id, scale, cadence, title, description, image, image_fit, image_position,
      is_visible, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      scale = excluded.scale,
      cadence = excluded.cadence,
      title = excluded.title,
      description = excluded.description,
      image = excluded.image,
      image_fit = excluded.image_fit,
      image_position = excluded.image_position,
      is_visible = excluded.is_visible,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const upsertGalleryStmt = db.prepare(`
    INSERT INTO gallery_items (
      id, src, alt, caption, caption_mode, kind, aspect, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      src = excluded.src,
      alt = excluded.alt,
      caption = excluded.caption,
      caption_mode = excluded.caption_mode,
      kind = excluded.kind,
      aspect = excluded.aspect,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const selectMediaLabelsStmt = db.prepare(`SELECT url, label FROM media_metadata`);
  const upsertMediaLabelStmt = db.prepare(`
    INSERT INTO media_metadata (url, label, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(url) DO UPDATE SET
      label = excluded.label,
      updated_at = excluded.updated_at
  `);
  const deleteMediaLabelStmt = db.prepare(`DELETE FROM media_metadata WHERE url = ?`);

  const upsertFaqStmt = db.prepare(`
    INSERT INTO faq_items (
      id, question, answer, is_visible, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      question = excluded.question,
      answer = excluded.answer,
      is_visible = excluded.is_visible,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const upsertSocialLinkStmt = db.prepare(`
    INSERT INTO social_links (
      id, name, short_label, url, show_in_header, is_primary, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      short_label = excluded.short_label,
      url = excluded.url,
      show_in_header = excluded.show_in_header,
      is_primary = excluded.is_primary,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  const reorderStmts: Record<ReorderCollectionKey, Database.Statement> = {
    directions: db.prepare(`UPDATE directions SET sort_order = ?, updated_at = ? WHERE id = ?`),
    pricing: db.prepare(`UPDATE pricing_options SET sort_order = ?, updated_at = ? WHERE id = ?`),
    venues: db.prepare(`UPDATE venues SET sort_order = ?, updated_at = ? WHERE id = ?`),
    events: db.prepare(`UPDATE events SET sort_order = ?, updated_at = ? WHERE id = ?`),
    gallery: db.prepare(`UPDATE gallery_items SET sort_order = ?, updated_at = ? WHERE id = ?`),
    faq: db.prepare(`UPDATE faq_items SET sort_order = ?, updated_at = ? WHERE id = ?`),
    'social-links': db.prepare(
      `UPDATE social_links SET sort_order = ?, updated_at = ? WHERE id = ?`,
    ),
  };

  // Pre-compiled hot-path read and write statements
  const selectSiteConfigStmt = db.prepare(`SELECT * FROM site_config WHERE id = 'main'`);
  const selectDirectionsStmt = db.prepare(`SELECT * FROM directions ORDER BY sort_order ASC, id ASC`);
  const selectScheduleStmt = db.prepare(`SELECT * FROM schedule_slots ORDER BY hour ASC, day ASC`);
  const selectPricingStmt = db.prepare(`SELECT * FROM pricing_options ORDER BY sort_order ASC, id ASC`);
  const selectVenuesStmt = db.prepare(`SELECT * FROM venues ORDER BY sort_order ASC, id ASC`);
  const selectEventsStmt = db.prepare(`SELECT * FROM events ORDER BY sort_order ASC, id ASC`);
  const selectGalleryStmt = db.prepare(`SELECT * FROM gallery_items ORDER BY sort_order ASC, id ASC`);
  const selectFaqStmt = db.prepare(`SELECT * FROM faq_items ORDER BY sort_order ASC, id ASC`);
  const selectSocialLinksStmt = db.prepare(`SELECT * FROM social_links ORDER BY sort_order ASC, id ASC`);

  const selectAdminByUsernameStmt = db.prepare(
    `SELECT * FROM admin_users WHERE username = ? COLLATE NOCASE`,
  );
  const selectAdminByIdStmt = db.prepare(`SELECT * FROM admin_users WHERE id = ?`);
  const insertAuditLogStmt = db.prepare(
    `INSERT INTO audit_logs (
      created_at, actor_id, actor_username, actor_role, action, section, target_id, summary, rollback_payload
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );

  const insertDailyVisitorStmt = db.prepare(
    `INSERT OR IGNORE INTO visit_daily_visitors (day, visitor_hash) VALUES (?, ?)`,
  );
  const upsertDailyStatsStmt = db.prepare(
    `INSERT INTO visit_daily_stats (day, views, unique_visitors, mobile_views, desktop_views)
     VALUES (?, 1, ?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET
       views = views + 1,
       unique_visitors = unique_visitors + excluded.unique_visitors,
       mobile_views = mobile_views + excluded.mobile_views,
       desktop_views = desktop_views + excluded.desktop_views`,
  );
  const countDayReferrersStmt = db.prepare(
    `SELECT COUNT(*) as cnt FROM visit_daily_referrers WHERE day = ?`,
  );
  const findDayReferrerStmt = db.prepare(
    `SELECT 1 FROM visit_daily_referrers WHERE day = ? AND source = ?`,
  );
  const upsertDayReferrerStmt = db.prepare(
    `INSERT INTO visit_daily_referrers (day, source, views)
     VALUES (?, ?, 1)
     ON CONFLICT(day, source) DO UPDATE SET views = views + 1`,
  );
  const selectSocialLinkByIdStmt = db.prepare(
    `SELECT id, name FROM social_links WHERE id = ?`,
  );
  const insertUniqueSocialClickStmt = db.prepare(
    `INSERT OR IGNORE INTO social_unique_clicks (
      social_id, visitor_hash, social_name, placement, first_day
    ) VALUES (?, ?, ?, ?, ?)`,
  );
  const countDayUtmStmt = db.prepare(
    `SELECT COUNT(*) as cnt FROM visit_daily_utm WHERE day = ?`,
  );
  const findDayUtmStmt = db.prepare(
    `SELECT 1 FROM visit_daily_utm WHERE day = ? AND utm_source = ? AND utm_medium = ? AND utm_campaign = ?`,
  );
  const insertDailyUtmVisitorStmt = db.prepare(
    `INSERT OR IGNORE INTO visit_daily_utm_visitors (day, utm_key, visitor_hash) VALUES (?, ?, ?)`,
  );
  const upsertDailyUtmStmt = db.prepare(
    `INSERT INTO visit_daily_utm (day, utm_source, utm_medium, utm_campaign, views, unique_visitors)
     VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT(day, utm_source, utm_medium, utm_campaign) DO UPDATE SET
       views = views + 1,
       unique_visitors = unique_visitors + excluded.unique_visitors`,
  );
  const insertDailyEngagementVisitorStmt = db.prepare(
    `INSERT OR IGNORE INTO engagement_daily_visitors (day, kind, target, visitor_hash)
     VALUES (?, ?, ?, ?)`,
  );
  const upsertDailyEngagementStmt = db.prepare(
    `INSERT INTO engagement_daily_stats (day, kind, target, unique_visitors, total_events)
     VALUES (?, ?, ?, ?, 1)
     ON CONFLICT(day, kind, target) DO UPDATE SET
       unique_visitors = unique_visitors + excluded.unique_visitors,
       total_events = total_events + 1`,
  );
  const pruneOldVisitorsStmt = db.prepare(
    `DELETE FROM visit_daily_visitors WHERE day < date(?, '-90 days')`,
  );
  const pruneOldUtmVisitorsStmt = db.prepare(
    `DELETE FROM visit_daily_utm_visitors WHERE day < date(?, '-90 days')`,
  );
  const pruneOldEngagementVisitorsStmt = db.prepare(
    `DELETE FROM engagement_daily_visitors WHERE day < date(?, '-90 days')`,
  );
  const permDayFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yekaterinburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  let lastPrunedVisitorDay = '';

  const saveSiteConfig = (config: SiteConfigData) => {
    const normalizedHeroImages = normalizeHeroImages(
      config.heroImages !== undefined ? config.heroImages : [config.heroImage],
      config.heroImage,
    );
    const primaryHeroImage = normalizedHeroImages[0] ?? config.heroImage;
    upsertSiteConfigStmt.run(
      config.name,
      config.shortName,
      config.city,
      config.heroEyebrow,
      config.heroDescription,
      primaryHeroImage,
      JSON.stringify(normalizedHeroImages),
      config.entryPhrase,
      config.partnerPhrase,
      config.intakeDescription,
      config.scheduleEyebrow,
      config.scheduleDescription,
      config.pricingDescription,
      config.venuesDescription,
      config.eventsDescription,
      config.galleryDescription,
      config.faqDescription,
      config.signupDescription ?? DEFAULT_SITE_CONFIG.signupDescription,
      config.footerDescription,
      config.footerSocialPrompt,
      config.vkUrl,
      config.telegramUrl,
      config.logo,
      config.announcementEnabled ? 1 : 0,
      config.announcementText ?? '',
      config.announcementLinkLabel ?? '',
      config.announcementLinkUrl ?? '',
      JSON.stringify(normalizeHiddenSections(config.hiddenSections)),
      nowIso(),
    );
  };

  const saveSiteConfigWithSocialSync = (config: SiteConfigData) => {
    saveSiteConfig(config);
    const ts = nowIso();
    db.prepare(`UPDATE social_links SET url = ?, updated_at = ? WHERE id = 'vk'`).run(
      config.vkUrl,
      ts,
    );
    db.prepare(`UPDATE social_links SET url = ?, updated_at = ? WHERE id = 'telegram'`).run(
      config.telegramUrl,
      ts,
    );
  };

  const upsertDirection = (item: DirectionRecord) => {
    upsertDirectionStmt.run(
      item.id,
      item.name,
      item.startDate,
      item.description,
      item.teacherName,
      item.teacherRole,
      item.teacherBio,
      item.teacherPhoto,
      item.teacherPhotoPosition,
      item.isVisible !== false ? 1 : 0,
      item.order,
      nowIso(),
    );
  };

  const upsertScheduleSlot = (item: ScheduleSlotRecord) => {
    upsertScheduleStmt.run(
      item.id,
      item.day,
      item.hour,
      item.title,
      item.level,
      item.teacher,
      item.rowSpan,
      item.isParty ? 1 : 0,
      item.timeRange,
      nowIso(),
    );
  };

  const upsertPricingOption = (item: PricingOptionRecord) => {
    upsertPricingStmt.run(
      item.id,
      item.title,
      item.priceRub,
      item.priceFormatted,
      item.unit,
      item.highlight,
      item.description,
      item.isHighlighted ? 1 : 0,
      item.order,
      nowIso(),
    );
  };

  const upsertVenue = (item: VenueRecord) => {
    upsertVenueStmt.run(
      item.id,
      item.address,
      item.studio,
      item.days,
      item.scheduleSummary,
      (item.mapUrl ?? '').trim(),
      item.order,
      nowIso(),
    );
  };

  const upsertClubEvent = (item: ClubEventRecord) => {
    upsertEventStmt.run(
      item.id,
      item.scale,
      item.cadence,
      item.title,
      item.description,
      item.image,
      item.imageFit,
      item.imagePosition,
      item.isVisible !== false ? 1 : 0,
      item.order,
      nowIso(),
    );
  };

  const upsertGalleryItem = (item: GalleryItemRecord) => {
    upsertGalleryStmt.run(
      item.id,
      item.src,
      item.alt,
      item.caption,
      item.captionMode === 'media' ? 'media' : 'custom',
      item.kind,
      item.aspect,
      item.order,
      nowIso(),
    );
  };

  const getMediaLabels = (): Record<string, string> => {
    const rows = selectMediaLabelsStmt.all() as Array<{ url: string; label: string }>;
    const map: Record<string, string> = {};
    for (const row of rows) {
      if (row.url && row.label) {
        map[String(row.url)] = String(row.label);
      }
    }
    return map;
  };

  const setMediaLabel = (url: string, label: string): void => {
    const cleanUrl = url.trim();
    const cleanLabel = label.trim();
    if (!cleanUrl) return;
    if (!cleanLabel) {
      deleteMediaLabelStmt.run(cleanUrl);
      return;
    }
    upsertMediaLabelStmt.run(cleanUrl, cleanLabel, nowIso());
  };

  const deleteMediaLabel = (url: string): void => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    deleteMediaLabelStmt.run(cleanUrl);
  };

  const upsertFaqItem = (item: FaqItemRecord) => {
    upsertFaqStmt.run(
      item.id,
      item.question,
      item.answer,
      item.isVisible !== false ? 1 : 0,
      item.order,
      nowIso(),
    );
  };

  const upsertSocialLink = (item: SocialLinkRecord) => {
    const ts = nowIso();
    upsertSocialLinkStmt.run(
      item.id,
      item.name,
      item.shortLabel,
      item.url,
      item.showInHeader ? 1 : 0,
      item.isPrimary ? 1 : 0,
      item.order,
      ts,
    );
    // Keep site_config vk_url / telegram_url synchronized when editing vk or telegram rows
    if (item.id === 'vk') {
      db.prepare(`UPDATE site_config SET vk_url = ?, updated_at = ? WHERE id = 'main'`).run(
        item.url,
        ts,
      );
    } else if (item.id === 'telegram') {
      db.prepare(`UPDATE site_config SET telegram_url = ?, updated_at = ? WHERE id = 'main'`).run(
        item.url,
        ts,
      );
    }
  };

  const reorderTx = db.transaction((collection: ReorderCollectionKey, orderedIds: string[]) => {
    const stmt = reorderStmts[collection];
    const ts = nowIso();
    orderedIds.forEach((id, index) => {
      stmt.run(index, ts, id);
    });
  });

  const applySnapshotTx = db.transaction((snapshot: SiteContentSnapshot) => {
    db.prepare('DELETE FROM directions').run();
    db.prepare('DELETE FROM schedule_slots').run();
    db.prepare('DELETE FROM pricing_options').run();
    db.prepare('DELETE FROM venues').run();
    db.prepare('DELETE FROM events').run();
    db.prepare('DELETE FROM gallery_items').run();
    db.prepare('DELETE FROM faq_items').run();
    db.prepare('DELETE FROM social_links').run();

    saveSiteConfig(snapshot.siteConfig);
    for (const d of snapshot.directions) upsertDirection(d);
    for (const s of snapshot.scheduleSlots) upsertScheduleSlot(s);
    for (const p of snapshot.pricingOptions) upsertPricingOption(p);
    for (const v of snapshot.venues) upsertVenue(v);
    for (const e of snapshot.events) upsertClubEvent(e);
    for (const g of snapshot.galleryItems) upsertGalleryItem(g);
    for (const f of snapshot.faqItems) upsertFaqItem(f);
    for (const sl of snapshot.socialLinks) upsertSocialLink(sl);
    if (snapshot.mediaLabels && typeof snapshot.mediaLabels === 'object') {
      db.prepare('DELETE FROM media_metadata').run();
      for (const [url, label] of Object.entries(snapshot.mediaLabels)) {
        if (typeof label === 'string' && label.trim()) {
          setMediaLabel(url, label);
        }
      }
    }
  });

  const seedDefaultsTx = () => {
    applySnapshotTx({
      siteConfig: DEFAULT_SITE_CONFIG,
      directions: DEFAULT_DIRECTIONS,
      scheduleSlots: DEFAULT_SCHEDULE_SLOTS,
      pricingOptions: DEFAULT_PRICING_OPTIONS,
      venues: DEFAULT_VENUES,
      events: DEFAULT_EVENTS,
      galleryItems: DEFAULT_GALLERY_ITEMS,
      faqItems: DEFAULT_FAQ_ITEMS,
      socialLinks: DEFAULT_SOCIAL_LINKS,
    });
  };

  // Auto-seed on initial empty database
  const SOCIALS_DATES_MIGRATION_ID = '2026-12-25-socials-and-start-dates';
  const existingConfig = db
    .prepare(`SELECT id, vk_url, telegram_url FROM site_config WHERE id = 'main'`)
    .get() as { id: string; vk_url?: string; telegram_url?: string } | undefined;
  if (!existingConfig) {
    seedDefaultsTx();
    db.prepare(`INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES (?, ?)`).run(
      SOCIALS_DATES_MIGRATION_ID,
      nowIso(),
    );
  } else {
    // Seamless upgrade for existing SQLite databases created before social_links existed
    const socialCount = (
      db.prepare(`SELECT COUNT(*) as cnt FROM social_links`).get() as { cnt: number }
    ).cnt;
    if (socialCount === 0) {
      for (const sl of DEFAULT_SOCIAL_LINKS) {
        const syncedUrl =
          sl.id === 'vk' && existingConfig.vk_url
            ? existingConfig.vk_url
            : sl.id === 'telegram' && existingConfig.telegram_url
              ? existingConfig.telegram_url
              : sl.url;
        upsertSocialLink({ ...sl, url: syncedUrl });
      }
    }

    // One-time data migration: update Telegram invite link, add Instagram, and set direction start dates
    const alreadyMigrated = db
      .prepare(`SELECT 1 FROM schema_migrations WHERE id = ?`)
      .get(SOCIALS_DATES_MIGRATION_ID);
    if (!alreadyMigrated) {
      const migrateSocialsAndDatesTx = db.transaction(() => {
        const ts = nowIso();
        // 1. Update Telegram link in site_config and social_links
        db.prepare(`UPDATE site_config SET telegram_url = ?, updated_at = ? WHERE id = 'main'`).run(
          DEFAULT_SITE_CONFIG.telegramUrl,
          ts,
        );
        db.prepare(`UPDATE social_links SET url = ?, updated_at = ? WHERE id = 'telegram'`).run(
          DEFAULT_SITE_CONFIG.telegramUrl,
          ts,
        );

        // 2. Add Instagram social link if not already present
        const existingInstagram = db
          .prepare(`SELECT id FROM social_links WHERE id = 'instagram' OR LOWER(url) LIKE '%instagram.%' LIMIT 1`)
          .get();
        const instagramDefault = DEFAULT_SOCIAL_LINKS.find((s) => s.id === 'instagram');
        if (!existingInstagram && instagramDefault) {
          const maxOrderRow = db
            .prepare(`SELECT COALESCE(MAX(sort_order), -1) as max_order FROM social_links`)
            .get() as { max_order: number };
          upsertSocialLink({
            ...instagramDefault,
            order: Number(maxOrderRow.max_order) + 1,
          });
        }

        // 3. Set Lindy Hop start date to "10 марта" and clear start dates for all other directions
        db.prepare(`UPDATE directions SET start_date = '', updated_at = ?`).run(ts);
        db.prepare(
          `UPDATE directions SET start_date = '10 марта', updated_at = ? WHERE id = 'lindy-hop' OR LOWER(name) LIKE '%линди%'`,
        ).run(ts);

        db.prepare(`INSERT OR IGNORE INTO schema_migrations (id, applied_at) VALUES (?, ?)`).run(
          SOCIALS_DATES_MIGRATION_ID,
          ts,
        );
      });
      migrateSocialsAndDatesTx();
    }
  }

  // Seamless migration from single-password admin_auth table to multi-user admin_users table
  const userCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM admin_users`).get() as { cnt: number }
  ).cnt;
  if (userCount === 0) {
    const legacy = db
      .prepare(`SELECT password_hash, updated_at FROM admin_auth WHERE id = 1`)
      .get() as { password_hash: string; updated_at: string } | undefined;
    if (legacy) {
      db.prepare(
        `INSERT OR IGNORE INTO admin_users (
          id, username, display_name, role, password_hash, token_version, created_at, created_by
        ) VALUES ('owner-legacy', 'owner', 'Владелец', 'owner', ?, 1, ?, 'migration')`,
      ).run(legacy.password_hash, legacy.updated_at || nowIso());
    }
  }

  const mapAdminUserRow = (row: Record<string, unknown>): AdminUserRecord => ({
    id: String(row.id),
    username: String(row.username),
    displayName: String(row.display_name ?? ''),
    role: row.role === 'owner' ? 'owner' : 'admin',
    passwordHash: String(row.password_hash),
    tokenVersion: Number(row.token_version ?? 1),
    createdAt: String(row.created_at),
    createdBy: String(row.created_by ?? ''),
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
  });

  const toPublicUser = (u: AdminUserRecord): PublicAdminUser => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    createdAt: u.createdAt,
    createdBy: u.createdBy,
    lastLoginAt: u.lastLoginAt,
  });

  const claimOwnerTx = db.transaction(
    (input: { id: string; username: string; displayName: string; passwordHash: string }) => {
      const ownerRow = db
        .prepare(`SELECT COUNT(*) as cnt FROM admin_users WHERE role = 'owner'`)
        .get() as { cnt: number };
      if (ownerRow.cnt > 0) return false;
      const result = db
        .prepare(
          `INSERT OR IGNORE INTO admin_users (
            id, username, display_name, role, password_hash, token_version, created_at, created_by, last_login_at
          ) VALUES (?, ?, ?, 'owner', ?, 1, ?, 'setup', ?)`,
        )
        .run(
          input.id,
          input.username,
          input.displayName,
          input.passwordHash,
          nowIso(),
          nowIso(),
        );
      return result.changes === 1;
    },
  );

  return {
    getFullContent(): SiteContentSnapshot {
      const cfgRow = selectSiteConfigStmt.get() as Record<string, string | number> | undefined;

      const siteConfig: SiteConfigData = cfgRow
        ? {
            name: String(cfgRow.name),
            shortName: String(cfgRow.short_name),
            city: String(cfgRow.city),
            heroEyebrow: String(cfgRow.hero_eyebrow),
            heroDescription: String(cfgRow.hero_description),
            heroImage: String(cfgRow.hero_image),
            heroImages: (() => {
              try {
                const parsed = JSON.parse(String(cfgRow.hero_images ?? '[]'));
                return normalizeHeroImages(parsed, String(cfgRow.hero_image));
              } catch {
                return normalizeHeroImages([], String(cfgRow.hero_image));
              }
            })(),
            entryPhrase: String(cfgRow.entry_phrase),
            partnerPhrase: String(cfgRow.partner_phrase),
            intakeDescription: String(cfgRow.intake_description),
            scheduleEyebrow: String(cfgRow.schedule_eyebrow),
            scheduleDescription: String(cfgRow.schedule_description),
            pricingDescription: String(cfgRow.pricing_description),
            venuesDescription: String(cfgRow.venues_description),
            eventsDescription: String(cfgRow.events_description),
            galleryDescription: String(cfgRow.gallery_description),
            faqDescription: String(cfgRow.faq_description),
            signupDescription:
              cfgRow.signup_description !== undefined
                ? String(cfgRow.signup_description)
                : DEFAULT_SITE_CONFIG.signupDescription,
            footerDescription: String(cfgRow.footer_description),
            footerSocialPrompt: String(cfgRow.footer_social_prompt),
            vkUrl: String(cfgRow.vk_url),
            telegramUrl: String(cfgRow.telegram_url),
            logo: String(cfgRow.logo),
            announcementEnabled: Boolean(cfgRow.announcement_enabled),
            announcementText: String(cfgRow.announcement_text ?? ''),
            announcementLinkLabel: String(cfgRow.announcement_link_label ?? ''),
            announcementLinkUrl: String(cfgRow.announcement_link_url ?? ''),
            hiddenSections: (() => {
              try {
                return normalizeHiddenSections(JSON.parse(String(cfgRow.hidden_sections ?? '[]')));
              } catch {
                return [];
              }
            })(),
          }
        : DEFAULT_SITE_CONFIG;

      const directions = (
        selectDirectionsStmt.all() as Record<string, string | number>[]
      ).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        startDate: String(r.start_date),
        description: String(r.description),
        teacherName: String(r.teacher_name),
        teacherRole: String(r.teacher_role),
        teacherBio: String(r.teacher_bio),
        teacherPhoto: String(r.teacher_photo),
        teacherPhotoPosition: String(r.teacher_photo_position),
        isVisible: r.is_visible === undefined ? true : Boolean(r.is_visible),
        order: Number(r.sort_order),
      }));

      const scheduleSlots = (
        selectScheduleStmt.all() as Record<string, string | number>[]
      ).map((r) => ({
        id: String(r.id),
        day: String(r.day) as DayKey,
        hour: String(r.hour) as ScheduleSlotRecord['hour'],
        title: String(r.title),
        level: String(r.level),
        teacher: String(r.teacher),
        rowSpan: Number(r.row_span),
        isParty: Boolean(r.is_party),
        timeRange: String(r.time_range),
      }));

      const pricingOptions = (
        selectPricingStmt.all() as Record<string, string | number>[]
      ).map((r) => ({
        id: String(r.id),
        title: String(r.title),
        priceRub: Number(r.price_rub),
        priceFormatted: String(r.price_formatted),
        unit: String(r.unit),
        highlight: String(r.highlight),
        description: String(r.description),
        isHighlighted: Boolean(r.is_highlighted),
        order: Number(r.sort_order),
      }));

      const venues = (selectVenuesStmt.all() as Record<string, string | number>[]).map((r) => ({
        id: String(r.id),
        address: String(r.address),
        studio: String(r.studio),
        days: String(r.days),
        scheduleSummary: String(r.schedule_summary),
        mapUrl: String(r.map_url ?? ''),
        order: Number(r.sort_order),
      }));

      const events = (selectEventsStmt.all() as Record<string, string | number>[]).map((r) => ({
        id: String(r.id),
        scale: String(r.scale) as ClubEventRecord['scale'],
        cadence: String(r.cadence),
        title: String(r.title),
        description: String(r.description),
        image: String(r.image),
        imageFit: String(r.image_fit) as ClubEventRecord['imageFit'],
        imagePosition: String(r.image_position),
        isVisible: r.is_visible === undefined ? true : Boolean(r.is_visible),
        order: Number(r.sort_order),
      }));

      const galleryItems = (
        selectGalleryStmt.all() as Record<string, string | number>[]
      ).map((r) => ({
        id: String(r.id),
        src: String(r.src),
        alt: String(r.alt),
        caption: String(r.caption),
        captionMode: (r.caption_mode === 'media' ? 'media' : 'custom') as GalleryItemRecord['captionMode'],
        kind: String(r.kind) as GalleryItemRecord['kind'],
        aspect: String(r.aspect) as GalleryItemRecord['aspect'],
        order: Number(r.sort_order),
      }));

      const faqItems = (selectFaqStmt.all() as Record<string, string | number>[]).map((r) => ({
        id: String(r.id),
        question: String(r.question),
        answer: String(r.answer),
        isVisible: r.is_visible === undefined ? true : Boolean(r.is_visible),
        order: Number(r.sort_order),
      }));

      const socialLinks = (
        selectSocialLinksStmt.all() as Record<string, string | number>[]
      ).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        shortLabel: String(r.short_label),
        url: String(r.url),
        showInHeader: Boolean(r.show_in_header),
        isPrimary: Boolean(r.is_primary),
        order: Number(r.sort_order),
      }));

      return {
        siteConfig,
        directions,
        scheduleSlots,
        pricingOptions,
        venues,
        events,
        galleryItems,
        faqItems,
        socialLinks,
        mediaLabels: getMediaLabels(),
      };
    },

    saveSiteConfig(config: SiteConfigData) {
      saveSiteConfigWithSocialSync(config);
    },
    upsertDirection,
    deleteDirection(id: string): boolean {
      return db.prepare(`DELETE FROM directions WHERE id = ?`).run(id).changes > 0;
    },
    upsertScheduleSlot,
    deleteScheduleSlot(id: string): boolean {
      return db.prepare(`DELETE FROM schedule_slots WHERE id = ?`).run(id).changes > 0;
    },
    upsertPricingOption,
    deletePricingOption(id: string): boolean {
      return db.prepare(`DELETE FROM pricing_options WHERE id = ?`).run(id).changes > 0;
    },
    upsertVenue,
    deleteVenue(id: string): boolean {
      return db.prepare(`DELETE FROM venues WHERE id = ?`).run(id).changes > 0;
    },
    upsertClubEvent,
    deleteClubEvent(id: string): boolean {
      return db.prepare(`DELETE FROM events WHERE id = ?`).run(id).changes > 0;
    },
    upsertGalleryItem,
    deleteGalleryItem(id: string): boolean {
      return db.prepare(`DELETE FROM gallery_items WHERE id = ?`).run(id).changes > 0;
    },
    upsertFaqItem,
    deleteFaqItem(id: string): boolean {
      return db.prepare(`DELETE FROM faq_items WHERE id = ?`).run(id).changes > 0;
    },
    upsertSocialLink,
    deleteSocialLink(id: string): boolean {
      return db.prepare(`DELETE FROM social_links WHERE id = ?`).run(id).changes > 0;
    },
    reorderCollection(collection: ReorderCollectionKey, orderedIds: string[]): void {
      reorderTx(collection, orderedIds);
    },
    getMediaLabels,
    setMediaLabel,
    deleteMediaLabel,
    restoreContentSnapshot(snapshot: SiteContentSnapshot): void {
      applySnapshotTx(snapshot);
    },
    resetToDefaults(): void {
      seedDefaultsTx();
    },

    hasOwnerUser(): boolean {
      const row = db
        .prepare(`SELECT COUNT(*) as cnt FROM admin_users WHERE role = 'owner'`)
        .get() as { cnt: number };
      return row.cnt > 0;
    },

    claimOwnerUser(input: {
      id: string;
      username: string;
      displayName: string;
      passwordHash: string;
    }): boolean {
      return claimOwnerTx(input);
    },

    getAdminUserByUsername(username: string): AdminUserRecord | null {
      const row = selectAdminByUsernameStmt.get(username) as Record<string, unknown> | undefined;
      return row ? mapAdminUserRow(row) : null;
    },

    getAdminUserById(id: string): AdminUserRecord | null {
      const row = selectAdminByIdStmt.get(id) as Record<string, unknown> | undefined;
      return row ? mapAdminUserRow(row) : null;
    },

    listAdminUsers(): PublicAdminUser[] {
      const rows = db
        .prepare(
          `SELECT * FROM admin_users ORDER BY CASE WHEN role = 'owner' THEN 0 ELSE 1 END, created_at ASC`,
        )
        .all() as Record<string, unknown>[];
      return rows.map((r) => toPublicUser(mapAdminUserRow(r)));
    },

    createAdminUser(input: {
      id: string;
      username: string;
      displayName: string;
      passwordHash: string;
      createdBy: string;
    }): PublicAdminUser | null {
      const ts = nowIso();
      const result = db
        .prepare(
          `INSERT OR IGNORE INTO admin_users (
            id, username, display_name, role, password_hash, token_version, created_at, created_by
          ) VALUES (?, ?, ?, 'admin', ?, 1, ?, ?)`,
        )
        .run(input.id, input.username, input.displayName, input.passwordHash, ts, input.createdBy);
      if (result.changes !== 1) return null;
      const created = db
        .prepare(`SELECT * FROM admin_users WHERE id = ?`)
        .get(input.id) as Record<string, unknown> | undefined;
      return created ? toPublicUser(mapAdminUserRow(created)) : null;
    },

    deleteAdminUser(id: string): { deleted: boolean; username?: string } {
      const existing = db
        .prepare(`SELECT id, username, role FROM admin_users WHERE id = ?`)
        .get(id) as { id: string; username: string; role: string } | undefined;
      if (!existing || existing.role === 'owner') {
        return { deleted: false };
      }
      const result = db
        .prepare(`DELETE FROM admin_users WHERE id = ? AND role = 'admin'`)
        .run(id);
      return { deleted: result.changes === 1, username: existing.username };
    },

    updateUserPassword(id: string, passwordHash: string): boolean {
      const result = db
        .prepare(
          `UPDATE admin_users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?`,
        )
        .run(passwordHash, id);
      return result.changes === 1;
    },

    touchUserLastLogin(id: string): void {
      db.prepare(`UPDATE admin_users SET last_login_at = ? WHERE id = ?`).run(nowIso(), id);
    },

    addAuditLog(entry: {
      actorId: string;
      actorUsername: string;
      actorRole: string;
      action: string;
      section: string;
      targetId?: string;
      summary: string;
      rollbackPayload?: AuditRollbackPayload;
    }): void {
      const serializedPayload = entry.rollbackPayload
        ? JSON.stringify(entry.rollbackPayload)
        : '';
      insertAuditLogStmt.run(
        nowIso(),
        entry.actorId,
        entry.actorUsername,
        entry.actorRole,
        entry.action,
        entry.section,
        entry.targetId ?? '',
        entry.summary,
        serializedPayload,
      );
    },

    listAuditLogs(options?: {
      limit?: number;
      actorUsername?: string;
      section?: string;
    }): AuditLogEntry[] {
      const limit = Math.min(Math.max(Number(options?.limit ?? 200), 1), 500);
      const actorUsername = options?.actorUsername?.trim();
      const section = options?.section?.trim();
      const conditions: string[] = [];
      const params: Array<string | number> = [];
      if (actorUsername) {
        conditions.push(`actor_username = ? COLLATE NOCASE`);
        params.push(actorUsername);
      }
      if (section) {
        conditions.push(`section = ?`);
        params.push(section);
      }
      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      params.push(limit);
      const rows = db
        .prepare(
          `SELECT id, created_at, actor_id, actor_username, actor_role, action, section, target_id, summary,
                  CASE WHEN length(rollback_payload) > 0 THEN 1 ELSE 0 END AS has_rollback,
                  rolled_back_at, rolled_back_by
           FROM audit_logs ${whereClause}
           ORDER BY id DESC LIMIT ?`,
        )
        .all(...params) as Record<string, unknown>[];

      return rows.map((r) => ({
        id: Number(r.id),
        createdAt: String(r.created_at),
        actorId: String(r.actor_id),
        actorUsername: String(r.actor_username),
        actorRole: String(r.actor_role),
        action: String(r.action),
        section: String(r.section),
        targetId: String(r.target_id ?? ''),
        summary: String(r.summary),
        canRollback: Boolean(r.has_rollback) && !r.rolled_back_at,
        rolledBackAt: r.rolled_back_at ? String(r.rolled_back_at) : null,
        rolledBackBy: r.rolled_back_by ? String(r.rolled_back_by) : null,
      }));
    },

    getAuditLogMeta(id: number): AuditLogMeta | null {
      const row = db
        .prepare(
          `SELECT id, actor_username, action, section, summary,
                  CASE WHEN length(rollback_payload) > 0 THEN 1 ELSE 0 END AS has_rollback,
                  rolled_back_at
           FROM audit_logs WHERE id = ?`,
        )
        .get(id) as Record<string, unknown> | undefined;
      if (!row) return null;
      return {
        id: Number(row.id),
        actorUsername: String(row.actor_username),
        action: String(row.action),
        section: String(row.section),
        summary: String(row.summary),
        canRollback: Boolean(row.has_rollback),
        rolledBackAt: row.rolled_back_at ? String(row.rolled_back_at) : null,
      };
    },

    rollbackAuditLog(
      id: number,
      actor: { id: string; username: string; role: string },
    ): AuditRollbackResult {
      const getCollectionIds = (
        snap: SiteContentSnapshot,
        collection: ReorderCollectionKey,
      ): string[] => {
        switch (collection) {
          case 'directions':
            return snap.directions.map((item) => item.id);
          case 'pricing':
            return snap.pricingOptions.map((item) => item.id);
          case 'venues':
            return snap.venues.map((item) => item.id);
          case 'events':
            return snap.events.map((item) => item.id);
          case 'gallery':
            return snap.galleryItems.map((item) => item.id);
          case 'faq':
            return snap.faqItems.map((item) => item.id);
          case 'social-links':
            return snap.socialLinks.map((item) => item.id);
        }
      };

      const runRollbackTx = db.transaction((): AuditRollbackResult => {
        const row = db
          .prepare(
            `SELECT id, section, target_id, summary, rollback_payload, rolled_back_at
             FROM audit_logs WHERE id = ?`,
          )
          .get(id) as
          | {
              id: number;
              section: string;
              target_id: string;
              summary: string;
              rollback_payload: string;
              rolled_back_at: string | null;
            }
          | undefined;

        if (!row) return { ok: false, code: 'not_found' };
        if (row.rolled_back_at) return { ok: false, code: 'already_rolled_back' };
        if (!row.rollback_payload) return { ok: false, code: 'not_rollbackable' };

        let payload: AuditRollbackPayload;
        try {
          payload = JSON.parse(row.rollback_payload) as AuditRollbackPayload;
        } catch {
          return { ok: false, code: 'not_rollbackable' };
        }
        if (!payload || typeof payload !== 'object' || !('kind' in payload)) {
          return { ok: false, code: 'not_rollbackable' };
        }

        const current = this.getFullContent();
        let reversePayload: AuditRollbackPayload;

        switch (payload.kind) {
          case 'site_config':
            reversePayload = { kind: 'site_config', before: current.siteConfig };
            saveSiteConfigWithSocialSync(payload.before);
            break;
          case 'direction':
            reversePayload = {
              kind: 'direction',
              id: payload.id,
              before: current.directions.find((d) => d.id === payload.id) ?? null,
            };
            if (payload.before) upsertDirection(payload.before);
            else db.prepare(`DELETE FROM directions WHERE id = ?`).run(payload.id);
            break;
          case 'schedule':
            reversePayload = {
              kind: 'schedule',
              id: payload.id,
              before: current.scheduleSlots.find((s) => s.id === payload.id) ?? null,
            };
            if (payload.before) upsertScheduleSlot(payload.before);
            else db.prepare(`DELETE FROM schedule_slots WHERE id = ?`).run(payload.id);
            break;
          case 'pricing':
            reversePayload = {
              kind: 'pricing',
              id: payload.id,
              before: current.pricingOptions.find((p) => p.id === payload.id) ?? null,
            };
            if (payload.before) upsertPricingOption(payload.before);
            else db.prepare(`DELETE FROM pricing_options WHERE id = ?`).run(payload.id);
            break;
          case 'venue':
            reversePayload = {
              kind: 'venue',
              id: payload.id,
              before: current.venues.find((v) => v.id === payload.id) ?? null,
            };
            if (payload.before) upsertVenue(payload.before);
            else db.prepare(`DELETE FROM venues WHERE id = ?`).run(payload.id);
            break;
          case 'event':
            reversePayload = {
              kind: 'event',
              id: payload.id,
              before: current.events.find((e) => e.id === payload.id) ?? null,
            };
            if (payload.before) upsertClubEvent(payload.before);
            else db.prepare(`DELETE FROM events WHERE id = ?`).run(payload.id);
            break;
          case 'gallery':
            reversePayload = {
              kind: 'gallery',
              id: payload.id,
              before: current.galleryItems.find((g) => g.id === payload.id) ?? null,
            };
            if (payload.before) upsertGalleryItem(payload.before);
            else db.prepare(`DELETE FROM gallery_items WHERE id = ?`).run(payload.id);
            break;
          case 'faq':
            reversePayload = {
              kind: 'faq',
              id: payload.id,
              before: current.faqItems.find((f) => f.id === payload.id) ?? null,
            };
            if (payload.before) upsertFaqItem(payload.before);
            else db.prepare(`DELETE FROM faq_items WHERE id = ?`).run(payload.id);
            break;
          case 'social_link':
            reversePayload = {
              kind: 'social_link',
              id: payload.id,
              before: current.socialLinks.find((sl) => sl.id === payload.id) ?? null,
            };
            if (payload.before) upsertSocialLink(payload.before);
            else db.prepare(`DELETE FROM social_links WHERE id = ?`).run(payload.id);
            break;
          case 'reorder':
            reversePayload = {
              kind: 'reorder',
              collection: payload.collection,
              beforeIds: getCollectionIds(current, payload.collection),
            };
            reorderTx(payload.collection, payload.beforeIds);
            break;
          case 'snapshot':
            reversePayload = { kind: 'snapshot', before: current };
            applySnapshotTx(payload.before);
            break;
          default:
            return { ok: false, code: 'not_rollbackable' };
        }

        const ts = nowIso();
        db.prepare(`UPDATE audit_logs SET rolled_back_at = ?, rolled_back_by = ? WHERE id = ?`).run(
          ts,
          actor.username,
          id,
        );

        const rollbackSummary = `Откат записи #${id}: ${row.summary}`.slice(0, 400);
        db.prepare(
          `INSERT INTO audit_logs (
            created_at, actor_id, actor_username, actor_role, action, section, target_id, summary, rollback_payload
          ) VALUES (?, ?, ?, ?, 'audit.rollback', ?, ?, ?, ?)`,
        ).run(
          ts,
          actor.id,
          actor.username,
          actor.role,
          row.section,
          row.target_id,
          rollbackSummary,
          JSON.stringify(reversePayload),
        );

        return { ok: true };
      });

      return runRollbackTx();
    },

    getSocialLinkById(id: string): { id: string; name: string } | null {
      const row = selectSocialLinkByIdStmt.get(id) as { id: string; name: string } | undefined;
      if (!row) return null;
      return { id: String(row.id), name: String(row.name) };
    },

    getAnalyticsSalt(): string {
      const existing = db
        .prepare(`SELECT value FROM visit_meta WHERE key = 'visitor_salt'`)
        .get() as { value: string } | undefined;
      if (existing?.value) return existing.value;
      const fresh = crypto.randomBytes(32).toString('hex');
      db.prepare(`INSERT OR IGNORE INTO visit_meta (key, value) VALUES ('visitor_salt', ?)`).run(
        fresh,
      );
      const saved = db
        .prepare(`SELECT value FROM visit_meta WHERE key = 'visitor_salt'`)
        .get() as { value: string } | undefined;
      return saved?.value ?? fresh;
    },

    recordPageVisit(input: {
      day: string;
      visitorHash: string;
      isMobile: boolean;
      source: string;
      utmSource?: string;
      utmMedium?: string;
      utmCampaign?: string;
    }): void {
      const recordTx = db.transaction(() => {
        const visitorInsert = insertDailyVisitorStmt.run(input.day, input.visitorHash);
        const isNewUnique = visitorInsert.changes === 1 ? 1 : 0;
        const mobileDelta = input.isMobile ? 1 : 0;
        const desktopDelta = input.isMobile ? 0 : 1;

        upsertDailyStatsStmt.run(input.day, isNewUnique, mobileDelta, desktopDelta);

        const sourceCountRow = countDayReferrersStmt.get(input.day) as { cnt: number };
        const existingSource = findDayReferrerStmt.get(input.day, input.source);
        const normalizedSource =
          existingSource || sourceCountRow.cnt < 50 ? input.source : 'Другие источники';

        upsertDayReferrerStmt.run(input.day, normalizedSource);

        const utmSource = (input.utmSource ?? '').trim();
        const utmMedium = (input.utmMedium ?? '').trim();
        const utmCampaign = (input.utmCampaign ?? '').trim();
        if (utmSource || utmCampaign) {
          const utmCountRow = countDayUtmStmt.get(input.day) as { cnt: number };
          const existingUtm = findDayUtmStmt.get(input.day, utmSource, utmMedium, utmCampaign);
          if (existingUtm || utmCountRow.cnt < 50) {
            const utmKey = `${utmSource}|${utmMedium}|${utmCampaign}`;
            const utmVis = insertDailyUtmVisitorStmt.run(input.day, utmKey, input.visitorHash);
            const isNewUtmUnique = utmVis.changes === 1 ? 1 : 0;
            upsertDailyUtmStmt.run(
              input.day,
              utmSource,
              utmMedium,
              utmCampaign,
              isNewUtmUnique,
            );
          }
        }

        // Prune expired daily visitor hashes at most once per calendar day
        if (lastPrunedVisitorDay !== input.day) {
          pruneOldVisitorsStmt.run(input.day);
          pruneOldUtmVisitorsStmt.run(input.day);
          pruneOldEngagementVisitorsStmt.run(input.day);
          lastPrunedVisitorDay = input.day;
        }
      });
      recordTx();
    },

    recordSocialClick(input: {
      day: string;
      socialId: string;
      socialName: string;
      placement: SocialClickPlacement;
      visitorHash: string;
    }): void {
      insertUniqueSocialClickStmt.run(
        input.socialId,
        input.visitorHash,
        input.socialName,
        input.placement,
        input.day,
      );
    },

    recordEngagement(input: {
      day: string;
      kind: EngagementKind;
      target: string;
      visitorHash: string;
    }): void {
      const recordTx = db.transaction(() => {
        const vis = insertDailyEngagementVisitorStmt.run(
          input.day,
          input.kind,
          input.target,
          input.visitorHash,
        );
        const isNew = vis.changes === 1 ? 1 : 0;
        upsertDailyEngagementStmt.run(input.day, input.kind, input.target, isNew);
      });
      recordTx();
    },

    getAnalyticsSummary(period: AnalyticsPeriod = 30, todayDay?: string): AnalyticsSummary {
      const isAllTime = period === 'all';
      const today =
        todayDay && /^\d{4}-\d{2}-\d{2}$/.test(todayDay)
          ? todayDay
          : permDayFormatter.format(new Date());

      const shiftDay = (baseDay: string, deltaDays: number): string => {
        const [y, m, d] = baseDay.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
        return dt.toISOString().slice(0, 10);
      };

      const parseDayMs = (dayStr: string): number => {
        const [y, m, d] = dayStr.split('-').map(Number);
        return Date.UTC(y, m - 1, d);
      };

      const toPermDay = (isoStr: string): string | null => {
        const dt = new Date(isoStr);
        if (Number.isNaN(dt.getTime())) return null;
        return permDayFormatter.format(dt);
      };

      const allRow = db
        .prepare(
          `SELECT COALESCE(SUM(views), 0) as views,
                  COALESCE(SUM(unique_visitors), 0) as uniq,
                  MIN(day) as first_day
           FROM visit_daily_stats`,
        )
        .get() as { views: number; uniq: number; first_day: string | null };

      const socialMetaRow = db
        .prepare(
          `SELECT COUNT(*) as total_clicks,
                  MIN(first_day) as first_day
           FROM social_unique_clicks`,
        )
        .get() as { total_clicks: number; first_day: string | null };

      const allAppRows = db
        .prepare(
          `SELECT created_at, direction, partner_mode, utm_source, utm_medium, utm_campaign
           FROM intake_applications`,
        )
        .all() as Array<{
        created_at: string;
        direction: string;
        partner_mode: string;
        utm_source: string;
        utm_medium: string;
        utm_campaign: string;
      }>;

      const parsedApps: Array<{
        day: string;
        direction: string;
        partnerMode: 'solo' | 'pair';
        utmSource: string;
        utmMedium: string;
        utmCampaign: string;
      }> = [];
      let earliestAppDay: string | null = null;
      for (const row of allAppRows) {
        const day = toPermDay(String(row.created_at ?? ''));
        if (!day) continue;
        if (!earliestAppDay || day < earliestAppDay) {
          earliestAppDay = day;
        }
        parsedApps.push({
          day,
          direction: String(row.direction ?? ''),
          partnerMode: row.partner_mode === 'pair' ? 'pair' : 'solo',
          utmSource: String(row.utm_source ?? '').trim(),
          utmMedium: String(row.utm_medium ?? '').trim(),
          utmCampaign: String(row.utm_campaign ?? '').trim(),
        });
      }

      const validFirstDays = [allRow.first_day, socialMetaRow.first_day, earliestAppDay].filter(
        (d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today,
      );
      const earliestDay =
        validFirstDays.length > 0 ? validFirstDays.sort()[0] : null;

      let clampedDays: number;
      if (isAllTime) {
        if (earliestDay) {
          const spanDays = Math.floor((parseDayMs(today) - parseDayMs(earliestDay)) / 86_400_000) + 1;
          clampedDays = Math.min(3650, Math.max(7, spanDays));
        } else {
          clampedDays = 30;
        }
      } else {
        clampedDays = Math.min(Math.max(Math.floor(period || 30), 7), 90);
      }

      const startWindow = shiftDay(today, -(clampedDays - 1));
      const start7 = shiftDay(today, -6);
      const start30 = shiftDay(today, -29);

      const windowRows = db
        .prepare(
          `SELECT day, views, unique_visitors, mobile_views, desktop_views
           FROM visit_daily_stats
           WHERE day >= ? AND day <= ?
           ORDER BY day ASC`,
        )
        .all(startWindow, today) as Array<{
        day: string;
        views: number;
        unique_visitors: number;
        mobile_views: number;
        desktop_views: number;
      }>;

      const socialDailyRows = db
        .prepare(
          `SELECT first_day as day, COUNT(*) as total_clicks
           FROM social_unique_clicks
           WHERE first_day >= ? AND first_day <= ?
           GROUP BY first_day`,
        )
        .all(startWindow, today) as Array<{ day: string; total_clicks: number }>;

      const socialByDay = new Map<string, number>();
      for (const row of socialDailyRows) {
        socialByDay.set(String(row.day), Number(row.total_clicks));
      }

      const appsByDay = new Map<string, number>();
      let appsToday = 0;
      let apps7 = 0;
      let apps30 = 0;
      let appsWindow = 0;
      let partnerSolo = 0;
      let partnerPair = 0;
      const directionCounts = new Map<string, number>();
      const utmAppCounts = new Map<string, { source: string; medium: string; campaign: string; count: number }>();

      for (const app of parsedApps) {
        if (app.day === today) appsToday += 1;
        if (app.day >= start7 && app.day <= today) apps7 += 1;
        if (app.day >= start30 && app.day <= today) apps30 += 1;
        if (app.day >= startWindow && app.day <= today) {
          appsWindow += 1;
          appsByDay.set(app.day, (appsByDay.get(app.day) ?? 0) + 1);
          if (app.partnerMode === 'pair') {
            partnerPair += 1;
          } else {
            partnerSolo += 1;
          }
          const dirParts = app.direction
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean);
          for (const dir of dirParts) {
            directionCounts.set(dir, (directionCounts.get(dir) ?? 0) + 1);
          }
          if (app.utmSource || app.utmCampaign) {
            const utmKey = `${app.utmSource}|${app.utmMedium}|${app.utmCampaign}`;
            const cur = utmAppCounts.get(utmKey);
            if (cur) {
              cur.count += 1;
            } else {
              utmAppCounts.set(utmKey, {
                source: app.utmSource,
                medium: app.utmMedium,
                campaign: app.utmCampaign,
                count: 1,
              });
            }
          }
        }
      }

      const byDay = new Map<string, AnalyticsDayPoint>();
      for (const row of windowRows) {
        byDay.set(row.day, {
          day: row.day,
          views: Number(row.views),
          uniqueVisitors: Number(row.unique_visitors),
          mobileViews: Number(row.mobile_views),
          desktopViews: Number(row.desktop_views),
          socialClicks: socialByDay.get(row.day) ?? 0,
          applications: appsByDay.get(row.day) ?? 0,
        });
      }

      const daily: AnalyticsDayPoint[] = [];
      let mobileViews = 0;
      let desktopViews = 0;
      let windowUniqueVisitors = 0;
      for (let i = clampedDays - 1; i >= 0; i -= 1) {
        const dayKey = shiftDay(today, -i);
        const point = byDay.get(dayKey) ?? {
          day: dayKey,
          views: 0,
          uniqueVisitors: 0,
          mobileViews: 0,
          desktopViews: 0,
          socialClicks: socialByDay.get(dayKey) ?? 0,
          applications: appsByDay.get(dayKey) ?? 0,
        };
        daily.push(point);
        mobileViews += point.mobileViews;
        desktopViews += point.desktopViews;
        windowUniqueVisitors += point.uniqueVisitors;
      }

      const sumRange = (fromDay: string): { views: number; uniqueVisitors: number } => {
        const row = db
          .prepare(
            `SELECT COALESCE(SUM(views), 0) as views, COALESCE(SUM(unique_visitors), 0) as uniq
             FROM visit_daily_stats
             WHERE day >= ? AND day <= ?`,
          )
          .get(fromDay, today) as { views: number; uniq: number };
        return { views: Number(row.views), uniqueVisitors: Number(row.uniq) };
      };

      const countSocialRange = (fromDay: string): number => {
        const row = db
          .prepare(
            `SELECT COUNT(*) as cnt
             FROM social_unique_clicks
             WHERE first_day >= ? AND first_day <= ?`,
          )
          .get(fromDay, today) as { cnt: number };
        return Number(row.cnt);
      };

      const todayStats = byDay.get(today)
        ? { views: byDay.get(today)!.views, uniqueVisitors: byDay.get(today)!.uniqueVisitors }
        : sumRange(today);

      const topSourcesRows = db
        .prepare(
          `SELECT source, SUM(views) as total_views
           FROM visit_daily_referrers
           WHERE day >= ? AND day <= ?
           GROUP BY source
           ORDER BY total_views DESC, source ASC
           LIMIT 10`,
        )
        .all(startWindow, today) as Array<{ source: string; total_views: number }>;

      const socialWindowRows = db
        .prepare(
          `SELECT suc.social_id,
                  COALESCE(sl.name, MAX(suc.social_name)) as resolved_name,
                  COUNT(*) as total_clicks,
                  SUM(CASE WHEN suc.placement = 'header' THEN 1 ELSE 0 END) as header_clicks,
                  SUM(CASE WHEN suc.placement = 'footer' THEN 1 ELSE 0 END) as footer_clicks,
                  SUM(CASE WHEN suc.placement NOT IN ('header', 'footer') THEN 1 ELSE 0 END) as other_clicks
           FROM social_unique_clicks suc
           LEFT JOIN social_links sl ON sl.id = suc.social_id
           WHERE suc.first_day >= ? AND suc.first_day <= ?
           GROUP BY suc.social_id`,
        )
        .all(startWindow, today) as Array<{
        social_id: string;
        resolved_name: string;
        total_clicks: number;
        header_clicks: number;
        footer_clicks: number;
        other_clicks: number;
      }>;

      const configuredSocials = selectSocialLinksStmt.all() as Array<{
        id: string;
        name: string;
        sort_order: number;
      }>;

      const socialItemMap = new Map<string, AnalyticsSocialClickItem>();
      for (const link of configuredSocials) {
        socialItemMap.set(String(link.id), {
          socialId: String(link.id),
          name: String(link.name),
          clicks: 0,
          headerClicks: 0,
          footerClicks: 0,
          otherClicks: 0,
        });
      }

      let socialWindowTotal = 0;
      let socialHeaderTotal = 0;
      let socialFooterTotal = 0;
      let socialOtherTotal = 0;

      for (const row of socialWindowRows) {
        const clicks = Number(row.total_clicks);
        const headerClicks = Number(row.header_clicks);
        const footerClicks = Number(row.footer_clicks);
        const otherClicks = Number(row.other_clicks);
        socialWindowTotal += clicks;
        socialHeaderTotal += headerClicks;
        socialFooterTotal += footerClicks;
        socialOtherTotal += otherClicks;

        socialItemMap.set(String(row.social_id), {
          socialId: String(row.social_id),
          name: String(row.resolved_name),
          clicks,
          headerClicks,
          footerClicks,
          otherClicks,
        });
      }

      const socialOrderIndex = new Map<string, number>(
        configuredSocials.map((s, idx) => [String(s.id), idx]),
      );
      const socialItems = Array.from(socialItemMap.values()).sort((a, b) => {
        if (b.clicks !== a.clicks) return b.clicks - a.clicks;
        const aOrder = socialOrderIndex.get(a.socialId) ?? 999;
        const bOrder = socialOrderIndex.get(b.socialId) ?? 999;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return a.name.localeCompare(b.name, 'ru');
      });

      // UTM campaigns aggregation (merged with attributed intake applications)
      const utmRows = db
        .prepare(
          `SELECT utm_source, utm_medium, utm_campaign,
                  SUM(views) as total_views,
                  SUM(unique_visitors) as total_uniq
           FROM visit_daily_utm
           WHERE day >= ? AND day <= ?
           GROUP BY utm_source, utm_medium, utm_campaign`,
        )
        .all(startWindow, today) as Array<{
        utm_source: string;
        utm_medium: string;
        utm_campaign: string;
        total_views: number;
        total_uniq: number;
      }>;

      const utmMap = new Map<string, AnalyticsUtmItem>();
      for (const row of utmRows) {
        const source = String(row.utm_source ?? '');
        const medium = String(row.utm_medium ?? '');
        const campaign = String(row.utm_campaign ?? '');
        const key = `${source}|${medium}|${campaign}`;
        const uniqueVisitors = Number(row.total_uniq);
        const views = Number(row.total_views);
        const appEntry = utmAppCounts.get(key);
        const applications = appEntry?.count ?? 0;
        const conversionRatePct =
          uniqueVisitors > 0
            ? Math.min(100, Math.round((applications / uniqueVisitors) * 1000) / 10)
            : 0;
        utmMap.set(key, {
          source,
          medium,
          campaign,
          views,
          uniqueVisitors,
          applications,
          conversionRatePct,
        });
      }
      for (const [key, appEntry] of utmAppCounts.entries()) {
        if (!utmMap.has(key)) {
          utmMap.set(key, {
            source: appEntry.source,
            medium: appEntry.medium,
            campaign: appEntry.campaign,
            views: 0,
            uniqueVisitors: 0,
            applications: appEntry.count,
            conversionRatePct: 0,
          });
        }
      }
      const utmCampaigns = Array.from(utmMap.values())
        .sort((a, b) => {
          if (b.uniqueVisitors !== a.uniqueVisitors) return b.uniqueVisitors - a.uniqueVisitors;
          if (b.applications !== a.applications) return b.applications - a.applications;
          return b.views - a.views;
        })
        .slice(0, 20);

      // Section scroll-depth & page action engagement
      const engagementRows = db
        .prepare(
          `SELECT kind, target,
                  SUM(unique_visitors) as total_uniq,
                  SUM(total_events) as total_events
           FROM engagement_daily_stats
           WHERE day >= ? AND day <= ?
           GROUP BY kind, target`,
        )
        .all(startWindow, today) as Array<{
        kind: string;
        target: string;
        total_uniq: number;
        total_events: number;
      }>;

      const engagementLookup = new Map<string, { uniqueVisitors: number; totalEvents: number }>();
      for (const row of engagementRows) {
        engagementLookup.set(`${row.kind}:${row.target}`, {
          uniqueVisitors: Number(row.total_uniq),
          totalEvents: Number(row.total_events),
        });
      }

      const buildEngagementList = (
        kind: EngagementKind,
        targets: readonly string[],
      ): AnalyticsEngagementItem[] =>
        targets.map((target) => {
          const hit = engagementLookup.get(`${kind}:${target}`);
          const uniqueVisitors = hit?.uniqueVisitors ?? 0;
          const totalEvents = hit?.totalEvents ?? 0;
          const reachPct =
            windowUniqueVisitors > 0
              ? Math.min(100, Math.round((uniqueVisitors / windowUniqueVisitors) * 100))
              : 0;
          return { target, uniqueVisitors, totalEvents, reachPct };
        });

      const byDirection = Array.from(directionCounts.entries())
        .map(([direction, count]) => ({ direction, count }))
        .sort((a, b) => b.count - a.count || a.direction.localeCompare(b.direction, 'ru'));

      const conversionRatePct =
        windowUniqueVisitors > 0
          ? Math.min(100, Math.round((appsWindow / windowUniqueVisitors) * 1000) / 10)
          : 0;
      const socialConversionRatePct =
        windowUniqueVisitors > 0
          ? Math.min(100, Math.round((socialWindowTotal / windowUniqueVisitors) * 1000) / 10)
          : 0;

      return {
        daysWindow: clampedDays,
        isAllTime,
        today: todayStats,
        last7Days: sumRange(start7),
        last30Days: sumRange(start30),
        allTime: {
          views: Number(allRow.views),
          uniqueVisitors: Number(allRow.uniq),
          firstDay: allRow.first_day ? String(allRow.first_day) : null,
        },
        devices: { mobileViews, desktopViews },
        daily,
        topSources: topSourcesRows.map((r) => ({
          source: String(r.source),
          views: Number(r.total_views),
        })),
        socialClicks: {
          today: socialByDay.get(today) ?? countSocialRange(today),
          last7Days: countSocialRange(start7),
          last30Days: countSocialRange(start30),
          windowTotal: socialWindowTotal,
          allTime: Number(socialMetaRow.total_clicks),
          firstDay: socialMetaRow.first_day ? String(socialMetaRow.first_day) : null,
          byPlacement: {
            header: socialHeaderTotal,
            footer: socialFooterTotal,
            other: socialOtherTotal,
          },
          items: socialItems,
        },
        applications: {
          today: appsToday,
          last7Days: apps7,
          last30Days: apps30,
          windowTotal: appsWindow,
          allTime: parsedApps.length,
          firstDay: earliestAppDay,
          windowUniqueVisitors,
          conversionRatePct,
          socialConversionRatePct,
          partnerSplit: {
            solo: partnerSolo,
            pair: partnerPair,
          },
          byDirection,
        },
        utmCampaigns,
        engagement: {
          sections: buildEngagementList('section', ENGAGEMENT_SECTION_TARGETS),
          actions: buildEngagementList('action', ENGAGEMENT_ACTION_TARGETS),
        },
      };
    },

    resetAnalytics(): void {
      const resetTx = db.transaction(() => {
        db.prepare(`DELETE FROM visit_daily_stats`).run();
        db.prepare(`DELETE FROM visit_daily_visitors`).run();
        db.prepare(`DELETE FROM visit_daily_referrers`).run();
        db.prepare(`DELETE FROM visit_daily_utm`).run();
        db.prepare(`DELETE FROM visit_daily_utm_visitors`).run();
        db.prepare(`DELETE FROM social_unique_clicks`).run();
        db.prepare(`DELETE FROM engagement_daily_stats`).run();
        db.prepare(`DELETE FROM engagement_daily_visitors`).run();
      });
      resetTx();
    },

    createIntakeApplication(input): IntakeApplicationRecord {
      const ts = nowIso();
      db.prepare(
        `INSERT INTO intake_applications (
          id, name, contact, direction, partner_mode, comment, status, admin_note,
          utm_source, utm_medium, utm_campaign, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'new', '', ?, ?, ?, ?, ?)`,
      ).run(
        input.id,
        input.name,
        input.contact,
        input.direction,
        input.partnerMode,
        input.comment,
        (input.utmSource ?? '').trim(),
        (input.utmMedium ?? '').trim(),
        (input.utmCampaign ?? '').trim(),
        ts,
        ts,
      );
      return {
        id: input.id,
        name: input.name,
        contact: input.contact,
        direction: input.direction,
        partnerMode: input.partnerMode,
        comment: input.comment,
        status: 'new',
        adminNote: '',
        createdAt: ts,
        updatedAt: ts,
      };
    },

    listIntakeApplications(status?: ApplicationStatus): IntakeApplicationRecord[] {
      const rows = (
        status
          ? db
              .prepare(
                `SELECT * FROM intake_applications WHERE status = ? ORDER BY created_at DESC LIMIT 500`,
              )
              .all(status)
          : db
              .prepare(`SELECT * FROM intake_applications ORDER BY created_at DESC LIMIT 500`)
              .all()
      ) as Array<Record<string, unknown>>;

      return rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        contact: String(r.contact),
        direction: String(r.direction),
        partnerMode: r.partner_mode === 'pair' ? 'pair' : 'solo',
        comment: String(r.comment ?? ''),
        status:
          r.status === 'contacted' || r.status === 'enrolled' || r.status === 'archived'
            ? r.status
            : 'new',
        adminNote: String(r.admin_note ?? ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      }));
    },

    getIntakeApplicationById(id: string): IntakeApplicationRecord | null {
      const r = db
        .prepare(`SELECT * FROM intake_applications WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!r) return null;
      return {
        id: String(r.id),
        name: String(r.name),
        contact: String(r.contact),
        direction: String(r.direction),
        partnerMode: r.partner_mode === 'pair' ? 'pair' : 'solo',
        comment: String(r.comment ?? ''),
        status:
          r.status === 'contacted' || r.status === 'enrolled' || r.status === 'archived'
            ? r.status
            : 'new',
        adminNote: String(r.admin_note ?? ''),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      };
    },

    updateIntakeApplication(
      id: string,
      patch: { status?: ApplicationStatus; adminNote?: string },
    ): IntakeApplicationRecord | null {
      const existing = db
        .prepare(`SELECT * FROM intake_applications WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      if (!existing) return null;
      const nextStatus = patch.status ?? String(existing.status);
      const nextNote = patch.adminNote !== undefined ? patch.adminNote : String(existing.admin_note ?? '');
      const ts = nowIso();
      db.prepare(
        `UPDATE intake_applications SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?`,
      ).run(nextStatus, nextNote, ts, id);
      return {
        id: String(existing.id),
        name: String(existing.name),
        contact: String(existing.contact),
        direction: String(existing.direction),
        partnerMode: existing.partner_mode === 'pair' ? 'pair' : 'solo',
        comment: String(existing.comment ?? ''),
        status:
          nextStatus === 'contacted' || nextStatus === 'enrolled' || nextStatus === 'archived'
            ? nextStatus
            : 'new',
        adminNote: nextNote,
        createdAt: String(existing.created_at),
        updatedAt: ts,
      };
    },

    deleteIntakeApplication(id: string): { deleted: boolean; name?: string } {
      const row = db
        .prepare(`SELECT name FROM intake_applications WHERE id = ?`)
        .get(id) as { name: string } | undefined;
      if (!row) return { deleted: false };
      const res = db.prepare(`DELETE FROM intake_applications WHERE id = ?`).run(id);
      return { deleted: res.changes > 0, name: row.name };
    },

    close(): void {
      db.close();
    },
  };
}
