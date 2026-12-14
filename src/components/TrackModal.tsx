import React, { useState, useEffect } from 'react';
import { X, Trash2 } from 'lucide-react';
import type { AnimeMedia, CustomCollection, WatchlistEntry, WatchStatus } from '../types/index.ts';
import { getDisplayTitle } from '../lib/anilist.ts';

interface TrackModalProps {
  media: AnimeMedia;
  existingEntry?: WatchlistEntry;
  collections: CustomCollection[];
  onClose: () => void;
  onSave: (payload: {
    status: WatchStatus;
    progress: number;
    score: number;
    notes: string;
    customCollection: string;
    isPublic: boolean;
  }) => Promise<void>;
  onDelete?: (entryId: string) => Promise<void>;
}

const STATUSES: { value: WatchStatus; label: string }[] = [
  { value: 'WATCHING', label: 'Watching / Reading' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'PLANNING', label: 'Planning to Watch' },
  { value: 'ON_HOLD', label: 'On Hold' },
  { value: 'DROPPED', label: 'Dropped' },
  { value: 'REWATCHING', label: 'Rewatching' },
];

export const TrackModal: React.FC<TrackModalProps> = ({
  media,
  existingEntry,
  collections,
  onClose,
  onSave,
  onDelete,
}) => {
  const maxUnits = media.type === 'MANGA' ? media.chapters || 0 : media.episodes || 0;
  const [status, setStatus] = useState<WatchStatus>(existingEntry?.status || 'WATCHING');
  const [progress, setProgress] = useState<number>(existingEntry?.progress || 0);
  const [score, setScore] = useState<number>(existingEntry?.score || 0);
  const [notes, setNotes] = useState<string>(existingEntry?.notes || '');
  const [customCollection, setCustomCollection] = useState<string>(
    existingEntry?.customCollection || '',
  );
  const [isPublic, setIsPublic] = useState<boolean>(existingEntry?.isPublic ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'COMPLETED' && maxUnits > 0 && progress < maxUnits) {
      setProgress(maxUnits);
    }
  }, [status, maxUnits, progress]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (progress < 0 || progress > 5000) {
      setError('Progress must be between 0 and 5000.');
      return;
    }
    if (score < 0 || score > 10) {
      setError('Score must be between 0 and 10.');
      return;
    }
    setSaving(true);
    try {
      await onSave({ status, progress, score, notes, customCollection, isPublic });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save watchlist entry.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0 pr-3">
            <h3 className="text-base font-bold font-display text-slate-900 dark:text-white truncate">
              {existingEntry ? 'Edit List Entry' : 'Add to List'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {getDisplayTitle(media.title)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <p className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs">
              {error}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as WatchStatus)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Rating (0–10)
              </span>
              <select
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 font-mono-nums focus:outline-none focus:border-blue-500"
              >
                <option value={0}>Not Rated</option>
                {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} / 10
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {media.type === 'MANGA' ? 'Chapters Read' : 'Episodes Watched'}{' '}
                {maxUnits > 0 ? `(of ${maxUnits})` : ''}
              </span>
              <input
                type="number"
                min={0}
                max={maxUnits > 0 ? maxUnits : 5000}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Custom Collection
              </span>
              <select
                value={customCollection}
                onChange={(e) => setCustomCollection(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="">None</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Personal Notes
            </span>
            <textarea
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Write thoughts, favorite arcs, or where you left off..."
              className="w-full px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 resize-none"
            />
          </label>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Show this entry on my public profile collection</span>
          </label>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
            {existingEntry && onDelete ? (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onDelete(existingEntry.id);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-3 py-2 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                {saving ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
