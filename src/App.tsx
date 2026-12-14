import React, { useState, useEffect, Suspense, lazy } from 'react';
import { motion } from 'motion/react';
import type { AnimeMedia, PublicProfile } from './types/index.ts';
import { Navbar } from './components/Navbar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { TrackModal } from './components/TrackModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { PrivateDnsModal } from './components/PrivateDnsModal.tsx';
import { FeedbackModal, FEEDBACK_EMAIL } from './components/FeedbackModal.tsx';
import { CommandPaletteModal } from './components/CommandPaletteModal.tsx';
import { getPrivateDnsConfig, type PrivateDnsConfig } from './lib/privateDns.ts';
import { useTheme } from './hooks/useTheme.ts';
import { useHashRouter } from './hooks/useHashRouter.ts';
import { useAuthWorkspace } from './hooks/useAuthWorkspace.ts';
import { useCatalogData } from './hooks/useCatalogData.ts';

const DiscoverView = lazy(() =>
  import('./components/DiscoverView.tsx').then((m) => ({ default: m.DiscoverView })),
);
const ScheduleView = lazy(() =>
  import('./components/ScheduleView.tsx').then((m) => ({ default: m.ScheduleView })),
);
const TrackerView = lazy(() =>
  import('./components/TrackerView.tsx').then((m) => ({ default: m.TrackerView })),
);
const MediaDetailView = lazy(() =>
  import('./components/MediaDetailView.tsx').then((m) => ({ default: m.MediaDetailView })),
);
const MangaReaderView = lazy(() =>
  import('./components/MangaReaderView.tsx').then((m) => ({ default: m.MangaReaderView })),
);
const CommunityView = lazy(() =>
  import('./components/CommunityView.tsx').then((m) => ({ default: m.CommunityView })),
);
const StatsView = lazy(() =>
  import('./components/StatsView.tsx').then((m) => ({ default: m.StatsView })),
);
const ProfileView = lazy(() =>
  import('./components/ProfileView.tsx').then((m) => ({ default: m.ProfileView })),
);
const AdminView = lazy(() =>
  import('./components/AdminView.tsx').then((m) => ({ default: m.AdminView })),
);

const ViewSkeleton: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6" aria-busy="true">
    <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-800/80 animate-pulse" />
    <div className="h-44 w-full rounded-2xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="space-y-2">
          <div className="aspect-[2/3] rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
          <div className="h-3.5 w-3/4 rounded bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
        </div>
      ))}
    </div>
  </div>
);

export default function App() {
  const router = useHashRouter();
  const workspace = useAuthWorkspace();
  const { theme, toggleTheme } = useTheme(workspace.persistThemePreference);
  const catalog = useCatalogData(workspace.watchlist);

  const [searchSeed, setSearchSeed] = useState('');
  const [viewingProfile, setViewingProfile] = useState<PublicProfile | null>(null);
  const [trackModalMedia, setTrackModalMedia] = useState<AnimeMedia | null>(null);
  const [privateDns, setPrivateDns] = useState<PrivateDnsConfig>(getPrivateDnsConfig);
  const [dnsModalOpen, setDnsModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Global Ctrl+K / Cmd+K Quick Command Palette shortcut
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavigate = (next: Parameters<typeof router.navigate>[0]) => {
    if (next === 'profile') setViewingProfile(null);
    router.navigate(next);
  };

  const handleOpenTrack = (media: AnimeMedia) => {
    if (!workspace.user) {
      void workspace.signIn();
      return;
    }
    setTrackModalMedia(media);
  };

  const handleSearchSubmit = (q: string) => {
    setSearchSeed(q);
    handleNavigate('discover');
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 transition-colors duration-150 overflow-x-clip">
        <Navbar
          currentView={router.currentView}
          onNavigate={handleNavigate}
          onSelectMedia={router.openMediaDetail}
          onSearchSubmit={handleSearchSubmit}
          theme={theme}
          onToggleTheme={toggleTheme}
          user={workspace.user}
          profile={workspace.profile}
          isAdmin={workspace.isAdmin}
          notifications={workspace.notifications}
          onMarkNotifRead={workspace.markNotifRead}
          onSignIn={workspace.signIn}
          onSignOut={() => workspace.signOut(() => handleNavigate('home'))}
        />

        <main className="flex-1 w-full">
          <ErrorBoundary
            variant="section"
            resetKey={router.viewResetKey}
            onReturnHome={() => handleNavigate('home')}
          >
            <Suspense fallback={<ViewSkeleton />}>
              <motion.div
                key={router.currentView}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
              >
                {router.currentView === 'home' && (
                  <HomeView
                    catalog={catalog.homeCatalog}
                    loading={catalog.catalogLoading}
                    dailySchedule={catalog.dailySchedule}
                    scheduleLoading={catalog.scheduleLoading}
                    scheduleLastUpdated={catalog.scheduleLastUpdated}
                    recommendations={catalog.recommendations}
                    watchlist={workspace.watchlist}
                    watchlistMap={workspace.watchlistMap}
                    onRefreshSchedule={() => catalog.refreshDailySchedule(true)}
                    onSelectMedia={router.openMediaDetail}
                    onReadMedia={router.openMangaReader}
                    onQuickTrack={handleOpenTrack}
                    onIncrementProgress={workspace.incrementProgress}
                    onNavigate={handleNavigate}
                    onSearchSubmit={handleSearchSubmit}
                  />
                )}

                {router.currentView === 'discover' && (
                  <DiscoverView
                    mediaType="ANIME"
                    initialSearch={searchSeed}
                    customMedia={catalog.customMedia}
                    watchlistMap={workspace.watchlistMap}
                    onSelectMedia={router.openMediaDetail}
                    onReadMedia={router.openMangaReader}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {router.currentView === 'manga' && (
                  <DiscoverView
                    mediaType="MANGA"
                    initialSearch=""
                    customMedia={catalog.customMedia}
                    watchlistMap={workspace.watchlistMap}
                    onSelectMedia={router.openMediaDetail}
                    onReadMedia={router.openMangaReader}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {router.currentView === 'schedule' && (
                  <ScheduleView
                    schedule={catalog.dailySchedule}
                    loading={catalog.scheduleLoading}
                    lastUpdated={catalog.scheduleLastUpdated}
                    watchlistMap={workspace.watchlistMap}
                    onRefresh={() => catalog.refreshDailySchedule(true)}
                    onSelectMedia={router.openMediaDetail}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {router.currentView === 'tracker' && (
                  <TrackerView
                    user={workspace.user}
                    watchlist={workspace.watchlist}
                    collections={workspace.collections}
                    onSignIn={workspace.signIn}
                    onIncrementProgress={workspace.incrementProgress}
                    onEditEntry={(entry) =>
                      setTrackModalMedia({
                        id: entry.mediaId,
                        type: entry.mediaType,
                        title: { romaji: entry.title, english: entry.title, native: null },
                        coverImage: { large: entry.coverImage, color: null },
                        genres: entry.genres,
                        averageScore: entry.score ? entry.score * 10 : null,
                        episodes: entry.mediaType === 'ANIME' ? entry.totalEpisodes : null,
                        chapters: entry.mediaType === 'MANGA' ? entry.totalEpisodes : null,
                        seasonYear: entry.releaseYear,
                        duration: entry.durationMins,
                        status: 'FINISHED',
                        format: entry.mediaType === 'MANGA' ? 'MANGA' : 'TV',
                      })
                    }
                    onDeleteEntry={workspace.deleteWatchlist}
                    onCreateCollection={workspace.createCollection}
                    onDeleteCollection={workspace.deleteCollection}
                    onOpenMedia={router.openMediaDetail}
                    onReadMedia={router.openMangaReader}
                    onBrowseCatalog={() => handleNavigate('discover')}
                  />
                )}

                {router.currentView === 'community' && (
                  <CommunityView
                    user={workspace.user}
                    profile={workspace.profile}
                    onSignIn={workspace.signIn}
                    onViewProfile={(target) => {
                      setViewingProfile(target);
                      router.navigate('profile');
                    }}
                    onSelectMedia={router.openMediaDetail}
                  />
                )}

                {router.currentView === 'stats' && (
                  <StatsView
                    user={workspace.user}
                    watchlist={workspace.watchlist}
                    onSignIn={workspace.signIn}
                    onBrowseCatalog={() => handleNavigate('discover')}
                  />
                )}

                {router.currentView === 'profile' && (
                  <ProfileView
                    user={workspace.user}
                    ownProfile={workspace.profile}
                    privateUser={workspace.privateUser}
                    ownWatchlist={workspace.watchlist}
                    viewingProfile={viewingProfile}
                    theme={theme}
                    onToggleTheme={toggleTheme}
                    onProfileUpdated={workspace.setProfile}
                    onPrivateUpdated={workspace.setPrivateUser}
                    onSelectMedia={router.openMediaDetail}
                    onBackToOwnProfile={() => setViewingProfile(null)}
                    onSignIn={workspace.signIn}
                    onAccountDeleted={() => {
                      workspace.clearDeletedAccount();
                      handleNavigate('home');
                    }}
                  />
                )}

                {router.currentView === 'admin' && (
                  <AdminView
                    user={workspace.user}
                    isAdmin={workspace.isAdmin}
                    onCatalogChanged={catalog.reloadCustomCatalog}
                  />
                )}

                {router.currentView === 'detail' &&
                  (router.selectedMedia ? (
                    <MediaDetailView
                      initialMedia={router.selectedMedia}
                      trackedEntry={workspace.watchlistMap.get(
                        `${router.selectedMedia.type}_${router.selectedMedia.id}`,
                      )}
                      isFavorite={Boolean(
                        workspace.profile?.favoriteIds?.includes(router.selectedMedia.id),
                      )}
                      user={workspace.user}
                      profile={workspace.profile}
                      onBack={router.goBack}
                      onSelectMedia={router.openMediaDetail}
                      onRead={router.openMangaReader}
                      onOpenTrack={handleOpenTrack}
                      onToggleFavorite={workspace.toggleFavorite}
                      onRequireSignIn={workspace.signIn}
                    />
                  ) : router.routeMediaLoading ? (
                    <ViewSkeleton />
                  ) : (
                    <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
                      <h2 className="text-xl font-bold font-display">Title not loaded</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Select any anime or manga from the catalog to view full details.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavigate('home')}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                      >
                        Back to Home
                      </button>
                    </div>
                  ))}

                {router.currentView === 'read' &&
                  (router.readingMedia ? (
                    <MangaReaderView
                      media={router.readingMedia}
                      trackedEntry={workspace.watchlistMap.get(
                        `${router.readingMedia.type}_${router.readingMedia.id}`,
                      )}
                      privateMediaBaseUrl={privateDns.mediaBaseUrl}
                      onMarkChapterRead={workspace.markChapterRead}
                      onBack={router.goBack}
                      onOpenDetail={router.openMediaDetail}
                    />
                  ) : router.routeMediaLoading ? (
                    <ViewSkeleton />
                  ) : (
                    <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
                      <h2 className="text-xl font-bold font-display">Manga not selected</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Choose any manga series to open the Manga Reader.
                      </p>
                      <button
                        type="button"
                        onClick={() => handleNavigate('manga')}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                      >
                        Browse Manga
                      </button>
                    </div>
                  ))}
              </motion.div>
            </Suspense>
          </ErrorBoundary>
        </main>

        {/* Modals */}
        {trackModalMedia && (
          <TrackModal
            media={trackModalMedia}
            existingEntry={workspace.watchlistMap.get(
              `${trackModalMedia.type}_${trackModalMedia.id}`,
            )}
            collections={workspace.collections}
            onClose={() => setTrackModalMedia(null)}
            onSave={(payload) => workspace.saveWatchlist(trackModalMedia, payload)}
            onDelete={workspace.deleteWatchlist}
          />
        )}

        {commandOpen && (
          <CommandPaletteModal
            onClose={() => setCommandOpen(false)}
            onNavigate={handleNavigate}
            onSelectMedia={router.openMediaDetail}
            onOpenDns={() => setDnsModalOpen(true)}
            onOpenFeedback={() => setFeedbackModalOpen(true)}
          />
        )}

        {dnsModalOpen && (
          <PrivateDnsModal
            config={privateDns}
            onChange={setPrivateDns}
            onClose={() => setDnsModalOpen(false)}
          />
        )}

        {feedbackModalOpen && <FeedbackModal onClose={() => setFeedbackModalOpen(false)} />}

        {/* Clean Minimal Footer with Quick Search Hint, Feedback Contact, Private DNS, and PWA Install */}
        <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0B1120]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold font-display text-sm text-slate-900 dark:text-white">
                Anime<span className="text-blue-600 dark:text-blue-500">Verse</span>
              </span>
              <span>·</span>
              <span>Free Anime Tracker &amp; Manga Reader</span>
              <span>·</span>
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(true)}
                className="text-blue-600 dark:text-blue-400 hover:underline font-mono-nums"
              >
                Feedback: {FEEDBACK_EMAIL}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="hover:text-blue-500 font-mono-nums"
                title="Open Quick Search & Jump (Ctrl/Cmd+K)"
              >
                Quick Search (⌘K)
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('discover')}
                className="hover:text-blue-500"
              >
                Anime
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('manga')}
                className="hover:text-blue-500"
              >
                Manga
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('schedule')}
                className="hover:text-blue-500"
              >
                Schedule
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('community')}
                className="hover:text-blue-500"
              >
                Community
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('stats')}
                className="hover:text-blue-500"
              >
                Statistics
              </button>
              <button
                type="button"
                onClick={() => setFeedbackModalOpen(true)}
                className="hover:text-blue-500"
              >
                Feedback
              </button>
              <button
                type="button"
                onClick={() => setDnsModalOpen(true)}
                className="hover:text-blue-500 font-mono-nums"
                title="Change Private DNS settings"
              >
                DNS: {privateDns.hostname}
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </footer>

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
