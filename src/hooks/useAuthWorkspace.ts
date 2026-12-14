import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutAccount } from '../lib/firebase.ts';
import { getDisplayTitle } from '../lib/anilist.ts';
import {
  checkIsAdmin,
  createCustomCollection,
  deleteCustomCollection,
  ensureUserProfile,
  fetchNotifications,
  fetchUserCollections,
  fetchUserWatchlist,
  markNotificationRead,
  removeWatchlistEntry,
  saveWatchlistEntry,
  updatePrivateSettings,
  updatePublicProfile,
} from '../lib/firestoreService.ts';
import type {
  AnimeMedia,
  CustomCollection,
  NotificationItem,
  PrivateUser,
  PublicProfile,
  WatchlistEntry,
  WatchStatus,
} from '../types/index.ts';
import { useToast } from '../context/ToastContext.tsx';

export interface WatchlistSavePayload {
  status: WatchStatus;
  progress: number;
  score: number;
  notes: string;
  customCollection: string;
  isPublic: boolean;
}

export function useAuthWorkspace() {
  const { notify } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privateUser, setPrivateUser] = useState<PrivateUser | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [collections, setCollections] = useState<CustomCollection[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setPrivateUser(null);
        setIsAdmin(false);
        setWatchlist([]);
        setCollections([]);
        setNotifications([]);
        setAuthReady(true);
        return;
      }

      try {
        const [{ publicProfile, privateUser: priv }, adminFlag, wl, cols, notifs] =
          await Promise.all([
            ensureUserProfile(firebaseUser),
            checkIsAdmin(firebaseUser),
            fetchUserWatchlist(firebaseUser.uid),
            fetchUserCollections(firebaseUser.uid),
            fetchNotifications(firebaseUser.uid),
          ]);
        if (!active) return;
        setProfile(publicProfile);
        setPrivateUser(priv);
        setIsAdmin(adminFlag);
        setWatchlist(wl);
        setCollections(cols);
        setNotifications(notifs);
      } catch (err) {
        console.error('Failed to sync account workspace:', err);
        if (active) {
          notify('Some account data could not be synced. Please check your connection.', 'error');
        }
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [notify]);

  const watchlistMap = useMemo(() => {
    const map = new Map<string, WatchlistEntry>();
    watchlist.forEach((entry) => {
      map.set(`${entry.mediaType}_${entry.mediaId}`, entry);
    });
    return map;
  }, [watchlist]);

  const signIn = useCallback(async () => {
    try {
      await signInWithGooglePopup();
      notify('Signed in to AnimeVerse.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (!msg.includes('popup-closed-by-user')) {
        notify(msg, 'error');
      }
    }
  }, [notify]);

  const signOut = useCallback(
    async (onComplete?: () => void) => {
      try {
        await signOutAccount();
        onComplete?.();
        notify('Signed out.', 'info');
      } catch (err) {
        console.error('Sign out failed:', err);
        notify('Unable to sign out right now. Please try again.', 'error');
      }
    },
    [notify],
  );

  const persistThemePreference = useCallback(
    (nextTheme: 'dark' | 'light') => {
      if (!user) return;
      updatePrivateSettings(user.uid, { themePreference: nextTheme }).catch(() => {});
    },
    [user],
  );

  const saveWatchlist = useCallback(
    async (media: AnimeMedia, payload: WatchlistSavePayload) => {
      if (!user) {
        await signIn();
        return;
      }
      try {
        const saved = await saveWatchlistEntry(user.uid, {
          mediaId: media.id,
          mediaType: media.type,
          title: getDisplayTitle(media.title),
          coverImage: media.coverImage.large,
          status: payload.status,
          progress: payload.progress,
          totalEpisodes: media.type === 'MANGA' ? media.chapters || 0 : media.episodes || 0,
          score: payload.score,
          notes: payload.notes,
          genres: media.genres || [],
          studio: media.studios?.nodes?.[0]?.name || '',
          releaseYear: media.seasonYear || media.startDate?.year || 2024,
          durationMins: media.duration || 24,
          customCollection: payload.customCollection,
          isPublic: payload.isPublic,
        });
        setWatchlist((prev) => {
          const idx = prev.findIndex((w) => w.id === saved.id);
          if (idx >= 0) {
            const clone = [...prev];
            clone[idx] = saved;
            return clone;
          }
          return [saved, ...prev];
        });
        notify(`Saved "${saved.title}" to your list.`, 'success');
      } catch (err) {
        console.error('Failed to save watchlist entry:', err);
        notify('Could not save your watchlist entry. Please try again.', 'error');
        throw err;
      }
    },
    [user, signIn, notify],
  );

  const deleteWatchlist = useCallback(
    async (entryId: string) => {
      try {
        await removeWatchlistEntry(entryId);
        setWatchlist((prev) => prev.filter((w) => w.id !== entryId));
        notify('Removed entry from your list.', 'info');
      } catch (err) {
        console.error('Failed to remove watchlist entry:', err);
        notify('Could not remove that watchlist entry. Please try again.', 'error');
      }
    },
    [notify],
  );

  const incrementProgress = useCallback(
    async (entry: WatchlistEntry) => {
      if (!user) return;
      try {
        const nextProgress = entry.totalEpisodes
          ? Math.min(entry.totalEpisodes, entry.progress + 1)
          : entry.progress + 1;
        const nextStatus: WatchStatus =
          entry.totalEpisodes > 0 && nextProgress >= entry.totalEpisodes
            ? 'COMPLETED'
            : entry.status;
        const saved = await saveWatchlistEntry(user.uid, {
          mediaId: entry.mediaId,
          mediaType: entry.mediaType,
          title: entry.title,
          coverImage: entry.coverImage,
          status: nextStatus,
          progress: nextProgress,
          totalEpisodes: entry.totalEpisodes,
          score: entry.score,
          notes: entry.notes,
          genres: entry.genres,
          studio: entry.studio,
          releaseYear: entry.releaseYear,
          durationMins: entry.durationMins,
          customCollection: entry.customCollection,
          isPublic: entry.isPublic,
        });
        setWatchlist((prev) => prev.map((w) => (w.id === saved.id ? saved : w)));
      } catch (err) {
        console.error('Failed to increment progress:', err);
        notify('Could not update progress right now. Please try again.', 'error');
      }
    },
    [user, notify],
  );

  const markChapterRead = useCallback(
    async (media: AnimeMedia, chapter: number) => {
      if (!user) {
        await signIn();
        return;
      }
      const existing = watchlistMap.get(`${media.type}_${media.id}`);
      const total = media.chapters || existing?.totalEpisodes || 0;
      const nextStatus: WatchStatus =
        total > 0 && chapter >= total ? 'COMPLETED' : existing?.status || 'WATCHING';

      await saveWatchlist(media, {
        status: nextStatus,
        progress: Math.max(chapter, existing?.progress || 0),
        score: existing?.score || 0,
        notes: existing?.notes || '',
        customCollection: existing?.customCollection || '',
        isPublic: existing?.isPublic ?? true,
      });
    },
    [user, signIn, watchlistMap, saveWatchlist],
  );

  const toggleFavorite = useCallback(
    async (mediaId: number) => {
      if (!user || !profile) {
        await signIn();
        return;
      }
      try {
        const exists = profile.favoriteIds.includes(mediaId);
        const nextFavs = exists
          ? profile.favoriteIds.filter((id) => id !== mediaId)
          : [mediaId, ...profile.favoriteIds].slice(0, 12);
        await updatePublicProfile(user.uid, { favoriteIds: nextFavs });
        setProfile({ ...profile, favoriteIds: nextFavs });
        notify(exists ? 'Removed from favorites.' : 'Added to favorites.', 'success');
      } catch (err) {
        console.error('Failed to toggle favorite:', err);
        notify('Could not update favorites right now. Please try again.', 'error');
      }
    },
    [user, profile, signIn, notify],
  );

  const createCollection = useCallback(
    async (name: string, description: string) => {
      if (!user) return;
      try {
        const created = await createCustomCollection(user.uid, name, description);
        setCollections((prev) => [created, ...prev]);
        notify(`Created collection "${created.name}".`, 'success');
      } catch (err) {
        console.error('Failed to create collection:', err);
        notify('Could not create custom collection.', 'error');
      }
    },
    [user, notify],
  );

  const deleteCollection = useCallback(
    async (id: string) => {
      try {
        await deleteCustomCollection(id);
        setCollections((prev) => prev.filter((c) => c.id !== id));
        notify('Collection deleted.', 'info');
      } catch (err) {
        console.error('Failed to delete collection:', err);
        notify('Could not delete custom collection.', 'error');
      }
    },
    [notify],
  );

  const markNotifRead = useCallback(
    async (id: string) => {
      try {
        await markNotificationRead(id);
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      } catch (err) {
        console.error('Failed to mark notification read:', err);
        notify('Could not update notification state.', 'error');
      }
    },
    [notify],
  );

  const clearDeletedAccount = useCallback(() => {
    setUser(null);
    setProfile(null);
    setPrivateUser(null);
    setIsAdmin(false);
    setWatchlist([]);
    setCollections([]);
    setNotifications([]);
  }, []);

  return {
    user,
    authReady,
    profile,
    setProfile,
    privateUser,
    setPrivateUser,
    isAdmin,
    watchlist,
    watchlistMap,
    collections,
    notifications,
    signIn,
    signOut,
    persistThemePreference,
    saveWatchlist,
    deleteWatchlist,
    incrementProgress,
    markChapterRead,
    toggleFavorite,
    createCollection,
    deleteCollection,
    markNotifRead,
    clearDeletedAccount,
  };
}
