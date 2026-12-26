import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, RefreshCw, Search, X } from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { ApplicationStatus, IntakeApplicationRecord } from '../../data/cmsSchema';
import {
  ConfirmDeleteButton,
  SectionIntroEditor,
  fieldClass,
  type AdminTabProps,
} from './AdminSharedControls';

const STATUS_OPTIONS: ReadonlyArray<{ value: ApplicationStatus; label: string }> = [
  { value: 'new', label: 'Новая' },
  { value: 'contacted', label: 'Связались' },
  { value: 'enrolled', label: 'Записан(а)' },
  { value: 'archived', label: 'Архив' },
];

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: 'Новая',
  contacted: 'Связались',
  enrolled: 'Записан(а)',
  archived: 'Архив',
};

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  new: 'border-[#E37A09]/45 bg-[#FFF4E6] text-[#9A4E04]',
  contacted: 'border-[#C5D8F6] bg-[#EFF6FF] text-[#1D4ED8]',
  enrolled: 'border-[#BBF7D0] bg-[#EEF9EE] text-[#166534]',
  archived: 'border-[#D8D0C5] bg-[#F3EFE8] text-[#5C554D]',
};

function formatDateTimePerm(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Asia/Yekaterinburg',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function escapeCsvCell(raw: string): string {
  const clean = raw.replace(/\r?\n/g, ' ').trim();
  // Guard against CSV spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(clean) ? `'${clean}` : clean;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ApplicationsTab({
  onStatus,
  onFooterActionChange,
  onNewCountChange,
}: AdminTabProps & { onNewCountChange?: (count: number) => void }) {
  const { fetchApplications, updateApplication, deleteApplication } = useSiteContent();
  const [applications, setApplications] = useState<IntakeApplicationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | ApplicationStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchApplications();
      setApplications(list);
      setNoteDrafts((prev) => {
        const next = { ...prev };
        for (const item of list) {
          if (next[item.id] === undefined) {
            next[item.id] = item.adminNote;
          }
        }
        return next;
      });
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось загрузить заявки.');
    } finally {
      setLoading(false);
    }
  }, [fetchApplications, onStatus]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const counts = useMemo(() => {
    const acc = { all: applications.length, new: 0, contacted: 0, enrolled: 0, archived: 0 };
    for (const item of applications) {
      acc[item.status] += 1;
    }
    return acc;
  }, [applications]);

  useEffect(() => {
    onNewCountChange?.(counts.new);
  }, [counts.new, onNewCountChange]);

  const filtered = useMemo(() => {
    const byStatus =
      filter === 'all' ? applications : applications.filter((a) => a.status === filter);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return byStatus;
    return byStatus.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.contact.toLowerCase().includes(q) ||
        a.direction.toLowerCase().includes(q) ||
        a.comment.toLowerCase().includes(q) ||
        a.adminNote.toLowerCase().includes(q),
    );
  }, [applications, filter, searchQuery]);

  const handleStatusChange = async (id: string, nextStatus: ApplicationStatus) => {
    setBusyId(id);
    try {
      const list = await updateApplication(id, { status: nextStatus });
      setApplications(list);
      onStatus('success', `Статус заявки обновлён: «${STATUS_LABELS[nextStatus]}».`);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось обновить статус.');
    } finally {
      setBusyId(null);
    }
  };

  const handleNoteSave = async (item: IntakeApplicationRecord) => {
    const draft = (noteDrafts[item.id] ?? '').trim();
    if (draft === item.adminNote) return;
    setBusyId(item.id);
    try {
      const list = await updateApplication(item.id, { adminNote: draft });
      setApplications(list);
      onStatus('success', 'Заметка к заявке сохранена.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось сохранить заметку.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const list = await deleteApplication(id);
      setApplications(list);
      onStatus('success', 'Заявка удалена.');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось удалить заявку.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyContact = async (id: string, contact: string) => {
    try {
      await navigator.clipboard.writeText(contact);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      onStatus('error', 'Не удалось скопировать контакт в буфер обмена.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Дата',
      'Имя',
      'Контакт',
      'Направление',
      'Формат',
      'Комментарий',
      'Статус',
      'Заметка',
    ];
    const rows = filtered.map((item) => [
      formatDateTimePerm(item.createdAt),
      item.name,
      item.contact,
      item.direction,
      item.partnerMode === 'pair' ? 'С парой' : 'Один / одна',
      item.comment,
      STATUS_LABELS[item.status],
      item.adminNote,
    ]);
    const csv =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map((cell) => escapeCsvCell(cell)).join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `chattanooga-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <SectionIntroEditor
        sectionKey="signup"
        descriptionKey="signupDescription"
        descriptionLabel="Вводный текст в разделе «Записаться на новый набор»"
        active={true}
        onStatus={onStatus}
        onFooterActionChange={onFooterActionChange}
      />

      {/* Summary metrics & controls */}
      <div className="rounded-xl border border-[#E5DFD5] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">Заявки на новый набор</h3>
            <p className="mt-0.5 text-xs text-[#5C554D] tabular-nums">
              Всего: {counts.all} · Новых: {counts.new} · В работе: {counts.contacted} · Записаны:{' '}
              {counts.enrolled}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadApplications()}
              disabled={loading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Обновить
            </button>

            {filtered.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8]"
              >
                <Download className="h-3.5 w-3.5 text-[#B86005]" />
                Скачать CSV
              </button>
            )}
          </div>
        </div>

        {/* Filter & search bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F1EB] p-1">
            {(
              [
                { key: 'all', label: `Все (${counts.all})` },
                { key: 'new', label: `Новые (${counts.new})` },
                { key: 'contacted', label: `Связались (${counts.contacted})` },
                { key: 'enrolled', label: `Записаны (${counts.enrolled})` },
                { key: 'archived', label: `Архив (${counts.archived})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`min-h-8 rounded-md px-3 py-1 text-xs font-semibold tabular-nums transition-colors ${
                  filter === tab.key
                    ? 'bg-white text-[#1A1714] shadow-xs'
                    : 'text-[#5C554D] hover:text-[#1A1714]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E867C]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по имени, контакту…"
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

        {/* Applications list */}
        <div className="mt-4 space-y-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-[#7A7269]">Загружаем заявки…</p>
          ) : filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#D8D0C5] bg-[#FAF8F4] px-4 py-8 text-center text-sm text-[#7A7269]">
              {applications.length === 0
                ? 'Пока никто не оставил заявку. Как только кто-то заполнит форму на сайте, запись сразу появится здесь.'
                : searchQuery.trim()
                  ? `По запросу «${searchQuery.trim()}» заявок не найдено.`
                  : 'В этом статусе заявок сейчас нет.'}
            </p>
          ) : (
            filtered.map((item) => {
              const isBusy = busyId === item.id;
              const noteDraft = noteDrafts[item.id] ?? item.adminNote;
              const noteDirty = noteDraft.trim() !== item.adminNote;

              return (
                <article
                  key={item.id}
                  data-testid={`application-card-${item.id}`}
                  className="rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h4 className="text-base font-bold text-[#1A1714]">{item.name}</h4>
                        <span className="text-xs text-[#7A7269] tabular-nums">
                          {formatDateTimePerm(item.createdAt)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5C554D]">
                        <span className="font-semibold text-[#A65206]">{item.direction}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.partnerMode === 'pair' ? 'С парой' : 'Один / одна'}</span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="rounded-md border border-[#E5DFD5] bg-white px-2.5 py-1 text-sm font-medium text-[#1A1714]">
                          {item.contact}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyContact(item.id, item.contact)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#D8D0C5] bg-white px-2.5 py-1 text-xs font-semibold text-[#5C554D] transition-colors hover:border-[#1A1714] hover:text-[#1A1714]"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#15803D]" />
                              Скопировано
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Скопировать
                            </>
                          )}
                        </button>
                      </div>

                      {item.comment && (
                        <p className="mt-2.5 text-sm leading-relaxed text-[#433A32]">
                          {item.comment}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                      <select
                        aria-label={`Статус заявки от ${item.name}`}
                        value={item.status}
                        disabled={isBusy}
                        onChange={(e) =>
                          void handleStatusChange(item.id, e.target.value as ApplicationStatus)
                        }
                        className={`min-h-9 rounded-lg border px-2.5 py-1 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#E37A09]/30 disabled:opacity-50 ${STATUS_STYLES[item.status]}`}
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <ConfirmDeleteButton
                        disabled={isBusy}
                        onConfirm={() => handleDelete(item.id)}
                      />
                    </div>
                  </div>

                  {/* Admin note */}
                  <div className="mt-3 flex flex-col gap-2 border-t border-[#E5DFD5] pt-3 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={noteDraft}
                      maxLength={500}
                      disabled={isBusy}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleNoteSave(item);
                        }
                      }}
                      placeholder="Заметка администратора (например, «Написали в Telegram, ждём в четверг»)"
                      className={`${fieldClass} py-1.5 text-xs`}
                    />
                    {noteDirty && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleNoteSave(item)}
                        className="min-h-8 shrink-0 rounded-lg bg-[#1A1714] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#3A332C] disabled:opacity-50"
                      >
                        Сохранить заметку
                      </button>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
