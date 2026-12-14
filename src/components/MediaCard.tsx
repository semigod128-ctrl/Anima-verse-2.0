import React, { useState } from 'react';
import { BookOpen, Plus, Check, Star } from 'lucide-react';
import type { AnimeMedia, WatchlistEntry } from '../types/index.ts';
import { formatStatusLabel, getDisplayTitle } from '../lib/anilist.ts';

interface MediaCardProps {
  media: AnimeMedia;
  trackedEntry?: WatchlistEntry;
  onSelect: (media: AnimeMedia) => void;
  onRead?: (media: AnimeMedia) => void;
  onQuickTrack?: (media: AnimeMedia) => void;
  onIncrementProgress?: (entry: WatchlistEntry) => void;
  compact?: boolean;
}

export const MediaCard: React.FC<MediaCardProps> = ({
  media,
  trackedEntry,
  onSelect,
  onRead,
  onQuickTrack,
  onIncrementProgress,
  compact = false,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const title = getDisplayTitle(media.title);
  const year = media.seasonYear || media.startDate?.year || null;
  const countLabel =
    media.type === 'MANGA'
      ? media.chapters
        ? `${media.chapters} ch`
        : 'Ongoing'
      : media.episodes
        ? `${media.episodes} ep`
        : 'Ongoing';
  const score = media.averageScore ? (media.averageScore / 10).toFixed(1) : null;
  const canQuickIncrement = Boolean(
    trackedEntry &&
      onIncrementProgress &&
      (trackedEntry.totalEpisodes === 0 || trackedEntry.progress < trackedEntry.totalEpisodes),
  );

  return (
    <article className="group flex flex-col min-w-0">
      <div
        onClick={() => onSelect(media)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(media);
          }
        }}
        className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {!imgFailed && media.coverImage?.large ? (
          <img
            src={media.coverImage.extraLarge || media.coverImage.large}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-300">
            <span className="text-xs font-mono-nums text-blue-400 mb-1">{media.format}</span>
            <span className="text-sm font-semibold line-clamp-3">{title}</span>
          </div>
        )}

        {/* Measured scrim for rating and hover quick actions */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

        {score && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-white text-xs font-mono-nums font-medium">
            <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
            <span>{score}</span>
          </div>
        )}

        {trackedEntry && (
          <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-emerald-600/90 backdrop-blur-sm text-white text-[11px] font-mono-nums font-semibold">
            {trackedEntry.mediaType === 'MANGA' ? 'Ch.' : 'Ep.'} {trackedEntry.progress}
            {trackedEntry.totalEpisodes > 0 ? `/${trackedEntry.totalEpisodes}` : ''}
          </div>
        )}

        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-1.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
          {media.type === 'MANGA' && onRead ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRead(media);
              }}
              aria-label={`Read ${title}`}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Read</span>
            </button>
          ) : canQuickIncrement && trackedEntry && onIncrementProgress ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIncrementProgress(trackedEntry);
              }}
              aria-label={`Increment progress for ${title}`}
              title="Log +1 episode"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-mono-nums font-semibold whitespace-nowrap transition-colors"
            >
              <span>+1 {trackedEntry.mediaType === 'MANGA' ? 'Ch' : 'Ep'}</span>
            </button>
          ) : (
            <span />
          )}

          {onQuickTrack && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickTrack(media);
              }}
              aria-label={trackedEntry ? `Update ${title} in list` : `Add ${title} to list`}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                trackedEntry
                  ? 'bg-emerald-600/95 text-white hover:bg-emerald-500'
                  : 'bg-slate-900/85 text-white hover:bg-slate-800 border border-white/15'
              }`}
            >
              {trackedEntry ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{trackedEntry ? 'In List' : 'Track'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="pt-2.5 space-y-1 min-w-0">
        <button
          type="button"
          onClick={() => onSelect(media)}
          className="text-left block w-full text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors line-clamp-1"
          title={title}
        >
          {title}
        </button>

        {/* Clean unboxed inline metadata with typographic separators */}
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap font-mono-nums">
          {year && <span>{year}</span>}
          {year && <span aria-hidden="true">·</span>}
          <span>{countLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-sans">{formatStatusLabel(media.status)}</span>
        </p>

        {!compact && media.genres?.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {media.genres.slice(0, 3).join(' / ')}
          </p>
        )}

        {media.matchReason && (
          <p className="text-xs text-blue-600 dark:text-blue-400 truncate">
            {media.matchReason}
          </p>
        )}
      </div>
    </article>
  );
};
