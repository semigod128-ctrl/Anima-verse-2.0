import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Sun,
  Moon,
  Bell,
  User as UserIcon,
  BarChart3,
  Shield,
  LogOut,
  Menu,
  X,
  Check,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AnimeMedia, AppView, NotificationItem, PublicProfile } from '../types/index.ts';
import { fetchQuickSuggestions, getDisplayTitle } from '../lib/anilist.ts';
import { ASSETS } from '../lib/assets.ts';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onSearchSubmit: (query: string) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  user: User | null;
  profile: PublicProfile | null;
  isAdmin: boolean;
  notifications: NotificationItem[];
  onMarkNotifRead: (id: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

const NAV_LINKS: { id: AppView; label: string }[] = [
  { id: 'discover', label: 'Discover' },
  { id: 'manga', label: 'Manga' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'tracker', label: 'Tracker' },
  { id: 'community', label: 'Community' },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  onSelectMedia,
  onSearchSubmit,
  theme,
  onToggleTheme,
  user,
  profile,
  isAdmin,
  notifications,
  onMarkNotifRead,
  onSignIn,
  onSignOut,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AnimeMedia[]>([]);
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!searchQuery.trim() || searchQuery.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetchQuickSuggestions(searchQuery);
        setSuggestions(res);
      } finally {
        setSearching(false);
      }
    }, 240);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchOpen(false);
    onSearchSubmit(searchQuery.trim());
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="text-xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
          >
            Anime<span className="text-blue-600 dark:text-blue-500">Verse</span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Main navigation">
            {NAV_LINKS.map((item) => {
              const active = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                    active
                      ? 'text-blue-600 dark:text-blue-400 border-blue-600 dark:border-blue-400'
                      : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Compact action cluster */}
          <div className="flex items-center gap-2 shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search anime and manga"
              className="p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((prev) => !prev);
                    setMenuOpen(false);
                  }}
                  aria-label="Notifications"
                  className="relative p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-mono-nums flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-semibold">Notifications</span>
                      <span className="text-xs text-slate-500 font-mono-nums">{unreadCount} unread</span>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-xs text-slate-500 text-center">No notifications yet.</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`px-4 py-3 text-xs flex items-start justify-between gap-2 ${
                              n.read ? 'opacity-65' : 'bg-blue-50/50 dark:bg-blue-950/20'
                            }`}
                          >
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {n.actorName}
                              </span>{' '}
                              <span className="text-slate-600 dark:text-slate-300">{n.message}</span>
                            </div>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() => onMarkNotifRead(n.id)}
                                aria-label="Mark as read"
                                className="p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 rounded shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((prev) => !prev);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <img
                    src={profile?.avatarUrl || user.photoURL || ASSETS.defaultAvatar}
                    alt={profile?.username || 'Account'}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-md object-cover"
                  />
                  <span className="hidden sm:inline text-sm font-medium max-w-[100px] truncate">
                    {profile?.username || user.displayName || 'Account'}
                  </span>
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl py-1.5 z-50">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('profile');
                      }}
                      className="w-full px-4 py-2 text-left text-sm flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <UserIcon className="w-4 h-4" />
                      <span>Profile & Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigate('stats');
                      }}
                      className="w-full px-4 py-2 text-left text-sm flex items-center gap-2.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <BarChart3 className="w-4 h-4" />
                      <span>Statistics Dashboard</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onNavigate('admin');
                        }}
                        className="w-full px-4 py-2 text-left text-sm flex items-center gap-2.5 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Shield className="w-4 h-4" />
                        <span>Admin Dashboard</span>
                      </button>
                    )}
                    <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-4 py-2 text-left text-sm flex items-center gap-2.5 text-rose-600 dark:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-4 py-3 flex flex-wrap gap-2">
            {NAV_LINKS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onNavigate(item.id);
                }}
                className={`px-3 py-2 rounded-lg text-sm font-medium ${
                  currentView === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  onNavigate('stats');
                }}
                className="px-3 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800"
              >
                Stats
              </button>
            )}
          </div>
        )}
      </header>

      {/* Instant Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleFormSubmit} className="flex items-center px-4 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anime, manga, genres, or titles..."
                className="w-full px-3 py-4 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </form>

            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {searching && (
                <div className="p-4 text-xs text-slate-500">Searching AniList catalog...</div>
              )}

              {!searching && suggestions.length > 0 && (
                <div>
                  {suggestions.map((item) => (
                    <button
                      key={`${item.type}-${item.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setSearchQuery('');
                        onSelectMedia(item);
                      }}
                      className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                    >
                      <img
                        src={item.coverImage.large}
                        alt={getDisplayTitle(item.title)}
                        referrerPolicy="no-referrer"
                        className="w-10 h-14 rounded object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {getDisplayTitle(item.title)}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          {item.type} · {item.format} · {item.seasonYear || 'TBA'}
                          {item.averageScore ? ` · ${(item.averageScore / 10).toFixed(1)}` : ''}
                        </p>
                      </div>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      onSearchSubmit(searchQuery.trim());
                    }}
                    className="w-full px-4 py-3 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-center"
                  >
                    View all results for &ldquo;{searchQuery}&rdquo;
                  </button>
                </div>
              )}

              {!searching && searchQuery.trim().length >= 2 && suggestions.length === 0 && (
                <div className="p-6 text-center text-sm text-slate-500">
                  No direct matches found. Press Enter to run a full catalog search.
                </div>
              )}

              {!searchQuery.trim() && (
                <div className="p-4 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Try searching Frieren, One Piece, Berserk, or Dandadan</span>
                  <span className="font-mono-nums">ESC to close</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
