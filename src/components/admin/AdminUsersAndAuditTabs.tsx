import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Crown,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  UserPlus,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import type { AuditLogEntry, PublicAdminUser } from '../../services/apiService';
import {
  ConfirmDeleteButton,
  fieldClass,
  labelClass,
  type AdminTabProps,
} from './AdminSharedControls';

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function formatTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return DATE_TIME_FORMATTER.format(date);
}

export function UsersTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { isOwner, listAdminUsers, createAdminUser, deleteAdminUser, resetAdminUserPassword } =
    useSiteContent();
  const [users, setUsers] = useState<PublicAdminUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetSaving, setResetSaving] = useState(false);

  const handleCancelReset = useCallback(() => {
    setResetUserId(null);
    setResetPassword('');
  }, []);

  const hasCreateInput =
    username.trim().length > 0 || displayName.trim().length > 0 || password.length > 0;

  useEffect(() => {
    if (!isOwner) {
      onFooterActionChange(null);
      return;
    }
    if (resetUserId) {
      const target = users.find((u) => u.id === resetUserId);
      onFooterActionChange({
        formId: 'admin-reset-user-pw-form',
        label: 'Сохранить пароль',
        saving: resetSaving,
        disabled: resetPassword.length === 0,
        dirty: resetPassword.length > 0,
        hint: `Сброс пароля для @${target?.username ?? 'пользователя'}.`,
        onCancel: handleCancelReset,
      });
      return;
    }
    onFooterActionChange({
      formId: 'admin-create-user-form',
      label: 'Создать администратора',
      saving: creating,
      disabled: !hasCreateInput,
      dirty: hasCreateInput,
      hint: hasCreateInput
        ? 'Нажмите «Создать администратора», чтобы добавить учётную запись.'
        : 'Заполните форму выше, чтобы создать нового администратора.',
    });
  }, [
    isOwner,
    resetUserId,
    resetPassword,
    resetSaving,
    creating,
    hasCreateInput,
    users,
    onFooterActionChange,
    handleCancelReset,
  ]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const next = await listAdminUsers();
      setUsers(next);
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось загрузить список админов.');
    } finally {
      setLoading(false);
    }
  }, [listAdminUsers, onStatus]);

  useEffect(() => {
    if (isOwner) {
      void loadUsers();
    }
  }, [isOwner, loadUsers]);

  if (!isOwner) {
    return (
      <div className="rounded-xl border border-[#E5DFD5] bg-white p-6 text-sm text-[#5C554D]">
        Управлять списком администраторов может только владелец сайта.
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim().length < 3) {
      onStatus('error', 'Логин должен содержать минимум 3 символа (латиница, цифры).');
      return;
    }
    if (password.trim().length < 6) {
      onStatus('error', 'Пароль должен содержать минимум 6 символов.');
      return;
    }
    setCreating(true);
    try {
      const updated = await createAdminUser({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      });
      setUsers(updated);
      onStatus('success', `Администратор «${username.trim().toLowerCase()}» создан.`);
      setUsername('');
      setDisplayName('');
      setPassword('');
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось создать пользователя.');
    } finally {
      setCreating(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent, user: PublicAdminUser) => {
    e.preventDefault();
    if (resetPassword.trim().length < 6) {
      onStatus('error', 'Новый пароль должен содержать минимум 6 символов.');
      return;
    }
    setResetSaving(true);
    try {
      await resetAdminUserPassword(user.id, resetPassword);
      setResetUserId(null);
      setResetPassword('');
      onStatus(
        'success',
        `Пароль администратора «${user.username}» обновлён, прежние сессии завершены.`,
      );
    } catch (err) {
      onStatus('error', err instanceof Error ? err.message : 'Не удалось сбросить пароль.');
    } finally {
      setResetSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-[#E5DFD5] bg-[#FAF8F4] p-4">
        <Crown className="mt-0.5 h-5 w-5 shrink-0 text-[#E37A09]" />
        <div className="space-y-1 text-sm text-[#4C453E]">
          <p className="font-semibold text-[#1A1714]">Управление администраторами (только владелец)</p>
          <p className="text-xs leading-relaxed text-[#5C554D]">
            Создавайте отдельные учётные записи для редакторов клуба. Они смогут редактировать
            материалы сайта, но не смогут добавлять или удалять пользователей. Все их действия
            записываются в журнал.
          </p>
        </div>
      </div>

      {/* Create admin form */}
      <form
        id="admin-create-user-form"
        onSubmit={handleCreate}
        data-testid="create-admin-form"
        className="space-y-4 rounded-xl border border-[#E5DFD5] bg-white p-5"
      >
        <h3 className="flex items-center gap-2 text-sm font-bold text-[#1A1714]">
          <UserPlus className="h-4 w-4 text-[#E37A09]" />
          Добавить администратора
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="new-admin-username" className={labelClass}>
              Логин (латиница, цифры)
            </label>
            <input
              id="new-admin-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="например, anna"
              className={fieldClass}
              maxLength={32}
            />
          </div>
          <div>
            <label htmlFor="new-admin-display-name" className={labelClass}>
              Имя / подпись (необязательно)
            </label>
            <input
              id="new-admin-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Анна Островская"
              className={fieldClass}
              maxLength={60}
            />
          </div>
          <div>
            <label htmlFor="new-admin-password" className={labelClass}>
              Пароль (от 6 символов)
            </label>
            <input
              id="new-admin-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Минимум 6 символов"
              className={fieldClass}
              maxLength={128}
            />
          </div>
        </div>
      </form>

      {/* Users list */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1A1714]">Учётные записи ({users.length})</h3>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Обновить
          </button>
        </div>

        {loading ? (
          <div className="rounded-xl border border-[#E5DFD5] bg-white p-6 text-center text-sm text-[#7A7269]">
            Загрузка пользователей…
          </div>
        ) : (
          users.map((user) => {
            const isOwnerRow = user.role === 'owner';
            const isResetting = resetUserId === user.id;

            return (
              <div
                key={user.id}
                data-testid={`admin-user-row-${user.username}`}
                className="rounded-xl border border-[#E5DFD5] bg-white p-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#1A1714]">
                        @{user.username}
                      </span>
                      {user.displayName && user.displayName !== user.username && (
                        <span className="text-sm text-[#5C554D]">{user.displayName}</span>
                      )}
                      {isOwnerRow ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FFF4E6] px-2 py-0.5 text-[11px] font-semibold text-[#B86005]">
                          <Crown className="h-3 w-3" />
                          Владелец
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-[#F3EFE8] px-2 py-0.5 text-[11px] font-semibold text-[#5C554D]">
                          <Shield className="h-3 w-3" />
                          Администратор
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#7A7269]">
                      Создан: {formatTimestamp(user.createdAt)} · Последний вход:{' '}
                      {formatTimestamp(user.lastLoginAt)}
                    </p>
                  </div>

                  {!isOwnerRow && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setResetUserId(isResetting ? null : user.id);
                          setResetPassword('');
                        }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Сбросить пароль
                      </button>
                      <ConfirmDeleteButton
                        onConfirm={async () => {
                          try {
                            const updated = await deleteAdminUser(user.id);
                            setUsers(updated);
                            if (resetUserId === user.id) handleCancelReset();
                            onStatus('success', `Администратор «${user.username}» удалён.`);
                          } catch (err) {
                            onStatus(
                              'error',
                              err instanceof Error ? err.message : 'Не удалось удалить пользователя.',
                            );
                          }
                        }}
                      />
                    </div>
                  )}
                </div>

                {isResetting && (
                  <form
                    id="admin-reset-user-pw-form"
                    onSubmit={(e) => handleResetPassword(e, user)}
                    className="mt-3 border-t border-[#EFECE6] pt-3"
                  >
                    <label className={labelClass}>Новый пароль для @{user.username}</label>
                    <input
                      type="password"
                      autoComplete="new-password"
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      placeholder="Минимум 6 символов (сохраните кнопкой снизу)"
                      className={fieldClass}
                      maxLength={128}
                    />
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function getAuditBadgeStyle(action: string): string {
  if (
    action.includes('failed') ||
    action === 'security.forbidden' ||
    action.endsWith('.delete')
  ) {
    return 'bg-[#FEF3F2] text-[#B42318]';
  }
  if (action === 'audit.rollback') {
    return 'bg-[#EEF4FF] text-[#1D4ED8]';
  }
  if (action.endsWith('.hide') || action === 'site_config.sections') {
    return 'bg-[#FFF4E6] text-[#B86005]';
  }
  if (action.endsWith('.create') || action.endsWith('.show')) {
    return 'bg-[#EEF9EE] text-[#1B5E20]';
  }
  return 'bg-[#F3EFE8] text-[#5C554D]';
}

export function AuditLogsTab({ onStatus, onFooterActionChange }: AdminTabProps) {
  const { isOwner, currentUser, listAuditLogs, rollbackAuditLog, listAdminUsers } =
    useSiteContent();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [usernames, setUsernames] = useState<string[]>([]);
  const [filterUsername, setFilterUsername] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmRollbackId, setConfirmRollbackId] = useState<number | null>(null);
  const [rollingBackId, setRollingBackId] = useState<number | null>(null);

  useEffect(() => {
    onFooterActionChange({
      label: 'Сохранить',
      disabled: true,
      hint: 'Записи журнала нельзя удалять, но любую правку контента можно откатить кнопкой «Откатить».',
    });
  }, [onFooterActionChange]);

  const loadLogs = useCallback(
    async (selectedUsername: string) => {
      setLoading(true);
      try {
        const next = await listAuditLogs({
          limit: 250,
          username: isOwner && selectedUsername ? selectedUsername : undefined,
        });
        setLogs(next);
      } catch (err) {
        onStatus('error', err instanceof Error ? err.message : 'Не удалось загрузить журнал.');
      } finally {
        setLoading(false);
      }
    },
    [isOwner, listAuditLogs, onStatus],
  );

  useEffect(() => {
    void loadLogs(filterUsername);
  }, [filterUsername, loadLogs]);

  useEffect(() => {
    if (!isOwner) return;
    void listAdminUsers()
      .then((list) => setUsernames(list.map((u) => u.username)))
      .catch(() => {
        // Ignore optional filter list error
      });
  }, [isOwner, listAdminUsers]);

  const availableSections = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((entry) => {
      if (entry.section) set.add(entry.section);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (filterSection && entry.section !== filterSection) return false;
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.section.toLowerCase().includes(q) ||
        entry.actorUsername.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q)
      );
    });
  }, [logs, filterSection, searchQuery]);

  const handleRollback = async (entry: AuditLogEntry) => {
    setRollingBackId(entry.id);
    try {
      const updatedLogs = await rollbackAuditLog(
        entry.id,
        isOwner && filterUsername ? filterUsername : undefined,
      );
      setLogs(updatedLogs);
      setConfirmRollbackId(null);
      onStatus('success', `Изменение #${entry.id} откачено. Содержимое сайта обновлено.`);
    } catch (err) {
      onStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось откатить выбранное изменение.',
      );
    } finally {
      setRollingBackId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="flex items-start gap-2.5">
          <ScrollText className="mt-0.5 h-5 w-5 shrink-0 text-[#E37A09]" />
          <div>
            <h3 className="text-sm font-bold text-[#1A1714]">
              {isOwner
                ? 'Журнал действий всех администраторов'
                : `Журнал ваших действий (@${currentUser?.username ?? ''})`}
            </h3>
            <p className="text-xs text-[#5C554D]">
              Фиксируются все входы, скрытие и показ разделов, правки полей, удаления, смена порядка
              и попытки доступа без прав.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadLogs(filterUsername)}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#5C554D] hover:bg-[#F3EFE8]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Обновить
        </button>
      </div>

      {/* Filters bar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E867C]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Поиск по действию, разделу или имени…"
            data-testid="audit-search-input"
            className="w-full rounded-lg border border-[#D8D0C5] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1A1714] placeholder:text-[#9A9187] focus:border-[#E37A09] focus:outline-none"
          />
        </div>

        <select
          aria-label="Фильтр по разделу"
          data-testid="audit-section-filter"
          value={filterSection}
          onChange={(e) => setFilterSection(e.target.value)}
          className="rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1714] focus:border-[#E37A09] focus:outline-none"
        >
          <option value="">Все разделы</option>
          {availableSections.map((sec) => (
            <option key={sec} value={sec}>
              {sec}
            </option>
          ))}
        </select>

        {isOwner && usernames.length > 0 && (
          <select
            aria-label="Фильтр по администратору"
            value={filterUsername}
            onChange={(e) => setFilterUsername(e.target.value)}
            className="rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1714] focus:border-[#E37A09] focus:outline-none"
          >
            <option value="">Все пользователи</option>
            {usernames.map((u) => (
              <option key={u} value={u}>
                @{u}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-[#E5DFD5] bg-white p-8 text-center text-sm text-[#7A7269]">
          Загрузка журнала…
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-xl border border-[#E5DFD5] bg-white p-8 text-center text-sm text-[#7A7269]">
          Подходящих записей не найдено.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5DFD5] bg-white">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5DFD5] bg-[#F3EFE8] text-[#5C554D]">
                <th className="px-3.5 py-2.5 font-semibold">Время</th>
                <th className="px-3.5 py-2.5 font-semibold">Пользователь</th>
                <th className="px-3.5 py-2.5 font-semibold">Раздел</th>
                <th className="px-3.5 py-2.5 font-semibold">Действие</th>
                <th className="px-3.5 py-2.5 text-right font-semibold">Откат</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]" data-testid="audit-log-rows">
              {filteredLogs.map((entry) => {
                const isConfirming = confirmRollbackId === entry.id;
                const isRollingBack = rollingBackId === entry.id;

                return (
                  <tr key={entry.id} className="hover:bg-[#FAF8F4]">
                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-[11px] text-[#7A7269]">
                      {formatTimestamp(entry.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5">
                      <span className="font-mono font-semibold text-[#1A1714]">
                        @{entry.actorUsername}
                      </span>
                      {entry.actorRole === 'owner' && (
                        <span className="ml-1.5 rounded bg-[#FFF4E6] px-1.5 py-0.5 text-[10px] font-semibold text-[#B86005]">
                          владелец
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2.5">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-medium ${getAuditBadgeStyle(entry.action)}`}
                      >
                        {entry.section}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-[#1A1714]">{entry.summary}</td>
                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                      {entry.rolledBackAt ? (
                        <span
                          title={`Откатил @${entry.rolledBackBy ?? '—'} · ${formatTimestamp(entry.rolledBackAt)}`}
                          className="inline-flex items-center rounded bg-[#F3EFE8] px-2 py-1 text-[11px] font-medium text-[#7A7269]"
                        >
                          Откачено
                        </span>
                      ) : entry.canRollback ? (
                        isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isRollingBack}
                              data-testid={`confirm-rollback-${entry.id}`}
                              onClick={() => void handleRollback(entry)}
                              className="rounded-lg bg-[#B85A06] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#9E4C05] disabled:opacity-50"
                            >
                              {isRollingBack ? 'Откат…' : 'Точно откатить'}
                            </button>
                            <button
                              type="button"
                              disabled={isRollingBack}
                              onClick={() => setConfirmRollbackId(null)}
                              className="rounded-lg border border-[#D8D0C5] bg-white px-2 py-1 text-[11px] font-medium text-[#5C554D] hover:bg-[#F3EFE8] disabled:opacity-50"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={rollingBackId !== null}
                            data-testid={`rollback-btn-${entry.id}`}
                            onClick={() => setConfirmRollbackId(entry.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D8D0C5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1A1714] transition-colors hover:border-[#E37A09] hover:bg-[#FFF8F0] hover:text-[#B85A06] disabled:opacity-50"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            Откатить
                          </button>
                        )
                      ) : (
                        <span className="text-[#B5ACA1]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
