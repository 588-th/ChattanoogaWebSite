import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SiteContentProvider, useSiteContent } from './context/SiteContentContext';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { DirectionsSection } from './components/DirectionsSection';
import { ScheduleSection } from './components/ScheduleSection';
import { VenuesSection } from './components/VenuesSection';
import { EventsCarousel } from './components/EventsCarousel';
import { GallerySection } from './components/GallerySection';
import { FaqSection } from './components/FaqSection';
import { SignupSection } from './components/SignupSection';
import { FooterSection } from './components/FooterSection';

const AdminPanel = lazy(() =>
  import('./components/AdminPanel').then((mod) => ({ default: mod.AdminPanel })),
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
