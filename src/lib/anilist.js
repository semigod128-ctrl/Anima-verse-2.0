import { ASSETS } from "./assets.js";
const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const CACHE_TTL_MS = 5 * 60 * 1e3;
const memoryCache = /* @__PURE__ */ new Map();
const inFlightRequests = /* @__PURE__ */ new Map();
function getCached(key, allowStale = false) {
  const mem = memoryCache.get(key);
  if (mem && (allowStale || mem.expiresAt > Date.now())) {
    return mem.data;
  }
  try {
    const raw = sessionStorage.getItem(`av_cache_${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (allowStale || parsed.expiresAt > Date.now()) {
        memoryCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch {
  }
  return null;
}
function setCached(key, data) {
  const entry = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(`av_cache_${key}`, JSON.stringify(entry));
  } catch {
  }
}
function cleanSynopsis(html) {
  if (!html) return "No synopsis available yet.";
  return html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function getDisplayTitle(title) {
  return title.english || title.romaji;
}
function formatStatusLabel(status) {
  const map = {
    RELEASING: "Airing",
    FINISHED: "Completed",
    NOT_YET_RELEASED: "Upcoming",
    CANCELLED: "Cancelled",
    HIATUS: "On Hiatus"
  };
  return map[status] || status;
}
function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
async function fetchAniListOnce(query, variables, attempt) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9e3);
  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal
    });
    if ((res.status === 429 || res.status >= 500) && attempt < 2) {
      await sleep(350 * (attempt + 1));
      return fetchAniListOnce(query, variables, attempt + 1);
    }
    if (!res.ok) {
      throw new Error(`AniList API status ${res.status}`);
    }
    const json = await res.json();
    if (json.errors?.length) {
      throw new Error(json.errors[0].message || "AniList GraphQL error");
    }
    return json.data;
  } catch (err) {
    if (attempt < 1 && !(err instanceof Error && err.name === "AbortError")) {
      await sleep(300);
      return fetchAniListOnce(query, variables, attempt + 1);
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}
async function queryAniList(query, variables, cacheKey, forceRefresh = false) {
  if (cacheKey && !forceRefresh) {
    const cached = getCached(cacheKey);
    if (cached) return cached;
    const active = inFlightRequests.get(cacheKey);
    if (active) return active;
  }
  const requestPromise = fetchAniListOnce(query, variables, 0).then((data) => {
    if (cacheKey) {
      setCached(cacheKey, data);
    }
    return data;
  }).catch((err) => {
    if (cacheKey) {
      const stale = getCached(cacheKey, true);
      if (stale) return stale;
    }
    throw err;
  }).finally(() => {
    if (cacheKey) {
      inFlightRequests.delete(cacheKey);
    }
  });
  if (cacheKey) {
    inFlightRequests.set(cacheKey, requestPromise);
  }
  return requestPromise;
}
const MEDIA_CARD_FRAGMENT = `
  id
  type
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  genres
  averageScore
  popularity
  episodes
  chapters
  volumes
  duration
  season
  seasonYear
  startDate { year month day }
  status
  format
  studios(isMain: true) { nodes { id name isAnimationStudio } }
  nextAiringEpisode { airingAt timeUntilAiring episode }
  trailer { id site thumbnail }
`;
async function fetchHomeCatalog() {
  const query = `
    query HomeCatalog {
      trending: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      popular: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      airing: Page(page: 1, perPage: 12) {
        media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      upcoming: Page(page: 1, perPage: 12) {
        media(type: ANIME, status: NOT_YET_RELEASED, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      topRated: Page(page: 1, perPage: 12) {
        media(type: ANIME, sort: SCORE_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      popularManga: Page(page: 1, perPage: 12) {
        media(type: MANGA, sort: POPULARITY_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
      recentManga: Page(page: 1, perPage: 12) {
        media(type: MANGA, status: RELEASING, sort: UPDATED_AT_DESC, isAdult: false) { ${MEDIA_CARD_FRAGMENT} }
      }
    }
  `;
  try {
    const data = await queryAniList(query, {}, "home_catalog_v1");
    return {
      trending: data.trending.media,
      popular: data.popular.media,
      airing: data.airing.media,
      upcoming: data.upcoming.media,
      topRated: data.topRated.media,
      popularManga: data.popularManga.media,
      recentManga: data.recentManga.media
    };
  } catch (err) {
    console.warn("Falling back to offline curated catalog:", err);
    return getFallbackHomeCatalog();
  }
}
async function fetchMediaDetail(id, type) {
  const query = `
    query MediaDetail($id: Int, $type: MediaType) {
      Media(id: $id, type: $type) {
        ${MEDIA_CARD_FRAGMENT}
        synonyms
        meanScore
        tags { name rank isMediaSpoiler }
        characters(sort: [ROLE, RELEVANCE], page: 1, perPage: 12) {
          edges {
            id
            role
            node {
              id
              name { full native }
              image { large }
            }
            voiceActors(sort: LANGUAGE) {
              id
              name { full }
              languageV2
              image { large }
            }
          }
        }
        relations {
          edges {
            relationType
            node {
              id
              type
              format
              status
              title { romaji english native }
              coverImage { large color }
              averageScore
              seasonYear
            }
          }
        }
        recommendations(sort: RATING_DESC, page: 1, perPage: 8) {
          nodes {
            mediaRecommendation {
              id
              type
              title { romaji english native }
              coverImage { large color }
              averageScore
              seasonYear
              format
            }
          }
        }
      }
    }
  `;
  try {
    const data = await queryAniList(
      query,
      { id, type },
      `media_detail_${id}_${type || "ANY"}`
    );
    return data.Media;
  } catch (err) {
    console.warn("Falling back to local detail for media id:", id, err);
    const fallback = FALLBACK_CATALOG.find((m) => m.id === id) || FALLBACK_CATALOG[0];
    return fallback;
  }
}
async function searchMediaCatalog(params) {
  const variables = {
    type: params.type,
    page: params.page || 1,
    perPage: params.perPage || 20,
    sort: [params.sort || "POPULARITY_DESC"]
  };
  if (params.search?.trim()) variables.search = params.search.trim();
  if (params.genre && params.genre !== "ALL") variables.genre = params.genre;
  if (params.year) variables.seasonYear = params.year;
  if (params.minScore && params.minScore > 0) variables.averageScore_greater = params.minScore * 10 - 1;
  if (params.format && params.format !== "ALL") variables.format = params.format;
  if (params.status && params.status !== "ALL") variables.status = params.status;
  const query = `
    query SearchMedia(
      $type: MediaType,
      $search: String,
      $genre: String,
      $seasonYear: Int,
      $averageScore_greater: Int,
      $format: MediaFormat,
      $status: MediaStatus,
      $sort: [MediaSort],
      $page: Int,
      $perPage: Int
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo { total currentPage lastPage hasNextPage }
        media(
          type: $type,
          search: $search,
          genre: $genre,
          seasonYear: $seasonYear,
          averageScore_greater: $averageScore_greater,
          format: $format,
          status: $status,
          sort: $sort,
          isAdult: false
        ) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  const cacheKey = `search_${JSON.stringify(variables)}`;
  try {
    const data = await queryAniList(query, variables, cacheKey);
    let media = data.Page.media;
    if (params.studio?.trim()) {
      const needle = params.studio.trim().toLowerCase();
      media = media.filter(
        (m) => m.studios?.nodes?.some((s) => s.name.toLowerCase().includes(needle))
      );
    }
    return { media, pageInfo: data.Page.pageInfo };
  } catch (err) {
    console.warn("Search API fallback:", err);
    let items = FALLBACK_CATALOG.filter((m) => m.type === params.type);
    if (params.search?.trim()) {
      const s = params.search.trim().toLowerCase();
      items = items.filter(
        (m) => m.title.romaji.toLowerCase().includes(s) || (m.title.english || "").toLowerCase().includes(s) || m.genres.some((g) => g.toLowerCase().includes(s))
      );
    }
    if (params.genre && params.genre !== "ALL") {
      items = items.filter((m) => m.genres.includes(params.genre));
    }
    if (params.year) {
      items = items.filter((m) => (m.seasonYear || m.startDate?.year) === params.year);
    }
    if (params.minScore) {
      items = items.filter((m) => (m.averageScore || 0) >= params.minScore * 10);
    }
    if (params.format && params.format !== "ALL") {
      items = items.filter((m) => m.format === params.format);
    }
    if (params.status && params.status !== "ALL") {
      items = items.filter((m) => m.status === params.status);
    }
    if (params.studio?.trim()) {
      const needle = params.studio.trim().toLowerCase();
      items = items.filter(
        (m) => m.studios?.nodes?.some((s) => s.name.toLowerCase().includes(needle))
      );
    }
    return {
      media: items,
      pageInfo: { total: items.length, currentPage: 1, lastPage: 1, hasNextPage: false }
    };
  }
}
async function fetchQuickSuggestions(search) {
  if (!search.trim() || search.trim().length < 2) return [];
  const query = `
    query QuickSearch($search: String) {
      Page(page: 1, perPage: 6) {
        media(search: $search, sort: POPULARITY_DESC, isAdult: false) {
          id
          type
          title { romaji english native }
          coverImage { large color }
          averageScore
          seasonYear
          episodes
          chapters
          format
          status
          genres
        }
      }
    }
  `;
  try {
    const data = await queryAniList(
      query,
      { search: search.trim() },
      `quick_${search.trim().toLowerCase()}`
    );
    return data.Page.media;
  } catch {
    const s = search.trim().toLowerCase();
    return FALLBACK_CATALOG.filter(
      (m) => m.title.romaji.toLowerCase().includes(s) || (m.title.english || "").toLowerCase().includes(s)
    ).slice(0, 6);
  }
}
async function fetchWeeklySchedule(forceRefresh = false) {
  const startOfTodayDate = /* @__PURE__ */ new Date();
  startOfTodayDate.setHours(0, 0, 0, 0);
  const startOfTodaySec = Math.floor(startOfTodayDate.getTime() / 1e3);
  const endOfWeekSec = startOfTodaySec + 7 * 24 * 3600;
  const bucketKey = Math.floor(Date.now() / (15 * 60 * 1e3));
  const query = `
    query WeeklySchedule($start: Int, $end: Int) {
      Page(page: 1, perPage: 50) {
        airingSchedules(airingAt_greater: $start, airingAt_lesser: $end, sort: TIME) {
          id
          airingAt
          timeUntilAiring
          episode
          media {
            ${MEDIA_CARD_FRAGMENT}
            isAdult
          }
        }
      }
    }
  `;
  try {
    const data = await queryAniList(
      query,
      { start: startOfTodaySec, end: endOfWeekSec },
      `schedule_daily_${startOfTodaySec}_${bucketKey}`,
      forceRefresh
    );
    const clean = data.Page.airingSchedules.filter((item) => item.media && !item.media.isAdult);
    return clean.length > 0 ? clean : buildFallbackSchedule();
  } catch (err) {
    console.warn("Using generated live schedule fallback:", err);
    return buildFallbackSchedule();
  }
}
async function fetchPersonalizedRecommendations(watchlist, fallbackTrending) {
  if (!watchlist.length) {
    return fallbackTrending.slice(0, 8).map((item) => ({
      ...item,
      matchReason: "Popular community favorite"
    }));
  }
  const watchedIds = new Set(watchlist.map((w) => w.mediaId));
  const genreWeights = /* @__PURE__ */ new Map();
  watchlist.forEach((entry) => {
    const scoreWeight = entry.score > 0 ? entry.score / 5 : 1.2;
    const statusBoost = entry.status === "COMPLETED" || entry.status === "REWATCHING" ? 1.5 : entry.status === "WATCHING" ? 1.2 : entry.status === "DROPPED" ? -1 : 0.6;
    const weight = scoreWeight * statusBoost;
    entry.genres.forEach((g) => {
      genreWeights.set(g, (genreWeights.get(g) || 0) + weight);
    });
  });
  const sortedGenres = Array.from(genreWeights.entries()).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g]) => g);
  const topGenre = sortedGenres[0] || "Action";
  const secondaryGenre = sortedGenres[1];
  const query = `
    query PersonalRecs($genres: [String]) {
      Page(page: 1, perPage: 20) {
        media(type: ANIME, genre_in: $genres, sort: SCORE_DESC, averageScore_greater: 75, isAdult: false) {
          ${MEDIA_CARD_FRAGMENT}
        }
      }
    }
  `;
  try {
    const data = await queryAniList(
      query,
      { genres: sortedGenres.length ? sortedGenres : [topGenre] },
      `recs_${sortedGenres.join("_")}`
    );
    const scored = data.Page.media.filter((m) => !watchedIds.has(m.id)).map((m) => {
      const overlap = m.genres.filter((g) => sortedGenres.includes(g));
      const matchScore = overlap.reduce((sum, g) => sum + (genreWeights.get(g) || 1), 0);
      return {
        ...m,
        _rank: matchScore * 10 + (m.averageScore || 75),
        matchReason: overlap.length ? `Matches your taste in ${overlap.slice(0, 2).join(" & ")}` : `Recommended from ${secondaryGenre || topGenre}`
      };
    }).sort((a, b) => b._rank - a._rank).slice(0, 10);
    return scored;
  } catch {
    return fallbackTrending.filter((m) => !watchedIds.has(m.id)).slice(0, 8).map((m) => ({
      ...m,
      matchReason: `Matches your ${topGenre} watch history`
    }));
  }
}
const ANIME_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Fantasy",
  "Horror",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller"
];
const ANIME_FORMATS = ["TV", "MOVIE", "OVA", "ONA", "SPECIAL"];
const MANGA_FORMATS = ["MANGA", "NOVEL", "ONE_SHOT"];
const FALLBACK_CATALOG = [
  {
    id: 154587,
    type: "ANIME",
    title: { romaji: "Sousou no Frieren", english: "Frieren: Beyond Journey\u2019s End", native: "\u846C\u9001\u306E\u30D5\u30EA\u30FC\u30EC\u30F3" },
    coverImage: { large: ASSETS.heroBackdrop, color: "#3b82f6" },
    bannerImage: ASSETS.heroBackdrop,
    description: "After a ten-year quest to defeat the Demon King, elven mage Frieren embarks on a quiet pilgrimage across the continent to understand human mortality and the memories left behind by her former companions.",
    genres: ["Adventure", "Drama", "Fantasy"],
    averageScore: 93,
    popularity: 42e4,
    episodes: 28,
    duration: 24,
    season: "FALL",
    seasonYear: 2023,
    status: "FINISHED",
    format: "TV",
    studios: { nodes: [{ id: 11, name: "Madhouse", isAnimationStudio: true }] },
    trailer: { id: "Iwr1aLEDpe4", site: "youtube" }
  },
  {
    id: 16498,
    type: "ANIME",
    title: { romaji: "Shingeki no Kyojin", english: "Attack on Titan", native: "\u9032\u6483\u306E\u5DE8\u4EBA" },
    coverImage: { large: ASSETS.profileBanner, color: "#ea580c" },
    bannerImage: ASSETS.heroBackdrop,
    description: "Centuries ago, mankind was driven behind colossal concentric walls by towering humanoid Titans. When the outer wall shatters, Eren Yeager vows to reclaim humanity\u2019s freedom.",
    genres: ["Action", "Drama", "Fantasy", "Mystery"],
    averageScore: 85,
    popularity: 89e4,
    episodes: 25,
    duration: 24,
    season: "SPRING",
    seasonYear: 2013,
    status: "FINISHED",
    format: "TV",
    studios: { nodes: [{ id: 858, name: "Wit Studio", isAnimationStudio: true }] },
    trailer: { id: "MGRm4IzK1SQ", site: "youtube" }
  },
  {
    id: 151807,
    type: "ANIME",
    title: { romaji: "Ore dake Level Up na Ken", english: "Solo Leveling", native: "\u4FFA\u3060\u3051\u30EC\u30D9\u30EB\u30A2\u30C3\u30D7\u306A\u4EF6" },
    coverImage: { large: ASSETS.heroBackdrop, color: "#2563eb" },
    bannerImage: ASSETS.heroBackdrop,
    description: "In a world where dimensional gates connect humanity to monster-filled dungeons, the weakest E-rank hunter Jinwoo Sung unlocks a mysterious system that lets him level up without limit.",
    genres: ["Action", "Adventure", "Fantasy"],
    averageScore: 84,
    popularity: 51e4,
    episodes: 12,
    duration: 24,
    season: "WINTER",
    seasonYear: 2024,
    status: "RELEASING",
    format: "TV",
    studios: { nodes: [{ id: 56, name: "A-1 Pictures", isAnimationStudio: true }] },
    trailer: { id: "bssSj4cKsrI", site: "youtube" }
  },
  {
    id: 101922,
    type: "ANIME",
    title: { romaji: "Kimetsu no Yaiba", english: "Demon Slayer: Kimetsu no Yaiba", native: "\u9B3C\u6EC5\u306E\u5203" },
    coverImage: { large: ASSETS.profileBanner, color: "#0ea5e9" },
    bannerImage: ASSETS.profileBanner,
    description: "After a demon attack devastates his family and transforms his younger sister Nezuko, Tanjiro Kamado trains with the Demon Slayer Corps to find a cure and protect the innocent.",
    genres: ["Action", "Adventure", "Drama", "Fantasy", "Supernatural"],
    averageScore: 84,
    popularity: 79e4,
    episodes: 26,
    duration: 24,
    season: "SPRING",
    seasonYear: 2019,
    status: "FINISHED",
    format: "TV",
    studios: { nodes: [{ id: 43, name: "ufotable", isAnimationStudio: true }] },
    trailer: { id: "VQGCKyvzIM4", site: "youtube" }
  },
  {
    id: 21,
    type: "ANIME",
    title: { romaji: "ONE PIECE", english: "One Piece", native: "ONE PIECE" },
    coverImage: { large: ASSETS.heroBackdrop, color: "#f59e0b" },
    bannerImage: ASSETS.heroBackdrop,
    description: "Monkey D. Luffy sets sail across the Grand Line with his loyal crew to discover the legendary treasure One Piece and claim the title of Pirate King.",
    genres: ["Action", "Adventure", "Comedy", "Drama", "Fantasy"],
    averageScore: 88,
    popularity: 68e4,
    episodes: 1122,
    duration: 24,
    season: "FALL",
    seasonYear: 1999,
    status: "RELEASING",
    format: "TV",
    studios: { nodes: [{ id: 18, name: "Toei Animation", isAnimationStudio: true }] }
  },
  {
    id: 113415,
    type: "ANIME",
    title: { romaji: "Jujutsu Kaisen", english: "Jujutsu Kaisen", native: "\u546A\u8853\u5EFB\u6226" },
    coverImage: { large: ASSETS.profileBanner, color: "#6366f1" },
    bannerImage: ASSETS.heroBackdrop,
    description: "High schooler Yuji Itadori swallows a cursed talisman to save his friends and enters Tokyo Jujutsu High to confront curses lurking across Japan.",
    genres: ["Action", "Drama", "Supernatural"],
    averageScore: 86,
    popularity: 74e4,
    episodes: 24,
    duration: 24,
    season: "FALL",
    seasonYear: 2020,
    status: "FINISHED",
    format: "TV",
    studios: { nodes: [{ id: 569, name: "MAPPA", isAnimationStudio: true }] }
  },
  {
    id: 162804,
    type: "ANIME",
    title: { romaji: "Dandadan", english: "DAN DA DAN", native: "\u30C0\u30F3\u30C0\u30C0\u30F3" },
    coverImage: { large: ASSETS.heroBackdrop, color: "#ef4444" },
    bannerImage: ASSETS.heroBackdrop,
    description: "Momo believes in ghosts but not aliens; Okarun believes in aliens but not ghosts. Their dare to prove each other wrong ignites a chaotic supernatural adventure.",
    genres: ["Action", "Comedy", "Drama", "Romance", "Sci-Fi", "Supernatural"],
    averageScore: 86,
    popularity: 36e4,
    episodes: 12,
    duration: 24,
    season: "FALL",
    seasonYear: 2024,
    status: "RELEASING",
    format: "TV",
    studios: { nodes: [{ id: 616, name: "Science SARU", isAnimationStudio: true }] }
  },
  {
    id: 171018,
    type: "ANIME",
    title: { romaji: "Witch Hat Atelier", english: "Witch Hat Atelier", native: "\u3068\u3093\u304C\u308A\u5E3D\u5B50\u306E\u30A2\u30C8\u30EA\u30A8" },
    coverImage: { large: ASSETS.profileBanner, color: "#14b8a6" },
    bannerImage: ASSETS.profileBanner,
    description: "Coco discovers that magic is not an inherited gift, but an intricate art drawn with luminous ink\u2014setting off an unforgettable apprenticeship.",
    genres: ["Adventure", "Fantasy", "Drama"],
    averageScore: 87,
    popularity: 21e4,
    episodes: 12,
    duration: 24,
    season: "SPRING",
    seasonYear: 2026,
    status: "NOT_YET_RELEASED",
    format: "TV",
    studios: { nodes: [{ id: 6698, name: "BUG FILMS", isAnimationStudio: true }] }
  },
  {
    id: 30002,
    type: "MANGA",
    title: { romaji: "Berserk", english: "Berserk", native: "\u30D9\u30EB\u30BB\u30EB\u30AF" },
    coverImage: { large: ASSETS.mangaBanner, color: "#475569" },
    bannerImage: ASSETS.mangaBanner,
    description: "Guts, the lone Black Swordsman, wanders a brutal dark-fantasy realm driven by survival, vengeance, and the weight of destiny.",
    genres: ["Action", "Adventure", "Drama", "Fantasy", "Horror", "Psychological"],
    averageScore: 93,
    popularity: 34e4,
    chapters: 378,
    volumes: 42,
    seasonYear: 1989,
    status: "RELEASING",
    format: "MANGA"
  },
  {
    id: 30656,
    type: "MANGA",
    title: { romaji: "Vagabond", english: "Vagabond", native: "\u30D0\u30AC\u30DC\u30F3\u30C9" },
    coverImage: { large: ASSETS.mangaBanner, color: "#334155" },
    bannerImage: ASSETS.mangaBanner,
    description: "A sweeping philosophical retelling of Miyamoto Musashi\u2019s journey from reckless youth to Japan\u2019s most celebrated swordsman.",
    genres: ["Action", "Adventure", "Drama"],
    averageScore: 92,
    popularity: 29e4,
    chapters: 327,
    volumes: 37,
    seasonYear: 1998,
    status: "HIATUS",
    format: "MANGA"
  },
  {
    id: 30013,
    type: "MANGA",
    title: { romaji: "ONE PIECE", english: "One Piece", native: "ONE PIECE" },
    coverImage: { large: ASSETS.mangaBanner, color: "#f59e0b" },
    bannerImage: ASSETS.mangaBanner,
    description: "Eiichiro Oda\u2019s iconic maritime epic chronicling the Straw Hat Pirates across uncharted islands and ancient mysteries.",
    genres: ["Action", "Adventure", "Comedy", "Fantasy"],
    averageScore: 91,
    popularity: 41e4,
    chapters: 1135,
    volumes: 110,
    seasonYear: 1997,
    status: "RELEASING",
    format: "MANGA"
  },
  {
    id: 105778,
    type: "MANGA",
    title: { romaji: "Chainsaw Man", english: "Chainsaw Man", native: "\u30C1\u30A7\u30F3\u30BD\u30FC\u30DE\u30F3" },
    coverImage: { large: ASSETS.mangaBanner, color: "#dc2626" },
    bannerImage: ASSETS.mangaBanner,
    description: "Denji merges with his chainsaw devil companion Pochita and is drafted into Japan\u2019s Public Safety Devil Hunters.",
    genres: ["Action", "Comedy", "Drama", "Horror", "Supernatural"],
    averageScore: 87,
    popularity: 38e4,
    chapters: 186,
    volumes: 19,
    seasonYear: 2018,
    status: "RELEASING",
    format: "MANGA"
  }
];
function getFallbackHomeCatalog() {
  const anime = FALLBACK_CATALOG.filter((m) => m.type === "ANIME");
  const manga = FALLBACK_CATALOG.filter((m) => m.type === "MANGA");
  return {
    trending: anime,
    popular: [...anime].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)),
    airing: anime.filter((m) => m.status === "RELEASING"),
    upcoming: anime.filter((m) => m.status === "NOT_YET_RELEASED"),
    topRated: [...anime].sort((a, b) => (b.averageScore || 0) - (a.averageScore || 0)),
    popularManga: manga,
    recentManga: manga.filter((m) => m.status === "RELEASING")
  };
}
function buildFallbackSchedule() {
  const nowSec = Math.floor(Date.now() / 1e3);
  const startOfToday = /* @__PURE__ */ new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const baseSec = Math.floor(startOfToday.getTime() / 1e3);
  const anime = FALLBACK_CATALOG.filter((m) => m.type === "ANIME");
  const slots = [];
  const dailyHours = [9, 13, 17, 20, 22];
  for (let day = 0; day < 7; day++) {
    for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
      const media = anime[(day * 3 + slotIdx) % anime.length];
      const hour = dailyHours[(day + slotIdx) % dailyHours.length];
      const airingAt = baseSec + day * 86400 + hour * 3600 + slotIdx * 1800;
      slots.push({
        id: 9e3 + day * 10 + slotIdx,
        airingAt,
        timeUntilAiring: airingAt - nowSec,
        episode: (day + slotIdx) % 12 + 4,
        media
      });
    }
  }
  return slots.sort((a, b) => a.airingAt - b.airingAt);
}
export {
  ANIME_FORMATS,
  ANIME_GENRES,
  MANGA_FORMATS,
  cleanSynopsis,
  fetchHomeCatalog,
  fetchMediaDetail,
  fetchPersonalizedRecommendations,
  fetchQuickSuggestions,
  fetchWeeklySchedule,
  formatStatusLabel,
  getDisplayTitle,
  searchMediaCatalog
};
