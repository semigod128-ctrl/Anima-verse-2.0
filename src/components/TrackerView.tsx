import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  FolderPlus,
  BookOpen,
  Star,
  Download,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnimeMedia,
  CustomCollection,
  MediaType,
  WatchlistEntry,
  WatchStatus,
} from '../types/index.ts';

interface TrackerViewProps {
  user: User | null;
  watchlist: WatchlistEntry[];
  collections: CustomCollection[];
  onSignIn: () => void;
  onIncrementProgress: (entry: WatchlistEntry) => Promise<void>;
  onEditEntry: (entry: WatchlistEntry) => void;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onCreateCollection: (name: string, description: string) => Promise<void>;
  onDeleteCollection: (collectionId: string) => Promise<void>;
  onOpenMedia: (media: AnimeMedia) => void;
  onReadMedia: (media: AnimeMedia) => void;
  onBrowseCatalog: () => void;
}

const STATUS_TABS: { id: 'ALL' | WatchStatus; label: string }[] = [
  { id: 'ALL', label: 'All Entries' },
  { id: 'WATCHING', label: 'Watching' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'PLANNING', label: 'Planning' },
  { id: 'ON_HOLD', label: 'On Hold' },
  { id: 'DROPPED', label: 'Dropped' },
  { id: 'REWATCHING', label: 'Rewatching' },
];

export const TrackerView: React.FC<TrackerViewProps> = ({
  user,
  watchlist,
  collections,
  onSignIn,
  onIncrementProgress,
  onEditEntry,
  onDeleteEntry,
  onCreateCollection,
  onDeleteCollection,
  onOpenMedia,
  onReadMedia,
  onBrowseCatalog,
}) => {
  const [mediaFilter, setMediaFilter] = useState<'ALL' | MediaType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | WatchStatus>('ALL');
  const [collectionFilter, setCollectionFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'TITLE' | 'SCORE' | 'PROGRESS'>('SCORE');

  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [colError, setColError] = useState('');

  const filtered = useMemo(() => {
    return watchlist
      .filter((w) => mediaFilter === 'ALL' || w.mediaType === mediaFilter)
      .filter((w) => statusFilter === 'ALL' || w.status === statusFilter)
      .filter((w) => collectionFilter === 'ALL' || w.customCollection === collectionFilter)
      .filter(
        (w) =>
          !search.trim() ||
          w.title.toLowerCase().includes(search.toLowerCase()) ||
          w.notes.toLowerCase().includes(search.toLowerCase()),
      )
      .sort((a, b) => {
        if (sortBy === 'SCORE') return b.score - a.score;
        if (sortBy === 'PROGRESS') return b.progress - a.progress;
        return a.title.localeCompare(b.title);
      });
  }, [watchlist, mediaFilter, statusFilter, collectionFilter, search, sortBy]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Personal Anime &amp; Manga Tracker
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Sign in free to organize your shows into Watching, Completed, Planning, On Hold, Dropped,
          and Rewatching lists, track episodes, add notes, and build custom collections synced across devices.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const toMediaStub = (entry: WatchlistEntry): AnimeMedia => ({
    id: entry.mediaId,
    type: entry.mediaType,
    title: { romaji: entry.title, english: entry.title, native: null },
    coverImage: { large: entry.coverImage, color: null },
    genres: entry.genres,
    averageScore: entry.score ? entry.score * 10 : null,
    episodes: entry.mediaType === 'ANIME' ? entry.totalEpisodes : null,
    chapters: entry.mediaType === 'MANGA' ? entry.totalEpisodes : null,
    seasonYear: entry.releaseYear,
    status: 'FINISHED',
    format: entry.mediaType === 'MANGA' ? 'MANGA' : 'TV',
  });

  const handleAddCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    setColError('');
    if (!newColName.trim()) {
      setColError('Collection name is required.');
      return;
    }
    try {
      await onCreateCollection(newColName.trim(), newColDesc.trim());
      setNewColName('');
      setNewColDesc('');
      setNewColOpen(false);
    } catch (err) {
      setColError(err instanceof Error ? err.message : 'Failed to create collection.');
    }
  };

  const handleExportWatchlist = (format: 'json' | 'csv') => {
    let content = '';
    let mime = 'application/json;charset=utf-8';
    if (format === 'json') {
      content = JSON.stringify(watchlist, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8';
      const header = ['Title', 'Type', 'Status', 'Progress', 'Total', 'Score', 'Collection', 'Notes'];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = watchlist.map((w) =>
        [w.title, w.mediaType, w.status, w.progress, w.totalEpisodes, w.score, w.customCollection, w.notes]
          .map(esc)
          .join(','),
      );
      content = [header.join(','), ...rows].join('\n');
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animeverse_watchlist.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
            My Watchlist &amp; Library
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 font-mono-nums">
            {watchlist.length} tracked titles · {collections.length} custom collections
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {watchlist.length > 0 && (
            <button
              type="button"
              onClick={() => handleExportWatchlist('csv')}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setNewColOpen((prev) => !prev)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 flex items-center gap-1.5"
          >
            <FolderPlus className="w-4 h-4" />
            <span>New Collection</span>
          </button>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Title</span>
          </button>
        </div>
      </div>

      {/* Custom Collection Creator */}
      {newColOpen && (
        <form
          onSubmit={handleAddCollection}
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full space-y-1">
            <label className="text-xs font-medium text-slate-500">Collection Name</label>
            <input
              type="text"
              maxLength={80}
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="e.g., Top 10 Masterpieces, Comfort Slice of Life"
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <div className="flex-1 w-full space-y-1">
            <label className="text-xs font-medium text-slate-500">Short Description</label>
            <input
              type="text"
              maxLength={300}
              value={newColDesc}
              onChange={(e) => setNewColDesc(e.target.value)}
              placeholder="Optional note about this collection..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap"
          >
            Create
          </button>
          {colError && <p className="text-xs text-rose-500">{colError}</p>}
        </form>
      )}

      {/* Status Category Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {STATUS_TABS.map((tab) => {
          const count =
            tab.id === 'ALL'
              ? watchlist.length
              : watchlist.filter((w) => w.status === tab.id).length;
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-500'
              }`}
            >
              {tab.label} <span className="font-mono-nums opacity-75 ml-1">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Controls Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter your list or notes..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          aria-label="Filter media type"
          value={mediaFilter}
          onChange={(e) => setMediaFilter(e.target.value as 'ALL' | MediaType)}
          className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
        >
          <option value="ALL">Anime &amp; Manga</option>
          <option value="ANIME">Anime Only</option>
          <option value="MANGA">Manga Only</option>
        </select>

        <select
          aria-label="Filter by custom collection"
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
        >
          <option value="ALL">All Collections</option>
          {collections.map((c) => (
            <option key={c.id} value={c.name}>
              Collection: {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort list"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'TITLE' | 'SCORE' | 'PROGRESS')}
          className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
        >
          <option value="SCORE">Sort: Highest Rated</option>
          <option value="PROGRESS">Sort: Most Progress</option>
          <option value="TITLE">Sort: Alphabetical</option>
        </select>
      </div>

      {/* Custom collections strip */}
      {collections.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Your Collections:</span>
          {collections.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                onClick={() =>
                  setCollectionFilter((prev) => (prev === c.name ? 'ALL' : c.name))
                }
                className={`font-medium ${
                  collectionFilter === c.name
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {c.name}
              </button>
              <button
                type="button"
                onClick={() => onDeleteCollection(c.id)}
                aria-label={`Delete collection ${c.name}`}
                className="text-slate-400 hover:text-rose-500"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Watchlist Table / List */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            Your list is empty for this view
          </p>
          <p className="text-sm text-slate-500">
            Browse the Anime or Manga catalog and click Track to save entries here.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Discover Titles
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4">Title</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-3">Progress</th>
                  <th className="py-3.5 px-3 text-right">Score</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.map((entry) => {
                  const pct =
                    entry.totalEpisodes > 0
                      ? Math.min(100, Math.round((entry.progress / entry.totalEpisodes) * 100))
                      : 0;
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <img
                            src={entry.coverImage}
                            alt={entry.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-14 rounded object-cover shrink-0 bg-slate-800 cursor-pointer"
                            onClick={() => onOpenMedia(toMediaStub(entry))}
                          />
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenMedia(toMediaStub(entry))}
                              className="font-semibold text-slate-900 dark:text-white hover:text-blue-500 text-left line-clamp-1"
                            >
                              {entry.title}
                            </button>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {entry.mediaType}
                              {entry.customCollection ? ` · ${entry.customCollection}` : ''}
                              {entry.notes ? ` · “${entry.notes.slice(0, 48)}”` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-300">
                        {entry.status.replace('_', ' ')}
                      </td>

                      <td className="py-3 px-3 min-w-[160px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-nums text-xs text-slate-700 dark:text-slate-200">
                            {entry.progress} / {entry.totalEpisodes || '?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onIncrementProgress(entry)}
                            className="px-2 py-0.5 rounded bg-blue-600/15 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white text-xs font-mono-nums font-semibold transition-colors"
                          >
                            +1
                          </button>
                        </div>
                        {entry.totalEpisodes > 0 && (
                          <div className="mt-1.5 h-1.5 w-28 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {entry.score > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                            {entry.score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {entry.mediaType === 'MANGA' && (
                            <button
                              type="button"
                              onClick={() => onReadMedia(toMediaStub(entry))}
                              title="Open in Manga Reader"
                              className="p-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                            >
                              <BookOpen className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            title="Edit entry"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            title="Remove entry"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
