import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchHomeCatalog,
  fetchPersonalizedRecommendations,
  fetchWeeklySchedule
} from "../lib/anilist.js";
import { fetchCustomMedia } from "../lib/firestoreService.js";
const SCHEDULE_REFRESH_INTERVAL_MS = 15 * 60 * 1e3;
function useCatalogData(watchlist) {
  const [homeCatalog, setHomeCatalog] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [customMedia, setCustomMedia] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [dailySchedule, setDailySchedule] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleLastUpdated, setScheduleLastUpdated] = useState(null);
  const lastFetchedMsRef = useRef(0);
  const reloadCustomCatalog = useCallback(async () => {
    try {
      const items = await fetchCustomMedia();
      setCustomMedia(items);
    } catch (err) {
      console.error("Failed to reload custom catalog:", err);
    }
  }, []);
  const refreshDailySchedule = useCallback(async (forceRefresh = false) => {
    setScheduleLoading(true);
    try {
      const items = await fetchWeeklySchedule(forceRefresh);
      setDailySchedule(items);
      const now = /* @__PURE__ */ new Date();
      lastFetchedMsRef.current = now.getTime();
      setScheduleLastUpdated(now);
    } catch (err) {
      console.error("Failed to fetch daily schedule:", err);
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
          fetchCustomMedia().catch(() => [])
        ]);
        if (!cancelled) {
          setHomeCatalog(homeData);
          setCustomMedia(customItems);
        }
      } catch (err) {
        console.error("Catalog initialization error:", err);
      } finally {
        if (!cancelled) setCatalogLoading(false);
      }
    };
    void init();
    void refreshDailySchedule(false);
    const intervalId = window.setInterval(() => {
      void refreshDailySchedule(true);
    }, SCHEDULE_REFRESH_INTERVAL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetchedMsRef.current >= SCHEDULE_REFRESH_INTERVAL_MS) {
        void refreshDailySchedule(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshDailySchedule]);
  useEffect(() => {
    if (!homeCatalog) return;
    let cancelled = false;
    fetchPersonalizedRecommendations(watchlist, homeCatalog.trending).then((recs) => {
      if (!cancelled) setRecommendations(recs);
    }).catch(() => {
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
    refreshDailySchedule
  };
}
export {
  useCatalogData
};
