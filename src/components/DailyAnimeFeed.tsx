import React, { useState, useEffect, useMemo } from 'react';
import { CalendarClock, Clock, RefreshCw, Plus, Check, ChevronRight } from 'lucide-react';
import type { AiringScheduleItem, AnimeMedia, WatchlistEntry } from '../types/index.ts';
import { getDisplayTitle } from '../lib/anilist.ts';

interface DailyAnimeFeedProps {
  schedule: AiringScheduleItem[];
  loading: boolean;
  lastUpdated: Date | null;
  watchlistMap: Map<string, WatchlistEntry>;
  onRefresh: () => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onQuickTrack: (media: AnimeMedia) => void;
  onOpenFullSchedule: () => void;
}

export function formatBroadcastTime(
  unixSec: number,
  tzMode: 'local' | 'jst' | 'utc',
  use24h: boolean,
): string {
  const date = new Date(unixSec * 1000);
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24h,
  };
  if (tzMode === 'jst') {
    options.timeZone = 'Asia/Tokyo';
  } else if (tzMode === 'utc') {
    options.timeZone = 'UTC';
  }
  return date.toLocaleTimeString(undefined, options);
}

export function formatCountdownLabel(targetUnixSec: number, nowMs: number): {
  label: string;
  state: 'aired' | 'soon' | 'upcoming';
} {
  const diff = Math.floor(targetUnixSec - nowMs / 1000);
  if (diff <= -1800) {
    const minsAgo = Math.floor(Math.abs(diff) / 60);
    if (minsAgo < 60) return { label: `Aired ${minsAgo}m ago`, state: 'aired' };
    const hrsAgo = Math.floor(minsAgo / 60);
    return { label: `Aired ${hrsAgo}h ago`, state: 'aired' };
  }
  if (diff <= 0) {
    return { label: 'Airing Now', state: 'soon' };
  }
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const mins = Math.floor((diff % 3600) / 60);
  const secs = diff % 60;
  if (days > 0) {
    return {
      label: `in ${days}d ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`,
      state: 'upcoming',
    };
  }
  const text = `in ${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return { label: text, state: diff <= 3600 ? 'soon' : 'upcoming' };
}

export const DailyAnimeFeed: React.FC<DailyAnimeFeedProps> = ({
  schedule,
  loading,
  lastUpdated,
  watchlistMap,
  onRefresh,
  onSelectMedia,
  onQuickTrack,
  onOpenFullSchedule,
}) => {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const localTz = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return 'Local Time';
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
        shortDate: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Math.floor(nowMs / 3600000)]);

  const dayItems = useMemo(() => {
    const targetKey = days[selectedDayIdx]?.key;
    return schedule
      .filter((slot) => new Date(slot.airingAt * 1000).toDateString() === targetKey)
      .sort((a, b) => a.airingAt - b.airingAt);
  }, [schedule, days, selectedDayIdx]);

  const handleManualRefresh = () => {
    setRefreshing(true);
    onRefresh();
    window.setTimeout(() => setRefreshing(false), 600);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-blue-500 shrink-0" aria-hidden="true" />
            <span>Daily Updated Anime Feed</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>Live episode broadcast timings ({localTz})</span>
            {lastUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">
                  Updated{' '}
                  {lastUpdated.toLocaleTimeString(undefined, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            <span>Refresh Feed</span>
          </button>
          <button
            type="button"
            onClick={onOpenFullSchedule}
            className="text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Full Schedule</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Day selector strip */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center gap-1 p-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar bg-slate-50/70 dark:bg-slate-950/60">
          {days.map((d) => {
            const count = schedule.filter(
              (s) => new Date(s.airingAt * 1000).toDateString() === d.key,
            ).length;
            const active = d.idx === selectedDayIdx;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDayIdx(d.idx)}
                className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <span>{d.label}</span>
                <span className={`font-mono-nums text-[11px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                  {d.shortDate} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Feed Timings List */}
        {loading && schedule.length === 0 ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-16 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
              />
            ))}
          </div>
        ) : dayItems.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              No scheduled episodes listed for {days[selectedDayIdx]?.label}
            </p>
            <p className="text-xs text-slate-500">
              Select another day above or open the full 7-day release schedule.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {dayItems.slice(0, 6).map((slot) => {
              const title = getDisplayTitle(slot.media.title);
              const localTime = formatBroadcastTime(slot.airingAt, 'local', false);
              const jstTime = formatBroadcastTime(slot.airingAt, 'jst', true);
              const countdown = formatCountdownLabel(slot.airingAt, nowMs);
              const tracked = watchlistMap.get(`ANIME_${slot.media.id}`);

              return (
                <div
                  key={slot.id}
                  className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {/* Broadcast Timing Column */}
                    <div className="w-24 shrink-0">
                      <p className="text-sm font-bold font-mono-nums text-slate-900 dark:text-white flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" aria-hidden="true" />
                        <span>{localTime}</span>
                      </p>
                      <p className="text-[11px] font-mono-nums text-slate-500 dark:text-slate-400">
                        {jstTime} JST · EP {slot.episode}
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
                        className="w-10 h-14 rounded-md object-cover bg-slate-800"
                      />
                    </button>

                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectMedia(slot.media)}
                        className="text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-500 text-left line-clamp-1"
                      >
                        {title}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {slot.media.studios?.nodes?.[0]?.name || slot.media.format}
                        {slot.media.genres?.length ? ` · ${slot.media.genres.slice(0, 2).join(' / ')}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className={`text-xs font-mono-nums font-semibold ${
                        countdown.state === 'aired'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : countdown.state === 'soon'
                            ? 'text-amber-500'
                            : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {countdown.label}
                    </span>

                    <button
                      type="button"
                      onClick={() => onQuickTrack(slot.media)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                        tracked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                      }`}
                    >
                      {tracked ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{tracked ? 'Tracked' : 'Track'}</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {dayItems.length > 6 && (
              <div className="px-4 py-3 text-center bg-slate-50/50 dark:bg-slate-950/40">
                <button
                  type="button"
                  onClick={onOpenFullSchedule}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  View all {dayItems.length} anime broadcasts for {days[selectedDayIdx]?.label}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
