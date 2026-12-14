import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchMediaDetail } from "../lib/anilist.js";
const PRIMARY_VIEWS = [
  "home",
  "discover",
  "manga",
  "schedule",
  "tracker",
  "community",
  "stats",
  "profile",
  "admin"
];
function parseHashRoute() {
  const raw = window.location.hash.replace(/^#\/?/, "");
  const parts = raw.split("/").filter(Boolean);
  const head = parts[0];
  if ((head === "detail" || head === "read") && parts.length >= 3) {
    const rawType = parts[1].toUpperCase();
    const parsedId = Number(parts[2]);
    if ((rawType === "ANIME" || rawType === "MANGA") && Number.isInteger(parsedId) && parsedId > 0) {
      return { view: head, mediaType: rawType, mediaId: parsedId };
    }
  }
  if (head && PRIMARY_VIEWS.includes(head)) {
    return { view: head };
  }
  return { view: "home" };
}
function useHashRouter() {
  const initialRoute = useMemo(() => parseHashRoute(), []);
  const [currentView, setCurrentView] = useState(initialRoute.view);
  const [previousView, setPreviousView] = useState("home");
  const [selectedMedia, setSelectedMedia] = useState(null);
  const [readingMedia, setReadingMedia] = useState(null);
  const [routeMediaLoading, setRouteMediaLoading] = useState(
    Boolean(initialRoute.mediaId && (initialRoute.view === "detail" || initialRoute.view === "read"))
  );
  const requestSeqRef = useRef(0);
  const selectedRef = useRef(null);
  const readingRef = useRef(null);
  selectedRef.current = selectedMedia;
  readingRef.current = readingMedia;
  const syncFromHash = useCallback(async () => {
    const parsed = parseHashRoute();
    const reqId = ++requestSeqRef.current;
    if (parsed.view === "detail" && parsed.mediaId && parsed.mediaType) {
      setCurrentView("detail");
      if (selectedRef.current?.id === parsed.mediaId && selectedRef.current.type === parsed.mediaType) {
        setRouteMediaLoading(false);
        return;
      }
      setRouteMediaLoading(true);
      try {
        const fetched = await fetchMediaDetail(parsed.mediaId, parsed.mediaType);
        if (requestSeqRef.current !== reqId) return;
        setSelectedMedia(fetched);
      } catch {
        if (requestSeqRef.current !== reqId) return;
        setCurrentView("home");
        window.location.hash = "#/home";
      } finally {
        if (requestSeqRef.current === reqId) {
          setRouteMediaLoading(false);
        }
      }
      return;
    }
    if (parsed.view === "read" && parsed.mediaId && parsed.mediaType) {
      setCurrentView("read");
      if (readingRef.current?.id === parsed.mediaId && readingRef.current.type === parsed.mediaType) {
        setRouteMediaLoading(false);
        return;
      }
      setRouteMediaLoading(true);
      try {
        const fetched = await fetchMediaDetail(parsed.mediaId, parsed.mediaType);
        if (requestSeqRef.current !== reqId) return;
        setReadingMedia(fetched);
      } catch {
        if (requestSeqRef.current !== reqId) return;
        setCurrentView("manga");
        window.location.hash = "#/manga";
      } finally {
        if (requestSeqRef.current === reqId) {
          setRouteMediaLoading(false);
        }
      }
      return;
    }
    setRouteMediaLoading(false);
    setCurrentView(parsed.view);
  }, []);
  useEffect(() => {
    if (initialRoute.mediaId && (initialRoute.view === "detail" || initialRoute.view === "read")) {
      void syncFromHash();
    }
  }, [initialRoute, syncFromHash]);
  useEffect(() => {
    const onHashChange = () => {
      void syncFromHash();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [syncFromHash]);
  const navigate = useCallback(
    (next) => {
      requestSeqRef.current += 1;
      setRouteMediaLoading(false);
      if (currentView !== "detail" && currentView !== "read") {
        setPreviousView(currentView);
      }
      setCurrentView(next);
      if (PRIMARY_VIEWS.includes(next)) {
        const targetHash = `#/${next}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [currentView]
  );
  const openMediaDetail = useCallback(
    (media) => {
      requestSeqRef.current += 1;
      setSelectedMedia(media);
      setRouteMediaLoading(false);
      if (currentView !== "detail" && currentView !== "read") {
        setPreviousView(currentView);
      }
      setCurrentView("detail");
      const targetHash = `#/detail/${media.type}/${media.id}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [currentView]
  );
  const openMangaReader = useCallback(
    (media) => {
      requestSeqRef.current += 1;
      setReadingMedia(media);
      setRouteMediaLoading(false);
      if (currentView !== "read") {
        setPreviousView(currentView);
      }
      setCurrentView("read");
      const targetHash = `#/read/${media.type}/${media.id}`;
      if (window.location.hash !== targetHash) {
        window.location.hash = targetHash;
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [currentView]
  );
  const goBack = useCallback(() => {
    navigate(previousView);
  }, [navigate, previousView]);
  const viewResetKey = `${currentView}-${selectedMedia?.id ?? ""}-${readingMedia?.id ?? ""}`;
  return {
    currentView,
    previousView,
    selectedMedia,
    readingMedia,
    routeMediaLoading,
    viewResetKey,
    navigate,
    openMediaDetail,
    openMangaReader,
    goBack
  };
}
export {
  PRIMARY_VIEWS,
  parseHashRoute,
  useHashRouter
};
