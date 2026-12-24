import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { CLUB_MEDIA_PRESETS, type SiteConfigData, type SiteSectionKey } from '../../data/cmsSchema';
import { useSiteContent } from '../../context/SiteContentContext';

export interface AdminFooterAction {
  formId?: string;
  onClick?: () => void;
  label: string;
  saving?: boolean;
  disabled?: boolean;
  dirty?: boolean;
  hint?: string;
  onCancel?: () => void;
  cancelLabel?: string;
}

export interface AdminTabProps {
  onStatus: (type: 'success' | 'error', text: string) => void;
  onFooterActionChange: (action: AdminFooterAction | null) => void;
}

export const fieldClass =
  'w-full rounded-lg border border-[#D8D0C5] bg-white px-3.5 py-2.5 text-sm text-[#1A1714] placeholder:text-[#9A9187] focus:border-[#E37A09] focus:outline-none focus:ring-2 focus:ring-[#E37A09]/20';

export const labelClass = 'block text-xs font-semibold text-[#5C554D] mb-1.5';

export function SectionIntroEditor({
  sectionKey,
  descriptionKey,
  descriptionLabel,
  eyebrowKey,
  eyebrowLabel,
  active,
  onStatus,
  onFooterActionChange,
}: {
  sectionKey: SiteSectionKey;
  descriptionKey: keyof Pick<
    SiteConfigData,
    | 'intakeDescription'
    | 'scheduleDescription'
    | 'venuesDescription'
    | 'eventsDescription'
    | 'galleryDescription'
    | 'faqDescription'
  >;
  descriptionLabel: string;
  eyebrowKey?: 'scheduleEyebrow';
  eyebrowLabel?: string;
  active: boolean;
  onStatus: (type: 'success' | 'error', text: string) => void;
  onFooterActionChange: (action: AdminFooterAction | null) => void;
}) {
  const { content, updateSiteConfig } = useSiteContent();
  const [description, setDescription] = useState(content.siteConfig[descriptionKey]);
  const [eyebrow, setEyebrow] = useState(eyebrowKey ? content.siteConfig[eyebrowKey] : '');
  const [saving, setSaving] = useState(false);

  const serverDescription = content.siteConfig[descriptionKey];
  const serverEyebrow = eyebrowKey ? content.siteConfig[eyebrowKey] : '';
  const isHidden = content.siteConfig.hiddenSections.includes(sectionKey);

  useEffect(() => {
    setDescription(serverDescription);
    if (eyebrowKey) {
      setEyebrow(serverEyebrow);
    }
  }, [serverDescription, serverEyebrow, eyebrowKey]);

  const dirty =
    description !== serverDescription || (eyebrowKey ? eyebrow !== serverEyebrow : false);

  useEffect(() => {
    if (!active) return;
    onFooterActionChange({
      formId: 'admin-section-intro-form',
      label: 'Сохранить описание',
      saving,
      disabled: !dirty,
      dirty,
      hint: dirty
        ? 'Описание раздела изменено — нажмите «Сохранить описание».'
        : 'Порядок и видимость карточек сохраняются сразу.',
    });
  }, [active, dirty, saving, onFooterActionChange]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSiteConfig({
        ...content.siteConfig,
        [descriptionKey]: description,
        ...(eyebrowKey ? { [eyebrowKey]: eyebrow } : {}),
      });
      onStatus('success', 'Описание раздела сохранено.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось сохранить описание.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      id="admin-section-intro-form"
      onSubmit={handleSave}
      className="space-y-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4"
    >
      {isHidden && (
        <div className="flex items-center gap-2 rounded-lg border border-[#E37A09]/35 bg-[#FFF4E6] px-3 py-2 text-xs font-medium text-[#9A4E04]">
          <EyeOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            Этот раздел сейчас скрыт с сайта. Показать его обратно можно во вкладке «Основное».
          </span>
        </div>
      )}
      {eyebrowKey && eyebrowLabel && (
        <div>
          <label className={labelClass}>{eyebrowLabel}</label>
          <input
            type="text"
            value={eyebrow}
            onChange={(e) => setEyebrow(e.target.value)}
            maxLength={140}
            className={fieldClass}
          />
        </div>
      )}
      <div>
        <label className={labelClass}>{descriptionLabel}</label>
        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={600}
          className={fieldClass}
        />
      </div>
    </form>
  );
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_DIMENSION = 1800;
const DIRECT_PASS_MAX_BYTES = 350 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Не удалось прочитать файл.'));
      }
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Файл не является корректным изображением.'));
    img.src = src;
  });
}

async function prepareImageDataUrl(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Выберите изображение в формате JPG, PNG или WebP.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Исходный файл слишком большой (максимум 15 МБ).');
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  // Preserve small, appropriately sized images as-is without recompression
  if (
    img.naturalWidth <= MAX_DIMENSION &&
    img.naturalHeight <= MAX_DIMENSION &&
    file.size <= DIRECT_PASS_MAX_BYTES
  ) {
    return rawDataUrl;
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl;
  ctx.drawImage(img, 0, 0, width, height);

  if (file.type === 'image/png') {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length < 3_500_000) return pngUrl;
  }
  const targetMime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  return canvas.toDataURL(targetMime, 0.85);
}

export function moveItemInList<T extends { id: string }>(
  items: T[],
  index: number,
  delta: -1 | 1,
): string[] | null {
  const target = index + delta;
  if (index < 0 || target < 0 || index >= items.length || target >= items.length) {
    return null;
  }
  const ids = items.map((item) => item.id);
  const [moved] = ids.splice(index, 1);
  ids.splice(target, 0, moved);
  return ids;
}

export function ReorderButtons({
  isFirst,
  isLast,
  onMovePrev,
  onMoveNext,
  disabled,
  orientation = 'horizontal',
  itemLabel = 'элемент',
}: {
  isFirst: boolean;
  isLast: boolean;
  onMovePrev: () => void;
  onMoveNext: () => void;
  disabled?: boolean;
  orientation?: 'horizontal' | 'vertical';
  itemLabel?: string;
}) {
  const PrevIcon = orientation === 'vertical' ? ArrowUp : ArrowLeft;
  const NextIcon = orientation === 'vertical' ? ArrowDown : ArrowRight;
  const prevTitle = orientation === 'vertical' ? `Поднять ${itemLabel} выше` : `Сдвинуть ${itemLabel} левее`;
  const nextTitle = orientation === 'vertical' ? `Опустить ${itemLabel} ниже` : `Сдвинуть ${itemLabel} правее`;

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Изменить порядок">
      <button
        type="button"
        disabled={disabled || isFirst}
        onClick={onMovePrev}
        title={prevTitle}
        aria-label={prevTitle}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8D0C5] bg-white text-[#1A1714] transition-colors hover:bg-[#F3EFE8] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <PrevIcon className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        disabled={disabled || isLast}
        onClick={onMoveNext}
        title={nextTitle}
        aria-label={nextTitle}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8D0C5] bg-white text-[#1A1714] transition-colors hover:bg-[#F3EFE8] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <NextIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function VisibilityToggleButton({
  isVisible,
  disabled,
  onToggle,
  testId,
}: {
  isVisible: boolean;
  disabled?: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      data-testid={testId}
      title={isVisible ? 'Скрыть с сайта (перевести в черновик)' : 'Показать на сайте'}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
        isVisible
          ? 'border-[#D8D0C5] bg-white text-[#1A1714] hover:bg-[#F3EFE8]'
          : 'border-[#E37A09]/40 bg-[#FFF4E6] text-[#B86005] hover:bg-[#FFE9CC]'
      }`}
    >
      {isVisible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
      {isVisible ? 'На сайте' : 'Скрыто'}
    </button>
  );
}

export function MediaUrlField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const { uploadMediaFile } = useSiteContent();
  const [showPresets, setShowPresets] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedOk, setUploadedOk] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError(null);
    setUploadedOk(false);
    setUploading(true);
    try {
      const prepared = await prepareImageDataUrl(file);
      const url = await uploadMediaFile(prepared);
      onChange(url);
      setShowPresets(false);
      setUploadedOk(true);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось загрузить файл.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#5C554D]">{label}</label>
        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            data-testid="media-upload-input"
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            data-testid="media-upload-btn"
            className="inline-flex items-center gap-1 rounded-md border border-[#D8D0C5] bg-white px-2.5 py-1 text-xs font-semibold text-[#1A1714] transition-colors hover:border-[#1A1714] hover:bg-[#F3EFE8] disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E37A09]" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-[#B86005]" />
            )}
            {uploading ? 'Загрузка…' : 'Загрузить с ПК'}
          </button>
          <button
            type="button"
            onClick={() => setShowPresets((prev) => !prev)}
            className="text-xs font-medium text-[#B86005] underline decoration-[#B86005]/40 underline-offset-4 hover:text-[#E37A09]"
          >
            {showPresets ? 'Скрыть фото клуба' : 'Выбрать из фото клуба'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="h-11 w-14 shrink-0 overflow-hidden rounded-md border border-[#E5DFD5] bg-[#F3EFE8]">
          {value ? (
            <img
              src={value}
              alt="Превью"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : null}
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => {
            setUploadedOk(false);
            setUploadError(null);
            onChange(e.target.value);
          }}
          placeholder="https://..., /uploads/... или /assets/aistudio/..."
          className={fieldClass}
        />
      </div>

      {uploadedOk && (
        <p className="mt-1.5 text-xs font-medium text-[#15803D]">
          Фотография загружена на сервер. Не забудьте нажать «Сохранить».
        </p>
      )}
      {uploadError && (
        <p className="mt-1.5 text-xs font-medium text-[#B42318]">{uploadError}</p>
      )}

      {showPresets && (
        <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-2.5 sm:grid-cols-4">
          {CLUB_MEDIA_PRESETS.map((preset) => {
            const selected = value === preset.src;
            return (
              <button
                key={preset.src}
                type="button"
                onClick={() => {
                  onChange(preset.src);
                  setShowPresets(false);
                  setUploadedOk(false);
                  setUploadError(null);
                }}
                className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition-colors ${
                  selected
                    ? 'border-[#E37A09] bg-[#FFF4E6]'
                    : 'border-[#E5DFD5] bg-white hover:border-[#1A1714]'
                }`}
              >
                <img
                  src={preset.src}
                  alt={preset.label}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded object-cover"
                />
                <span className="line-clamp-2 text-[11px] font-medium leading-tight text-[#1A1714]">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ConfirmDeleteButton({
  onConfirm,
  disabled,
  label = 'Удалить',
}: {
  onConfirm: () => Promise<void> | void;
  disabled?: boolean;
  label?: string;
}) {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={async () => {
            setConfirming(false);
            await onConfirm();
          }}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#B42318] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#912018] disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          Точно удалить
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => setConfirming(false)}
          className="inline-flex min-h-9 items-center rounded-lg border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
        >
          Отмена
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setConfirming(true)}
      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#E5D3D1] bg-white px-3 py-1.5 text-xs font-semibold text-[#B42318] transition-colors hover:bg-[#FEF3F2] disabled:opacity-50"
    >
      <Trash2 className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
