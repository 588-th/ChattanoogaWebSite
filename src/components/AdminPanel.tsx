import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Database,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useSiteContent, type AdminTabKey } from '../context/SiteContentContext';
import type { SiteSectionKey } from '../data/cmsSchema';
import { ClubLogo } from './ClubLogo';
import { DirectionsTab, GeneralTab, ScheduleTab } from './admin/AdminPrimaryTabs';
import {
  EventsTab,
  FaqTab,
  GalleryTab,
  SecurityTab,
  SocialsTab,
  VenuesTab,
} from './admin/AdminSecondaryTabs';
import { AnalyticsTab } from './admin/AdminAnalyticsTab';
import { ApplicationsTab } from './admin/AdminApplicationsTab';
import { MediaLibraryTab } from './admin/AdminMediaLibraryTab';
import { AuditLogsTab, UsersTab } from './admin/AdminUsersAndAuditTabs';
import { fieldClass, labelClass, type AdminFooterAction } from './admin/AdminSharedControls';

const ADMIN_TABS: Array<{
  key: AdminTabKey;
  label: string;
  ownerOnly?: boolean;
  sectionKey?: SiteSectionKey;
}> = [
  { key: 'general', label: 'Основное' },
  { key: 'socials', label: 'Соцсети' },
  { key: 'directions', label: 'Танцы', sectionKey: 'intake' },
  { key: 'schedule', label: 'Расписание', sectionKey: 'schedule' },
  { key: 'venues', label: 'Залы', sectionKey: 'venues' },
  { key: 'events', label: 'Вечеринки', sectionKey: 'events' },
  { key: 'gallery', label: 'Галерея', sectionKey: 'gallery' },
  { key: 'media', label: 'Медиатека' },
  { key: 'faq', label: 'Вопросы', sectionKey: 'faq' },
  { key: 'applications', label: 'Заявки', sectionKey: 'signup' },
  { key: 'stats', label: 'Статистика' },
  { key: 'users', label: 'Пользователи', ownerOnly: true },
  { key: 'audit', label: 'Журнал' },
  { key: 'security', label: 'Доступ и БД' },
];

export function AdminPanel() {
  const {
    content,
    authReady,
    authStatus,
    currentUser,
    isAdmin,
    isOwner,
    adminPanelOpen,
    activeAdminTab,
    closeAdminPanel,
    setActiveAdminTab,
    setupOwner,
    signInWithCredentials,
    signOutUser,
  } = useSiteContent();

  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [footerAction, setFooterAction] = useState<AdminFooterAction | null>(null);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (!adminPanelOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAdminPanel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [adminPanelOpen, closeAdminPanel]);

  const handleStatus = useCallback((type: 'success' | 'error', text: string) => {
    setStatus({ type, text });
  }, []);

  const handleFooterActionChange = useCallback((action: AdminFooterAction | null) => {
    setFooterAction(action);
  }, []);

  if (!adminPanelOpen) return null;

  const visibleTabs = ADMIN_TABS.filter((tab) => !tab.ownerOnly || isOwner);
  const hiddenSet = new Set(content.siteConfig.hiddenSections);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (username.trim().length < 3) {
      handleStatus('error', 'Логин владельца должен содержать минимум 3 символа (латиница, цифры).');
      return;
    }
    if (password.trim().length < 6) {
      handleStatus('error', 'Пароль должен содержать не менее 6 символов.');
      return;
    }
    if (password !== confirmPassword) {
      handleStatus('error', 'Пароли не совпадают.');
      return;
    }
    setAuthBusy(true);
    try {
      await setupOwner(username.trim(), displayName.trim(), password);
      setUsername('');
      setDisplayName('');
      setPassword('');
      setConfirmPassword('');
      handleStatus('success', 'Аккаунт владельца создан и сохранён в SQLite.');
    } catch (err) {
      handleStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось создать аккаунт владельца.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (!username.trim()) {
      handleStatus('error', 'Введите логин.');
      return;
    }
    if (!password) {
      handleStatus('error', 'Введите пароль.');
      return;
    }
    setAuthBusy(true);
    try {
      await signInWithCredentials(username.trim(), password);
      setUsername('');
      setPassword('');
    } catch (err) {
      handleStatus(
        'error',
        err instanceof Error ? err.message : 'Не удалось выполнить вход.',
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const canSave = Boolean(footerAction && !footerAction.disabled && !footerAction.saving);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110E]/75 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Редактор сайта Chattanooga"
      onClick={closeAdminPanel}
    >
      <div
        data-testid="admin-panel-shell"
        className="flex h-[88vh] max-h-[880px] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#E5DFD5] bg-[#FAF8F4] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#E5DFD5] bg-white px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <ClubLogo
              logoUrl={content.siteConfig.logo}
              surface="light"
              alt={content.siteConfig.shortName}
              className="h-10 w-10 shrink-0"
              imgClassName="h-9 w-9 shrink-0 rounded-lg border border-[#E5DFD5] bg-white object-cover"
            />
            <div className="min-w-0">
              <h2 className="truncate font-display text-lg font-bold text-[#1A1714] sm:text-xl">
                Редактор сайта Chattanooga
              </h2>
              <p className="truncate text-xs text-[#7A7269]">
                {currentUser ? (
                  <span className="inline-flex items-center gap-1.5">
                    {isOwner && <Crown className="inline h-3.5 w-3.5 text-[#E37A09]" />}
                    <span>
                      {isOwner ? 'Владелец' : 'Администратор'} · @{currentUser.username} · SQLite (
                      {authStatus.dbPathLabel ?? 'data/chattanooga.sqlite'})
                    </span>
                  </span>
                ) : (
                  'Локальная база данных SQLite'
                )}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={async () => {
                  await signOutUser();
                  setFooterAction(null);
                  setStatus(null);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#5C554D] hover:bg-[#F3EFE8]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Выйти
              </button>
            )}
            <button
              type="button"
              onClick={closeAdminPanel}
              aria-label="Закрыть редактор"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5DFD5] text-[#1A1714] hover:bg-[#F3EFE8]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Status banner for unauthenticated login/setup forms */}
        {!isAdmin && status && (
          <div
            role="status"
            className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-2.5 text-xs font-medium sm:px-6 ${
              status.type === 'success'
                ? 'border-[#C8E6C9] bg-[#EEF9EE] text-[#1B5E20]'
                : 'border-[#F5C2C0] bg-[#FEF3F2] text-[#B42318]'
            }`}
          >
            <span className="flex items-center gap-2">
              {status.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0" />
              )}
              {status.text}
            </span>
            <button
              type="button"
              onClick={() => setStatus(null)}
              className="text-xs underline opacity-75 hover:opacity-100"
            >
              Скрыть
            </button>
          </div>
        )}

        {/* Body */}
        {!authReady ? (
          <div className="flex flex-1 items-center justify-center p-12 text-sm text-[#5C554D]">
            Проверяем подключение к базе…
          </div>
        ) : !isAdmin && !authStatus.configured ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-6 sm:p-10">
            <form
              onSubmit={handleSetupSubmit}
              data-testid="admin-setup-form"
              className="w-full max-w-md rounded-2xl border border-[#E5DFD5] bg-white p-7"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFF4E6] text-[#E37A09]">
                <KeyRound className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-center font-display text-2xl font-bold text-[#1A1714]">
                Создайте аккаунт владельца
              </h3>
              <p className="mt-2 text-center text-sm leading-relaxed text-[#5C554D]">
                Первый запуск: задайте ваш логин и пароль владельца. Только владелец сможет
                создавать и удалять других администраторов и просматривать общий журнал действий.
              </p>

              <div className="mt-5 space-y-3">
                <div>
                  <label htmlFor="admin-setup-username" className={labelClass}>
                    Логин владельца (латиница, цифры)
                  </label>
                  <input
                    id="admin-setup-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="например, owner"
                    className={fieldClass}
                    maxLength={32}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setup-display-name" className={labelClass}>
                    Имя (необязательно)
                  </label>
                  <input
                    id="admin-setup-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Владелец клуба"
                    className={fieldClass}
                    maxLength={60}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setup-password" className={labelClass}>
                    Пароль
                  </label>
                  <input
                    id="admin-setup-password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Минимум 6 символов"
                    className={fieldClass}
                    maxLength={128}
                  />
                </div>
                <div>
                  <label htmlFor="admin-setup-confirm" className={labelClass}>
                    Повторите пароль
                  </label>
                  <input
                    id="admin-setup-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Введите пароль ещё раз"
                    className={fieldClass}
                    maxLength={128}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                data-testid="admin-setup-submit"
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E37A09] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B86005] disabled:opacity-50"
              >
                <Database className="h-4 w-4" />
                {authBusy ? 'Создаём аккаунт…' : 'Создать владельца и войти'}
              </button>
            </form>
          </div>
        ) : !isAdmin ? (
          <div className="flex flex-1 items-center justify-center overflow-y-auto p-6 sm:p-10">
            <form
              onSubmit={handleLoginSubmit}
              data-testid="admin-login-form"
              className="w-full max-w-md rounded-2xl border border-[#E5DFD5] bg-white p-7"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFF4E6] text-[#E37A09]">
                <Database className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-center font-display text-2xl font-bold text-[#1A1714]">
                Вход для администратора
              </h3>
              <p className="mt-2 text-center text-sm leading-relaxed text-[#5C554D]">
                Введите ваш логин и пароль для редактирования материалов сайта. Все действия
                сохраняются в журнале.
              </p>

              <div className="mt-5 space-y-3.5">
                <div>
                  <label htmlFor="admin-login-username" className={labelClass}>
                    Логин
                  </label>
                  <input
                    id="admin-login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Введите логин"
                    className={fieldClass}
                    maxLength={32}
                  />
                </div>
                <div>
                  <label htmlFor="admin-login-password" className={labelClass}>
                    Пароль
                  </label>
                  <input
                    id="admin-login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Введите пароль"
                    className={fieldClass}
                    maxLength={128}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                data-testid="admin-login-submit"
                className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#E37A09] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#B86005] disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" />
                {authBusy ? 'Входим…' : 'Войти в редактор'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Admin tabs */}
            <div
              data-testid="admin-tab-bar"
              className="shrink-0 border-b border-[#E5DFD5] bg-white px-5 py-3 sm:px-6"
            >
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleTabs.map((tab) => {
                  const active = activeAdminTab === tab.key;
                  const sectionHidden = tab.sectionKey ? hiddenSet.has(tab.sectionKey) : false;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      data-testid={`admin-tab-${tab.key}`}
                      onClick={() => {
                        if (activeAdminTab !== tab.key) {
                          setFooterAction(null);
                          setActiveAdminTab(tab.key);
                        }
                        setStatus(null);
                      }}
                      title={sectionHidden ? 'Раздел сейчас скрыт с сайта' : undefined}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#1A1714] text-white'
                          : sectionHidden
                            ? 'text-[#9A9187] hover:bg-[#F3EFE8] hover:text-[#1A1714]'
                            : 'text-[#5C554D] hover:bg-[#F3EFE8] hover:text-[#1A1714]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {sectionHidden && (
                        <EyeOff
                          className={`h-3 w-3 ${active ? 'text-[#F29F3D]' : 'text-[#B86005]'}`}
                          aria-label="Скрыт с сайта"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {status && (
              <div
                role="status"
                className={`flex shrink-0 items-center justify-between gap-3 border-b px-5 py-2.5 text-xs font-medium sm:px-6 ${
                  status.type === 'success'
                    ? 'border-[#C8E6C9] bg-[#EEF9EE] text-[#1B5E20]'
                    : 'border-[#F5C2C0] bg-[#FEF3F2] text-[#B42318]'
                }`}
              >
                <span className="flex items-center gap-2">
                  {status.type === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                  )}
                  {status.text}
                </span>
                <button
                  type="button"
                  onClick={() => setStatus(null)}
                  className="text-xs underline opacity-75 hover:opacity-100"
                >
                  Скрыть
                </button>
              </div>
            )}

            <div
              data-testid="admin-scroll-body"
              className="flex-1 overflow-y-scroll px-5 py-5 sm:px-6 sm:py-6"
            >
              {activeAdminTab === 'general' && (
                <GeneralTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'socials' && (
                <SocialsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'directions' && (
                <DirectionsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'schedule' && (
                <ScheduleTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'venues' && (
                <VenuesTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'events' && (
                <EventsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'gallery' && (
                <GalleryTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'media' && (
                <MediaLibraryTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'faq' && (
                <FaqTab onStatus={handleStatus} onFooterActionChange={handleFooterActionChange} />
              )}
              {activeAdminTab === 'applications' && (
                <ApplicationsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'stats' && (
                <AnalyticsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'users' && isOwner && (
                <UsersTab onStatus={handleStatus} onFooterActionChange={handleFooterActionChange} />
              )}
              {activeAdminTab === 'audit' && (
                <AuditLogsTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
              {activeAdminTab === 'security' && (
                <SecurityTab
                  onStatus={handleStatus}
                  onFooterActionChange={handleFooterActionChange}
                />
              )}
            </div>

            {/* Always-visible sticky Save bar pinned at the bottom of the modal */}
            <div
              data-testid="admin-sticky-footer"
              className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD5] bg-white px-5 py-3 shadow-[0_-4px_16px_rgba(26,23,20,0.05)] sm:px-6"
            >
              <div className="flex min-w-0 items-center gap-2 text-xs text-[#6E665D]">
                {footerAction?.dirty && (
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#E37A09]"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">
                  {footerAction?.hint ??
                    'Все изменения сохраняются в SQLite и фиксируются в журнале.'}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                {footerAction?.onCancel && (
                  <button
                    type="button"
                    disabled={footerAction.saving}
                    onClick={footerAction.onCancel}
                    data-testid="admin-sticky-cancel-btn"
                    className="min-h-10 rounded-lg border border-[#D8D0C5] bg-white px-4 py-2 text-xs font-semibold text-[#5C554D] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
                  >
                    {footerAction.cancelLabel ?? 'Отмена'}
                  </button>
                )}

                <button
                  type={footerAction?.formId ? 'submit' : 'button'}
                  form={footerAction?.formId}
                  onClick={footerAction?.formId ? undefined : footerAction?.onClick}
                  disabled={!canSave}
                  data-testid="admin-sticky-save-btn"
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#E37A09] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B86005] disabled:cursor-not-allowed disabled:bg-[#E5DFD5] disabled:text-[#8E867C]"
                >
                  <Save className="h-4 w-4" />
                  {footerAction?.saving
                    ? 'Сохранение…'
                    : (footerAction?.label ?? 'Сохранить')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
