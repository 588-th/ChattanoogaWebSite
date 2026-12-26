import {
  normalizeHiddenSections,
  SITE_SECTIONS,
  type ClubEventRecord,
  type DirectionRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type PricingOptionRecord,
  type ReorderCollectionKey,
  type ScheduleSlotRecord,
  type SiteConfigData,
  type SiteContentSnapshot,
  type SiteSectionKey,
  type SocialLinkRecord,
  type VenueRecord,
} from '../src/data/cmsSchema.ts';
import type { DayKey } from '../src/data/clubData.ts';

const SECTION_LABEL_MAP = new Map<SiteSectionKey, string>(
  SITE_SECTIONS.map((s) => [s.key, s.label]),
);

const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Пн',
  tue: 'Вт',
  wed: 'Ср',
  thu: 'Чт',
  fri: 'Пт',
  sat: 'Сб',
  sun: 'Вс',
};

export function formatDayLabel(day: DayKey): string {
  return DAY_LABELS[day] ?? day;
}

export function getGalleryDisplayLabel(item: GalleryItemRecord): string {
  const caption = item.caption.trim();
  if (caption) return caption.slice(0, 60);
  const alt = item.alt.trim();
  if (alt) return alt.slice(0, 60);
  const filePart = item.src.split('/').pop();
  return filePart ? filePart.slice(0, 60) : item.id;
}

function truncateText(text: string, max = 60): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

const SITE_CONFIG_FIELD_LABELS: Array<{ key: keyof SiteConfigData; label: string }> = [
  { key: 'name', label: 'название клуба' },
  { key: 'shortName', label: 'короткое название' },
  { key: 'city', label: 'город' },
  { key: 'heroEyebrow', label: 'подпись над заголовком' },
  { key: 'heroDescription', label: 'главное описание' },
  { key: 'heroImage', label: 'главное фото' },
  { key: 'logo', label: 'логотип' },
  { key: 'entryPhrase', label: 'фраза о старте' },
  { key: 'partnerPhrase', label: 'фраза об участии без пары' },
  { key: 'intakeDescription', label: 'описание раздела танцев' },
  { key: 'scheduleEyebrow', label: 'подпись расписания' },
  { key: 'scheduleDescription', label: 'описание расписания' },
  { key: 'venuesDescription', label: 'описание залов' },
  { key: 'eventsDescription', label: 'описание вечеринок' },
  { key: 'galleryDescription', label: 'описание галереи' },
  { key: 'faqDescription', label: 'описание вопросов' },
  { key: 'signupDescription', label: 'описание формы записи' },
  { key: 'footerDescription', label: 'текст в подвале' },
  { key: 'footerSocialPrompt', label: 'подпись соцсетей в подвале' },
  { key: 'vkUrl', label: 'ссылка ВКонтакте' },
  { key: 'telegramUrl', label: 'ссылка Telegram' },
  { key: 'announcementEnabled', label: 'показ объявления в шапке' },
  { key: 'announcementText', label: 'текст объявления' },
  { key: 'announcementLinkLabel', label: 'текст ссылки объявления' },
  { key: 'announcementLinkUrl', label: 'адрес ссылки объявления' },
];

export function describeSiteConfigChanges(
  before: SiteConfigData,
  after: SiteConfigData,
): { action: string; summary: string } {
  const beforeHidden = new Set(normalizeHiddenSections(before.hiddenSections));
  const afterHidden = new Set(normalizeHiddenSections(after.hiddenSections));

  const newlyHidden: string[] = [];
  const newlyShown: string[] = [];
  for (const sec of SITE_SECTIONS) {
    const wasHidden = beforeHidden.has(sec.key);
    const isHidden = afterHidden.has(sec.key);
    if (!wasHidden && isHidden) newlyHidden.push(sec.label);
    if (wasHidden && !isHidden) newlyShown.push(sec.label);
  }

  const changedFields: string[] = [];
  for (const { key, label } of SITE_CONFIG_FIELD_LABELS) {
    if (before[key] !== after[key]) {
      changedFields.push(label);
    }
  }
  const beforeHeroList = (before.heroImages ?? [before.heroImage]).join('|');
  const afterHeroList = (after.heroImages ?? [after.heroImage]).join('|');
  if (beforeHeroList !== afterHeroList && !changedFields.includes('главное фото')) {
    changedFields.push('фотографии первого экрана');
  }

  const parts: string[] = [];
  if (newlyHidden.length > 0) {
    parts.push(
      newlyHidden.length === 1
        ? `скрыт раздел «${newlyHidden[0]}»`
        : `скрыты разделы: ${newlyHidden.join(', ')}`,
    );
  }
  if (newlyShown.length > 0) {
    parts.push(
      newlyShown.length === 1
        ? `показан раздел «${newlyShown[0]}»`
        : `показаны разделы: ${newlyShown.join(', ')}`,
    );
  }
  if (changedFields.length > 0) {
    parts.push(`изменены поля: ${changedFields.join(', ')}`);
  }

  if (parts.length === 0) {
    return {
      action: 'site_config.update',
      summary: 'Сохранены настройки сайта без изменений',
    };
  }

  const onlySectionsChanged = changedFields.length === 0 && (newlyHidden.length > 0 || newlyShown.length > 0);
  const first = parts[0];
  const rest = parts.slice(1);
  const capitalized = first.charAt(0).toUpperCase() + first.slice(1);
  return {
    action: onlySectionsChanged ? 'site_config.sections' : 'site_config.update',
    summary: rest.length > 0 ? `${capitalized}; ${rest.join('; ')}` : capitalized,
  };
}

export function describeDirectionSave(
  before: DirectionRecord | undefined,
  after: DirectionRecord,
): { action: string; summary: string } {
  const formatStart = (val: string) => (val.trim() ? val.trim() : 'не назначена');
  if (!before) {
    return {
      action: 'direction.create',
      summary: `Добавлено направление «${after.name}» (старт: ${formatStart(after.startDate)})`,
    };
  }
  const changed: string[] = [];
  if (before.name !== after.name) changed.push('название');
  if (before.startDate !== after.startDate) changed.push(`старт → ${formatStart(after.startDate)}`);
  if (before.description !== after.description) changed.push('описание');
  if (before.teacherName !== after.teacherName) changed.push('преподаватель');
  if (before.teacherRole !== after.teacherRole) changed.push('роль преподавателя');
  if (before.teacherBio !== after.teacherBio) changed.push('о преподавателе');
  if (before.teacherPhoto !== after.teacherPhoto) changed.push('фото преподавателя');
  if (before.teacherPhotoPosition !== after.teacherPhotoPosition) changed.push('позиция фото');
  const visibilityChanged = before.isVisible !== after.isVisible;
  if (visibilityChanged) {
    changed.push(after.isVisible ? 'показано на сайте' : 'скрыто с сайта');
  }
  if (before.order !== after.order) changed.push('порядок');

  if (visibilityChanged && changed.length === 1) {
    return {
      action: after.isVisible ? 'direction.show' : 'direction.hide',
      summary: `${after.isVisible ? 'Показано' : 'Скрыто'} направление «${after.name}»`,
    };
  }
  return {
    action: 'direction.save',
    summary:
      changed.length > 0
        ? `Обновлено направление «${after.name}» (${changed.join(', ')})`
        : `Сохранено направление «${after.name}» без изменений`,
  };
}

export function describeScheduleSave(
  before: ScheduleSlotRecord | undefined,
  after: ScheduleSlotRecord,
): { action: string; summary: string } {
  const slotWhen = `${formatDayLabel(after.day)} ${after.hour}`;
  if (!before) {
    return {
      action: 'schedule.create',
      summary: `Добавлен слот «${after.title}» (${slotWhen})`,
    };
  }
  const changed: string[] = [];
  if (before.title !== after.title) changed.push('название');
  if (before.level !== after.level) changed.push('уровень');
  if (before.teacher !== after.teacher) changed.push('преподаватель');
  if (before.rowSpan !== after.rowSpan) changed.push(`длительность → ${after.rowSpan} ч.`);
  if (before.isParty !== after.isParty) changed.push(after.isParty ? 'вечеринка' : 'занятие');
  if (before.timeRange !== after.timeRange) changed.push('диапазон времени');

  return {
    action: 'schedule.save',
    summary:
      changed.length > 0
        ? `Обновлён слот «${after.title}» (${slotWhen}: ${changed.join(', ')})`
        : `Сохранён слот «${after.title}» (${slotWhen})`,
  };
}

export function describePricingSave(
  before: PricingOptionRecord | undefined,
  after: PricingOptionRecord,
): { action: string; summary: string } {
  if (!before) {
    return {
      action: 'pricing.create',
      summary: `Добавлен тариф «${after.title}» (${after.priceFormatted})`,
    };
  }
  return {
    action: 'pricing.save',
    summary: `Обновлён тариф «${after.title}» (${after.priceFormatted})`,
  };
}

export function describeVenueSave(
  before: VenueRecord | undefined,
  after: VenueRecord,
): { action: string; summary: string } {
  if (!before) {
    return {
      action: 'venue.create',
      summary: `Добавлен зал «${after.address}»`,
    };
  }
  const changed: string[] = [];
  if (before.address !== after.address) changed.push('адрес');
  if (before.studio !== after.studio) changed.push('название студии');
  if (before.days !== after.days) changed.push('дни');
  if (before.scheduleSummary !== after.scheduleSummary) changed.push('список встреч');
  if (before.mapUrl !== after.mapUrl) changed.push('ссылка на карту');
  if (before.order !== after.order) changed.push('порядок');

  return {
    action: 'venue.save',
    summary:
      changed.length > 0
        ? `Обновлён зал «${after.address}» (${changed.join(', ')})`
        : `Сохранён зал «${after.address}» без изменений`,
  };
}

export function describeEventSave(
  before: ClubEventRecord | undefined,
  after: ClubEventRecord,
): { action: string; summary: string } {
  if (!before) {
    return {
      action: 'event.create',
      summary: `Добавлено событие «${after.title}»`,
    };
  }
  const changed: string[] = [];
  if (before.title !== after.title) changed.push('название');
  if (before.scale !== after.scale) changed.push('формат');
  if (before.cadence !== after.cadence) changed.push('периодичность');
  if (before.description !== after.description) changed.push('описание');
  if (before.image !== after.image) changed.push('изображение');
  if (before.imageFit !== after.imageFit || before.imagePosition !== after.imagePosition) {
    changed.push('кадрирование');
  }
  const visibilityChanged = before.isVisible !== after.isVisible;
  if (visibilityChanged) {
    changed.push(after.isVisible ? 'показано на сайте' : 'скрыто с сайта');
  }
  if (before.order !== after.order) changed.push('порядок');

  if (visibilityChanged && changed.length === 1) {
    return {
      action: after.isVisible ? 'event.show' : 'event.hide',
      summary: `${after.isVisible ? 'Показано' : 'Скрыто'} событие «${after.title}»`,
    };
  }
  return {
    action: 'event.save',
    summary:
      changed.length > 0
        ? `Обновлено событие «${after.title}» (${changed.join(', ')})`
        : `Сохранено событие «${after.title}» без изменений`,
  };
}

export function describeGallerySave(
  before: GalleryItemRecord | undefined,
  after: GalleryItemRecord,
): { action: string; summary: string } {
  const label = getGalleryDisplayLabel(after);
  if (!before) {
    return {
      action: 'gallery.create',
      summary: `Добавлено фото «${label}»`,
    };
  }
  const changed: string[] = [];
  if (before.src !== after.src) changed.push('изображение');
  if (before.caption !== after.caption) changed.push('подпись');
  if (before.alt !== after.alt) changed.push('alt-описание');
  if (before.kind !== after.kind) changed.push('категория');
  if (before.aspect !== after.aspect) changed.push('формат');
  if (before.order !== after.order) changed.push('порядок');

  return {
    action: 'gallery.save',
    summary:
      changed.length > 0
        ? `Обновлено фото «${label}» (${changed.join(', ')})`
        : `Сохранено фото «${label}» без изменений`,
  };
}

export function describeFaqSave(
  before: FaqItemRecord | undefined,
  after: FaqItemRecord,
): { action: string; summary: string } {
  const q = truncateText(after.question, 60);
  if (!before) {
    return {
      action: 'faq.create',
      summary: `Добавлен вопрос «${q}»`,
    };
  }
  const changed: string[] = [];
  if (before.question !== after.question) changed.push('текст вопроса');
  if (before.answer !== after.answer) changed.push('ответ');
  const visibilityChanged = before.isVisible !== after.isVisible;
  if (visibilityChanged) {
    changed.push(after.isVisible ? 'показан на сайте' : 'скрыт с сайта');
  }
  if (before.order !== after.order) changed.push('порядок');

  if (visibilityChanged && changed.length === 1) {
    return {
      action: after.isVisible ? 'faq.show' : 'faq.hide',
      summary: `${after.isVisible ? 'Показан' : 'Скрыт'} вопрос «${q}»`,
    };
  }
  return {
    action: 'faq.save',
    summary:
      changed.length > 0
        ? `Обновлён вопрос «${q}» (${changed.join(', ')})`
        : `Сохранён вопрос «${q}» без изменений`,
  };
}

export function describeSocialLinkSave(
  before: SocialLinkRecord | undefined,
  after: SocialLinkRecord,
): { action: string; summary: string } {
  if (!before) {
    return {
      action: 'social_link.create',
      summary: `Добавлена соцсеть «${after.name}» (${after.showInHeader ? 'в шапке и подвале' : 'только в подвале'})`,
    };
  }
  const changed: string[] = [];
  if (before.name !== after.name) changed.push('название');
  if (before.shortLabel !== after.shortLabel) changed.push('короткая подпись');
  if (before.url !== after.url) changed.push('ссылка');
  const headerChanged = before.showInHeader !== after.showInHeader;
  if (headerChanged) {
    changed.push(after.showInHeader ? 'показана в шапке' : 'убрана из шапки');
  }
  if (before.isPrimary !== after.isPrimary) changed.push('стиль кнопки');
  if (before.order !== after.order) changed.push('порядок');

  if (headerChanged && changed.length === 1) {
    return {
      action: 'social_link.visibility',
      summary: `Соцсеть «${after.name}»: ${after.showInHeader ? 'показана в шапке' : 'убрана из шапки'}`,
    };
  }
  return {
    action: 'social_link.save',
    summary:
      changed.length > 0
        ? `Обновлена соцсеть «${after.name}» (${changed.join(', ')})`
        : `Сохранена соцсеть «${after.name}» без изменений`,
  };
}

const REORDER_LABELS: Record<ReorderCollectionKey, string> = {
  directions: 'Направления',
  pricing: 'Стоимость',
  venues: 'Залы',
  events: 'Вечеринки',
  gallery: 'Галерея',
  faq: 'Вопросы',
  'social-links': 'Соцсети',
};

export function describeReorderSummary(
  collection: ReorderCollectionKey,
  beforeSnapshot: SiteContentSnapshot,
  orderedIds: string[],
): string {
  const labelMap = new Map<string, string>();
  switch (collection) {
    case 'directions':
      beforeSnapshot.directions.forEach((d) => labelMap.set(d.id, d.name));
      break;
    case 'pricing':
      beforeSnapshot.pricingOptions.forEach((p) => labelMap.set(p.id, p.title));
      break;
    case 'venues':
      beforeSnapshot.venues.forEach((v) => labelMap.set(v.id, v.address));
      break;
    case 'events':
      beforeSnapshot.events.forEach((e) => labelMap.set(e.id, e.title));
      break;
    case 'gallery':
      beforeSnapshot.galleryItems.forEach((g) => labelMap.set(g.id, getGalleryDisplayLabel(g)));
      break;
    case 'faq':
      beforeSnapshot.faqItems.forEach((f) => labelMap.set(f.id, truncateText(f.question, 32)));
      break;
    case 'social-links':
      beforeSnapshot.socialLinks.forEach((s) => labelMap.set(s.id, s.name));
      break;
  }

  const orderedLabels = orderedIds
    .slice(0, 6)
    .map((id) => labelMap.get(id) ?? id);
  const suffix = orderedIds.length > 6 ? ` и ещё ${orderedIds.length - 6}` : '';
  return `Изменён порядок в разделе «${REORDER_LABELS[collection]}»: ${orderedLabels.join(' → ')}${suffix}`;
}

export function getSectionLabel(key: SiteSectionKey): string {
  return SECTION_LABEL_MAP.get(key) ?? key;
}
