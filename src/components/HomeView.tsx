import React, { useState, useEffect } from 'react';
import { BookOpen, Search, ChevronRight, CalendarClock, Sparkles, Plus } from 'lucide-react';
import type { AiringScheduleItem, AnimeMedia, AppView, WatchlistEntry } from '../types/index.ts';
import type { HomeCatalogData } from '../lib/anilist.ts';
import { cleanSynopsis, fetchQuickSuggestions, getDisplayTitle } from '../lib/anilist.ts';
import { MediaCard } from './MediaCard.tsx';
import { DailyAnimeFeed } from './DailyAnimeFeed.tsx';
import { ASSETS } from '../lib/assets.ts';

interface HomeViewProps {
  catalog: HomeCatalogData | null;
  loading: boolean;
  dailySchedule: AiringScheduleItem[];
  scheduleLoading: boolean;
  scheduleLastUpdated: Date | null;
  recommendations: AnimeMedia[];
  watchlist: WatchlistEntry[];
  watchlistMap: Map<string, WatchlistEntry>;
  onRefreshSchedule: () => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onReadMedia: (media: AnimeMedia) => void;
  onQuickTrack: (media: AnimeMedia) => void;
  onIncrementProgress: (entry: WatchlistEntry) => void;
  onNavigate: (view: AppView) => void;
  onSearchSubmit: (query: string) => void;
}

interface SectionRowProps {
  title: string;
  subtitle?: string;
  items: AnimeMedia[];
  watchlistMap: Map<string, WatchlistEntry>;
  onSelectMedia: (media: AnimeMedia) => void;
  onReadMedia: (media: AnimeMedia) => void;
  onQuickTrack: (media: AnimeMedia) => void;
  onIncrementProgress: (entry: WatchlistEntry) => void;
  onViewAll?: () => void;
  viewAllLabel?: string;
}

const SectionRow: React.FC<SectionRowProps> = ({
  title,
  subtitle,
  items,
  watchlistMap,
  onSelectMedia,
  onReadMedia,
  onQuickTrack,
  onIncrementProgress,
  onViewAll,
  viewAllLabel = 'Browse all',
}) => {
  if (!items.length) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <span>{viewAllLabel}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
        {items.slice(0, 6).map((media) => (
          <MediaCard
            key={`${media.type}-${media.id}`}
            media={media}
            trackedEntry={watchlistMap.get(`${media.type}_${media.id}`)}
            onSelect={onSelectMedia}
            onRead={onReadMedia}
            onQuickTrack={onQuickTrack}
            onIncrementProgress={onIncrementProgress}
          />
        ))}
      </div>
    </section>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  catalog,
  loading,
  dailySchedule,
  scheduleLoading,
  scheduleLastUpdated,
  recommendations,
  watchlist,
  watchlistMap,
  onRefreshSchedule,
  onSelectMedia,
  onReadMedia,
  onQuickTrack,
  onIncrementProgress,
  onNavigate,
  onSearchSubmit,
}) => {
  const activeQueue = watchlist
    .filter((item) => item.status === 'WATCHING' || item.status === 'REWATCHING')
    .slice(0, 4);
  const [heroSearch, setHeroSearch] = useState('');
  const [heroSuggestions, setHeroSuggestions] = useState<AnimeMedia[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const spotlight = catalog?.trending?.[0] || null;
  const featuredManga = catalog?.popularManga?.[0] || null;

  useEffect(() => {
    if (!heroSearch.trim() || heroSearch.trim().length < 2) {
      setHeroSuggestions([]);
      return;
    }
    const t = window.setTimeout(async () => {
      const res = await fetchQuickSuggestions(heroSearch);
      setHeroSuggestions(res);
    }, 240);
    return () => window.clearTimeout(t);
  }, [heroSearch]);

  if (loading && !catalog) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        <div className="h-[380px] rounded-2xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-2.5">
              <div className="aspect-[2/3] rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
              <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
              <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-12 pb-16">
      {/* Editorial Hero Spotlight */}
      <section className="relative min-h-[380px] sm:min-h-[430px] flex items-center overflow-hidden border-b border-slate-200 dark:border-slate-800/80 bg-[#0B1120]">
        <div className="absolute inset-0">
          <img
            src={spotlight?.bannerImage || ASSETS.heroBackdrop}
            alt={spotlight ? getDisplayTitle(spotlight.title) : 'AnimeVerse featured spotlight'}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== ASSETS.heroBackdrop) {
                target.src = ASSETS.heroBackdrop;
              }
            }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/95 via-[#0B1120]/80 to-[#0B1120]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-transparent to-transparent" />
        </div>

        <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
          <div className="max-w-2xl space-y-5">
            {spotlight && (
              <p className="text-xs font-medium text-blue-400 tracking-wide">
                Featured Trending · {spotlight.seasonYear || 2026} ·{' '}
                {spotlight.averageScore ? `${(spotlight.averageScore / 10).toFixed(1)} Score` : 'Top Pick'} · 100% Free Tracker &amp; Manga Reader
              </p>
            )}

            <h1 className="text-3xl sm:text-5xl font-extrabold font-display text-white tracking-tight leading-[1.1]">
              {spotlight ? getDisplayTitle(spotlight.title) : 'Track anime, read manga, and discover every series.'}
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed line-clamp-3 max-w-xl">
              {spotlight
                ? cleanSynopsis(spotlight.description)
                : 'Your free all-in-one platform to organize watchlists, read manga with English and Hindi support, track live release countdowns, and share reviews.'}
            </p>

            {/* Primary Hero Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {spotlight && (
                <>
                  <button
                    type="button"
                    onClick={() => onSelectMedia(spotlight)}
                    className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickTrack(spotlight)}
                    className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium border border-white/15 backdrop-blur-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Track Title</span>
                  </button>
                </>
              )}
              {featuredManga && (
                <button
                  type="button"
                  onClick={() => onReadMedia(featuredManga)}
                  className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium border border-white/15 backdrop-blur-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 text-blue-400" />
                  <span>Open Manga Reader</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="px-4 py-2.5 rounded-lg text-slate-200 hover:text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <CalendarClock className="w-4 h-4 text-blue-400" />
                <span>Live Release Schedule</span>
              </button>
            </div>

            {/* Instant Search Bar with Live Suggestions */}
            <div className="relative pt-3 max-w-xl">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (heroSearch.trim()) {
                    setShowDropdown(false);
                    onSearchSubmit(heroSearch.trim());
                  }
                }}
                className="flex items-center rounded-xl bg-slate-900/90 border border-slate-700/90 focus-within:border-blue-500 overflow-hidden"
              >
                <Search className="w-4 h-4 text-slate-400 ml-4 shrink-0" />
                <input
                  type="text"
                  value={heroSearch}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                  onChange={(e) => {
                    setHeroSearch(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Instant search anime or manga (e.g. Frieren, Solo Leveling, Berserk)..."
                  className="w-full px-3 py-3 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="px-4 py-3 text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {showDropdown && heroSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 mt-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden z-30 divide-y divide-slate-100 dark:divide-slate-800">
                  {heroSuggestions.map((item) => (
                    <button
                      key={`hero-${item.type}-${item.id}`}
                      type="button"
                      onMouseDown={() => {
                        setShowDropdown(false);
                        onSelectMedia(item);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <img
                        src={item.coverImage.large}
                        alt={getDisplayTitle(item.title)}
                        referrerPolicy="no-referrer"
                        className="w-9 h-12 rounded object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {getDisplayTitle(item.title)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          {item.type} · {item.seasonYear || 'TBA'} · {item.genres.slice(0, 2).join(' / ')}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Context-Aware Continue Watching & Reading Shelf (1-Tap Progress Logging) */}
        {activeQueue.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight">
                  Continue Watching &amp; Reading
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  One-tap progress updates from your active queue
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Open Tracker</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {activeQueue.map((entry) => {
                const pct =
                  entry.totalEpisodes > 0
                    ? Math.min(100, Math.round((entry.progress / entry.totalEpisodes) * 100))
                    : 0;
                const entryMedia: AnimeMedia = {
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
                  status: 'RELEASING',
                  format: entry.mediaType === 'MANGA' ? 'MANGA' : 'TV',
                };
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectMedia(entryMedia)}
                      className="shrink-0 w-12 h-16 rounded-lg overflow-hidden bg-slate-200 dark:bg-slate-800"
                    >
                      <img
                        src={entry.coverImage}
                        alt={entry.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectMedia(entryMedia)}
                        className="text-left block w-full text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-500 truncate"
                      >
                        {entry.title}
                      </button>
                      <div className="flex items-center justify-between text-xs font-mono-nums text-slate-500 dark:text-slate-400">
                        <span>
                          {entry.mediaType === 'MANGA' ? 'Ch.' : 'Ep.'} {entry.progress}
                          {entry.totalEpisodes > 0 ? ` / ${entry.totalEpisodes}` : ''}
                        </span>
                        {entry.totalEpisodes > 0 && <span>{pct}%</span>}
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full transition-all"
                          style={{ width: `${entry.totalEpisodes > 0 ? pct : 35}%` }}
                        />
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onIncrementProgress(entry)}
                          className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-xs font-mono-nums font-semibold transition-colors"
                        >
                          +1 {entry.mediaType === 'MANGA' ? 'Ch' : 'Ep'}
                        </button>
                        {entry.mediaType === 'MANGA' && (
                          <button
                            type="button"
                            onClick={() => onReadMedia(entryMedia)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Read</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Daily Updated Anime Feed with Live Timings */}
        <DailyAnimeFeed
          schedule={dailySchedule}
          loading={scheduleLoading}
          lastUpdated={scheduleLastUpdated}
          watchlistMap={watchlistMap}
          onRefresh={onRefreshSchedule}
          onSelectMedia={onSelectMedia}
          onQuickTrack={onQuickTrack}
          onOpenFullSchedule={() => onNavigate('schedule')}
        />

        {/* Personalized Recommendations */}
        {recommendations.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-blue-500 shrink-0" aria-hidden="true" />
                  <span>Recommended For You</span>
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  Personalized from your watch history, ratings, and favorite genres
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Tune via Watchlist
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
              {recommendations.slice(0, 6).map((media) => (
                <MediaCard
                  key={`rec-${media.id}`}
                  media={media}
                  trackedEntry={watchlistMap.get(`${media.type}_${media.id}`)}
                  onSelect={onSelectMedia}
                  onRead={onReadMedia}
                  onQuickTrack={onQuickTrack}
                  onIncrementProgress={onIncrementProgress}
                />
              ))}
            </div>
          </section>
        )}

        {catalog && (
          <>
            <SectionRow
              title="Trending Now"
              subtitle="Most active anime series across the community this week"
              items={catalog.trending}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('discover')}
            />

            <SectionRow
              title="Currently Airing"
              subtitle="New episodes releasing weekly with live broadcast countdown timers"
              items={catalog.airing}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('schedule')}
              viewAllLabel="View live schedule"
            />

            <SectionRow
              title="All-Time Popular"
              subtitle="Essential fan favorites tracked by millions of viewers"
              items={catalog.popular}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('discover')}
            />

            <SectionRow
              title="Top Rated Anime"
              subtitle="Critically acclaimed stories ranked highest by viewers"
              items={catalog.topRated}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('discover')}
            />

            <SectionRow
              title="Upcoming Releases"
              subtitle="Anticipated anime premiering in upcoming seasons"
              items={catalog.upcoming}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('discover')}
            />

            {/* Manga Editorial Banner Split */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
              <img
                src={ASSETS.mangaBanner}
                alt="Manga library showcase"
                className="w-full h-56 sm:h-64 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0B1120]/95 via-[#0B1120]/75 to-transparent flex items-center p-6 sm:p-10">
                <div className="max-w-lg space-y-3">
                  <p className="text-xs font-medium text-blue-400">Built-In Manga Reader</p>
                  <h2 className="text-2xl sm:text-3xl font-bold font-display text-white">
                    Read Popular &amp; Recently Updated Manga
                  </h2>
                  <p className="text-sm text-slate-300">
                    Read in vertical webtoon, single-page, or right-to-left spread modes with Zen focus mode, keyboard shortcuts, bookmarks, offline downloads, and page sync.
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {featuredManga && (
                      <button
                        type="button"
                        onClick={() => onReadMedia(featuredManga)}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>Launch Manga Reader</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('manga')}
                      className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-medium border border-white/15 transition-colors"
                    >
                      Browse Manga Catalog
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <SectionRow
              title="Popular Manga"
              items={catalog.popularManga}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('manga')}
              viewAllLabel="Explore manga"
            />

            <SectionRow
              title="Recently Updated Manga"
              items={catalog.recentManga}
              watchlistMap={watchlistMap}
              onSelectMedia={onSelectMedia}
              onReadMedia={onReadMedia}
              onQuickTrack={onQuickTrack}
              onIncrementProgress={onIncrementProgress}
              onViewAll={() => onNavigate('manga')}
              viewAllLabel="Explore manga"
            />
          </>
        )}
      </div>
    </div>
  );
};
