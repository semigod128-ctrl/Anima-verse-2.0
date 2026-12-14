import React, { useState, useEffect, useCallback } from 'react';
import { Search, SlidersHorizontal, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import type { AnimeMedia, CustomMediaItem, MediaType, WatchlistEntry } from '../types/index.ts';
import {
  ANIME_FORMATS,
  ANIME_GENRES,
  MANGA_FORMATS,
  searchMediaCatalog,
  type SearchPageResult,
} from '../lib/anilist.ts';
import { MediaCard } from './MediaCard.tsx';
import { ASSETS } from '../lib/assets.ts';

interface DiscoverViewProps {
  mediaType: MediaType;
  initialSearch?: string;
  customMedia: CustomMediaItem[];
  watchlistMap: Map<string, WatchlistEntry>;
  onSelectMedia: (media: AnimeMedia) => void;
  onReadMedia: (media: AnimeMedia) => void;
  onQuickTrack: (media: AnimeMedia) => void;
}

const YEARS = Array.from({ length: 37 }, (_, i) => 2026 - i);

export const DiscoverView: React.FC<DiscoverViewProps> = ({
  mediaType,
  initialSearch = '',
  customMedia,
  watchlistMap,
  onSelectMedia,
  onReadMedia,
  onQuickTrack,
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [genre, setGenre] = useState('ALL');
  const [year, setYear] = useState<string>('');
  const [minScore, setMinScore] = useState<string>('');
  const [format, setFormat] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [studio, setStudio] = useState('');
  const [sort, setSort] = useState('TRENDING_DESC');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<SearchPageResult>({
    media: [],
    pageInfo: { total: 0, currentPage: 1, lastPage: 1, hasNextPage: false },
  });

  useEffect(() => {
    setSearch(initialSearch);
    setPage(1);
  }, [initialSearch, mediaType]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchMediaCatalog({
        type: mediaType,
        search,
        genre,
        year: year ? Number(year) : null,
        minScore: minScore ? Number(minScore) : null,
        format,
        status,
        studio,
        sort,
        page,
        perPage: 18,
      });

      // Merge any admin-added custom entries matching the mediaType & search filters on page 1
      let merged = data.media;
      if (page === 1 && customMedia.length > 0) {
        const customMapped: AnimeMedia[] = customMedia
          .filter((cm) => cm.mediaType === mediaType)
          .filter((cm) => !search.trim() || cm.title.toLowerCase().includes(search.toLowerCase()))
          .filter((cm) => genre === 'ALL' || cm.genres.includes(genre))
          .filter((cm) => !year || cm.releaseYear === Number(year))
          .filter((cm) => !minScore || cm.averageScore >= Number(minScore) * 10)
          .filter((cm) => format === 'ALL' || cm.format === format)
          .filter((cm) => status === 'ALL' || cm.status === status)
          .map((cm) => ({
            id: cm.mediaId,
            type: cm.mediaType,
            title: { romaji: cm.title, english: cm.title, native: cm.nativeTitle },
            coverImage: { large: cm.coverImage || ASSETS.heroBackdrop, color: '#2563eb' },
            bannerImage: cm.bannerImage || ASSETS.heroBackdrop,
            description: cm.synopsis,
            genres: cm.genres,
            averageScore: cm.averageScore,
            episodes: cm.mediaType === 'ANIME' ? cm.episodes : null,
            chapters: cm.mediaType === 'MANGA' ? cm.episodes : null,
            seasonYear: cm.releaseYear,
            status: cm.status,
            format: cm.format,
            studios: cm.studio ? { nodes: [{ id: 1, name: cm.studio }] } : undefined,
            isCustom: true,
          }));
        merged = [...customMapped, ...data.media];
      }

      setResult({ media: merged, pageInfo: data.pageInfo });
    } finally {
      setLoading(false);
    }
  }, [mediaType, search, genre, year, minScore, format, status, studio, sort, page, customMedia]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      runSearch();
    }, 220);
    return () => window.clearTimeout(t);
  }, [runSearch]);

  const resetFilters = () => {
    setSearch('');
    setGenre('ALL');
    setYear('');
    setMinScore('');
    setFormat('ALL');
    setStatus('ALL');
    setStudio('');
    setSort('TRENDING_DESC');
    setPage(1);
  };

  const formats = mediaType === 'MANGA' ? MANGA_FORMATS : ANIME_FORMATS;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
            {mediaType === 'MANGA' ? 'Manga & Light Novels' : 'Discover Anime'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {mediaType === 'MANGA'
              ? 'Filter thousands of manga series, manhwa, and light novels by genre, year, rating, and status.'
              : 'Search the live AniList database by genre, release year, studio, format, rating, and popularity.'}
          </p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Filters</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${mediaType === 'MANGA' ? 'manga' : 'anime'} titles...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            aria-label="Filter by genre"
            value={genre}
            onChange={(e) => {
              setGenre(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Genres</option>
            {ANIME_GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort results"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="TRENDING_DESC">Sort: Trending</option>
            <option value="POPULARITY_DESC">Sort: Most Popular</option>
            <option value="SCORE_DESC">Sort: Highest Rated</option>
            <option value="START_DATE_DESC">Sort: Newest Release</option>
            <option value="UPDATED_AT_DESC">Sort: Recently Updated</option>
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          <select
            aria-label="Filter by release year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="">Any Year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by minimum rating"
            value={minScore}
            onChange={(e) => {
              setMinScore(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="">Any Rating</option>
            <option value="9">9.0+ Masterpiece</option>
            <option value="8">8.0+ Great</option>
            <option value="7">7.0+ Good</option>
            <option value="6">6.0+ Fine</option>
          </select>

          <select
            aria-label="Filter by format"
            value={format}
            onChange={(e) => {
              setFormat(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Formats</option>
            {formats.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by release status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="RELEASING">Currently Releasing</option>
            <option value="FINISHED">Finished</option>
            <option value="NOT_YET_RELEASED">Upcoming</option>
            <option value="HIATUS">On Hiatus</option>
          </select>

          <input
            type="text"
            value={studio}
            onChange={(e) => {
              setStudio(e.target.value);
              setPage(1);
            }}
            placeholder={mediaType === 'MANGA' ? 'Filter tag / studio...' : 'Studio (e.g. MAPPA)'}
            className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-mono-nums">
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Showing {result.media.length} titles on page {page}
        </span>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2.5">
              <div className="aspect-[2/3] rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="h-4 w-4/5 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            </div>
          ))}
        </div>
      ) : result.media.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            No matching titles found
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Try clearing a filter or broadening your search term.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-5">
          {result.media.map((media) => (
            <MediaCard
              key={`${media.type}-${media.id}`}
              media={media}
              trackedEntry={watchlistMap.get(`${media.type}_${media.id}`)}
              onSelect={onSelectMedia}
              onRead={onReadMedia}
              onQuickTrack={onQuickTrack}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-center gap-3 pt-4">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => {
            setPage((p) => Math.max(1, p - 1));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>
        <span className="text-sm font-mono-nums text-slate-600 dark:text-slate-400 px-3">
          Page {page}
        </span>
        <button
          type="button"
          disabled={!result.pageInfo.hasNextPage || loading}
          onClick={() => {
            setPage((p) => p + 1);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
