import React, { useEffect, useState } from 'react';
import {
  Search,
  Home,
  Compass,
  BookOpen,
  CalendarClock,
  ListChecks,
  Users,
  BarChart3,
  Globe,
  Mail,
} from 'lucide-react';
import { fetchQuickSuggestions, getDisplayTitle } from '../lib/anilist.ts';
import type { AnimeMedia, AppView } from '../types/index.ts';
import { ModalFrame } from './ModalFrame.tsx';

interface CommandPaletteModalProps {
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onOpenDns: () => void;
  onOpenFeedback: () => void;
}

const QUICK_ROUTES: { view: AppView; label: string; hint: string; icon: React.FC<{ className?: string }> }[] = [
  { view: 'home', label: 'Home & Daily Anime Feed', hint: 'Dashboard', icon: Home },
  { view: 'discover', label: 'Discover Anime Catalog', hint: 'Browse', icon: Compass },
  { view: 'manga', label: 'Manga Catalog & Reader', hint: 'Read', icon: BookOpen },
  { view: 'schedule', label: 'Live Broadcast Schedule', hint: 'Timings', icon: CalendarClock },
  { view: 'tracker', label: 'Personal Watchlist Tracker', hint: 'My List', icon: ListChecks },
  { view: 'community', label: 'Community Discussions', hint: 'Social', icon: Users },
  { view: 'stats', label: 'Statistics & Taste Analytics', hint: 'Insights', icon: BarChart3 },
];

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  onClose,
  onNavigate,
  onSelectMedia,
  onOpenDns,
  onOpenFeedback,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AnimeMedia[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetchQuickSuggestions(trimmed);
        if (!cancelled) setResults(res);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const filteredRoutes = QUICK_ROUTES.filter(
    (r) =>
      !query.trim() ||
      r.label.toLowerCase().includes(query.trim().toLowerCase()) ||
      r.hint.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <ModalFrame
      title="Quick Command & Search"
      subtitle="Jump to any page or search anime and manga instantly (Ctrl/Cmd + K)"
      icon={<Search className="w-4 h-4 text-blue-500" />}
      maxWidthClass="max-w-xl"
      closeLabel="Close command palette"
      onClose={onClose}
    >
      <div className="p-4 space-y-4">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus-within:border-blue-500">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anime, manga, or type a section name..."
            className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono-nums rounded bg-slate-200 dark:bg-slate-800 text-slate-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto space-y-4 pr-1">
          {query.trim().length >= 2 && (
            <div className="space-y-1.5">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {searching ? 'Searching Catalog...' : `Catalog Matches (${results.length})`}
              </p>
              {results.map((item) => (
                <button
                  key={`${item.type}-${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelectMedia(item);
                    onClose();
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center gap-3 text-left transition-colors"
                >
                  <img
                    src={item.coverImage.large}
                    alt={getDisplayTitle(item.title)}
                    referrerPolicy="no-referrer"
                    className="w-8 h-11 rounded object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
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

          <div className="space-y-1">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Navigate
            </p>
            {filteredRoutes.map(({ view, label, hint, icon: Icon }) => (
              <button
                key={view}
                type="button"
                onClick={() => {
                  onNavigate(view);
                  onClose();
                }}
                className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left transition-colors"
              >
                <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                  <Icon className="w-4 h-4 text-blue-500 shrink-0" />
                  <span>{label}</span>
                </span>
                <span className="text-xs text-slate-400">{hint}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDns();
              }}
              className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Globe className="w-4 h-4 text-blue-500 shrink-0" />
                <span>Private DNS &amp; Custom Domain Settings</span>
              </span>
              <span className="text-xs text-slate-400">Config</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFeedback();
              }}
              className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                <Mail className="w-4 h-4 text-blue-500 shrink-0" />
                <span>Send Feedback &amp; Contact</span>
              </span>
              <span className="text-xs text-slate-400">Email</span>
            </button>
          </div>
        </div>
      </div>
    </ModalFrame>
  );
};
