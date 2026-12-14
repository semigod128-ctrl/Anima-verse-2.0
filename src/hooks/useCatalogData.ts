import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchHomeCatalog,
  fetchPersonalizedRecommendations,
  fetchWeeklySchedule,
  type HomeCatalogData,
} from '../lib/anilist.ts';
import { fetchCustomMedia } from '../lib/firestoreService.ts';
import type {
  AiringScheduleItem,
  AnimeMedia,
  CustomMediaItem,
  WatchlistEntry,
} from '../types/index.ts';

const SCHEDULE_REFRESH_INTERVAL_MS = 15 * 60 * 1000;

export function useCatalogData(watchlist: WatchlistEntry[]) {
  const [homeCatalog, setHomeCatalog] = useState<HomeCatalogData | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [customMedia, setCustomMedia] = useState<CustomMediaItem[]>([]);
  const [recommendations, setRecommendations] = useState<AnimeMedia[]>([]);
  const [dailySchedule, setDailySchedule] = useState<AiringScheduleItem[]>([]);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleLastUpdated, setScheduleLastUpdated] = useState<Date | null>(null);
  const lastFetchedMsRef = useRef<number>(0);

  const reloadCustomCatalog = useCallback(async () => {
    try {
      const items = await fetchCustomMedia();
      setCustomMedia(items);
    } catch (err) {
      console.error('Failed to reload custom catalog:', err);
    }
  }, []);

  const refreshDailySchedule = useCallback(async (forceRefresh = false) => {
    setScheduleLoading(true);
    try {
      const items = await fetchWeeklySchedule(forceRefresh);
      setDailySchedule(items);
      const now = new Date();
      lastFetchedMsRef.current = now.getTime();
      setScheduleLastUpdated(now);
    } catch (err) {
      console.error('Failed to fetch daily schedule:', err);
    } finally {
      setScheduleLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      setCatalogLoading(true);
      try {
        const [homeData, customItems] = await Promise.all([
          fetchHomeCatalog(),
          fetchCustomMedia().catch(() => [] as CustomMediaItem[]),
        ]);
        if (!cancelled) {
          setHomeCatalog(homeData);
          setCustomMedia(customItems);
        }
      } catch (err) {
        console.error('Catalog initialization error:', err);
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    };

    void init();
    void refreshDailySchedule(false);

    // Keep daily anime timings fresh every 15 minutes
    const intervalId = window.setInterval(() => {
      void refreshDailySchedule(true);
    }, SCHEDULE_REFRESH_INTERVAL_MS);

    // Also refresh when user returns to the tab after 15+ minutes away
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current >= SCHEDULE_REFRESH_INTERVAL_MS
      ) {
        void refreshDailySchedule(true);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [refreshDailySchedule]);

  useEffect(() => {
    if (!homeCatalog) return;
    let cancelled = false;
    fetchPersonalizedRecommendations(watchlist, homeCatalog.trending)
      .then((recs) => {
        if (!cancelled) setRecommendations(recs);
      })
      .catch(() => {
        // fallback already handled inside fetchPersonalizedRecommendations
      });
    return () => {
      cancelled = true;
    };
  }, [watchlist, homeCatalog]);

  return {
    homeCatalog,
    catalogLoading,
    customMedia,
    recommendations,
    dailySchedule,
    scheduleLoading,
    scheduleLastUpdated,
    reloadCustomCatalog,
    refreshDailySchedule,
  };
}
