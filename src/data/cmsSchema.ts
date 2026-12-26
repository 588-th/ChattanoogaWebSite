import {
  CLUB_EVENTS,
  CLUB_INFO,
  DIRECTIONS,
  FAQ_ITEMS,
  GALLERY_ITEMS,
  PRICING_OPTIONS,
  SCHEDULE_DAYS,
  SCHEDULE_GRID,
  SCHEDULE_HOURS,
  VENUES,
  type DayKey,
  type ScheduleDay,
  type ScheduleSlot,
} from './clubData.ts';

export type ValidHour = (typeof SCHEDULE_HOURS)[number]['hour'];

export type ReorderCollectionKey =
  | 'directions'
  | 'pricing'
  | 'venues'
  | 'events'
  | 'gallery'
  | 'faq'
  | 'social-links';

export type SiteSectionKey =
  | 'intake'
  | 'schedule'
  | 'venues'
  | 'events'
  | 'gallery'
  | 'faq'
  | 'signup';

export const SITE_SECTIONS: ReadonlyArray<{
  key: SiteSectionKey;
  label: string;
  description: string;
}> = [
  {
    key: 'intake',
    label: 'Танцы и набор',
    description: 'Направления Линди-хоп, Бальбоа, Шэг и преподаватели',
  },
  {
    key: 'schedule',
    label: 'Расписание',
    description: 'Недельная сетка встреч, занятий и вечеринок',
  },
  {
    key: 'venues',
    label: 'Залы в Перми',
    description: 'Адреса залов и ссылки на Яндекс Карты',
  },
  {
    key: 'events',
    label: 'Вечеринки и события',
    description: 'Клубные вечеринки, опен-эйры и фестивали',
  },
  {
    key: 'gallery',
    label: 'Галерея',
    description: 'Фотографии клуба и фирменные иллюстрации',
  },
  {
    key: 'faq',
    label: 'Вопросы новичков',
    description: 'Частые вопросы перед первым визитом',
  },
  {
    key: 'signup',
    label: 'Заявка на набор',
    description: 'Форма записи в ближайшие группы для новичков',
  },
];

export const VALID_SECTION_KEYS = new Set<SiteSectionKey>(SITE_SECTIONS.map((s) => s.key));

const VALID_DAYS = new Set<DayKey>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const VALID_HOURS = new Set<ValidHour>(SCHEDULE_HOURS.map((h) => h.hour));

export interface SiteConfigData {
  name: string;
  shortName: string;
  city: string;
  heroEyebrow: string;
  heroDescription: string;
  heroImage: string;
  heroImages?: string[];
  entryPhrase: string;
  partnerPhrase: string;
  intakeDescription: string;
  scheduleEyebrow: string;
  scheduleDescription: string;
  pricingDescription: string;
  venuesDescription: string;
  eventsDescription: string;
  galleryDescription: string;
  faqDescription: string;
  signupDescription: string;
  footerDescription: string;
  footerSocialPrompt: string;
  vkUrl: string;
  telegramUrl: string;
  logo: string;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLinkLabel: string;
  announcementLinkUrl: string;
  hiddenSections: SiteSectionKey[];
}

export type ApplicationPartnerMode = 'solo' | 'pair';
export type ApplicationStatus = 'new' | 'contacted' | 'enrolled' | 'archived';

export const VALID_APPLICATION_STATUSES = new Set<ApplicationStatus>([
  'new',
  'contacted',
  'enrolled',
  'archived',
]);

export interface IntakeApplicationRecord {
  id: string;
  name: string;
  contact: string;
  direction: string;
  partnerMode: ApplicationPartnerMode;
  comment: string;
  status: ApplicationStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface IntakeApplicationInput {
  name: string;
  contact: string;
  direction: string;
  partnerMode: ApplicationPartnerMode;
  comment: string;
}

export interface DirectionRecord {
  id: string;
  name: string;
  startDate: string;
  description: string;
  teacherName: string;
  teacherRole: string;
  teacherBio: string;
  teacherPhoto: string;
  teacherPhotoPosition: string;
  isVisible: boolean;
  order: number;
}

export interface ScheduleSlotRecord {
  id: string;
  day: DayKey;
  hour: ValidHour;
  title: string;
  level: string;
  teacher: string;
  rowSpan: number;
  isParty: boolean;
  timeRange: string;
}

export interface PricingOptionRecord {
  id: string;
  title: string;
  priceRub: number;
  priceFormatted: string;
  unit: string;
  highlight: string;
  description: string;
  isHighlighted: boolean;
  order: number;
}

export interface VenueRecord {
  id: string;
  address: string;
  studio: string;
  days: string;
  scheduleSummary: string;
  mapUrl: string;
  order: number;
}

export interface ClubEventRecord {
  id: string;
  scale: 'Регулярное событие' | 'Крупное событие';
  cadence: string;
  title: string;
  description: string;
  image: string;
  imageFit: 'cover' | 'contain';
  imagePosition: string;
  isVisible: boolean;
  order: number;
}

export type GalleryCaptionMode = 'media' | 'custom';

export interface GalleryItemRecord {
  id: string;
  src: string;
  alt: string;
  caption: string;
  captionMode?: GalleryCaptionMode;
  kind: 'Фотография клуба' | 'Фирменная иллюстрация';
  aspect: 'wide' | 'square';
  order: number;
}

export interface FaqItemRecord {
  id: string;
  question: string;
  answer: string;
  isVisible: boolean;
  order: number;
}

export interface SocialLinkRecord {
  id: string;
  name: string;
  shortLabel: string;
  url: string;
  showInHeader: boolean;
  isPrimary: boolean;
  order: number;
}

export interface SiteContentSnapshot {
  siteConfig: SiteConfigData;
  directions: DirectionRecord[];
  scheduleSlots: ScheduleSlotRecord[];
  pricingOptions: PricingOptionRecord[];
  venues: VenueRecord[];
  events: ClubEventRecord[];
  galleryItems: GalleryItemRecord[];
  faqItems: FaqItemRecord[];
  socialLinks: SocialLinkRecord[];
  mediaLabels?: Record<string, string>;
}

export const CLUB_MEDIA_PRESETS: ReadonlyArray<{ src: string; label: string }> = [
  { src: '/assets/aistudio/Photo3_a0d8df2f.jpg', label: 'Пара на вечеринке' },
  {
    src: '/assets/aistudio/DOHGkaFQ3n03pO5vzF0Wpqrhi8BafD0ZrkG5o05AIS0KlaAGNEGsVi182WzZzM9_IEIOOJoae4_4qs4_MZxoBKvUUZcsVw_d9726f9d.jpg',
    label: 'Свинг на вечеринке (портрет пары)',
  },
  {
    src: '/assets/aistudio/tB5rZKgkblWnyXbagyomuKtWe-NYtZIKYn0gbV_T3tpkjmhrZPDrrGBlwf-vI5mTSAd2URj9rPQxIVJ95yvWqosp_1b9c6a38.jpg',
    label: 'Поддержка под гирляндами',
  },
  { src: '/assets/aistudio/Photo2_23a8eca3.jpg', label: 'Танцпол клуба' },
  { src: '/assets/aistudio/Photo1_ee37466c.jpg', label: 'Общее фото клуба' },
  { src: '/assets/aistudio/Photo4_c00d8925.jpg', label: 'Занятие в зале' },
  { src: '/assets/aistudio/TeacherEvgeni_69b4224d.jpg', label: 'Евгений Кобзев' },
  { src: '/assets/aistudio/TeacherAnna_7e5c7aff.jpg', label: 'Анна Островская' },
  { src: '/assets/aistudio/TeacherPolina_dcd782a3.jpg', label: 'Полина Орестова' },
  { src: '/assets/aistudio/DesignArt1_26063b30.jpg', label: 'Арт 18 лет' },
  { src: '/assets/aistudio/DesignArt2_5f22f4e7.jpg', label: 'Арт Пермь' },
  { src: '/assets/aistudio/FrsignArt3_1164a260.jpg', label: 'Арт Фестиваль' },
  { src: '/assets/LogoWhite.svg', label: 'Логотип клуба (белый SVG)' },
  { src: '/assets/LogoBlack.svg', label: 'Логотип клуба (чёрный SVG)' },
  { src: '/assets/aistudio/logo_69f5e109.jpg', label: 'Логотип клуба (старый JPG)' },
];

const CLUB_MEDIA_PRESET_LABELS = new Map<string, string>(
  CLUB_MEDIA_PRESETS.map((preset) => [preset.src, preset.label]),
);

export function getDefaultMediaLabel(url: string): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';
  const presetLabel = CLUB_MEDIA_PRESET_LABELS.get(trimmed);
  if (presetLabel) return presetLabel;
  const cleanPath = trimmed.split('?')[0].split('#')[0];
  const lastSegment = cleanPath.slice(cleanPath.lastIndexOf('/') + 1);
  if (!lastSegment) return trimmed;
  return lastSegment.replace(/\.[a-z0-9]{2,5}$/i, '') || lastSegment;
}

export function resolveMediaLabel(url: string, mediaLabels?: Record<string, string>): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return '';
  const custom = mediaLabels?.[trimmed]?.trim();
  if (custom) return custom;
  return getDefaultMediaLabel(trimmed);
}

export function resolveGalleryCaption(
  item: Pick<GalleryItemRecord, 'src' | 'caption' | 'captionMode'>,
  mediaLabels?: Record<string, string>,
): string {
  if (item.captionMode === 'media') {
    return resolveMediaLabel(item.src, mediaLabels);
  }
  return (item.caption ?? '').trim();
}

export function buildDefaultVenueMapUrl(address: string, city = 'Пермь'): string {
  const query = `${city}, ${address.trim()}`.trim();
  return `https://yandex.ru/maps/?text=${encodeURIComponent(query)}`;
}

export function formatRubPrice(priceRub: number): string {
  const rounded = Math.max(0, Math.round(priceRub));
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} ₽`;
}

export function slotDocId(day: DayKey, hour: ValidHour): string {
  return `${day}-${hour.replace(':', '')}`;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'item';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${cleanPrefix}-${Date.now().toString(36)}-${rand}`;
}

export function isValidDocId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

export function isValidHttpsUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isValidAnnouncementLinkUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (trimmed.startsWith('#')) {
    return /^#[a-zA-Z0-9_-]{1,64}$/.test(trimmed);
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('..') && !/[\r\n\0]/.test(trimmed);
  }
  return isValidHttpsUrl(trimmed);
}

export function isValidMediaUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500 || /[\r\n\0\\]/.test(trimmed)) return false;
  if (trimmed.includes('..')) return false;
  if (trimmed.startsWith('/assets/')) {
    return /^\/assets\/[a-zA-Z0-9/_.-]+$/.test(trimmed);
  }
  if (trimmed.startsWith('/uploads/')) {
    return /^\/uploads\/[a-zA-Z0-9_.-]+$/.test(trimmed);
  }
  return isValidHttpsUrl(trimmed);
}

export function normalizeHeroImages(input: unknown, fallbackPrimary: string): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const add = (val: unknown) => {
    if (typeof val !== 'string') return;
    const trimmed = val.trim();
    if (!trimmed || seen.has(trimmed) || !isValidMediaUrl(trimmed)) return;
    if (result.length >= 10) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  if (Array.isArray(input)) {
    for (const item of input) {
      add(item);
    }
  }

  if (result.length === 0) {
    add(fallbackPrimary);
  }
  return result;
}

export function normalizeHiddenSections(input: unknown): SiteSectionKey[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<SiteSectionKey>();
  const result: SiteSectionKey[] = [];
  for (const raw of input) {
    if (typeof raw === 'string' && VALID_SECTION_KEYS.has(raw as SiteSectionKey)) {
      const key = raw as SiteSectionKey;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(key);
      }
    }
  }
  return result;
}

export function buildScheduleGrid(slots: ScheduleSlotRecord[]): {
  grid: Record<ValidHour, Partial<Record<DayKey, ScheduleSlot | 'spanned'>>>;
  days: ScheduleDay[];
} {
  const hourList = SCHEDULE_HOURS.map((h) => h.hour);
  const grid: Record<ValidHour, Partial<Record<DayKey, ScheduleSlot | 'spanned'>>> = {
    '18:00': {},
    '19:00': {},
    '20:00': {},
    '21:00': {},
    '22:00': {},
  };

  const daysWithClasses = new Set<DayKey>();

  for (const slot of slots) {
    if (!VALID_DAYS.has(slot.day) || !VALID_HOURS.has(slot.hour)) continue;
    const hourIdx = hourList.indexOf(slot.hour);
    if (hourIdx < 0) continue;
    const maxSpan = hourList.length - hourIdx;
    const span = Math.min(Math.max(1, Math.round(slot.rowSpan || 1)), maxSpan);

    grid[slot.hour][slot.day] = {
      title: slot.title,
      level: slot.level,
      teacher: slot.teacher || undefined,
      rowSpan: span > 1 ? span : undefined,
      isParty: slot.isParty || undefined,
      timeRange: slot.timeRange || undefined,
    };
    daysWithClasses.add(slot.day);

    for (let offset = 1; offset < span; offset += 1) {
      const spannedHour = hourList[hourIdx + offset];
      grid[spannedHour][slot.day] = 'spanned';
    }
  }

  const days: ScheduleDay[] = SCHEDULE_DAYS.map((d) => ({
    ...d,
    noClasses: !daysWithClasses.has(d.key),
  }));

  return { grid, days };
}

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  name: CLUB_INFO.name,
  shortName: CLUB_INFO.shortName,
  city: CLUB_INFO.city,
  heroEyebrow: 'Танцевальный клуб в Перми',
  heroDescription:
    'Клуб джазовых социальных танцев в Перми: собираемся танцевать под джаз, проводим уютные вечеринки и летние опен-эйры. Сюда приходят за музыкой, живым общением и удовольствием от танца.',
  heroImage: CLUB_INFO.heroImage,
  heroImages: [...CLUB_INFO.heroImages],
  entryPhrase: CLUB_INFO.entryPhrase,
  partnerPhrase: CLUB_INFO.partnerPhrase,
  intakeDescription:
    'Три свинговых направления с разным характером и темпом. В каждой группе начинаем с базового шага и взаимодействия в паре.',
  scheduleEyebrow: 'Еженедельное расписание',
  scheduleDescription: 'Встречаемся по вечерам в будни и по выходным.',
  pricingDescription: '',
  venuesDescription:
    'У клуба нет одного постоянного помещения — собираемся в трёх залах в центре Перми в зависимости от дня недели.',
  eventsDescription:
    'Танцы не ограничиваются залом: проводим регулярные вечеринки, летние опен-эйры на набережной и ежегодные фестивали.',
  galleryDescription: 'Фотографии с клубных вечеринок, опен-эйров и занятий.',
  faqDescription: 'Короткие ответы на частые вопросы перед тем, как прийти в клуб впервые.',
  signupDescription:
    'Оставьте контакты и выберите направление — мы напишем, когда стартует ближайшая группа, подскажем по расписанию и ответим на любые вопросы.',
  footerDescription:
    'Клуб джазовых социальных танцев в Перми. Линди-хоп, Бальбоа, Шэг и вечеринки.',
  footerSocialPrompt: 'Анонсы наборов, вечеринок и другое — в наших группах:',
  vkUrl: CLUB_INFO.vkUrl,
  telegramUrl: CLUB_INFO.telegramUrl,
  logo: CLUB_INFO.logo,
  announcementEnabled: false,
  announcementText: '',
  announcementLinkLabel: '',
  announcementLinkUrl: '',
  hiddenSections: [],
};

export const DEFAULT_DIRECTIONS: DirectionRecord[] = DIRECTIONS.map((dir, index) => ({
  id: dir.id,
  name: dir.name,
  startDate: dir.startDate,
  description: dir.description,
  teacherName: dir.teacher.name,
  teacherRole: dir.teacher.role,
  teacherBio: dir.teacher.bio,
  teacherPhoto: dir.teacher.photo,
  teacherPhotoPosition: dir.teacher.photoPosition,
  isVisible: true,
  order: index,
}));

export const DEFAULT_SCHEDULE_SLOTS: ScheduleSlotRecord[] = (() => {
  const result: ScheduleSlotRecord[] = [];
  for (const { hour } of SCHEDULE_HOURS) {
    const row = SCHEDULE_GRID[hour];
    for (const day of SCHEDULE_DAYS) {
      const cell = row[day.key];
      if (!cell || cell === 'spanned') continue;
      result.push({
        id: slotDocId(day.key, hour),
        day: day.key,
        hour,
        title: cell.title,
        level: cell.level,
        teacher: cell.teacher ?? '',
        rowSpan: cell.rowSpan ?? 1,
        isParty: Boolean(cell.isParty),
        timeRange: cell.timeRange ?? '',
      });
    }
  }
  return result;
})();

export const DEFAULT_PRICING_OPTIONS: PricingOptionRecord[] = PRICING_OPTIONS.map((p, index) => ({
  ...p,
  order: index,
}));

export const DEFAULT_VENUES: VenueRecord[] = VENUES.map((v, index) => ({
  id: v.id,
  address: v.address,
  studio: v.studio,
  days: v.days,
  scheduleSummary: v.scheduleSummary,
  mapUrl: buildDefaultVenueMapUrl(v.address),
  order: index,
}));

export const DEFAULT_EVENTS: ClubEventRecord[] = CLUB_EVENTS.map((ev, index) => ({
  id: ev.id,
  scale: ev.scale,
  cadence: ev.cadence,
  title: ev.title,
  description: ev.description,
  image: ev.image,
  imageFit: ev.imageFit,
  imagePosition: ev.imagePosition,
  isVisible: true,
  order: index,
}));

export const DEFAULT_GALLERY_ITEMS: GalleryItemRecord[] = GALLERY_ITEMS.map((g, index) => ({
  id: g.id,
  src: g.src,
  alt: g.alt,
  caption: g.caption,
  captionMode: 'custom',
  kind: g.kind,
  aspect: g.aspect,
  order: index,
}));

export const DEFAULT_FAQ_ITEMS: FaqItemRecord[] = FAQ_ITEMS.map((f, index) => ({
  id: f.id,
  question: f.question,
  answer: f.answer,
  isVisible: true,
  order: index,
}));

export const DEFAULT_SOCIAL_LINKS: SocialLinkRecord[] = [
  {
    id: 'vk',
    name: 'ВКонтакте',
    shortLabel: 'VK',
    url: CLUB_INFO.vkUrl,
    showInHeader: true,
    isPrimary: true,
    order: 0,
  },
  {
    id: 'telegram',
    name: 'Telegram',
    shortLabel: 'Telegram',
    url: CLUB_INFO.telegramUrl,
    showInHeader: true,
    isPrimary: false,
    order: 1,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    shortLabel: 'Instagram',
    url: CLUB_INFO.instagramUrl,
    showInHeader: true,
    isPrimary: false,
    order: 2,
  },
];

export const DEFAULT_SITE_CONTENT: SiteContentSnapshot = {
  siteConfig: DEFAULT_SITE_CONFIG,
  directions: DEFAULT_DIRECTIONS,
  scheduleSlots: DEFAULT_SCHEDULE_SLOTS,
  pricingOptions: DEFAULT_PRICING_OPTIONS,
  venues: DEFAULT_VENUES,
  events: DEFAULT_EVENTS,
  galleryItems: DEFAULT_GALLERY_ITEMS,
  faqItems: DEFAULT_FAQ_ITEMS,
  socialLinks: DEFAULT_SOCIAL_LINKS,
};

type ValidationResult = { ok: true } | { ok: false; error: string };

function isNonEmptyString(val: unknown, maxLen: number): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

function isStringWithin(val: unknown, maxLen: number): val is string {
  return typeof val === 'string' && val.length <= maxLen;
}

export function validateSiteConfig(config: unknown): ValidationResult {
  if (!config || typeof config !== 'object') {
    return { ok: false, error: 'Некорректные настройки сайта.' };
  }
  const c = config as Partial<SiteConfigData>;
  if (!isNonEmptyString(c.name, 120)) {
    return { ok: false, error: 'Укажите название клуба (до 120 символов).' };
  }
  if (!isNonEmptyString(c.shortName, 60)) {
    return { ok: false, error: 'Укажите короткое название клуба (до 60 символов).' };
  }
  if (!isNonEmptyString(c.city, 80)) {
    return { ok: false, error: 'Укажите город.' };
  }
  if (!isStringWithin(c.heroEyebrow, 160)) {
    return { ok: false, error: 'Слишком длинная подпись над заголовком.' };
  }
  if (!isNonEmptyString(c.heroDescription, 1000)) {
    return { ok: false, error: 'Укажите главное описание (до 1000 символов).' };
  }
  if (!isValidMediaUrl(c.heroImage ?? '')) {
    return { ok: false, error: 'Укажите корректный URL главного изображения.' };
  }
  if (c.heroImages !== undefined) {
    if (!Array.isArray(c.heroImages) || c.heroImages.length > 10) {
      return { ok: false, error: 'Список главных фото должен содержать до 10 изображений.' };
    }
    for (const imgUrl of c.heroImages) {
      if (!isValidMediaUrl(imgUrl ?? '')) {
        return { ok: false, error: 'Одно из главных изображений имеет некорректный URL.' };
      }
    }
  }
  if (!isValidMediaUrl(c.logo ?? '')) {
    return { ok: false, error: 'Укажите корректный URL логотипа.' };
  }
  if (!isNonEmptyString(c.entryPhrase, 160)) {
    return { ok: false, error: 'Укажите фразу о старте.' };
  }
  if (!isNonEmptyString(c.partnerPhrase, 240)) {
    return { ok: false, error: 'Укажите фразу об участии без пары.' };
  }
  const textFields: Array<keyof SiteConfigData> = [
    'intakeDescription',
    'scheduleEyebrow',
    'scheduleDescription',
    'pricingDescription',
    'venuesDescription',
    'eventsDescription',
    'galleryDescription',
    'faqDescription',
    'signupDescription',
    'footerDescription',
    'footerSocialPrompt',
  ];
  for (const field of textFields) {
    const val = c[field];
    if (val !== undefined && !isStringWithin(val, 1000)) {
      return { ok: false, error: `Поле ${field} слишком длинное.` };
    }
  }
  if (!isValidHttpsUrl(c.vkUrl ?? '')) {
    return { ok: false, error: 'Ссылка ВКонтакте должна начинаться с https://.' };
  }
  if (!isValidHttpsUrl(c.telegramUrl ?? '')) {
    return { ok: false, error: 'Ссылка Telegram должна начинаться с https://.' };
  }
  if (c.announcementText !== undefined && !isStringWithin(c.announcementText, 300)) {
    return { ok: false, error: 'Текст объявления не должен превышать 300 символов.' };
  }
  if (c.announcementLinkLabel !== undefined && !isStringWithin(c.announcementLinkLabel, 80)) {
    return { ok: false, error: 'Подпись ссылки объявления не должна превышать 80 символов.' };
  }
  if (
    c.announcementLinkUrl !== undefined &&
    !isValidAnnouncementLinkUrl(c.announcementLinkUrl)
  ) {
    return {
      ok: false,
      error: 'Ссылка в объявлении должна быть якорем (#section), относительным путём или https://.',
    };
  }
  if (c.hiddenSections !== undefined) {
    if (!Array.isArray(c.hiddenSections)) {
      return { ok: false, error: 'Список скрытых разделов должен быть массивом.' };
    }
    for (const key of c.hiddenSections) {
      if (typeof key !== 'string' || !VALID_SECTION_KEYS.has(key as SiteSectionKey)) {
        return { ok: false, error: `Неизвестный раздел сайта: ${String(key)}.` };
      }
    }
  }
  return { ok: true };
}

export function validateDirection(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные направления.' };
  }
  const d = item as Partial<DirectionRecord>;
  if (!isValidDocId(d.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор направления.' };
  }
  if (!isNonEmptyString(d.name, 100)) {
    return { ok: false, error: 'Укажите название направления.' };
  }
  if (!isStringWithin(d.startDate ?? '', 80)) {
    return { ok: false, error: 'Слишком длинная дата старта (до 80 символов).' };
  }
  if (!isNonEmptyString(d.description, 1500)) {
    return { ok: false, error: 'Укажите описание направления.' };
  }
  if (!isNonEmptyString(d.teacherName, 100)) {
    return { ok: false, error: 'Укажите имя преподавателя.' };
  }
  if (!isStringWithin(d.teacherRole ?? '', 120)) {
    return { ok: false, error: 'Слишком длинная роль преподавателя.' };
  }
  if (!isStringWithin(d.teacherBio ?? '', 1000)) {
    return { ok: false, error: 'Слишком длинное описание преподавателя.' };
  }
  if (!isValidMediaUrl(d.teacherPhoto ?? '')) {
    return { ok: false, error: 'Укажите корректный URL фото преподавателя.' };
  }
  if (!isStringWithin(d.teacherPhotoPosition ?? '', 40)) {
    return { ok: false, error: 'Некорректная позиция фото.' };
  }
  return { ok: true };
}

export function validateScheduleSlot(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные слота расписания.' };
  }
  const s = item as Partial<ScheduleSlotRecord>;
  if (!isValidDocId(s.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор слота.' };
  }
  if (!s.day || !VALID_DAYS.has(s.day)) {
    return { ok: false, error: 'Укажите корректный день недели.' };
  }
  if (!s.hour || !VALID_HOURS.has(s.hour)) {
    return { ok: false, error: 'Укажите корректный час начала.' };
  }
  if (!isNonEmptyString(s.title, 100)) {
    return { ok: false, error: 'Укажите название занятия или события.' };
  }
  if (!isStringWithin(s.level ?? '', 100)) {
    return { ok: false, error: 'Слишком длинное описание уровня.' };
  }
  if (!isStringWithin(s.teacher ?? '', 100)) {
    return { ok: false, error: 'Слишком длинное имя преподавателя.' };
  }
  const span = Number(s.rowSpan ?? 1);
  if (!Number.isInteger(span) || span < 1 || span > 5) {
    return { ok: false, error: 'Длительность слота должна быть от 1 до 5 часов.' };
  }
  if (!isStringWithin(s.timeRange ?? '', 40)) {
    return { ok: false, error: 'Слишком длинный диапазон времени.' };
  }
  return { ok: true };
}

export function validatePricingOption(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные тарифа.' };
  }
  const p = item as Partial<PricingOptionRecord>;
  if (!isValidDocId(p.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор тарифа.' };
  }
  if (!isNonEmptyString(p.title, 100)) {
    return { ok: false, error: 'Укажите название тарифа.' };
  }
  if (typeof p.priceRub !== 'number' || !Number.isFinite(p.priceRub) || p.priceRub < 0) {
    return { ok: false, error: 'Укажите корректную цену.' };
  }
  if (!isStringWithin(p.priceFormatted ?? '', 40)) {
    return { ok: false, error: 'Некорректный формат цены.' };
  }
  if (!isStringWithin(p.unit ?? '', 80)) {
    return { ok: false, error: 'Слишком длинная единица измерения.' };
  }
  if (!isStringWithin(p.highlight ?? '', 120)) {
    return { ok: false, error: 'Слишком длинный акцентный текст.' };
  }
  if (!isStringWithin(p.description ?? '', 600)) {
    return { ok: false, error: 'Слишком длинное описание.' };
  }
  return { ok: true };
}

export function validateVenue(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные зала.' };
  }
  const v = item as Partial<VenueRecord>;
  if (!isValidDocId(v.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор зала.' };
  }
  if (!isNonEmptyString(v.address, 160)) {
    return { ok: false, error: 'Укажите адрес зала.' };
  }
  if (!isStringWithin(v.studio ?? '', 120)) {
    return { ok: false, error: 'Слишком длинное название студии.' };
  }
  if (!isNonEmptyString(v.days, 120)) {
    return { ok: false, error: 'Укажите дни занятий в этом зале.' };
  }
  if (!isNonEmptyString(v.scheduleSummary, 300)) {
    return { ok: false, error: 'Укажите описание занятий в зале.' };
  }
  if (v.mapUrl && v.mapUrl.trim().length > 0 && !isValidHttpsUrl(v.mapUrl)) {
    return { ok: false, error: 'Ссылка на карту должна начинаться с https://.' };
  }
  return { ok: true };
}

export function validateClubEvent(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные события.' };
  }
  const e = item as Partial<ClubEventRecord>;
  if (!isValidDocId(e.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор события.' };
  }
  if (e.scale !== 'Регулярное событие' && e.scale !== 'Крупное событие') {
    return { ok: false, error: 'Укажите формат события.' };
  }
  if (!isNonEmptyString(e.cadence, 120)) {
    return { ok: false, error: 'Укажите периодичность события.' };
  }
  if (!isNonEmptyString(e.title, 140)) {
    return { ok: false, error: 'Укажите название события.' };
  }
  if (!isNonEmptyString(e.description, 1000)) {
    return { ok: false, error: 'Укажите описание события.' };
  }
  if (!isValidMediaUrl(e.image ?? '')) {
    return { ok: false, error: 'Укажите корректный URL изображения события.' };
  }
  if (e.imageFit !== 'cover' && e.imageFit !== 'contain') {
    return { ok: false, error: 'Некорректный режим отображения изображения.' };
  }
  if (!isStringWithin(e.imagePosition ?? '', 40)) {
    return { ok: false, error: 'Некорректное выравнивание изображения.' };
  }
  return { ok: true };
}

export function validateGalleryItem(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные элемента галереи.' };
  }
  const g = item as Partial<GalleryItemRecord>;
  if (!isValidDocId(g.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор изображения.' };
  }
  if (!isValidMediaUrl(g.src ?? '')) {
    return { ok: false, error: 'Укажите корректный URL изображения.' };
  }
  if (!isStringWithin(g.alt ?? '', 300)) {
    return { ok: false, error: 'Слишком длинное alt-описание.' };
  }
  if (!isStringWithin(g.caption ?? '', 300)) {
    return { ok: false, error: 'Слишком длинная подпись к фото.' };
  }
  if (g.captionMode !== undefined && g.captionMode !== 'media' && g.captionMode !== 'custom') {
    return { ok: false, error: 'Некорректный режим подписи изображения.' };
  }
  if (g.kind !== 'Фотография клуба' && g.kind !== 'Фирменная иллюстрация') {
    return { ok: false, error: 'Укажите категорию изображения.' };
  }
  if (g.aspect !== 'wide' && g.aspect !== 'square') {
    return { ok: false, error: 'Укажите формат изображения (wide или square).' };
  }
  return { ok: true };
}

export function validateFaqItem(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные вопроса.' };
  }
  const f = item as Partial<FaqItemRecord>;
  if (!isValidDocId(f.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор вопроса.' };
  }
  if (!isNonEmptyString(f.question, 300)) {
    return { ok: false, error: 'Укажите текст вопроса.' };
  }
  if (!isNonEmptyString(f.answer, 2000)) {
    return { ok: false, error: 'Укажите текст ответа.' };
  }
  return { ok: true };
}

export function validateSocialLink(item: unknown): ValidationResult {
  if (!item || typeof item !== 'object') {
    return { ok: false, error: 'Некорректные данные соцсети.' };
  }
  const s = item as Partial<SocialLinkRecord>;
  if (!isValidDocId(s.id ?? '')) {
    return { ok: false, error: 'Некорректный идентификатор соцсети.' };
  }
  if (!isNonEmptyString(s.name, 80)) {
    return { ok: false, error: 'Укажите название соцсети.' };
  }
  if (!isNonEmptyString(s.shortLabel, 40)) {
    return { ok: false, error: 'Укажите короткую подпись.' };
  }
  if (!isValidHttpsUrl(s.url ?? '')) {
    return { ok: false, error: 'Ссылка соцсети должна начинаться с https://.' };
  }
  return { ok: true };
}

function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

export function isValidApplicationStatus(val: unknown): val is ApplicationStatus {
  return typeof val === 'string' && VALID_APPLICATION_STATUSES.has(val as ApplicationStatus);
}

export function validateIntakeApplicationInput(
  raw: unknown,
): { ok: true; data: IntakeApplicationInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Передайте корректные данные заявки.' };
  }
  const body = raw as Record<string, unknown>;
  if (body.consentAccepted === false) {
    return {
      ok: false,
      error: 'Необходимо подтвердить согласие на обработку персональных данных.',
    };
  }
  const name = typeof body.name === 'string' ? stripControlChars(body.name) : '';
  const contact = typeof body.contact === 'string' ? stripControlChars(body.contact) : '';
  const direction = typeof body.direction === 'string' ? stripControlChars(body.direction) : '';
  const partnerMode: ApplicationPartnerMode = body.partnerMode === 'pair' ? 'pair' : 'solo';
  const comment = typeof body.comment === 'string' ? stripControlChars(body.comment) : '';

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: 'Укажите ваше имя (от 2 до 80 символов).' };
  }
  const contactMeaningful = contact.replace(/[\s()\-+.,]/g, '');
  if (contact.length < 3 || contact.length > 120 || contactMeaningful.length < 3) {
    return {
      ok: false,
      error: 'Укажите Telegram или ссылку на VK для связи (до 120 символов).',
    };
  }
  if (direction.length < 1 || direction.length > 300) {
    return { ok: false, error: 'Выберите интересующее направление.' };
  }
  if (comment.length > 600) {
    return { ok: false, error: 'Комментарий не должен превышать 600 символов.' };
  }
  return {
    ok: true,
    data: { name, contact, direction, partnerMode, comment },
  };
}

export function validateFullContentSnapshot(
  raw: unknown,
): { ok: true; snapshot: SiteContentSnapshot } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Некорректный формат резервной копии.' };
  }
  const payload =
    'content' in raw && raw.content && typeof (raw as { content: unknown }).content === 'object'
      ? ((raw as { content: unknown }).content as Partial<SiteContentSnapshot>)
      : (raw as Partial<SiteContentSnapshot>);

  const cfgCheck = validateSiteConfig(payload.siteConfig);
  if (!cfgCheck.ok) return cfgCheck;

  if (!Array.isArray(payload.directions)) {
    return { ok: false, error: 'В резервной копии отсутствует список направлений.' };
  }
  for (const item of payload.directions) {
    const check = validateDirection(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.scheduleSlots)) {
    return { ok: false, error: 'В резервной копии отсутствует расписание.' };
  }
  for (const item of payload.scheduleSlots) {
    const check = validateScheduleSlot(item);
    if (!check.ok) return check;
  }

  const pricingOptions = Array.isArray(payload.pricingOptions) ? payload.pricingOptions : [];
  for (const item of pricingOptions) {
    const check = validatePricingOption(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.venues)) {
    return { ok: false, error: 'В резервной копии отсутствует список залов.' };
  }
  for (const item of payload.venues) {
    const check = validateVenue(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.events)) {
    return { ok: false, error: 'В резервной копии отсутствует список событий.' };
  }
  for (const item of payload.events) {
    const check = validateClubEvent(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.galleryItems)) {
    return { ok: false, error: 'В резервной копии отсутствует галерея.' };
  }
  for (const item of payload.galleryItems) {
    const check = validateGalleryItem(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.faqItems)) {
    return { ok: false, error: 'В резервной копии отсутствует раздел вопросов.' };
  }
  for (const item of payload.faqItems) {
    const check = validateFaqItem(item);
    if (!check.ok) return check;
  }

  if (!Array.isArray(payload.socialLinks)) {
    return { ok: false, error: 'В резервной копии отсутствуют соцсети.' };
  }
  for (const item of payload.socialLinks) {
    const check = validateSocialLink(item);
    if (!check.ok) return check;
  }

  const cfg = payload.siteConfig as SiteConfigData;
  const normalizedHeroImages = normalizeHeroImages(
    cfg.heroImages !== undefined ? cfg.heroImages : [cfg.heroImage],
    cfg.heroImage,
  );
  const normalizedConfig: SiteConfigData = {
    ...DEFAULT_SITE_CONFIG,
    ...cfg,
    heroImage: normalizedHeroImages[0] ?? cfg.heroImage,
    heroImages: normalizedHeroImages,
    announcementEnabled: Boolean(cfg.announcementEnabled),
    announcementText: cfg.announcementText ?? '',
    announcementLinkLabel: cfg.announcementLinkLabel ?? '',
    announcementLinkUrl: cfg.announcementLinkUrl ?? '',
    hiddenSections: normalizeHiddenSections(cfg.hiddenSections),
  };

  return {
    ok: true,
    snapshot: {
      siteConfig: normalizedConfig,
      directions: payload.directions.map((d, i) => ({
        ...d,
        isVisible: d.isVisible !== false,
        order: typeof d.order === 'number' ? d.order : i,
      })),
      scheduleSlots: payload.scheduleSlots.map((s) => ({
        ...s,
        teacher: s.teacher ?? '',
        rowSpan: Number(s.rowSpan ?? 1),
        isParty: Boolean(s.isParty),
        timeRange: s.timeRange ?? '',
      })),
      pricingOptions: pricingOptions.map((p, i) => ({
        ...p,
        order: typeof p.order === 'number' ? p.order : i,
      })),
      venues: payload.venues.map((v, i) => ({
        ...v,
        studio: v.studio ?? '',
        mapUrl: (v.mapUrl ?? '').trim() || buildDefaultVenueMapUrl(v.address),
        order: typeof v.order === 'number' ? v.order : i,
      })),
      events: payload.events.map((e, i) => ({
        ...e,
        imagePosition: e.imagePosition ?? '',
        isVisible: e.isVisible !== false,
        order: typeof e.order === 'number' ? e.order : i,
      })),
      galleryItems: payload.galleryItems.map((g, i) => ({
        ...g,
        caption: g.caption ?? '',
        captionMode: g.captionMode === 'media' ? 'media' : 'custom',
        order: typeof g.order === 'number' ? g.order : i,
      })),
      faqItems: payload.faqItems.map((f, i) => ({
        ...f,
        isVisible: f.isVisible !== false,
        order: typeof f.order === 'number' ? f.order : i,
      })),
      socialLinks: payload.socialLinks.map((sl, i) => ({
        ...sl,
        showInHeader: Boolean(sl.showInHeader),
        isPrimary: Boolean(sl.isPrimary),
        order: typeof sl.order === 'number' ? sl.order : i,
      })),
    },
  };
}
