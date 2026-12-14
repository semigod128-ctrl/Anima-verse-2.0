import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarClock,
  ArrowUpRight,
  Plus,
  Check,
  RefreshCw,
  Clock,
  Search,
  Globe,
} from 'lucide-react';
import type { AiringScheduleItem, AnimeMedia, WatchlistEntry } from '../types/index.ts';
import { getDisplayTitle } from '../lib/anilist.ts';
import { formatBroadcastTime, formatCountdownLabel } from './DailyAnimeFeed.tsx';

interface ScheduleViewProps {
  schedule: AiringScheduleItem[];
  loading: boolean;
  lastUpdated: Date | null;
  watchlistMap: Map<string, WatchlistEntry>;
  onRefresh: () => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onQuickTrack: (media: AnimeMedia) => void;
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  schedule,
  loading,
  lastUpdated,
  watchlistMap,
  onRefresh,
  onSelectMedia,
  onQuickTrack,
}) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [onlyMyList, setOnlyMyList] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UPCOMING' | 'AIRED'>('ALL');
  const [tzMode, setTzMode] = useState<'local' | 'jst' | 'utc'>('local');
  const [use24h, setUse24h] = useState(false);
  const [search, setSearch] = useState('');
  const [nowMs, setNowMs] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const localTzName = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'Local';
    }
  }, []);

  const days = useMemo(() => {
    const base = new Date(nowMs);
    base.setHours(0, 0, 0, 0);
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(base.getTime() + idx * 86400000);
      return {
        idx,
        key: d.toDateString(),
        label:
          idx === 0
            ? 'Today'
            : idx === 1
              ? 'Tomorrow'
              : d.toLocaleDateString(undefined, { weekday: 'short' }),
        dateText: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(nowMs / 3600000)]);

  const nextUpSlot = useMemo(() => {
    const nowSec = Math.floor(nowMs / 1000);
    return schedule
      .filter((item) => item.airingAt > nowSec)
      .sort((a, b) => a.airingAt - b.airingAt)[0] || null;
  }, [schedule, nowMs]);

  const filteredItems = useMemo(() => {
    const targetKey = days[selectedDayIdx]?.key;
    const nowSec = Math.floor(nowMs / 1000);
    const q = search.trim().toLowerCase();

    return schedule
      .filter((item) => new Date(item.airingAt * 1000).toDateString() === targetKey)
      .filter((item) => !onlyMyList || watchlistMap.has(`ANIME_${item.media.id}`))
      .filter((item) => {
        if (statusFilter === 'UPCOMING') return item.airingAt > nowSec;
        if (statusFilter === 'AIRED') return item.airingAt <= nowSec;
        return true;
      })
      .filter((item) => {
        if (!q) return true;
        const t = getDisplayTitle(item.media.title).toLowerCase();
        const studio = item.media.studios?.nodes?.[0]?.name?.toLowerCase() || '';
        return t.includes(q) || studio.includes(q);
      })
      .sort((a, b) => a.airingAt - b.airingAt);
  }, [schedule, days, selectedDayIdx, onlyMyList, watchlistMap, statusFilter, search, nowMs]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 600);
  };

  const liveClock = new Date(nowMs).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24h,
    timeZone: tzMode === 'jst' ? 'Asia/Tokyo' : tzMode === 'utc' ? 'UTC' : undefined,
  });

  const tzLabel = tzMode === 'local' ? localTzName : tzMode === 'jst' ? 'JST (Japan)' : 'UTC';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-16">
      {/* Header with Live Clock & Feed Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <CalendarClock className="w-7 h-7 text-blue-500" />
            <span>Daily Anime Broadcast Feed</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
            <span>Auto-updated daily anime timings &amp; countdowns</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-500" />
              {liveClock} ({tzLabel})
            </span>
            {lastUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums text-xs">
                  Synced {lastUpdated.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs">
            {(
              [
                ['local', 'Local'],
                ['jst', 'JST'],
                ['utc', 'UTC'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTzMode(key)}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                  tzMode === key
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setUse24h((prev) => !prev)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono-nums font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500"
          >
            {use24h ? '24h Clock' : '12h Clock'}
          </button>

          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Feed</span>
          </button>
        </div>
      </div>

      {/* Next Up Spotlight Strip */}
      {nextUpSlot && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-600/10 via-slate-900/5 to-transparent dark:from-blue-600/15 dark:via-slate-900 dark:to-slate-900 border border-blue-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={nextUpSlot.media.coverImage.large}
              alt={getDisplayTitle(nextUpSlot.media.title)}
              referrerPolicy="no-referrer"
              className="w-12 h-16 rounded-lg object-cover shrink-0 bg-slate-800"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
                Next Episode Airing · EP {nextUpSlot.episode}
              </p>
              <button
                type="button"
                onClick={() => onSelectMedia(nextUpSlot.media)}
                className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white hover:text-blue-500 text-left line-clamp-1"
              >
                {getDisplayTitle(nextUpSlot.media.title)}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                {formatBroadcastTime(nextUpSlot.airingAt, tzMode, use24h)} ({tzLabel}) ·{' '}
                {formatCountdownLabel(nextUpSlot.airingAt, nowMs).label}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectMedia(nextUpSlot.media)}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            <span>View Anime</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 7-Day Selector */}
      <div className="grid grid-cols-7 gap-2 overflow-x-auto pb-1">
        {days.map((d) => {
          const active = d.idx === selectedDayIdx;
          const count = schedule.filter(
            (it) => new Date(it.airingAt * 1000).toDateString() === d.key,
          ).length;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => setSelectedDayIdx(d.idx)}
              className={`min-w-[88px] p-3 rounded-xl border text-left transition-colors ${
                active
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <p className="text-xs sm:text-sm font-bold">{d.label}</p>
              <p className={`text-xs font-mono-nums mt-0.5 ${active ? 'text-blue-100' : 'text-slate-500'}`}>
                {d.dateText} · {count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter anime or studio..."
              className="pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs">
            {(
              [
                ['ALL', 'All Slots'],
                ['UPCOMING', 'Upcoming'],
                ['AIRED', 'Aired'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                  statusFilter === id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyMyList}
            onChange={(e) => setOnlyMyList(e.target.checked)}
            className="rounded border-slate-300 text-blue-600"
          />
          <span>Only show my tracked anime</span>
        </label>
      </div>

      {/* Airing List */}
      {loading && schedule.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-16 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">
            No scheduled episodes for this filter
          </p>
          <p className="text-sm text-slate-500">
            {onlyMyList
              ? 'Uncheck "Only show my tracked anime" to see all releases airing on this day.'
              : 'Select another day of the week or clear filters to see upcoming broadcasts.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          {filteredItems.map((slot) => {
            const title = getDisplayTitle(slot.media.title);
            const primaryTime = formatBroadcastTime(slot.airingAt, tzMode, use24h);
            const secondaryJst =
              tzMode !== 'jst' ? `${formatBroadcastTime(slot.airingAt, 'jst', true)} JST` : null;
            const countdown = formatCountdownLabel(slot.airingAt, nowMs);
            const tracked = watchlistMap.get(`ANIME_${slot.media.id}`);

            return (
              <div
                key={slot.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-24 shrink-0">
                    <p className="text-sm font-bold font-mono-nums text-slate-900 dark:text-white">
                      {primaryTime}
                    </p>
                    <p className="text-xs font-mono-nums text-slate-500">
                      EP {slot.episode}
                      {secondaryJst ? ` · ${secondaryJst}` : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMedia(slot.media)}
                    className="shrink-0"
                  >
                    <img
                      src={slot.media.coverImage.large}
                      alt={title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-16 rounded-lg object-cover bg-slate-800"
                    />
                  </button>

                  <div className="min-w-0 space-y-1">
                    <button
                      type="button"
                      onClick={() => onSelectMedia(slot.media)}
                      className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white hover:text-blue-500 text-left line-clamp-1"
                    >
                      {title}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {slot.media.studios?.nodes?.[0]?.name || slot.media.format}
                      {slot.media.genres?.length ? ` · ${slot.media.genres.slice(0, 3).join(' · ')}` : ''}
                      {slot.media.averageScore ? ` · ${(slot.media.averageScore / 10).toFixed(1)} Score` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 flex items-center justify-end gap-1">
                      <Globe className="w-3 h-3" />
                      <span>{countdown.state === 'aired' ? 'Status' : 'Broadcast'}</span>
                    </p>
                    <p
                      className={`text-sm font-bold font-mono-nums ${
                        countdown.state === 'aired'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : countdown.state === 'soon'
                            ? 'text-amber-500'
                            : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {countdown.label}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectMedia(slot.media)}
                    className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Details</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onQuickTrack(slot.media)}
                    className={`p-2 rounded-lg border transition-colors ${
                      tracked
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-500'
                    }`}
                    aria-label={tracked ? 'Edit list entry' : 'Add to watchlist'}
                  >
                    {tracked ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
