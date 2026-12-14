import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import type { User } from 'firebase/auth';
import type { WatchlistEntry } from '../types/index.ts';

interface StatsViewProps {
  user: User | null;
  watchlist: WatchlistEntry[];
  onSignIn: () => void;
  onBrowseCatalog: () => void;
}

const CHART_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#64748B'];

export const StatsView: React.FC<StatsViewProps> = ({
  user,
  watchlist,
  onSignIn,
  onBrowseCatalog,
}) => {
  const analytics = useMemo(() => {
    const animeList = watchlist.filter((w) => w.mediaType === 'ANIME');
    const mangaList = watchlist.filter((w) => w.mediaType === 'MANGA');
    const totalEpisodes = animeList.reduce((acc, w) => acc + (w.progress || 0), 0);
    const totalChapters = mangaList.reduce((acc, w) => acc + (w.progress || 0), 0);
    const totalMinutes = animeList.reduce(
      (acc, w) => acc + (w.progress || 0) * (w.durationMins || 24),
      0,
    );
    const totalHours = +(totalMinutes / 60).toFixed(1);
    const totalDays = +(totalHours / 24).toFixed(1);

    const rated = watchlist.filter((w) => w.score > 0);
    const meanScore = rated.length
      ? (rated.reduce((sum, w) => sum + w.score, 0) / rated.length).toFixed(2)
      : '—';

    // Favorite Genres
    const genreMap = new Map<string, number>();
    watchlist.forEach((w) => {
      (w.genres || []).forEach((g) => genreMap.set(g, (genreMap.get(g) || 0) + 1));
    });
    const genres = Array.from(genreMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    // Favorite Studios
    const studioMap = new Map<string, number>();
    animeList.forEach((w) => {
      if (w.studio) studioMap.set(w.studio, (studioMap.get(w.studio) || 0) + 1);
    });
    const studios = Array.from(studioMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count]) => ({ name, count }));

    // Status breakdown
    const statusLabels: Record<string, string> = {
      WATCHING: 'Watching',
      COMPLETED: 'Completed',
      PLANNING: 'Planning',
      ON_HOLD: 'On Hold',
      DROPPED: 'Dropped',
      REWATCHING: 'Rewatching',
    };
    const statusCounts = Object.entries(statusLabels)
      .map(([key, label]) => ({
        name: label,
        value: watchlist.filter((w) => w.status === key).length,
      }))
      .filter((item) => item.value > 0);

    // Release Year distribution
    const yearMap = new Map<number, number>();
    watchlist.forEach((w) => {
      if (w.releaseYear >= 1980 && w.releaseYear <= 2030) {
        yearMap.set(w.releaseYear, (yearMap.get(w.releaseYear) || 0) + 1);
      }
    });
    const yearly = Array.from(yearMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([year, titles]) => ({ year: String(year), titles }));

    // Score Distribution
    const scores = Array.from({ length: 10 }, (_, idx) => {
      const s = idx + 1;
      return { score: `${s}`, count: rated.filter((w) => Math.round(w.score) === s).length };
    });

    return {
      totalTitles: watchlist.length,
      completedCount: watchlist.filter((w) => w.status === 'COMPLETED').length,
      totalEpisodes,
      totalChapters,
      totalHours,
      totalDays,
      meanScore,
      genres,
      studios,
      statusCounts,
      yearly,
      scores,
    };
  }, [watchlist]);

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Personal Statistics Dashboard
        </h1>
        <p className="text-sm sm:text-base text-slate-500">
          Sign in to visualize your real watch time, favorite genres, studios, rating curves, and yearly viewing history.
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

  if (watchlist.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          No Watch Data Yet
        </h1>
        <p className="text-sm text-slate-500">
          Track anime or manga in your watchlist to unlock live interactive charts computed from your actual viewing history.
        </p>
        <button
          type="button"
          onClick={onBrowseCatalog}
          className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          Browse Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
          Personal Statistics Dashboard
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Computed live from your tracked anime and manga library.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Titles Tracked</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-nums text-slate-900 dark:text-white mt-1">
            {analytics.totalTitles}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-nums">
            {analytics.completedCount} completed
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Episodes &amp; Chapters</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-nums text-slate-900 dark:text-white mt-1">
            {analytics.totalEpisodes}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-nums">
            {analytics.totalChapters} manga chapters read
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Estimated Watch Time</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-nums text-blue-600 dark:text-blue-400 mt-1">
            {analytics.totalHours}h
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono-nums">
            {analytics.totalDays} days total
          </p>
        </div>

        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">Mean Rating</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono-nums text-amber-500 mt-1">
            {analytics.meanScore}
          </p>
          <p className="text-xs text-slate-500 mt-1">Out of 10.0</p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Favorite Genres */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Favorite Genres
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.genres} layout="vertical" margin={{ left: 20, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#3B82F6" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            List Status Distribution
          </h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.statusCounts}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={3}
                  label={({ name, value }) => `${name} (${value})`}
                >
                  {analytics.statusCounts.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Rating Distribution */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Score Distribution (1–10)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.scores}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="score" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Yearly Distribution & Top Studios */}
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Titles by Release Year
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics.yearly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="titles"
                  stroke="#3B82F6"
                  fill="#3B82F6"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Favorite Studios Table */}
      {analytics.studios.length > 0 && (
        <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Top Animation Studios
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {analytics.studios.map((st) => (
              <div
                key={st.name}
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {st.name}
                </p>
                <p className="text-xs font-mono-nums text-blue-600 dark:text-blue-400 mt-0.5">
                  {st.count} {st.count === 1 ? 'title' : 'titles'}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
