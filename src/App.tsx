import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { SiteContentProvider, useSiteContent } from './context/SiteContentContext';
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

const AdminPanel = lazy(() =>
  import('./components/admin/AdminPanel').then((mod) => ({ default: mod.AdminPanel })),
);

function PageContent() {
  const { content, adminPanelOpen } = useSiteContent();
  const hidden = new Set(content.siteConfig.hiddenSections ?? []);

  return (
    <div className="min-h-screen bg-[#F5EFE4] text-[#231B15]">
      <Header />
      <main>
        <HeroSection />
        {!hidden.has('intake') && <DirectionsSection />}
        {!hidden.has('schedule') && <ScheduleSection />}
        {!hidden.has('venues') && <VenuesSection />}
        {!hidden.has('events') && <EventsCarousel />}
        {!hidden.has('gallery') && <GallerySection />}
        {!hidden.has('faq') && <FaqSection />}
        {!hidden.has('signup') && <SignupSection />}
      </main>
      <FooterSection />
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
