import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { MediaLibraryItem } from '../../services/apiService';
import {
  ConfirmDeleteButton,
  formatBytesShort,
  prepareImageDataUrl,
  type AdminTabProps,
} from './AdminSharedControls';

type MediaFilter = 'all' | 'upload' | 'builtin' | 'unused';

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
  const { fetchMediaLibrary, uploadMediaFile, deleteMediaFile } = useSiteContent();
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [totalUploadedBytes, setTotalUploadedBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
        setUploadedCount(res.uploadedCount);
        setTotalUploadedBytes(res.totalUploadedBytes);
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

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    setUploading(true);
    let successCount = 0;
    const errors: string[] = [];

    try {
      for (const file of fileList) {
        try {
          const prepared = await prepareImageDataUrl(file);
          await uploadMediaFile(prepared.dataUrl);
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
            ? 'Файл загружен и добавлен в медиатеку.'
            : `Загружено файлов в медиатеку: ${successCount}.`,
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

  const handleDelete = async (item: MediaLibraryItem) => {
    setBusyFile(item.id);
    try {
      const res = await deleteMediaFile(item.id);
      setItems(res.items);
      setUploadedCount(res.uploadedCount);
      setTotalUploadedBytes(res.totalUploadedBytes);
      onStatus('success', `Файл ${item.label} удалён из медиатеки.`);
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
    let builtin = 0;
    let unused = 0;
    for (const item of items) {
      if (item.source === 'builtin') builtin += 1;
      if (item.usedIn.length === 0) unused += 1;
    }
    return {
      all: items.length,
      upload: uploadedCount,
      builtin,
      unused,
    };
  }, [items, uploadedCount]);

  const filteredItems = useMemo(() => {
    if (filter === 'upload') return items.filter((i) => i.source === 'upload');
    if (filter === 'builtin') return items.filter((i) => i.source === 'builtin');
    if (filter === 'unused') return items.filter((i) => i.usedIn.length === 0);
    return items;
  }, [items, filter]);

  const filterButtons: Array<{ key: MediaFilter; label: string; count: number }> = [
    { key: 'all', label: 'Все', count: counts.all },
    { key: 'upload', label: 'Загруженные с ПК', count: counts.upload },
    { key: 'builtin', label: 'Встроенные', count: counts.builtin },
    { key: 'unused', label: 'Неиспользуемые', count: counts.unused },
  ];

  return (
    <div className="space-y-5" data-testid="admin-media-library-tab">
      {/* Header & upload action */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#E5DFD5] bg-white p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-bold text-[#1A1714]">
            Медиатека клуба
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#5C554D]">
            Здесь хранятся все встроенные фотографии и изображения, загруженные с компьютера
            (JPG, PNG, WebP и SVG). Новые загрузки из любых разделов автоматически попадают сюда.
            Чистка медиатеки выполняется только вручную.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#6E665D]">
            <span>
              Всего файлов:{' '}
              <strong className="font-semibold text-[#1A1714]">{counts.all}</strong>
            </span>
            <span>
              Загружено с ПК:{' '}
              <strong className="font-semibold text-[#1A1714]">{uploadedCount}</strong>
              {totalUploadedBytes > 0 && ` (${formatBytesShort(totalUploadedBytes)})`}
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
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#E37A09] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B86005] disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploading ? 'Загрузка…' : 'Загрузить с ПК'}
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {filterButtons.map((btn) => {
          const active = filter === btn.key;
          return (
            <button
              key={btn.key}
              type="button"
              onClick={() => setFilter(btn.key)}
              data-testid={`media-filter-${btn.key}`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#1A1714] bg-[#1A1714] text-white'
                  : 'border-[#D8D0C5] bg-white text-[#5C554D] hover:border-[#1A1714] hover:text-[#1A1714]'
              }`}
            >
              <span>{btn.label}</span>
              <span
                className={`text-[11px] ${
                  active ? 'text-[#F29F3D]' : 'text-[#8E867C]'
                }`}
              >
                {btn.count}
              </span>
            </button>
          );
        })}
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
            В этой категории пока нет изображений
          </p>
          <p className="mt-1 text-xs text-[#6E665D]">
            Загрузите файлы с компьютера кнопкой «Загрузить с ПК» или переключите фильтр.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const isSvg = item.url.toLowerCase().endsWith('.svg');
            const isWhiteLogo = item.url === '/assets/LogoWhite.svg';
            const isUsed = item.usedIn.length > 0;
            const dateLabel = formatMediaDate(item.createdAt);

            return (
              <div
                key={item.id}
                data-testid={`media-card-${item.id}`}
                className="flex flex-col overflow-hidden rounded-xl border border-[#E5DFD5] bg-white"
              >
                {/* Thumbnail */}
                <div
                  className={`relative aspect-[16/10] w-full overflow-hidden border-b border-[#EFEAE2] ${
                    isWhiteLogo ? 'bg-[#201813] p-5' : isSvg ? 'bg-[#F5F1EB] p-5' : 'bg-[#F3EFE8]'
                  }`}
                >
                  <img
                    src={item.url}
                    alt={item.label}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full ${isSvg ? 'object-contain' : 'object-cover'}`}
                  />
                  <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                    <span className="rounded bg-[#1A1714]/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-xs">
                      {item.format}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        item.source === 'upload'
                          ? 'bg-[#FFF4E6] text-[#B86005]'
                          : 'bg-white/90 text-[#4F4840]'
                      }`}
                    >
                      {item.source === 'upload' ? 'С ПК' : 'Встроенный'}
                    </span>
                  </div>
                </div>

                {/* Details */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div className="space-y-1.5">
                    <p className="truncate text-sm font-semibold text-[#1A1714]" title={item.label}>
                      {item.label}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[#7A7269]" title={item.url}>
                      {item.url}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#6E665D]">
                      {item.bytes > 0 && <span>{formatBytesShort(item.bytes)}</span>}
                      {dateLabel && <span>{dateLabel}</span>}
                    </div>

                    {isUsed ? (
                      <div className="rounded-lg bg-[#F5F8F4] px-2.5 py-1.5 text-[11px] leading-snug text-[#275A2D]">
                        <span className="font-semibold">Используется:</span>{' '}
                        {item.usedIn.join(', ')}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#8E867C]">Сейчас не используется на сайте</p>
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
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8]"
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

                    {item.deletable ? (
                      <ConfirmDeleteButton
                        disabled={busyFile === item.id}
                        onConfirm={() => handleDelete(item)}
                      />
                    ) : (
                      <span className="text-[11px] text-[#8E867C]">Системный файл</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
