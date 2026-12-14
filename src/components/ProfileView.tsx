import React, { useState, useEffect } from 'react';
import { Save, Trash2, ShieldCheck, ArrowLeft, Mail } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnimeMedia,
  MangaDirection,
  MangaLanguage,
  MangaReadingMode,
  PrivateUser,
  PublicProfile,
  WatchlistEntry,
} from '../types/index.ts';
import {
  deleteUserAccountData,
  fetchPublicWatchlistByUser,
  updatePrivateSettings,
  updatePublicProfile,
} from '../lib/firestoreService.ts';
import { deleteCurrentAuthUser } from '../lib/firebase.ts';
import { ASSETS } from '../lib/assets.ts';
import { loadMangaReaderPrefs, saveMangaReaderPrefs } from './MangaReaderView.tsx';
import { FEEDBACK_EMAIL } from './FeedbackModal.tsx';

interface ProfileViewProps {
  user: User | null;
  ownProfile: PublicProfile | null;
  privateUser: PrivateUser | null;
  ownWatchlist: WatchlistEntry[];
  viewingProfile: PublicProfile | null; // null => viewing own profile
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onProfileUpdated: (next: PublicProfile) => void;
  onPrivateUpdated: (next: PrivateUser) => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onBackToOwnProfile: () => void;
  onSignIn: () => void;
  onAccountDeleted: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  ownProfile,
  privateUser,
  ownWatchlist,
  viewingProfile,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onPrivateUpdated,
  onSelectMedia,
  onBackToOwnProfile,
  onSignIn,
  onAccountDeleted,
}) => {
  const isOwn = !viewingProfile || viewingProfile.uid === user?.uid;
  const activeProfile = isOwn ? ownProfile : viewingProfile;

  const [tab, setTab] = useState<'overview' | 'edit' | 'settings'>('overview');
  const [publicEntries, setPublicEntries] = useState<WatchlistEntry[]>([]);

  // Edit profile fields
  const [username, setUsername] = useState(ownProfile?.username || '');
  const [bio, setBio] = useState(ownProfile?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(ownProfile?.avatarUrl || '');
  const [bannerUrl, setBannerUrl] = useState(ownProfile?.bannerUrl || '');

  // Settings fields
  const initialReaderPrefs = loadMangaReaderPrefs();
  const [readerMode, setReaderMode] = useState<MangaReadingMode>(initialReaderPrefs.mode);
  const [readerDirection, setReaderDirection] = useState<MangaDirection>(initialReaderPrefs.direction);
  const [readerLanguage, setReaderLanguage] = useState<MangaLanguage>(initialReaderPrefs.language);
  const [emailNotifications, setEmailNotifications] = useState<boolean>(
    privateUser?.emailNotifications ?? true,
  );
  const [spoilerBlur, setSpoilerBlur] = useState<boolean>(privateUser?.spoilerBlur ?? true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (ownProfile) {
      setUsername(ownProfile.username);
      setBio(ownProfile.bio);
      setAvatarUrl(ownProfile.avatarUrl);
      setBannerUrl(ownProfile.bannerUrl);
    }
  }, [ownProfile]);

  useEffect(() => {
    if (privateUser) {
      setEmailNotifications(privateUser.emailNotifications);
      setSpoilerBlur(privateUser.spoilerBlur);
    }
  }, [privateUser]);

  useEffect(() => {
    if (!isOwn && viewingProfile) {
      setTab('overview');
      fetchPublicWatchlistByUser(viewingProfile.uid)
        .then(setPublicEntries)
        .catch(() => setPublicEntries([]));
    }
  }, [isOwn, viewingProfile]);

  if (isOwn && !user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Your AnimeVerse Profile
        </h1>
        <p className="text-sm text-slate-500">
          Sign in to customize your profile banner, bio, favorite titles, manga reader preferences, and public collection.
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

  if (!activeProfile) return null;

  const entries = isOwn ? ownWatchlist : publicEntries;
  const watching = entries.filter((e) => e.status === 'WATCHING' || e.status === 'REWATCHING');
  const completed = entries.filter((e) => e.status === 'COMPLETED');
  const totalEpisodes = entries.reduce((sum, e) => sum + (e.progress || 0), 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !ownProfile) return;
    setErrorMsg('');
    setStatusMsg('');
    if (username.trim().length < 2) {
      setErrorMsg('Username must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await updatePublicProfile(user.uid, { username, bio, avatarUrl, bannerUrl });
      onProfileUpdated({ ...ownProfile, username, bio, avatarUrl, bannerUrl });
      setStatusMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !privateUser) return;
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');
    try {
      const currentReaderPrefs = loadMangaReaderPrefs();
      saveMangaReaderPrefs({
        ...currentReaderPrefs,
        mode: readerMode,
        direction: readerDirection,
        language: readerLanguage,
      });
      await updatePrivateSettings(user.uid, {
        themePreference: theme,
        emailNotifications,
        spoilerBlur,
      });
      onPrivateUpdated({
        ...privateUser,
        themePreference: theme,
        emailNotifications,
        spoilerBlur,
      });
      setStatusMsg('Account and Manga Reader preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await deleteUserAccountData(user.uid);
      await deleteCurrentAuthUser();
      onAccountDeleted();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'For security, please sign out and sign back in before deleting your account.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pb-16">
      {/* Cover Banner */}
      <div className="relative h-56 sm:h-64 w-full overflow-hidden border-b border-slate-200 dark:border-slate-800">
        <img
          src={activeProfile.bannerUrl || ASSETS.profileBanner}
          alt={`${activeProfile.username} banner`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/40 to-transparent" />
        {!isOwn && (
          <button
            type="button"
            onClick={onBackToOwnProfile}
            className="absolute top-4 left-4 px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Profile</span>
          </button>
        )}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Identity Header */}
        <div className="-mt-14 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <img
              src={activeProfile.avatarUrl || ASSETS.defaultAvatar}
              alt={activeProfile.username}
              referrerPolicy="no-referrer"
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border-4 border-slate-50 dark:border-[#0B1120] shadow-xl bg-slate-800"
            />
            <div className="pb-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
                {activeProfile.username}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-mono-nums">
                {activeProfile.followersCount} Followers · {activeProfile.followingCount} Following ·{' '}
                {entries.length} Tracked Titles
              </p>
            </div>
          </div>

          {isOwn && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['overview', 'Profile'],
                  ['edit', 'Edit Profile'],
                  ['settings', 'Account Settings'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTab(id);
                    setStatusMsg('');
                    setErrorMsg('');
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium ${
                    tab === id
                      ? 'bg-blue-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-5">
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                  About
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeProfile.bio || 'No biography written yet.'}
                </p>
              </div>

              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-xl font-bold font-mono-nums text-slate-900 dark:text-white">
                    {watching.length}
                  </p>
                  <p className="text-xs text-slate-500">Watching</p>
                </div>
                <div>
                  <p className="text-xl font-bold font-mono-nums text-slate-900 dark:text-white">
                    {completed.length}
                  </p>
                  <p className="text-xs text-slate-500">Completed</p>
                </div>
                <div>
                  <p className="text-xl font-bold font-mono-nums text-blue-600 dark:text-blue-400">
                    {totalEpisodes}
                  </p>
                  <p className="text-xs text-slate-500">Episodes</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <div className="space-y-3">
                <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                  Currently Watching ({watching.length})
                </h2>
                {watching.length === 0 ? (
                  <p className="text-sm text-slate-500">No active titles right now.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {watching.slice(0, 8).map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() =>
                          onSelectMedia({
                            id: entry.mediaId,
                            type: entry.mediaType,
                            title: { romaji: entry.title, english: entry.title, native: null },
                            coverImage: { large: entry.coverImage, color: null },
                            genres: entry.genres,
                            averageScore: entry.score ? entry.score * 10 : null,
                            status: 'RELEASING',
                            format: entry.mediaType === 'MANGA' ? 'MANGA' : 'TV',
                          })
                        }
                        className="text-left group space-y-1.5"
                      >
                        <img
                          src={entry.coverImage}
                          alt={entry.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-[2/3] object-cover rounded-lg bg-slate-800 group-hover:opacity-90"
                        />
                        <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {entry.title}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-nums">
                          {entry.progress} / {entry.totalEpisodes || '?'}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                  Completed Collection ({completed.length})
                </h2>
                {completed.length === 0 ? (
                  <p className="text-sm text-slate-500">No completed entries yet.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {completed.slice(0, 8).map((entry) => (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() =>
                          onSelectMedia({
                            id: entry.mediaId,
                            type: entry.mediaType,
                            title: { romaji: entry.title, english: entry.title, native: null },
                            coverImage: { large: entry.coverImage, color: null },
                            genres: entry.genres,
                            averageScore: entry.score ? entry.score * 10 : null,
                            status: 'FINISHED',
                            format: entry.mediaType === 'MANGA' ? 'MANGA' : 'TV',
                          })
                        }
                        className="text-left group space-y-1.5"
                      >
                        <img
                          src={entry.coverImage}
                          alt={entry.title}
                          referrerPolicy="no-referrer"
                          className="w-full aspect-[2/3] object-cover rounded-lg bg-slate-800 group-hover:opacity-90"
                        />
                        <p className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-1">
                          {entry.title}
                        </p>
                        <p className="text-xs text-amber-500 font-mono-nums">
                          {entry.score > 0 ? `Rated ${entry.score}/10` : 'Completed'}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'edit' && isOwn && (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-2xl p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
              Customize Public Profile
            </h2>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Username</span>
              <input
                type="text"
                maxLength={40}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Biography</span>
              <textarea
                rows={3}
                maxLength={400}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Profile Picture URL</span>
              <input
                type="url"
                maxLength={500}
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-500">Cover Banner URL</span>
              <input
                type="url"
                maxLength={500}
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>
        )}

        {tab === 'settings' && isOwn && (
          <div className="max-w-2xl space-y-6">
            <form
              onSubmit={handleSaveSettings}
              className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5"
            >
              <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                Preferences &amp; Manga Reader Defaults
              </h2>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</p>
                  <p className="text-xs text-slate-500">Current theme: {theme}</p>
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Page Layout
                  </span>
                  <select
                    value={readerMode}
                    onChange={(e) => setReaderMode(e.target.value as MangaReadingMode)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="single">Single Page</option>
                    <option value="spread">Double Spread</option>
                    <option value="vertical">Vertical Webtoon</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Direction
                  </span>
                  <select
                    value={readerDirection}
                    onChange={(e) => setReaderDirection(e.target.value as MangaDirection)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="rtl">Right to Left (Manga)</option>
                    <option value="ltr">Left to Right</option>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Chapter Language
                  </span>
                  <select
                    value={readerLanguage}
                    onChange={(e) => setReaderLanguage(e.target.value as MangaLanguage)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="EN">English</option>
                    <option value="HI">Hindi (हिन्दी)</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailNotifications}
                  onChange={(e) => setEmailNotifications(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Receive release and reply notifications</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={spoilerBlur}
                  onChange={(e) => setSpoilerBlur(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Blur spoiler-marked reviews and posts by default</span>
              </label>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </form>

            {/* Feedback & Support Contact */}
            <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Feedback &amp; Contact
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Questions, suggestions, or bug reports? Email{' '}
                    <a
                      href={`mailto:${FEEDBACK_EMAIL}`}
                      className="text-blue-600 dark:text-blue-400 font-mono-nums hover:underline"
                    >
                      {FEEDBACK_EMAIL}
                    </a>
                  </p>
                </div>
              </div>
            </div>

            {/* Auth Security & Account Deletion */}
            <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Account Verification &amp; Security
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Signed in as <span className="font-mono-nums">{user?.email}</span> ·{' '}
                    {user?.emailVerified ? 'Verified Google Account' : 'Unverified'}. Password and
                    two-factor security are managed directly by your Google identity provider.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-bold text-rose-600 dark:text-rose-400">Danger Zone</h3>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="px-4 py-2 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete My Account</span>
                  </button>
                ) : (
                  <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 space-y-3">
                    <p className="text-xs text-rose-700 dark:text-rose-300">
                      This permanently removes your profile, settings, and Firebase authentication record. Confirm deletion?
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDeleteAccount}
                        className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Yes, Permanently Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
