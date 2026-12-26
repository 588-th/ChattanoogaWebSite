import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  buildDefaultVenueMapUrl,
  generateSafeId,
  resolveGalleryCaption,
  resolveMediaLabel,
  type ClubEventRecord,
  type FaqItemRecord,
  type GalleryItemRecord,
  type SocialLinkRecord,
  type VenueRecord,
} from '../../data/cmsSchema';
import { useSiteContent } from '../../context/SiteContentContext';
import {
  ConfirmDeleteButton,
  fieldClass,
  labelClass,
  MediaUrlField,
  moveItemInList,
  ReorderButtons,
  SectionIntroEditor,
  useScrollIntoViewOnOpen,
  VisibilityToggleButton,
  type AdminTabProps,
} from './AdminSharedControls';

export function SocialsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertSocialLink, deleteSocialLink, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<SocialLinkRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const editFormRef = useScrollIntoViewOnOpen(Boolean(editing));

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    if (editing) {
      onFooterActionChange({
        formId: 'admin-social-form',
        label: 'Сохранить соцсеть',
        saving,
        dirty: true,
        hint: `Редактирование ссылки «${editing.name.trim() || 'Новая соцсеть'}».`,
        onCancel: handleCancelEdit,
      });
    } else {
      onFooterActionChange({
        label: 'Сохранить',
        disabled: true,
        hint: 'Порядок и показ в шапке сохраняются сразу. Нажмите «Изменить», чтобы отредактировать ссылку.',
      });
    }
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const startNew = () => {
    setEditing({
      id: generateSafeId('social'),
      name: '',
      shortLabel: '',
      url: 'https://',
      showInHeader: false,
      isPrimary: false,
      order: content.socialLinks.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await upsertSocialLink({
        ...editing,
        shortLabel: editing.shortLabel.trim() || editing.name.trim(),
      });
      setEditing(null);
      onStatus('success', `Соцсеть «${editing.name}» сохранена.`);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения соцсети.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleHeader = async (link: SocialLinkRecord) => {
    setBusyId(link.id);
    try {
      await upsertSocialLink({
        ...link,
        showInHeader: !link.showInHeader,
      });
      onStatus(
        'success',
        !link.showInHeader
          ? `«${link.name}» теперь отображается в шапке сайта.`
          : `«${link.name}» скрыта из шапки (осталась в подвале).`,
      );
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось обновить настройку.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.socialLinks, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('social-links', nextIds);
      onStatus('success', 'Порядок соцсетей обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Единое место для ВКонтакте, Telegram и других площадок. В подвале показываются все ссылки,
          а галочка «В шапке» дублирует кнопку в верхнее меню.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить соцсеть
        </button>
      </div>

      {editing && (
        <form
          ref={editFormRef}
          id="admin-social-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/45 bg-[#FFFDF9] p-5"
        >
          <h3 className="text-base font-bold text-[#1A1714]">
            {content.socialLinks.some((s) => s.id === editing.id)
              ? `Редактирование: ${editing.name}`
              : 'Новая социальная сеть'}
          </h3>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Название (для подвала)</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="ВКонтакте / Telegram / YouTube"
                className={fieldClass}
                maxLength={60}
              />
            </div>
            <div>
              <label className={labelClass}>Коротко (для шапки)</label>
              <input
                type="text"
                value={editing.shortLabel}
                onChange={(e) => setEditing({ ...editing, shortLabel: e.target.value })}
                placeholder="ВК / Telegram / YT"
                className={fieldClass}
                maxLength={24}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Ссылка (https://...)</label>
            <input
              type="url"
              value={editing.url}
              onChange={(e) => setEditing({ ...editing, url: e.target.value })}
              placeholder="https://vk.com/..."
              className={fieldClass}
              maxLength={300}
            />
          </div>

          <div className="pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#1A1714]">
              <input
                type="checkbox"
                checked={editing.isPrimary}
                onChange={(e) => setEditing({ ...editing, isPrimary: e.target.checked })}
                className="h-4 w-4 accent-[#E37A09]"
              />
              Выделить оранжевой кнопкой в подвале
            </label>
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {content.socialLinks.map((link, index) => (
          <div
            key={link.id}
            data-testid={`social-row-${link.id}`}
            className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-white p-4 sm:flex-row sm:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-[#B86005]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h4 className="text-sm font-bold text-[#1A1714]">{link.name}</h4>
                <span className="rounded bg-[#F3EFE8] px-2 py-0.5 font-mono text-[11px] text-[#5C554D]">
                  В шапке: {link.shortLabel}
                </span>
                {link.isPrimary && (
                  <span className="rounded bg-[#FFF4E6] px-2 py-0.5 text-[11px] font-semibold text-[#B86005]">
                    Оранжевая кнопка
                  </span>
                )}
              </div>
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs text-[#5C554D] underline decoration-[#D8D0C5] underline-offset-2 hover:text-[#E37A09]"
              >
                <span className="truncate">{link.url}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E5DFD5] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#1A1714]">
                <input
                  type="checkbox"
                  checked={link.showInHeader}
                  disabled={busyId === link.id}
                  onChange={() => handleToggleHeader(link)}
                  className="h-4 w-4 accent-[#E37A09]"
                />
                В шапке
              </label>

              <ReorderButtons
                orientation="vertical"
                isFirst={index === 0}
                isLast={index === content.socialLinks.length - 1}
                disabled={reordering}
                itemLabel={`соцсеть «${link.name}»`}
                onMovePrev={() => handleMove(index, -1)}
                onMoveNext={() => handleMove(index, 1)}
              />

              <button
                type="button"
                onClick={() => setEditing(link)}
                className="rounded-lg border border-[#D8D0C5] px-3 py-1.5 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
              >
                Изменить
              </button>

              <ConfirmDeleteButton
                onConfirm={async () => {
                  try {
                    await deleteSocialLink(link.id);
                    if (editing?.id === link.id) setEditing(null);
                    onStatus('success', `Соцсеть «${link.name}» удалена.`);
                  } catch (err) {
                    onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                  }
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VenuesTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertVenue, deleteVenue, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<VenueRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const editFormRef = useScrollIntoViewOnOpen(Boolean(editing));

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    if (!editing) return;
    onFooterActionChange({
      formId: 'admin-venue-form',
      label: 'Сохранить зал',
      saving,
      dirty: true,
      hint: `Редактирование зала «${editing.address.trim() || 'Новый зал'}».`,
      onCancel: handleCancelEdit,
    });
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.venues, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('venues', nextIds);
      onStatus('success', 'Порядок залов обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  const startNew = () => {
    setEditing({
      id: generateSafeId('venue'),
      address: '',
      studio: '',
      days: '',
      scheduleSummary: '',
      mapUrl: '',
      order: content.venues.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await upsertVenue(editing);
      setEditing(null);
      onStatus('success', `Зал «${editing.address}» сохранён.`);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения зала.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Управляйте адресами арендуемых залов, названиями студий и днями занятий.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить зал
        </button>
      </div>

      <SectionIntroEditor
        sectionKey="venues"
        descriptionKey="venuesDescription"
        descriptionLabel="Вступительный текст раздела «Залы»"
        active={!editing}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {editing && (
        <form
          ref={editFormRef}
          id="admin-venue-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/45 bg-[#FFFDF9] p-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Адрес</label>
              <input
                type="text"
                value={editing.address}
                onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                placeholder="ул. Окулова, 75 к1"
                className={fieldClass}
                maxLength={160}
              />
            </div>
            <div>
              <label className={labelClass}>Название студии (необязательно)</label>
              <input
                type="text"
                value={editing.studio}
                onChange={(e) => setEditing({ ...editing, studio: e.target.value })}
                placeholder="Сальс актив"
                className={fieldClass}
                maxLength={120}
              />
            </div>
            <div>
              <label className={labelClass}>Дни недели</label>
              <input
                type="text"
                value={editing.days}
                onChange={(e) => setEditing({ ...editing, days: e.target.value })}
                placeholder="Среда · Суббота"
                className={fieldClass}
                maxLength={80}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Какие встречи проходят</label>
            <input
              type="text"
              value={editing.scheduleSummary}
              onChange={(e) => setEditing({ ...editing, scheduleSummary: e.target.value })}
              placeholder="Линди-хоп по средам и субботние вечеринки"
              className={fieldClass}
              maxLength={300}
            />
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#5C554D]">
                Ссылка на карту (Яндекс.Карты или 2ГИС, необязательно)
              </label>
              {editing.address.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      mapUrl: buildDefaultVenueMapUrl(editing.address.trim()),
                    })
                  }
                  className="text-xs font-medium text-[#B86005] underline decoration-[#B86005]/40 underline-offset-4 hover:text-[#E37A09]"
                >
                  Подставить ссылку на Яндекс.Карты
                </button>
              )}
            </div>
            <input
              type="url"
              value={editing.mapUrl}
              onChange={(e) => setEditing({ ...editing, mapUrl: e.target.value })}
              placeholder="https://yandex.ru/maps/... или https://2gis.ru/..."
              className={fieldClass}
              maxLength={400}
            />
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {content.venues.map((v, index) => (
          <div
            key={v.id}
            className="flex flex-col justify-between rounded-xl border border-[#E5DFD5] bg-white p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs font-medium text-[#B86005]">{v.days}</p>
                <ReorderButtons
                  isFirst={index === 0}
                  isLast={index === content.venues.length - 1}
                  disabled={reordering}
                  itemLabel={`зал «${v.address}»`}
                  onMovePrev={() => handleMove(index, -1)}
                  onMoveNext={() => handleMove(index, 1)}
                />
              </div>
              <h4 className="mt-1.5 font-display text-lg font-bold text-[#1A1714]">{v.address}</h4>
              {v.studio && <p className="text-xs font-medium text-[#5C554D]">{v.studio}</p>}
              <p className="mt-2 text-xs text-[#5C554D]">{v.scheduleSummary}</p>
              {v.mapUrl && (
                <a
                  href={v.mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#B86005] hover:text-[#1A1714]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Ссылка на карту
                </a>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-3">
              <button
                type="button"
                onClick={() => setEditing(v)}
                className="rounded-lg border border-[#D8D0C5] px-3 py-1.5 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
              >
                Изменить
              </button>
              <ConfirmDeleteButton
                onConfirm={async () => {
                  try {
                    await deleteVenue(v.id);
                    if (editing?.id === v.id) setEditing(null);
                    onStatus('success', `Зал «${v.address}» удалён.`);
                  } catch (err) {
                    onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                  }
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertClubEvent, deleteClubEvent, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<ClubEventRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const editFormRef = useScrollIntoViewOnOpen(Boolean(editing));

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    if (!editing) return;
    onFooterActionChange({
      formId: 'admin-event-form',
      label: 'Сохранить событие',
      saving,
      dirty: true,
      hint: `Редактирование события «${editing.title.trim() || 'Новое событие'}».`,
      onCancel: handleCancelEdit,
    });
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.events, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('events', nextIds);
      onStatus('success', 'Порядок мероприятий обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  const handleToggleVisible = async (ev: ClubEventRecord) => {
    setBusyId(ev.id);
    const nextVisible = ev.isVisible === false;
    try {
      await upsertClubEvent({ ...ev, isVisible: nextVisible });
      onStatus(
        'success',
        nextVisible
          ? `Событие «${ev.title}» снова отображается на сайте.`
          : `Событие «${ev.title}» скрыто в черновики.`,
      );
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить видимость.');
    } finally {
      setBusyId(null);
    }
  };

  const startNew = () => {
    setEditing({
      id: generateSafeId('event'),
      scale: 'Регулярное событие',
      cadence: '',
      title: '',
      description: '',
      image: '/assets/aistudio/Photo2_23a8eca3.jpg',
      imageFit: 'cover',
      imagePosition: 'object-center',
      isVisible: true,
      order: content.events.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await upsertClubEvent(editing);
      setEditing(null);
      onStatus('success', `Событие «${editing.title}» сохранено.`);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения события.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Редактируйте карточки вечеринок, опен-эйров и фестивалей в карусели мероприятий.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить событие
        </button>
      </div>

      <SectionIntroEditor
        sectionKey="events"
        descriptionKey="eventsDescription"
        descriptionLabel="Вступительный текст раздела «Вечеринки и встречи»"
        active={!editing}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {editing && (
        <form
          ref={editFormRef}
          id="admin-event-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/45 bg-[#FFFDF9] p-5"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className={labelClass}>Название события</label>
              <input
                type="text"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className={fieldClass}
                maxLength={120}
              />
            </div>
            <div>
              <label className={labelClass}>Тип события</label>
              <select
                value={editing.scale}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    scale: e.target.value as ClubEventRecord['scale'],
                  })
                }
                className={fieldClass}
              >
                <option value="Регулярное событие">Регулярное событие</option>
                <option value="Крупное событие">Крупное событие</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Периодичность / дата</label>
              <input
                type="text"
                value={editing.cadence}
                onChange={(e) => setEditing({ ...editing, cadence: e.target.value })}
                placeholder="Раз в 2–3 недели · суббота"
                className={fieldClass}
                maxLength={100}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Описание события</label>
            <textarea
              rows={3}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className={fieldClass}
              maxLength={600}
            />
          </div>

          <MediaUrlField
            label="Изображение события"
            value={editing.image}
            onChange={(val) => setEditing({ ...editing, image: val })}
          />

          <div className="max-w-xs">
            <label className={labelClass}>Режим кадрирования</label>
            <select
              value={editing.imageFit}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  imageFit: e.target.value as 'cover' | 'contain',
                })
              }
              className={fieldClass}
            >
              <option value="cover">Фотография (заполнить кадр)</option>
              <option value="contain">Иллюстрация (показать целиком)</option>
            </select>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {content.events.map((ev, index) => {
          const isVisible = ev.isVisible !== false;
          return (
            <div
              key={ev.id}
              className={`flex gap-3.5 rounded-xl border p-3.5 transition-colors ${
                isVisible
                  ? 'border-[#E5DFD5] bg-white'
                  : 'border-dashed border-[#D8D0C5] bg-[#FAF8F4]'
              }`}
            >
              <img
                src={ev.image}
                alt={ev.title}
                referrerPolicy="no-referrer"
                className={`h-20 w-24 shrink-0 rounded-lg border border-[#E5DFD5] object-cover ${
                  isVisible ? '' : 'opacity-60'
                }`}
              />
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11px] font-semibold text-[#B86005]">{ev.cadence}</p>
                      {!isVisible && (
                        <span className="rounded bg-[#EDE7DD] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C554D]">
                          Черновик
                        </span>
                      )}
                    </div>
                    <h4 className="truncate font-display text-base font-bold text-[#1A1714]">
                      {ev.title}
                    </h4>
                  </div>
                  <ReorderButtons
                    isFirst={index === 0}
                    isLast={index === content.events.length - 1}
                    disabled={reordering}
                    itemLabel={`событие «${ev.title}»`}
                    onMovePrev={() => handleMove(index, -1)}
                    onMoveNext={() => handleMove(index, 1)}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <VisibilityToggleButton
                      isVisible={isVisible}
                      disabled={busyId === ev.id}
                      testId={`toggle-event-visibility-${ev.id}`}
                      onToggle={() => handleToggleVisible(ev)}
                    />
                    <button
                      type="button"
                      onClick={() => setEditing(ev)}
                      className="rounded-lg border border-[#D8D0C5] px-2.5 py-1 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                    >
                      Изменить
                    </button>
                  </div>
                  <ConfirmDeleteButton
                    onConfirm={async () => {
                      try {
                        await deleteClubEvent(ev.id);
                        if (editing?.id === ev.id) setEditing(null);
                        onStatus('success', `Событие «${ev.title}» удалено.`);
                      } catch (err) {
                        onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const ADMIN_GALLERY_BATCH_SIZE = 18;

export function GalleryTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertGalleryItem, deleteGalleryItem, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<GalleryItemRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(ADMIN_GALLERY_BATCH_SIZE);
  const editFormRef = useScrollIntoViewOnOpen(Boolean(editing));

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    setVisibleLimit(ADMIN_GALLERY_BATCH_SIZE);
  }, [searchQuery]);

  useEffect(() => {
    if (!editing) return;
    onFooterActionChange({
      formId: 'admin-gallery-form',
      label: 'Сохранить фото',
      saving,
      dirty: true,
      hint: 'Редактирование элемента галереи.',
      onCancel: handleCancelEdit,
    });
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.galleryItems, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('gallery', nextIds);
      onStatus('success', 'Порядок фотографий обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  const startNew = () => {
    setEditing({
      id: generateSafeId('gallery'),
      src: '/assets/aistudio/Photo1_ee37466c.jpg',
      alt: '',
      caption: '',
      captionMode: 'media',
      kind: 'Фотография клуба',
      aspect: 'wide',
      order: content.galleryItems.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const captionMode = editing.captionMode ?? 'media';
      const resolvedCaption = resolveGalleryCaption(
        { ...editing, captionMode },
        content.mediaLabels,
      );
      await upsertGalleryItem({
        ...editing,
        captionMode,
        alt: editing.alt.trim() || resolvedCaption,
      });
      setEditing(null);
      onStatus('success', 'Элемент галереи сохранён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения элемента галереи.');
    } finally {
      setSaving(false);
    }
  };

  const indexedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const mapped = content.galleryItems.map((item, originalIndex) => ({
      item,
      originalIndex,
      resolvedCaption: resolveGalleryCaption(item, content.mediaLabels),
    }));
    if (!q) return mapped;
    return mapped.filter(
      ({ item, resolvedCaption }) =>
        resolvedCaption.toLowerCase().includes(q) ||
        item.alt.toLowerCase().includes(q) ||
        item.src.toLowerCase().includes(q),
    );
  }, [content.galleryItems, content.mediaLabels, searchQuery]);

  const visibleEntries = useMemo(
    () => indexedItems.slice(0, visibleLimit),
    [indexedItems, visibleLimit],
  );
  const remainingCount = Math.max(0, indexedItems.length - visibleEntries.length);

  const editingCaptionMode = editing?.captionMode ?? 'custom';
  const editingMediaTitle = editing
    ? resolveMediaLabel(editing.src, content.mediaLabels)
    : '';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Загружайте фото или выбирайте из медиатеки. По умолчанию подпись берётся из названия
          изображения, но её можно заменить своим текстом или скрыть.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить фото
        </button>
      </div>

      <SectionIntroEditor
        sectionKey="gallery"
        descriptionKey="galleryDescription"
        descriptionLabel="Вступительный текст раздела «Галерея»"
        active={!editing}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {editing && (
        <form
          ref={editFormRef}
          id="admin-gallery-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/45 bg-[#FFFDF9] p-5"
        >
          <MediaUrlField
            label="Изображение (загрузка, медиатека или ссылка)"
            value={editing.src}
            onChange={(val) => setEditing({ ...editing, src: val })}
          />

          <div className="space-y-2.5 rounded-xl border border-[#E5DFD5] bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C554D]">Подпись под кадром</span>
              <div
                className="inline-flex rounded-lg border border-[#D8D0C5] bg-[#FAF8F4] p-0.5"
                role="group"
                aria-label="Источник подписи"
              >
                <button
                  type="button"
                  data-testid="gallery-caption-mode-media"
                  onClick={() => setEditing({ ...editing, captionMode: 'media' })}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    editingCaptionMode === 'media'
                      ? 'bg-[#1A1714] text-white'
                      : 'text-[#5C554D] hover:text-[#1A1714]'
                  }`}
                >
                  Из медиатеки
                </button>
                <button
                  type="button"
                  data-testid="gallery-caption-mode-custom"
                  onClick={() => setEditing({ ...editing, captionMode: 'custom' })}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    editingCaptionMode === 'custom'
                      ? 'bg-[#1A1714] text-white'
                      : 'text-[#5C554D] hover:text-[#1A1714]'
                  }`}
                >
                  Свой текст или пусто
                </button>
              </div>
            </div>

            {editingCaptionMode === 'media' ? (
              <div className="rounded-lg border border-[#EFEAE2] bg-[#FAF8F4] px-3 py-2.5">
                <p className="text-sm font-medium text-[#1A1714]">
                  {editingMediaTitle || 'Название изображения не задано'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#6E665D]">
                  Используется название файла из медиатеки. Если переименовать его там, подпись
                  обновится здесь автоматически.
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#6E665D]">
                    Оставьте поле пустым, чтобы показывать фото без подписи
                  </label>
                  {editing.caption.trim() && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, caption: '' })}
                      className="whitespace-nowrap text-xs font-medium text-[#B86005] underline decoration-[#B86005]/40 underline-offset-4 hover:text-[#E37A09]"
                    >
                      Убрать подпись
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={editing.caption}
                  onChange={(e) => setEditing({ ...editing, caption: e.target.value })}
                  placeholder="Введите свою подпись или оставьте пустым"
                  data-testid="gallery-custom-caption-input"
                  className={fieldClass}
                  maxLength={240}
                />
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>Альтернативный текст (alt)</label>
            <input
              type="text"
              value={editing.alt}
              onChange={(e) => setEditing({ ...editing, alt: e.target.value })}
              placeholder="Оставьте пустым — скопируется из подписи"
              className={fieldClass}
              maxLength={240}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Категория</label>
              <select
                value={editing.kind}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    kind: e.target.value as GalleryItemRecord['kind'],
                  })
                }
                className={fieldClass}
              >
                <option value="Фотография клуба">Фотография клуба</option>
                <option value="Фирменная иллюстрация">Фирменная иллюстрация</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Формат карточки</label>
              <select
                value={editing.aspect}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    aspect: e.target.value as 'wide' | 'square',
                  })
                }
                className={fieldClass}
              >
                <option value="wide">Фото (заполнить кадр)</option>
                <option value="square">Иллюстрация (целиком на светлом фоне)</option>
              </select>
            </div>
          </div>
        </form>
      )}

      {content.galleryItems.length > 6 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-[#6E665D]">
            Всего в галерее:{' '}
            <strong className="font-semibold text-[#1A1714]">{content.galleryItems.length}</strong>
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E867C]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по подписи или файлу…"
              className="w-full rounded-lg border border-[#D8D0C5] bg-white py-1.5 pl-8 pr-8 text-xs text-[#1A1714] placeholder:text-[#9A9187] focus:border-[#E37A09] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Сбросить поиск"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9A9187] hover:text-[#1A1714]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {indexedItems.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#D8D0C5] bg-white py-10 text-center text-xs text-[#6E665D]">
          {searchQuery.trim()
            ? `По запросу «${searchQuery.trim()}» фотографий не найдено.`
            : 'В галерее пока нет изображений.'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleEntries.map(({ item, originalIndex, resolvedCaption }) => {
              const usesMediaLabel = item.captionMode === 'media';
              return (
                <div
                  key={item.id}
                  data-testid={`gallery-admin-card-${originalIndex}`}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E5DFD5] bg-white"
                >
                  <div className="relative h-32 w-full bg-[#F3ECE4]">
                    <img
                      src={item.src}
                      alt={item.alt || resolvedCaption || item.kind}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className={`h-full w-full ${
                        item.aspect === 'square' ? 'object-contain p-1.5' : 'object-cover'
                      }`}
                    />
                    <span className="absolute left-2 top-2 rounded bg-[#1A1714]/75 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white">
                      #{originalIndex + 1}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div>
                      <p
                        className={`line-clamp-2 text-xs font-medium ${
                          resolvedCaption ? 'text-[#1A1714]' : 'italic text-[#9A9187]'
                        }`}
                      >
                        {resolvedCaption || 'Без подписи'}
                      </p>
                      {usesMediaLabel && (
                        <p className="mt-1 text-[11px] text-[#7A7269]">из медиатеки</p>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5">
                      <ReorderButtons
                        isFirst={originalIndex === 0}
                        isLast={originalIndex === content.galleryItems.length - 1}
                        disabled={reordering || Boolean(searchQuery.trim())}
                        itemLabel={`фото #${originalIndex + 1}`}
                        onMovePrev={() => handleMove(originalIndex, -1)}
                        onMoveNext={() => handleMove(originalIndex, 1)}
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              ...item,
                              captionMode: item.captionMode ?? 'custom',
                            })
                          }
                          className="rounded-lg border border-[#D8D0C5] px-2.5 py-1 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                        >
                          Изменить
                        </button>
                        <ConfirmDeleteButton
                          onConfirm={async () => {
                            try {
                              await deleteGalleryItem(item.id);
                              if (editing?.id === item.id) setEditing(null);
                              onStatus('success', 'Изображение удалено из галереи.');
                            } catch (err) {
                              onStatus(
                                'error',
                                err instanceof Error ? err.message : 'Ошибка удаления.',
                              );
                            }
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-white px-4 py-3">
              <span className="text-xs tabular-nums text-[#6E665D]">
                Показано {visibleEntries.length} из {indexedItems.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleLimit((prev) => prev + ADMIN_GALLERY_BATCH_SIZE)}
                  className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-[#1A1714] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#1A1714] hover:text-white"
                >
                  Показать ещё {Math.min(ADMIN_GALLERY_BATCH_SIZE, remainingCount)}
                </button>
                {remainingCount > ADMIN_GALLERY_BATCH_SIZE && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(indexedItems.length)}
                    className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714]"
                  >
                    Показать все ({indexedItems.length})
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function FaqTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { content, upsertFaqItem, deleteFaqItem, reorderItems } = useSiteContent();
  const [editing, setEditing] = useState<FaqItemRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const editFormRef = useScrollIntoViewOnOpen(Boolean(editing));

  const handleCancelEdit = useCallback(() => setEditing(null), []);

  useEffect(() => {
    if (!editing) return;
    onFooterActionChange({
      formId: 'admin-faq-form',
      label: 'Сохранить вопрос',
      saving,
      dirty: true,
      hint: 'Редактирование вопроса и ответа.',
      onCancel: handleCancelEdit,
    });
  }, [editing, saving, onFooterActionChange, handleCancelEdit]);

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextIds = moveItemInList(content.faqItems, index, delta);
    if (!nextIds) return;
    setReordering(true);
    try {
      await reorderItems('faq', nextIds);
      onStatus('success', 'Порядок вопросов обновлён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить порядок.');
    } finally {
      setReordering(false);
    }
  };

  const handleToggleVisible = async (item: FaqItemRecord) => {
    setBusyId(item.id);
    const nextVisible = item.isVisible === false;
    try {
      await upsertFaqItem({ ...item, isVisible: nextVisible });
      onStatus(
        'success',
        nextVisible ? 'Вопрос снова отображается на сайте.' : 'Вопрос скрыт в черновики.',
      );
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить видимость.');
    } finally {
      setBusyId(null);
    }
  };

  const startNew = () => {
    setEditing({
      id: generateSafeId('faq'),
      question: '',
      answer: '',
      isVisible: true,
      order: content.faqItems.length,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await upsertFaqItem(editing);
      setEditing(null);
      onStatus('success', 'Вопрос сохранён.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Ошибка сохранения вопроса.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-[#5C554D]">
          Добавляйте, изменяйте и упорядочивайте вопросы и ответы для новичков.
        </p>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E29]"
        >
          <Plus className="h-4 w-4" />
          Добавить вопрос
        </button>
      </div>

      <SectionIntroEditor
        sectionKey="faq"
        descriptionKey="faqDescription"
        descriptionLabel="Вступительный текст раздела «Вопросы новичков»"
        active={!editing}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {editing && (
        <form
          ref={editFormRef}
          id="admin-faq-form"
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border-2 border-[#E37A09]/45 bg-[#FFFDF9] p-5"
        >
          <div>
            <label className={labelClass}>Вопрос</label>
            <input
              type="text"
              value={editing.question}
              onChange={(e) => setEditing({ ...editing, question: e.target.value })}
              className={fieldClass}
              maxLength={240}
            />
          </div>

          <div>
            <label className={labelClass}>Ответ</label>
            <textarea
              rows={4}
              value={editing.answer}
              onChange={(e) => setEditing({ ...editing, answer: e.target.value })}
              className={fieldClass}
              maxLength={1200}
            />
          </div>
        </form>
      )}

      <div className="space-y-2.5">
        {content.faqItems.map((item, idx) => {
          const isVisible = item.isVisible !== false;
          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-start ${
                isVisible
                  ? 'border-[#E5DFD5] bg-white'
                  : 'border-dashed border-[#D8D0C5] bg-[#FAF8F4]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#1A1714]">
                  <span className="font-mono text-xs text-[#B86005]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{item.question}</span>
                  {!isVisible && (
                    <span className="rounded bg-[#EDE7DD] px-1.5 py-0.5 text-[10px] font-semibold text-[#5C554D]">
                      Черновик
                    </span>
                  )}
                </p>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#5C554D]">
                  {item.answer}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <VisibilityToggleButton
                  isVisible={isVisible}
                  disabled={busyId === item.id}
                  testId={`toggle-faq-visibility-${item.id}`}
                  onToggle={() => handleToggleVisible(item)}
                />
                <ReorderButtons
                  orientation="vertical"
                  isFirst={idx === 0}
                  isLast={idx === content.faqItems.length - 1}
                  disabled={reordering}
                  itemLabel={`вопрос #${idx + 1}`}
                  onMovePrev={() => handleMove(idx, -1)}
                  onMoveNext={() => handleMove(idx, 1)}
                />
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  className="rounded-lg border border-[#D8D0C5] px-3 py-1.5 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                >
                  Изменить
                </button>
                <ConfirmDeleteButton
                  onConfirm={async () => {
                    try {
                      await deleteFaqItem(item.id);
                      if (editing?.id === item.id) setEditing(null);
                      onStatus('success', 'Вопрос удалён.');
                    } catch (err) {
                      onStatus('error', err instanceof Error ? err.message : 'Ошибка удаления.');
                    }
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SecurityTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const {
    authStatus,
    currentUser,
    isOwner,
    updatePassword,
    exportBackup,
    restoreBackup,
    resetDefaults,
  } = useSiteContent();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    exportedAt?: string;
    payload: unknown;
  } | null>(null);
  const backupFileRef = useRef<HTMLInputElement | null>(null);

  const hasPasswordInput =
    currentPassword.length > 0 || newPassword.length > 0 || confirmPassword.length > 0;

  useEffect(() => {
    if (currentUser?.envManaged) {
      onFooterActionChange({
        label: 'Сохранить',
        disabled: true,
        hint: 'Пароль управляется через .env. Резервные копии и сброс применяются сразу.',
      });
      return;
    }
    onFooterActionChange({
      formId: 'admin-password-form',
      label: 'Обновить пароль',
      saving,
      disabled: !hasPasswordInput,
      dirty: hasPasswordInput,
      hint: hasPasswordInput
        ? 'Нажмите «Обновить пароль», чтобы сохранить новый пароль.'
        : 'Заполните поля смены пароля или воспользуйтесь резервным копированием.',
    });
  }, [currentUser?.envManaged, hasPasswordInput, saving, onFooterActionChange]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      onStatus('error', 'Новый пароль должен содержать не менее 6 символов.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onStatus('error', 'Новые пароли не совпадают.');
      return;
    }
    setSaving(true);
    try {
      await updatePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onStatus('success', 'Ваш пароль обновлён в базе SQLite.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось изменить пароль.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    setExporting(true);
    try {
      const backup = await exportBackup();
      const datePart = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chattanooga-backup-${datePart}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onStatus('success', 'Резервная копия сайта скачана в формате JSON.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось скачать резервную копию.');
    } finally {
      setExporting(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      onStatus('error', 'Файл резервной копии слишком большой (максимум 2 МБ).');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      setPendingBackup({
        fileName: file.name,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
        payload: parsed,
      });
    } catch {
      onStatus('error', 'Не удалось прочитать JSON-файл резервной копии.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoring(true);
    try {
      await restoreBackup(pendingBackup.payload);
      setPendingBackup(null);
      onStatus('success', 'Содержимое сайта восстановлено из резервной копии.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось восстановить копию.');
    } finally {
      setRestoring(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setConfirmReset(false);
    try {
      await resetDefaults();
      onStatus('success', 'Исходные данные клуба восстановлены в SQLite.');
    } catch (err) {
      onStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось восстановить исходные данные.',
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#E37A09]" />
        <div className="space-y-1 text-sm text-[#4C453E]">
          {currentUser && (
            <p>
              Вы вошли как{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-[#1A1714]">
                @{currentUser.username}
              </code>{' '}
              ({isOwner ? 'Владелец' : 'Администратор'}).
            </p>
          )}
          <p>
            Файл базы данных SQLite:{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-[#1A1714]">
              {authStatus.dbPathLabel ?? 'data/chattanooga.sqlite'}
            </code>
          </p>
          <p className="text-xs text-[#7A7269]">
            Для открытия редактора в браузере переходите напрямую по адресу{' '}
            <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] text-[#1A1714]">
              /admin
            </code>{' '}
            — кнопка в подвале сайта скрыта от посетителей.
          </p>
        </div>
      </div>

      {isOwner && (
        <div
          data-testid="backup-restore-card"
          className="space-y-4 rounded-xl border border-[#E5DFD5] bg-white p-5"
        >
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Резервная копия содержимого</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#5C554D]">
              Сохраните все тексты, расписание, направления, залы, вечеринки, галерею, вопросы и
              соцсети в один JSON-файл. Пароли и учётные записи в копию не включаются.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadBackup}
              data-testid="download-backup-btn"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#1A1714] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#332E29] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Подготовка…' : 'Скачать копию (JSON)'}
            </button>

            <input
              ref={backupFileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleSelectBackupFile}
              data-testid="restore-backup-input"
              className="hidden"
            />
            <button
              type="button"
              disabled={restoring}
              onClick={() => backupFileRef.current?.click()}
              data-testid="restore-backup-btn"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#D8D0C5] bg-white px-4 py-2 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
            >
              <Upload className="h-4 w-4 text-[#B86005]" />
              Восстановить из файла
            </button>
          </div>

          {pendingBackup && (
            <div className="rounded-lg border border-[#E37A09]/40 bg-[#FFFDF9] p-3.5 text-xs text-[#4C453E]">
              <p className="font-semibold text-[#1A1714]">
                Выбран файл: <span className="font-mono">{pendingBackup.fileName}</span>
                {pendingBackup.exportedAt ? ` (от ${pendingBackup.exportedAt.slice(0, 10)})` : ''}
              </p>
              <p className="mt-1">
                Текущие тексты и карточки сайта будут заменены данными из этого файла. Аккаунты
                администраторов и журнал действий сохранятся.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={handleConfirmRestore}
                  data-testid="confirm-restore-btn"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#E37A09] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#B86005] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {restoring ? 'Восстановление…' : 'Подтвердить восстановление'}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setPendingBackup(null)}
                  className="min-h-9 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {currentUser?.envManaged ? (
        <div className="rounded-xl border border-[#E5DFD5] bg-white p-5 text-sm text-[#5C554D]">
          Пароль владельца сейчас задан через переменную окружения{' '}
          <code className="rounded bg-[#F3EFE8] px-1.5 py-0.5 font-mono text-xs text-[#1A1714]">
            ADMIN_PASSWORD
          </code>{' '}
          в файле <code className="rounded bg-[#F3EFE8] px-1 py-0.5 font-mono text-xs">.env</code>.
          Чтобы изменить его, обновите значение в <code className="font-mono text-xs">.env</code> и
          перезапустите сервер.
        </div>
      ) : (
        <form
          id="admin-password-form"
          onSubmit={handleChangePassword}
          className="space-y-4 rounded-xl border border-[#E5DFD5] bg-white p-5"
        >
          <h3 className="text-sm font-bold text-[#1A1714]">Сменить свой пароль</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="sec-current-pass" className={labelClass}>
                Текущий пароль
              </label>
              <input
                id="sec-current-pass"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={fieldClass}
                maxLength={128}
              />
            </div>
            <div>
              <label htmlFor="sec-new-pass" className={labelClass}>
                Новый пароль
              </label>
              <input
                id="sec-new-pass"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className={fieldClass}
                maxLength={128}
              />
            </div>
            <div>
              <label htmlFor="sec-confirm-pass" className={labelClass}>
                Повторите новый пароль
              </label>
              <input
                id="sec-confirm-pass"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={fieldClass}
                maxLength={128}
              />
            </div>
          </div>
        </form>
      )}

      {/* Reset defaults card (moved here from bottom bar so Save bar stays clean) */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-sm font-bold text-[#1A1714]">Сброс к исходным данным</h3>
          <p className="mt-0.5 text-xs text-[#5C554D]">
            Вернёт все тексты, расписание, залы, вечеринки и видимость разделов к исходному виду.
            Пользователи и журнал действий сохранятся.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {confirmReset ? (
            <>
              <button
                type="button"
                disabled={resetting}
                onClick={handleReset}
                className="min-h-9 rounded-lg bg-[#B42318] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#912018] disabled:opacity-50"
              >
                {resetting ? 'Сброс…' : 'Подтвердить сброс'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-9 rounded-lg border border-[#D8D0C5] px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
              >
                Отмена
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] px-3.5 py-1.5 text-xs font-semibold text-[#5C554D] hover:bg-[#F3EFE8]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Восстановить исходные тексты
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
