import React, { useState, useEffect, useMemo, useCallback, Suspense, lazy } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  auth,
  signInWithGooglePopup,
  signOutAccount,
} from './lib/firebase.ts';
import {
  fetchHomeCatalog,
  fetchMediaDetail,
  fetchPersonalizedRecommendations,
  fetchWeeklySchedule,
  getDisplayTitle,
  type HomeCatalogData,
} from './lib/anilist.ts';
import {
  checkIsAdmin,
  createCustomCollection,
  deleteCustomCollection,
  ensureUserProfile,
  fetchCustomMedia,
  fetchNotifications,
  fetchUserCollections,
  fetchUserWatchlist,
  markNotificationRead,
  removeWatchlistEntry,
  saveWatchlistEntry,
  updatePrivateSettings,
  updatePublicProfile,
} from './lib/firestoreService.ts';
import type {
  AiringScheduleItem,
  AnimeMedia,
  AppView,
  CustomCollection,
  CustomMediaItem,
  MediaType,
  NotificationItem,
  PrivateUser,
  PublicProfile,
  WatchlistEntry,
  WatchStatus,
} from './types/index.ts';
import { Navbar } from './components/Navbar.tsx';
import { HomeView } from './components/HomeView.tsx';
import { TrackModal } from './components/TrackModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { PrivateDnsModal } from './components/PrivateDnsModal.tsx';
import { FeedbackModal, FEEDBACK_EMAIL } from './components/FeedbackModal.tsx';
import { getPrivateDnsConfig, type PrivateDnsConfig } from './lib/privateDns.ts';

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

const PRIMARY_VIEWS: AppView[] = [
  'home',
  'discover',
  'manga',
  'schedule',
  'tracker',
  'community',
  'stats',
  'profile',
  'admin',
];

interface ParsedRoute {
  view: AppView;
  mediaType?: MediaType;
  mediaId?: number;
}

function parseHashRoute(): ParsedRoute {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const head = parts[0] as AppView | undefined;

  if ((head === 'detail' || head === 'read') && parts.length >= 3) {
    const rawType = parts[1].toUpperCase();
    const parsedId = Number(parts[2]);
    if ((rawType === 'ANIME' || rawType === 'MANGA') && Number.isInteger(parsedId) && parsedId > 0) {
      return { view: head, mediaType: rawType, mediaId: parsedId };
    }
  }

  if (head && PRIMARY_VIEWS.includes(head)) {
    return { view: head };
  }

  return { view: 'home' };
}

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
  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [currentView, setCurrentView] = useState<AppView>(initialRoute.view);
  const [previousView, setPreviousView] = useState<AppView>('home');
  const [routeMediaLoading, setRouteMediaLoading] = useState(
    Boolean(initialRoute.mediaId && (initialRoute.view === 'detail' || initialRoute.view === 'read')),
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('animeverse_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  // Auth & User data
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privateUser, setPrivateUser] = useState<PrivateUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Catalog & Navigation data
  const [homeCatalog, setHomeCatalog] = useState<HomeCatalogData | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [dailySchedule, setDailySchedule] = useState<AiringScheduleItem[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleLastUpdated, setScheduleLastUpdated] = useState<Date | null>(null);
  const [recommendations, setRecommendations] = useState<AnimeMedia[]>([]);
  const [customMedia, setCustomMedia] = useState<CustomMediaItem[]>([]);
  const [searchSeed, setSearchSeed] = useState('');
  const [selectedMedia, setSelectedMedia] = useState<AnimeMedia | null>(null);
  const [readingMedia, setReadingMedia] = useState<AnimeMedia | null>(null);
  const [viewingProfile, setViewingProfile] = useState<PublicProfile | null>(null);
  const [trackModalMedia, setTrackModalMedia] = useState<AnimeMedia | null>(null);
  const [bannerError, setBannerError] = useState('');
  const [privateDns, setPrivateDns] = useState<PrivateDnsConfig>(getPrivateDnsConfig);
  const [dnsModalOpen, setDnsModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);

  const reportActionError = useCallback((err: unknown, fallbackMessage: string) => {
    console.error(fallbackMessage, err);
    setBannerError(fallbackMessage);
  }, []);

  // Sync dark/light class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('animeverse_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Resolve deep-linked detail/read hash routes on initial load and browser history changes
  const syncFromHash = useCallback(async () => {
    const parsed = parseHashRoute();
    if (parsed.view === 'detail' && parsed.mediaId && parsed.mediaType) {
      setCurrentView('detail');
      if (selectedMedia?.id === parsed.mediaId && selectedMedia.type === parsed.mediaType) {
        return;
      }
      setRouteMediaLoading(true);
      try {
        const fetched = await fetchMediaDetail(parsed.mediaId, parsed.mediaType);
        setSelectedMedia(fetched);
      } catch {
        setCurrentView('home');
        window.location.hash = '#/home';
      } finally {
        setRouteMediaLoading(false);
      }
      return;
    }

    if (parsed.view === 'read' && parsed.mediaId && parsed.mediaType) {
      setCurrentView('read');
      if (readingMedia?.id === parsed.mediaId && readingMedia.type === parsed.mediaType) {
        return;
      }
      setRouteMediaLoading(true);
      try {
        const fetched = await fetchMediaDetail(parsed.mediaId, parsed.mediaType);
        setReadingMedia(fetched);
      } catch {
        setCurrentView('manga');
        window.location.hash = '#/manga';
      } finally {
        setRouteMediaLoading(false);
      }
      return;
    }

    setRouteMediaLoading(false);
    setCurrentView(parsed.view);
  }, [selectedMedia, readingMedia]);

  useEffect(() => {
    if (initialRoute.mediaId && (initialRoute.view === 'detail' || initialRoute.view === 'read')) {
      syncFromHash();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      syncFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [syncFromHash]);

  const navigate = useCallback(
    (next: AppView) => {
      if (currentView !== 'detail' && currentView !== 'read') {
        setPreviousView(currentView);
      }
      if (next === 'profile') {
        setViewingProfile(null);
      }
      setCurrentView(next);
      if (PRIMARY_VIEWS.includes(next)) {
        const targetHash = `#/${next}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentView],
  );

  // Initial AniList catalog & Admin custom media fetch
  const loadCustomCatalog = useCallback(async () => {
    const cm = await fetchCustomMedia();
    setCustomMedia(cm);
  }, []);

  const loadDailySchedule = useCallback(async (forceRefresh = false) => {
    setScheduleLoading(true);
    try {
      const items = await fetchWeeklySchedule(forceRefresh);
      setDailySchedule(items);
      setScheduleLastUpdated(new Date());
    } finally {
      setScheduleLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const initCatalog = async () => {
      setCatalogLoading(true);
      try {
        const [homeData, cm] = await Promise.all([fetchHomeCatalog(), fetchCustomMedia()]);
        if (!cancelled) {
          setHomeCatalog(homeData);
          setCustomMedia(cm);
        }
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    };
    initCatalog();
    loadDailySchedule(false);

    // Auto-refresh daily anime broadcast timings every 15 minutes
    const intervalId = window.setInterval(() => {
      loadDailySchedule(true);
    }, 15 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [loadDailySchedule]);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setPrivateUser(null);
        setIsAdmin(false);
        setWatchlist([]);
        setCollections([]);
        setNotifications([]);
        return;
      }

      try {
        const [{ publicProfile, privateUser: priv }, adminFlag, wl, cols, notifs] =
          await Promise.all([
            ensureUserProfile(firebaseUser),
            checkIsAdmin(firebaseUser),
            fetchUserWatchlist(firebaseUser.uid),
            fetchUserCollections(firebaseUser.uid),
            fetchNotifications(firebaseUser.uid),
          ]);
        setProfile(publicProfile);
        setPrivateUser(priv);
        setIsAdmin(adminFlag);
        setWatchlist(wl);
        setCollections(cols);
        setNotifications(notifs);
      } catch (err) {
        reportActionError(err, 'Some account data could not be synced. Please check your connection.');
      }
    });
    return unsubscribe;
  }, [reportActionError]);

  // Personalized recommendations engine reacting to watch history
  useEffect(() => {
    if (!homeCatalog) return;
    let cancelled = false;
    fetchPersonalizedRecommendations(watchlist, homeCatalog.trending)
      .then((recs) => {
        if (!cancelled) setRecommendations(recs);
      })
      .catch(() => {
        // fallback already handled inside function
      });
    return () => {
      cancelled = true;
    };
  }, [watchlist, homeCatalog]);

  const watchlistMap = useMemo(() => {
    const map = new Map<string, WatchlistEntry>();
    watchlist.forEach((w) => map.set(`${w.mediaType}_${w.mediaId}`, w));
    return map;
  }, [watchlist]);

  const handleToggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      updatePrivateSettings(user.uid, { themePreference: next }).catch(() => {});
    }
  };

  const handleSignIn = async () => {
    setBannerError('');
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        setBannerError(msg);
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      navigate('home');
    } catch (err) {
      reportActionError(err, 'Unable to sign out right now. Please try again.');
    }
  };

  const handleSelectMedia = useCallback(
    (media: AnimeMedia) => {
      setSelectedMedia(media);
      setRouteMediaLoading(false);
      if (currentView !== 'detail' && currentView !== 'read') {
        setPreviousView(currentView);
      }
      setCurrentView('detail');
      const targetHash = `#/detail/${media.type}/${media.id}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentView],
  );

  const handleReadMedia = useCallback(
    (media: AnimeMedia) => {
      setReadingMedia(media);
      setRouteMediaLoading(false);
      if (currentView !== 'read') {
        setPreviousView(currentView);
      }
      setCurrentView('read');
      const targetHash = `#/read/${media.type}/${media.id}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentView],
  );

  const handleOpenTrack = (media: AnimeMedia) => {
    if (!user) {
      handleSignIn();
      return;
    }
    setTrackModalMedia(media);
  };

  const handleSaveWatchlist = async (
    media: AnimeMedia,
    payload: {
      status: WatchStatus;
      progress: number;
      score: number;
      notes: string;
      customCollection: string;
      isPublic: boolean;
    },
  ) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    try {
      const saved = await saveWatchlistEntry(user.uid, {
        mediaId: media.id,
        mediaType: media.type,
        title: getDisplayTitle(media.title),
        coverImage: media.coverImage.large,
        status: payload.status,
        progress: payload.progress,
        totalEpisodes: media.type === 'MANGA' ? media.chapters || 0 : media.episodes || 0,
        score: payload.score,
        notes: payload.notes,
        genres: media.genres || [],
        studio: media.studios?.nodes?.[0]?.name || '',
        releaseYear: media.seasonYear || media.startDate?.year || 2024,
        durationMins: media.duration || 24,
        customCollection: payload.customCollection,
        isPublic: payload.isPublic,
      });
      setWatchlist((prev) => {
        const idx = prev.findIndex((w) => w.id === saved.id);
        if (idx >= 0) {
          const clone = [...prev];
          clone[idx] = saved;
          return clone;
        }
        return [saved, ...prev];
      });
    } catch (err) {
      reportActionError(err, 'Could not save your watchlist entry. Please try again.');
      throw err;
    }
  };

  const handleDeleteWatchlist = async (entryId: string) => {
    try {
      await removeWatchlistEntry(entryId);
      setWatchlist((prev) => prev.filter((w) => w.id !== entryId));
    } catch (err) {
      reportActionError(err, 'Could not remove that watchlist entry. Please try again.');
    }
  };

  const handleIncrementProgress = async (entry: WatchlistEntry) => {
    if (!user) return;
    try {
      const nextProgress = entry.totalEpisodes
        ? Math.min(entry.totalEpisodes, entry.progress + 1)
        : entry.progress + 1;
      const nextStatus: WatchStatus =
        entry.totalEpisodes > 0 && nextProgress >= entry.totalEpisodes ? 'COMPLETED' : entry.status;
      const saved = await saveWatchlistEntry(user.uid, {
        mediaId: entry.mediaId,
        mediaType: entry.mediaType,
        title: entry.title,
        coverImage: entry.coverImage,
        status: nextStatus,
        progress: nextProgress,
        totalEpisodes: entry.totalEpisodes,
        score: entry.score,
        notes: entry.notes,
        genres: entry.genres,
        studio: entry.studio,
        releaseYear: entry.releaseYear,
        durationMins: entry.durationMins,
        customCollection: entry.customCollection,
        isPublic: entry.isPublic,
      });
      setWatchlist((prev) => prev.map((w) => (w.id === saved.id ? saved : w)));
    } catch (err) {
      reportActionError(err, 'Could not update progress right now. Please try again.');
    }
  };

  const handleMarkChapterRead = async (media: AnimeMedia, chapter: number) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const existing = watchlistMap.get(`${media.type}_${media.id}`);
    const total = media.chapters || existing?.totalEpisodes || 0;
    const nextStatus: WatchStatus =
      total > 0 && chapter >= total ? 'COMPLETED' : existing?.status || 'WATCHING';

    await handleSaveWatchlist(media, {
      status: nextStatus,
      progress: Math.max(chapter, existing?.progress || 0),
      score: existing?.score || 0,
      notes: existing?.notes || '',
      customCollection: existing?.customCollection || '',
      isPublic: existing?.isPublic ?? true,
    });
  };

  const handleToggleFavorite = async (mediaId: number) => {
    if (!user || !profile) {
      handleSignIn();
      return;
    }
    try {
      const exists = profile.favoriteIds.includes(mediaId);
      const nextFavs = exists
        ? profile.favoriteIds.filter((id) => id !== mediaId)
        : [mediaId, ...profile.favoriteIds].slice(0, 12);
      await updatePublicProfile(user.uid, { favoriteIds: nextFavs });
      setProfile({ ...profile, favoriteIds: nextFavs });
    } catch (err) {
      reportActionError(err, 'Could not update favorites right now. Please try again.');
    }
  };

  const viewResetKey = `${currentView}-${selectedMedia?.id ?? ''}-${readingMedia?.id ?? ''}`;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100 transition-colors duration-150 overflow-x-clip">
        <Navbar
          currentView={currentView}
          onNavigate={navigate}
          onSelectMedia={handleSelectMedia}
          onSearchSubmit={(q) => {
            setSearchSeed(q);
            navigate('discover');
          }}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          user={user}
          profile={profile}
          isAdmin={isAdmin}
          notifications={notifications}
          onMarkNotifRead={async (id) => {
            try {
              await markNotificationRead(id);
              setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
            } catch (err) {
              reportActionError(err, 'Could not update notification state.');
            }
          }}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
        />

        {bannerError && (
          <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-4"
            >
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError('')}
                className="font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full">
          <ErrorBoundary
            variant="section"
            resetKey={viewResetKey}
            onReturnHome={() => navigate('home')}
          >
            <Suspense fallback={<ViewSkeleton />}>
              <motion.div
                key={currentView}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
              >
                {currentView === 'home' && (
                  <HomeView
                    catalog={homeCatalog}
                    loading={catalogLoading}
                    dailySchedule={dailySchedule}
                    scheduleLoading={scheduleLoading}
                    scheduleLastUpdated={scheduleLastUpdated}
                    recommendations={recommendations}
                    watchlistMap={watchlistMap}
                    onRefreshSchedule={() => loadDailySchedule(true)}
                    onSelectMedia={handleSelectMedia}
                    onReadMedia={handleReadMedia}
                    onQuickTrack={handleOpenTrack}
                    onNavigate={navigate}
                    onSearchSubmit={(q) => {
                      setSearchSeed(q);
                      navigate('discover');
                    }}
                  />
                )}

                {currentView === 'discover' && (
                  <DiscoverView
                    mediaType="ANIME"
                    initialSearch={searchSeed}
                    customMedia={customMedia}
                    watchlistMap={watchlistMap}
                    onSelectMedia={handleSelectMedia}
                    onReadMedia={handleReadMedia}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {currentView === 'manga' && (
                  <DiscoverView
                    mediaType="MANGA"
                    initialSearch=""
                    customMedia={customMedia}
                    watchlistMap={watchlistMap}
                    onSelectMedia={handleSelectMedia}
                    onReadMedia={handleReadMedia}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {currentView === 'schedule' && (
                  <ScheduleView
                    schedule={dailySchedule}
                    loading={scheduleLoading}
                    lastUpdated={scheduleLastUpdated}
                    watchlistMap={watchlistMap}
                    onRefresh={() => loadDailySchedule(true)}
                    onSelectMedia={handleSelectMedia}
                    onQuickTrack={handleOpenTrack}
                  />
                )}

                {currentView === 'tracker' && (
                  <TrackerView
                    user={user}
                    watchlist={watchlist}
                    collections={collections}
                    onSignIn={handleSignIn}
                    onIncrementProgress={handleIncrementProgress}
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
                    onDeleteEntry={handleDeleteWatchlist}
                    onCreateCollection={async (name, desc) => {
                      if (!user) return;
                      try {
                        const created = await createCustomCollection(user.uid, name, desc);
                        setCollections((prev) => [created, ...prev]);
                      } catch (err) {
                        reportActionError(err, 'Could not create custom collection.');
                      }
                    }}
                    onDeleteCollection={async (id) => {
                      try {
                        await deleteCustomCollection(id);
                        setCollections((prev) => prev.filter((c) => c.id !== id));
                      } catch (err) {
                        reportActionError(err, 'Could not delete custom collection.');
                      }
                    }}
                    onOpenMedia={handleSelectMedia}
                    onReadMedia={handleReadMedia}
                    onBrowseCatalog={() => navigate('discover')}
                  />
                )}

                {currentView === 'community' && (
                  <CommunityView
                    user={user}
                    profile={profile}
                    onSignIn={handleSignIn}
                    onViewProfile={(target) => {
                      setViewingProfile(target);
                      setCurrentView('profile');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    onSelectMedia={handleSelectMedia}
                  />
                )}

                {currentView === 'stats' && (
                  <StatsView
                    user={user}
                    watchlist={watchlist}
                    onSignIn={handleSignIn}
                    onBrowseCatalog={() => navigate('discover')}
                  />
                )}

                {currentView === 'profile' && (
                  <ProfileView
                    user={user}
                    ownProfile={profile}
                    privateUser={privateUser}
                    ownWatchlist={watchlist}
                    viewingProfile={viewingProfile}
                    theme={theme}
                    onToggleTheme={handleToggleTheme}
                    onProfileUpdated={setProfile}
                    onPrivateUpdated={setPrivateUser}
                    onSelectMedia={handleSelectMedia}
                    onBackToOwnProfile={() => setViewingProfile(null)}
                    onSignIn={handleSignIn}
                    onAccountDeleted={() => {
                      setUser(null);
                      setProfile(null);
                      setPrivateUser(null);
                      setWatchlist([]);
                      navigate('home');
                    }}
                  />
                )}

                {currentView === 'admin' && (
                  <AdminView user={user} isAdmin={isAdmin} onCatalogChanged={loadCustomCatalog} />
                )}

                {currentView === 'detail' &&
                  (selectedMedia ? (
                    <MediaDetailView
                      initialMedia={selectedMedia}
                      trackedEntry={watchlistMap.get(`${selectedMedia.type}_${selectedMedia.id}`)}
                      isFavorite={Boolean(profile?.favoriteIds?.includes(selectedMedia.id))}
                      user={user}
                      profile={profile}
                      onBack={() => navigate(previousView)}
                      onSelectMedia={handleSelectMedia}
                      onRead={handleReadMedia}
                      onOpenTrack={handleOpenTrack}
                      onToggleFavorite={handleToggleFavorite}
                      onRequireSignIn={handleSignIn}
                    />
                  ) : routeMediaLoading ? (
                    <ViewSkeleton />
                  ) : (
                    <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
                      <h2 className="text-xl font-bold font-display">Title not loaded</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Select any anime or manga from the catalog to view full details.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('home')}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                      >
                        Back to Home
                      </button>
                    </div>
                  ))}

                {currentView === 'read' &&
                  (readingMedia ? (
                    <MangaReaderView
                      media={readingMedia}
                      trackedEntry={watchlistMap.get(`${readingMedia.type}_${readingMedia.id}`)}
                      privateMediaBaseUrl={privateDns.mediaBaseUrl}
                      onMarkChapterRead={handleMarkChapterRead}
                      onBack={() => navigate(previousView)}
                      onOpenDetail={handleSelectMedia}
                    />
                  ) : routeMediaLoading ? (
                    <ViewSkeleton />
                  ) : (
                    <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
                      <h2 className="text-xl font-bold font-display">Manga not selected</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        Choose any manga series to open the Manga Reader.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('manga')}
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

        {/* Track / Edit Watchlist Modal */}
        {trackModalMedia && (
          <TrackModal
            media={trackModalMedia}
            existingEntry={watchlistMap.get(`${trackModalMedia.type}_${trackModalMedia.id}`)}
            collections={collections}
            onClose={() => setTrackModalMedia(null)}
            onSave={(payload) => handleSaveWatchlist(trackModalMedia, payload)}
            onDelete={handleDeleteWatchlist}
          />
        )}

        {/* Clean Minimal Footer with Feedback Contact, Private DNS, and PWA Install */}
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
              <button type="button" onClick={() => navigate('discover')} className="hover:text-blue-500">
                Anime
              </button>
              <button type="button" onClick={() => navigate('manga')} className="hover:text-blue-500">
                Manga
              </button>
              <button type="button" onClick={() => navigate('schedule')} className="hover:text-blue-500">
                Schedule
              </button>
              <button type="button" onClick={() => navigate('community')} className="hover:text-blue-500">
                Community
              </button>
              <button type="button" onClick={() => navigate('stats')} className="hover:text-blue-500">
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

        {dnsModalOpen && (
          <PrivateDnsModal
            config={privateDns}
            onChange={setPrivateDns}
            onClose={() => setDnsModalOpen(false)}
          />
        )}

        {feedbackModalOpen && <FeedbackModal onClose={() => setFeedbackModalOpen(false)} />}

        <OfflineIndicator />
      </div>
    </ErrorBoundary>
  );
}
