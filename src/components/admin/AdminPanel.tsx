import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Crown,
  Database,
  Eye,
  EyeOff,
  FolderOpen,
  HelpCircle,
  History,
  Images,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  MapPin,
  Music,
  Save,
  Share2,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useSiteContent, type AdminTabKey } from '../../context/SiteContentContext';
import type { SiteSectionKey } from '../../data/cmsSchema';
import { ClubLogo } from '../common/ClubLogo';
import { DirectionsTab, GeneralTab, ScheduleTab } from './AdminPrimaryTabs';
import {
  EventsTab,
  FaqTab,
  GalleryTab,
  SecurityTab,
  SocialsTab,
  VenuesTab,
} from './AdminSecondaryTabs';
import { AnalyticsTab } from './AdminAnalyticsTab';
import { ApplicationsTab } from './AdminApplicationsTab';
import { MediaLibraryTab } from './AdminMediaLibraryTab';
import { AuditLogsTab, UsersTab } from './AdminUsersAndAuditTabs';
import { fieldClass, labelClass, type AdminFooterAction } from './AdminSharedControls';

interface AdminTabMeta {
  key: AdminTabKey;
  label: string;
  subtitle: string;
  group: 'content' | 'club' | 'manage';
  icon: LucideIcon;
  ownerOnly?: boolean;
  sectionKey?: SiteSectionKey;
}

const ADMIN_TAB_GROUPS: ReadonlyArray<{ key: AdminTabMeta['group']; label: string }> = [
  { key: 'content', label: 'Контент сайта' },
  { key: 'club', label: 'Работа клуба' },
  { key: 'manage', label: 'Управление' },
];

const ADMIN_TABS: ReadonlyArray<AdminTabMeta> = [
  {
    key: 'general',
    label: 'Основное',
    subtitle: 'Название, первый экран, фото, полоса анонса и видимость разделов',
    group: 'content',
    icon: SlidersHorizontal,
  },
  {
    key: 'directions',
    label: 'Танцы',
    subtitle: 'Направления набора, даты старта и карточки преподавателей',
    group: 'content',
    icon: Music,
    sectionKey: 'intake',
  },
  {
    key: 'schedule',
    label: 'Расписание',
    subtitle: 'Сетка занятий и регулярных вечеринок по дням недели',
    group: 'content',
    icon: CalendarDays,
    sectionKey: 'schedule',
  },
  {
    key: 'venues',
    label: 'Залы',
    subtitle: 'Адреса студий, дни проведения и ссылки на карты',
    group: 'content',
    icon: MapPin,
    sectionKey: 'venues',
  },
  {
    key: 'events',
    label: 'Вечеринки',
    subtitle: 'Регулярные вечера, опен-эйры и крупные события клуба',
    group: 'content',
    icon: Sparkles,
    sectionKey: 'events',
  },
  {
    key: 'gallery',
    label: 'Галерея',
    subtitle: 'Фотографии и иллюстрации в разделе «Атмосфера и наши вечера»',
    group: 'content',
    icon: Images,
    sectionKey: 'gallery',
  },
  {
    key: 'faq',
    label: 'Вопросы',
    subtitle: 'Ответы на частые вопросы новичков перед первым занятием',
    group: 'content',
    icon: HelpCircle,
    sectionKey: 'faq',
  },
  {
    key: 'socials',
    label: 'Соцсети',
    subtitle: 'Ссылки на ВКонтакте, Telegram и другие площадки в шапке и подвале',
    group: 'content',
    icon: Share2,
  },
  {
    key: 'applications',
    label: 'Заявки',
    subtitle: 'Анкеты с формы записи, статусы обработки и экспорт в CSV',
    group: 'club',
    icon: Inbox,
    sectionKey: 'signup',
  },
  {
    key: 'media',
    label: 'Медиатека',
    subtitle: 'Все загруженные фотографии и встроенные файлы клуба',
    group: 'club',
    icon: FolderOpen,
  },
  {
    key: 'stats',
    label: 'Статистика',
    subtitle: 'Посещения, клики по контактам и популярные разделы',
    group: 'club',
    icon: BarChart3,
  },
  {
    key: 'users',
    label: 'Пользователи',
    subtitle: 'Администраторы редактора и сброс паролей',
    group: 'manage',
    icon: Users,
    ownerOnly: true,
  },
  {
    key: 'audit',
    label: 'Журнал',
    subtitle: 'История всех изменений сайта и действий администраторов',
    group: 'manage',
    icon: History,
  },
  {
    key: 'security',
    label: 'Доступ и БД',
    subtitle: 'Смена пароля, резервная копия JSON и восстановление',
    group: 'manage',
    icon: Shield,
  },
];

type PendingNav = { type: 'tab'; tab: AdminTabKey } | { type: 'close' };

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
    fetchApplications,
    updateSiteConfig,
  } = useSiteContent();

  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [footerAction, setFooterAction] = useState<AdminFooterAction | null>(null);
  const [pendingNav, setPendingNav] = useState<PendingNav | null>(null);
  const [newAppsCount, setNewAppsCount] = useState<number>(0);
  const [unhidingSection, setUnhidingSection] = useState(false);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const canSave = Boolean(footerAction && !footerAction.disabled && !footerAction.saving);

  const triggerCurrentSave = useCallback(() => {
    if (!footerAction || footerAction.disabled || footerAction.saving) return;
    if (footerAction.formId) {
      const formEl = document.getElementById(footerAction.formId);
      if (formEl instanceof HTMLFormElement) {
        formEl.requestSubmit();
      }
    } else if (footerAction.onClick) {
      footerAction.onClick();
    }
  }, [footerAction]);

  const requestClose = useCallback(() => {
    if (isAdmin && footerAction?.dirty) {
      setPendingNav({ type: 'close' });
      return;
    }
    setPendingNav(null);
    closeAdminPanel();
  }, [isAdmin, footerAction?.dirty, closeAdminPanel]);

  const requestTabSwitch = useCallback(
    (nextTab: AdminTabKey) => {
      if (activeAdminTab === nextTab) {
        setPendingNav(null);
        return;
      }
      if (footerAction?.dirty) {
        setPendingNav({ type: 'tab', tab: nextTab });
        return;
      }
      setPendingNav(null);
      setFooterAction(null);
      setStatus(null);
      setActiveAdminTab(nextTab);
    },
    [activeAdminTab, footerAction?.dirty, setActiveAdminTab],
  );

  const confirmDiscardAndProceed = () => {
    const target = pendingNav;
    setPendingNav(null);
    setFooterAction(null);
    setStatus(null);
    if (!target) return;
    if (target.type === 'close') {
      closeAdminPanel();
    } else {
      setActiveAdminTab(target.tab);
    }
  };

  // Clear pending guard automatically if the form becomes clean (e.g., user clicked Save)
  useEffect(() => {
    if (!footerAction?.dirty && pendingNav) {
      setPendingNav(null);
    }
  }, [footerAction?.dirty, pendingNav]);

  // Reset scroll position to top when switching tabs
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activeAdminTab]);

  // Auto-dismiss success status notifications after 4.5s
  useEffect(() => {
    if (!status || status.type !== 'success') return;
    const timer = window.setTimeout(() => {
      setStatus((prev) => (prev === status ? null : prev));
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [status]);

  // Fetch unread ("new") applications count quietly when opening the admin panel
  useEffect(() => {
    if (!adminPanelOpen || !isAdmin) return;
    let cancelled = false;
    fetchApplications()
      .then((list) => {
        if (!cancelled) {
          setNewAppsCount(list.filter((item) => item.status === 'new').length);
        }
      })
      .catch(() => {
        // Non-blocking badge fetch
      });
    return () => {
      cancelled = true;
    };
  }, [adminPanelOpen, isAdmin, fetchApplications]);

  // Lock body scroll + handle Escape and Ctrl/Cmd+S shortcuts
  useEffect(() => {
    if (!adminPanelOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingNav) {
          setPendingNav(null);
        } else {
          requestClose();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        if (isAdmin) {
          e.preventDefault();
          triggerCurrentSave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [adminPanelOpen, isAdmin, pendingNav, requestClose, triggerCurrentSave]);

  const handleStatus = useCallback((type: 'success' | 'error', text: string) => {
    setStatus({ type, text });
  }, []);

  const handleFooterActionChange = useCallback((action: AdminFooterAction | null) => {
    setFooterAction(action);
  }, []);

  const handleNewAppsCountChange = useCallback((count: number) => {
    setNewAppsCount(count);
  }, []);

  const tabCounts = useMemo<Partial<Record<AdminTabKey, number>>>(
    () => ({
      directions: content.directions.length,
      schedule: content.scheduleSlots.length,
      venues: content.venues.length,
      events: content.events.length,
      gallery: content.galleryItems.length,
      faq: content.faqItems.length,
      socials: content.socialLinks.length,
      applications: newAppsCount,
    }),
    [
      content.directions.length,
      content.scheduleSlots.length,
      content.venues.length,
      content.events.length,
      content.galleryItems.length,
      content.faqItems.length,
      content.socialLinks.length,
      newAppsCount,
    ],
  );

  if (!adminPanelOpen) return null;

  const visibleTabs = ADMIN_TABS.filter((tab) => !tab.ownerOnly || isOwner);
  const hiddenSet = new Set(content.siteConfig.hiddenSections);
  const activeTabMeta = visibleTabs.find((t) => t.key === activeAdminTab) ?? visibleTabs[0];
  const activeSectionHidden = activeTabMeta?.sectionKey
    ? hiddenSet.has(activeTabMeta.sectionKey)
    : false;

  const handleQuickUnhide = async (sectionKey: SiteSectionKey) => {
    setUnhidingSection(true);
    try {
      await updateSiteConfig({
        ...content.siteConfig,
        hiddenSections: content.siteConfig.hiddenSections.filter((k) => k !== sectionKey),
      });
      handleStatus('success', 'Раздел снова отображается на сайте.');
    } catch (err) {
      handleStatus('error', err instanceof Error ? err.message : 'Не удалось показать раздел.');
    } finally {
      setUnhidingSection(false);
    }
  };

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

  const pendingTargetLabel =
    pendingNav?.type === 'tab'
      ? (visibleTabs.find((t) => t.key === pendingNav.tab)?.label ?? 'другой раздел')
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110E]/75 p-0 backdrop-blur-sm sm:p-4 lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Редактор сайта Chattanooga"
      onClick={requestClose}
    >
      <div
        data-testid="admin-panel-shell"
        className="flex h-[100dvh] w-full max-w-[1240px] flex-col overflow-hidden border-[#E5DFD5] bg-[#FAF8F4] shadow-2xl sm:h-[92vh] sm:max-h-[960px] sm:rounded-2xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E5DFD5] bg-white px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <ClubLogo
              logoUrl={content.siteConfig.logo}
              surface="light"
              alt={content.siteConfig.shortName}
              className="h-9 w-9 shrink-0"
              imgClassName="h-8 w-8 shrink-0 rounded-lg border border-[#E5DFD5] bg-white object-cover"
            />
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-bold text-[#1A1714] sm:text-lg">
                Редактор сайта {content.siteConfig.shortName}
              </h2>
              <p className="truncate text-xs text-[#7A7269]">
                {currentUser ? (
                  <span className="inline-flex items-center gap-1.5">
                    {isOwner && <Crown className="inline h-3.5 w-3.5 text-[#E37A09]" />}
                    <span>
                      {isOwner ? 'Владелец' : 'Администратор'} · @{currentUser.username}
                    </span>
                  </span>
                ) : (
                  'Управление контентом клуба'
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
                  setPendingNav(null);
                  setStatus(null);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D8D0C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#5C554D] transition-colors hover:bg-[#F3EFE8] hover:text-[#1A1714]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Выйти</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label="Закрыть редактор"
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5DFD5] px-2.5 py-1.5 text-xs font-semibold text-[#1A1714] transition-colors hover:bg-[#F3EFE8]"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">На сайт</span>
            </button>
          </div>
        </header>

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
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {/* Sidebar on desktop, horizontal scrollable bar on mobile */}
            <nav
              data-testid="admin-tab-bar"
              aria-label="Разделы редактора"
              className="shrink-0 overflow-x-auto border-b border-[#E5DFD5] bg-[#F4F0E8] px-3 py-2.5 md:w-60 md:overflow-x-hidden md:overflow-y-auto md:border-b-0 md:border-r md:px-3 md:py-4"
            >
              <div className="flex items-center gap-1 md:flex-col md:items-stretch md:gap-5">
                {ADMIN_TAB_GROUPS.map((group) => {
                  const groupTabs = visibleTabs.filter((tab) => tab.group === group.key);
                  if (groupTabs.length === 0) return null;
                  return (
                    <div
                      key={group.key}
                      className="flex items-center gap-1 md:flex-col md:items-stretch md:gap-0.5"
                    >
                      <p className="hidden px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A8177] md:block">
                        {group.label}
                      </p>
                      {groupTabs.map((tab) => {
                        const active = activeAdminTab === tab.key;
                        const sectionHidden = tab.sectionKey ? hiddenSet.has(tab.sectionKey) : false;
                        const Icon = tab.icon;
                        const count = tabCounts[tab.key];
                        const isUnreadApps = tab.key === 'applications' && (count ?? 0) > 0;

                        return (
                          <button
                            key={tab.key}
                            type="button"
                            data-testid={`admin-tab-${tab.key}`}
                            onClick={() => requestTabSwitch(tab.key)}
                            title={sectionHidden ? 'Раздел сейчас скрыт с сайта' : undefined}
                            className={`group flex min-h-9 shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors md:w-full ${
                              active
                                ? 'bg-[#1A1714] text-white'
                                : sectionHidden
                                  ? 'text-[#8E867C] hover:bg-[#EAE4D9] hover:text-[#1A1714]'
                                  : 'text-[#4F4840] hover:bg-[#EAE4D9] hover:text-[#1A1714]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  active
                                    ? 'text-[#F29F3D]'
                                    : sectionHidden
                                      ? 'text-[#A39A90]'
                                      : 'text-[#7A7269] group-hover:text-[#1A1714]'
                                }`}
                              />
                              <span className="truncate">{tab.label}</span>
                            </span>

                            <span className="flex shrink-0 items-center gap-1.5">
                              {sectionHidden && (
                                <EyeOff
                                  className={`h-3.5 w-3.5 ${
                                    active ? 'text-[#F29F3D]' : 'text-[#B86005]'
                                  }`}
                                  aria-label="Скрыт с сайта"
                                />
                              )}
                              {isUnreadApps ? (
                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                                    active
                                      ? 'bg-[#E37A09] text-white'
                                      : 'bg-[#FFF0DC] text-[#A65206]'
                                  }`}
                                  title={`Новых заявок: ${count}`}
                                >
                                  {count}
                                </span>
                              ) : typeof count === 'number' && tab.key !== 'applications' ? (
                                <span
                                  className={`text-[11px] font-medium tabular-nums ${
                                    active ? 'text-white/65' : 'text-[#8E867C]'
                                  }`}
                                >
                                  {count}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </nav>

            {/* Right workspace column */}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              {/* Active section title header */}
              {activeTabMeta && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] bg-white/80 px-5 py-3 sm:px-6">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#1A1714] sm:text-base">
                      {activeTabMeta.label}
                    </h3>
                    <p className="truncate text-xs text-[#7A7269]">{activeTabMeta.subtitle}</p>
                  </div>
                  {activeSectionHidden && activeTabMeta.sectionKey && (
                    <button
                      type="button"
                      disabled={unhidingSection}
                      onClick={() => void handleQuickUnhide(activeTabMeta.sectionKey!)}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E37A09]/40 bg-[#FFF4E6] px-2.5 py-1 text-xs font-semibold text-[#9A4E04] transition-colors hover:bg-[#FFE9CC] disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {unhidingSection ? 'Включаем…' : 'Раздел скрыт · Показать'}
                    </button>
                  )}
                </div>
              )}

              {/* Unsaved changes guard banner */}
              {pendingNav && (
                <div
                  role="alert"
                  data-testid="admin-unsaved-guard"
                  className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#E37A09]/35 bg-[#FFF4E6] px-5 py-2.5 text-xs text-[#7A3B03] sm:px-6"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-[#E37A09]" />
                    {pendingNav.type === 'close'
                      ? 'Есть несохранённые изменения. Закрыть редактор без сохранения?'
                      : `Есть несохранённые изменения. Перейти в «${pendingTargetLabel}» без сохранения?`}
                  </span>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingNav(null)}
                      className="min-h-8 rounded-lg border border-[#D8D0C5] bg-white px-2.5 py-1 text-xs font-semibold text-[#1A1714] hover:bg-[#F3EFE8]"
                    >
                      Остаться
                    </button>
                    {canSave && (
                      <button
                        type="button"
                        onClick={() => {
                          setPendingNav(null);
                          triggerCurrentSave();
                        }}
                        className="min-h-8 rounded-lg bg-[#E37A09] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#B86005]"
                      >
                        Сохранить сейчас
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={confirmDiscardAndProceed}
                      className="min-h-8 rounded-lg border border-[#E5C2BE] bg-white px-2.5 py-1 text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2]"
                    >
                      {pendingNav.type === 'close' ? 'Закрыть без сохранения' : 'Перейти без сохранения'}
                    </button>
                  </div>
                </div>
              )}

              {/* Status toast banner */}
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
                    className="shrink-0 text-xs underline opacity-75 hover:opacity-100"
                  >
                    Скрыть
                  </button>
                </div>
              )}

              {/* Main scrollable tab body */}
              <div
                ref={scrollBodyRef}
                data-testid="admin-scroll-body"
                className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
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
                    onNewCountChange={handleNewAppsCountChange}
                  />
                )}
                {activeAdminTab === 'stats' && (
                  <AnalyticsTab
                    onStatus={handleStatus}
                    onFooterActionChange={handleFooterActionChange}
                  />
                )}
                {activeAdminTab === 'users' && isOwner && (
                  <UsersTab
                    onStatus={handleStatus}
                    onFooterActionChange={handleFooterActionChange}
                  />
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

              {/* Sticky Save bar (shown when active tab has a form/save action) */}
              {footerAction && (
                <div
                  data-testid="admin-sticky-footer"
                  className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5DFD5] bg-white px-4 py-3 shadow-[0_-4px_16px_rgba(26,23,20,0.05)] sm:px-6"
                >
                  <div className="flex min-w-0 items-center gap-2 text-xs">
                    <span
                      className={`truncate ${
                        footerAction.dirty ? 'font-semibold text-[#9A4E04]' : 'text-[#6E665D]'
                      }`}
                    >
                      {footerAction.hint ??
                        'Все изменения сохраняются в базе данных и фиксируются в журнале.'}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    {footerAction.onCancel && (
                      <button
                        type="button"
                        disabled={footerAction.saving}
                        onClick={footerAction.onCancel}
                        data-testid="admin-sticky-cancel-btn"
                        className="min-h-10 whitespace-nowrap rounded-lg border border-[#D8D0C5] bg-white px-4 py-2 text-xs font-semibold text-[#5C554D] transition-colors hover:bg-[#F3EFE8] disabled:opacity-50"
                      >
                        {footerAction.cancelLabel ?? 'Отмена'}
                      </button>
                    )}

                    <button
                      type={footerAction.formId ? 'submit' : 'button'}
                      form={footerAction.formId}
                      onClick={footerAction.formId ? undefined : footerAction.onClick}
                      disabled={!canSave}
                      data-testid="admin-sticky-save-btn"
                      className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-[#E37A09] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#B86005] disabled:cursor-not-allowed disabled:bg-[#E5DFD5] disabled:text-[#8E867C]"
                    >
                      <Save className="h-4 w-4" />
                      <span>
                        {footerAction.saving ? 'Сохранение…' : footerAction.label}
                      </span>
                      {canSave && (
                        <kbd className="hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/90 sm:inline">
                          Ctrl+S
                        </kbd>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
