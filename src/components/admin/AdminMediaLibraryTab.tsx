import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Image as ImageIcon,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { MediaLibraryItem } from '../../services/apiService';
import {
  ConfirmDeleteButton,
  formatBytesShort,
  prepareImageDataUrl,
  type AdminTabProps,
} from './AdminSharedControls';

type MediaFilter = 'all' | 'unused';

const MEDIA_BATCH_SIZE = 24;

function formatMediaDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MediaLibraryTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { fetchMediaLibrary, uploadMediaFile, renameMediaFile, deleteMediaFile } =
    useSiteContent();
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(MEDIA_BATCH_SIZE);
  const [isDragging, setIsDragging] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingUrl, setRenamingUrl] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    onFooterActionChange(null);
  }, [onFooterActionChange]);

  const loadMedia = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetchMediaLibrary();
        setItems(res.items);
      } catch (err) {
        onStatus(
          'error',
          err instanceof Error ? err.message : 'Не удалось загрузить медиатеку.',
        );
      } finally {
        setLoading(false);
      }
    },
    [fetchMediaLibrary, onStatus],
  );

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  useEffect(() => {
    setVisibleLimit(MEDIA_BATCH_SIZE);
  }, [filter, searchQuery]);

  const processUploadedFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;

    setUploading(true);
    let successCount = 0;
    const errors: string[] = [];

    try {
      for (const file of fileList) {
        try {
          const prepared = await prepareImageDataUrl(file);
          await uploadMediaFile(prepared.dataUrl, file.name);
          successCount += 1;
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Ошибка загрузки';
          errors.push(`${file.name}: ${reason}`);
        }
      }

      await loadMedia(true);

      if (successCount > 0 && errors.length === 0) {
        onStatus(
          'success',
          successCount === 1
            ? 'Изображение добавлено в медиатеку.'
            : `Добавлено изображений в медиатеку: ${successCount}.`,
        );
      } else if (successCount > 0 && errors.length > 0) {
        onStatus(
          'error',
          `Загружено: ${successCount}, с ошибкой: ${errors.length} (${errors[0]}).`,
        );
      } else if (errors.length > 0) {
        onStatus('error', errors[0]);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    await processUploadedFiles(fileList);
  };

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      void processUploadedFiles(files);
    }
  };

  const startRename = (item: MediaLibraryItem) => {
    setRenamingUrl(item.url);
    setRenameDraft(item.label);
  };

  const cancelRename = () => {
    setRenamingUrl(null);
    setRenameDraft('');
  };

  const commitRename = async (item: MediaLibraryItem) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      onStatus('error', 'Название изображения не может быть пустым.');
      return;
    }
    if (trimmed === item.label) {
      cancelRename();
      return;
    }

    setSavingRename(true);
    try {
      const res = await renameMediaFile(item.url, trimmed);
      setItems(res.items);
      cancelRename();
      onStatus('success', `Название изменено на «${trimmed}».`);
    } catch (err) {
      onStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось изменить название изображения.',
      );
    } finally {
      setSavingRename(false);
    }
  };

  const handleDelete = async (item: MediaLibraryItem) => {
    setBusyFile(item.id);
    try {
      const res = await deleteMediaFile(item.id);
      setItems(res.items);
      if (renamingUrl === item.url) {
        cancelRename();
      }
      onStatus('success', `Изображение «${item.label}» удалено из медиатеки.`);
    } catch (err) {
      onStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось удалить файл.',
      );
    } finally {
      setBusyFile(null);
    }
  };

  const handleCopyUrl = async (item: MediaLibraryItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    } catch {
      onStatus('error', `Не удалось скопировать. Адрес файла: ${item.url}`);
    }
  };

  const counts = useMemo(() => {
    let unused = 0;
    for (const item of items) {
      if (item.usedIn.length === 0) unused += 1;
    }
    return {
      all: items.length,
      unused,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const base =
      filter === 'unused' ? items.filter((i) => i.usedIn.length === 0) : items;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.url.toLowerCase().includes(q) ||
        i.usedIn.some((u) => u.toLowerCase().includes(q)),
    );
  }, [items, filter, searchQuery]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleLimit),
    [filteredItems, visibleLimit],
  );
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);

  const filterButtons: Array<{ key: MediaFilter; label: string; count: number }> = [
    { key: 'all', label: 'Все изображения', count: counts.all },
    { key: 'unused', label: 'Неиспользуемые', count: counts.unused },
  ];

  return (
    <div className="space-y-5" data-testid="admin-media-library-tab">
      {/* Header & upload dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!isDragging) setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setIsDragging(false);
        }}
        onDrop={handleDropFiles}
        className={`flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4 transition-colors sm:p-5 ${
          isDragging
            ? 'border-dashed border-[#E37A09] bg-[#FFF4E6]'
            : 'border-[#E5DFD5] bg-white'
        }`}
      >
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-bold text-[#1A1714]">
            {isDragging ? 'Отпустите файлы для загрузки в медиатеку' : 'Библиотека изображений'}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#5C554D]">
            Единая медиатека сайта: перетащите сюда фото (JPG, PNG, WebP, SVG) или загрузите с
            компьютера. Название любого изображения можно изменить — оно автоматически подставится
            в галерее, если для кадра не задана своя подпись.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#6E665D]">
            <span>
              Всего изображений:{' '}
              <strong className="font-semibold tabular-nums text-[#1A1714]">{counts.all}</strong>
            </span>
            <span>
              Не используются на сайте:{' '}
              <strong className="font-semibold tabular-nums text-[#1A1714]">
                {counts.unused}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,image/svg+xml,.svg"
            onChange={handleUploadFiles}
            data-testid="media-library-upload-input"
            className="hidden"
          />
          <button
            type="button"
            disabled={loading || uploading}
            onClick={() => void loadMedia()}
            title="Обновить список"
            aria-label="Обновить список"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8D0C5] bg-white text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            data-testid="media-library-upload-btn"
            className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#E37A09] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B86005] disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploading ? 'Загрузка…' : 'Загрузить фото'}
          </button>
        </div>
      </div>

      {/* Filter & search bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = filter === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => setFilter(btn.key)}
                data-testid={`media-filter-${btn.key}`}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#1A1714] bg-[#1A1714] text-white'
                    : 'border-[#D8D0C5] bg-white text-[#5C554D] hover:border-[#1A1714] hover:text-[#1A1714]'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    active ? 'text-[#F29F3D]' : 'text-[#8E867C]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E867C]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по названию или разделу…"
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

      {/* Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#E5DFD5] bg-white py-14 text-sm text-[#6E665D]">
          <Loader2 className="h-4 w-4 animate-spin text-[#E37A09]" />
          Загружаем медиатеку…
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D8D0C5] bg-white px-6 py-12 text-center">
          <ImageIcon className="h-8 w-8 text-[#B5ACA1]" />
          <p className="mt-3 text-sm font-semibold text-[#1A1714]">
            {searchQuery.trim()
              ? `По запросу «${searchQuery.trim()}» ничего не найдено`
              : filter === 'unused'
                ? 'Все изображения сейчас используются на сайте'
                : 'В медиатеке пока нет изображений'}
          </p>
          <p className="mt-1 text-xs text-[#6E665D]">
            Загрузите файлы кнопкой «Загрузить фото» или сбросьте фильтр.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => {
              const isSvg = item.url.toLowerCase().endsWith('.svg');
              const isWhiteLogo = item.url === '/assets/LogoWhite.svg';
              const isUsed = item.usedIn.length > 0;
              const isRenaming = renamingUrl === item.url;
              const dateLabel = formatMediaDate(item.createdAt);
              const metaParts = [
                item.format.toUpperCase(),
                item.bytes > 0 ? formatBytesShort(item.bytes) : null,
                dateLabel,
              ].filter(Boolean);

              return (
                <div
                  key={item.id}
                  data-testid={`media-card-${item.id}`}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E5DFD5] bg-white"
                >
                  {/* Clean, unobstructed thumbnail */}
                  <div
                    className={`aspect-[16/10] w-full overflow-hidden border-b border-[#EFEAE2] ${
                      isWhiteLogo ? 'bg-[#201813] p-5' : isSvg ? 'bg-[#F5F1EB] p-5' : 'bg-[#F3EFE8]'
                    }`}
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className={`h-full w-full ${isSvg ? 'object-contain' : 'object-cover'}`}
                    />
                  </div>

                  {/* Details */}
                  <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                    <div className="space-y-1.5">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void commitRename(item);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelRename();
                              }
                            }}
                            disabled={savingRename}
                            maxLength={160}
                            aria-label="Новое название изображения"
                            data-testid={`media-rename-input-${item.id}`}
                            className="min-w-0 flex-1 rounded-md border border-[#E37A09] bg-white px-2 py-1 text-xs font-medium text-[#1A1714] focus:outline-none focus:ring-2 focus:ring-[#E37A09]/25"
                          />
                          <button
                            type="submit"
                            disabled={savingRename}
                            title="Сохранить название"
                            aria-label="Сохранить название"
                            data-testid={`media-rename-save-${item.id}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#E37A09] text-white transition-colors hover:bg-[#B86005] disabled:opacity-50"
                          >
                            {savingRename ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Check className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={savingRename}
                            onClick={cancelRename}
                            title="Отмена"
                            aria-label="Отменить переименование"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#D8D0C5] bg-white text-[#5C554D] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-2">
                          <p
                            onDoubleClick={() => startRename(item)}
                            className="min-w-0 flex-1 truncate text-sm font-semibold text-[#1A1714]"
                            title={`${item.label} (нажмите на карандаш, чтобы переименовать)`}
                          >
                            {item.label}
                          </p>
                          <button
                            type="button"
                            onClick={() => startRename(item)}
                            title="Переименовать"
                            aria-label={`Переименовать «${item.label}»`}
                            data-testid={`media-rename-btn-${item.id}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-transparent text-[#6E665D] transition-colors hover:border-[#D8D0C5] hover:bg-[#F3EFE8] hover:text-[#1A1714]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      <p
                        className="truncate text-[11px] tabular-nums text-[#6E665D]"
                        title={item.url}
                      >
                        {metaParts.join(' · ')}
                      </p>

                      {isUsed ? (
                        <div className="rounded-lg bg-[#F5F8F4] px-2.5 py-1.5 text-[11px] leading-snug text-[#275A2D]">
                          <span className="font-semibold">Используется:</span>{' '}
                          {item.usedIn.join(', ')}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#8E867C]">
                          Сейчас не используется на сайте
                        </p>
                      )}

                      {item.deletable && isUsed && (
                        <p className="flex items-start gap-1 text-[11px] text-[#9A4E04]">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>Если удалить этот файл, изображение пропадёт в указанных блоках.</span>
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EAE0] pt-2.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(item)}
                        className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8]"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#15803D]" />
                            Скопировано
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5 text-[#6E665D]" />
                            Копировать URL
                          </>
                        )}
                      </button>

                      {item.deletable && (
                        <ConfirmDeleteButton
                          disabled={busyFile === item.id}
                          onConfirm={() => handleDelete(item)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {remainingCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DFD5] bg-white px-4 py-3">
              <span className="text-xs tabular-nums text-[#6E665D]">
                Показано {visibleItems.length} из {filteredItems.length}
              </span>
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + MEDIA_BATCH_SIZE)}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#1A1714] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#1A1714] hover:text-white"
              >
                Показать ещё {Math.min(MEDIA_BATCH_SIZE, remainingCount)}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
