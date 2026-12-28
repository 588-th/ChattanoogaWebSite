import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { BackToTopButton } from './components/common/BackToTopButton';
import { SiteContentProvider, useSiteContent } from './context/SiteContentContext';
import {
  recordEngagementApi,
  type EngagementSectionTarget,
} from './services/publicApi';
import { Header } from './components/layout/Header';
import { HeroSection } from './components/sections/HeroSection';
import { DirectionsSection } from './components/sections/DirectionsSection';
import { ScheduleSection } from './components/sections/ScheduleSection';
import { VenuesSection } from './components/sections/VenuesSection';
import { EventsCarousel } from './components/sections/EventsCarousel';
import { GallerySection } from './components/sections/GallerySection';
import { FaqSection } from './components/sections/FaqSection';
import { SignupSection } from './components/sections/SignupSection';
import { FooterSection } from './components/layout/FooterSection';

const TRACKED_SECTIONS: ReadonlyArray<EngagementSectionTarget> = [
  'intake',
  'schedule',
  'venues',
  'events',
  'gallery',
  'faq',
  'signup',
];

const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((mod) => ({ default: mod.AdminPanel })),
);

function PageContent() {
  const { content, isAdmin, adminPanelOpen } = useSiteContent();
  const hiddenKey = (content.siteConfig.hiddenSections ?? []).join(',');
  const hidden = new Set(content.siteConfig.hiddenSections ?? []);
  const seenSectionsRef = useRef<Set<string>>(new Set());
  const [preselectedDirection, setPreselectedDirection] = useState<{
    name: string;
    token: number;
  } | null>(null);

  useEffect(() => {
    if (isAdmin || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id as EngagementSectionTarget;
          if (!id || seenSectionsRef.current.has(id)) continue;
          seenSectionsRef.current.add(id);
          observer.unobserve(entry.target);
          recordEngagementApi('section', id);
        }
      },
      { threshold: 0.35 },
    );

    const hiddenSet = new Set(hiddenKey ? hiddenKey.split(',') : []);
    for (const id of TRACKED_SECTIONS) {
      if (hiddenSet.has(id) || seenSectionsRef.current.has(id)) continue;
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [isAdmin, hiddenKey]);

  const handleSelectDirection = useCallback((directionName: string) => {
    setPreselectedDirection({ name: directionName, token: Date.now() });
    const signupEl = document.getElementById('signup');
    if (signupEl) {
      const prefersReduced =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      signupEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#F5EFE4] text-[#231B15]">
      <Header />
      <main>
        <HeroSection />
        {!hidden.has('intake') && (
          <DirectionsSection onSelectDirection={handleSelectDirection} />
        )}
        {!hidden.has('schedule') && <ScheduleSection />}
        {!hidden.has('venues') && <VenuesSection />}
        {!hidden.has('events') && <EventsCarousel />}
        {!hidden.has('gallery') && <GallerySection />}
        {!hidden.has('faq') && <FaqSection />}
        {!hidden.has('signup') && (
          <SignupSection preselectedDirection={preselectedDirection} />
        )}
      </main>
      <FooterSection />
      <BackToTopButton />
      {adminPanelOpen && (
        <Suspense fallback={null}>
          <AdminPanel />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SiteContentProvider>
        <PageContent />
      </SiteContentProvider>
    </ErrorBoundary>
  );
}
