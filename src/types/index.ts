export type MediaType = 'ANIME' | 'MANGA';

export type WatchStatus =
  | 'WATCHING'
  | 'COMPLETED'
  | 'PLANNING'
  | 'ON_HOLD'
  | 'DROPPED'
  | 'REWATCHING';

export type AudioTrackOption = 'EN_SUB' | 'HI_SUB' | 'EN_DUB' | 'HI_DUB';

export interface MediaTitle {
  romaji: string;
  english: string | null;
  native: string | null;
}

export interface CharacterEdge {
  id: number;
  role: string;
  node: {
    id: number;
    name: { full: string; native: string | null };
    image: { large: string };
  };
  voiceActors: {
    id: number;
    name: { full: string };
    languageV2: string;
    image: { large: string };
  }[];
}

export interface MediaRelationEdge {
  relationType: string;
  node: {
    id: number;
    type: MediaType;
    format: string | null;
    status: string | null;
    title: MediaTitle;
    coverImage: { large: string; color: string | null };
    averageScore: number | null;
    seasonYear: number | null;
  };
}

export interface AnimeMedia {
  id: number;
  type: MediaType;
  title: MediaTitle;
  synonyms?: string[];
  coverImage: {
    extraLarge?: string;
    large: string;
    color?: string | null;
  };
  bannerImage?: string | null;
  description?: string | null;
  genres: string[];
  tags?: { name: string; rank: number; isMediaSpoiler?: boolean }[];
  averageScore: number | null;
  meanScore?: number | null;
  popularity?: number | null;
  episodes?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  duration?: number | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: { year: number | null; month: number | null; day: number | null };
  status: string;
  format: string;
  studios?: { nodes: { id: number; name: string; isAnimationStudio?: boolean }[] };
  nextAiringEpisode?: {
    airingAt: number;
    timeUntilAiring: number;
    episode: number;
  } | null;
  trailer?: {
    id: string;
    site: string;
    thumbnail?: string;
  } | null;
  characters?: { edges: CharacterEdge[] };
  relations?: { edges: MediaRelationEdge[] };
  recommendations?: {
    nodes: {
      mediaRecommendation: {
        id: number;
        type: MediaType;
        title: MediaTitle;
        coverImage: { large: string; color: string | null };
        averageScore: number | null;
        seasonYear: number | null;
        format: string | null;
      } | null;
    }[];
  };
  isCustom?: boolean;
  matchReason?: string;
}

export interface AiringScheduleItem {
  id: number;
  airingAt: number;
  timeUntilAiring: number;
  episode: number;
  media: AnimeMedia;
}

export interface PublicProfile {
  uid: string;
  username: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  favoriteIds: number[];
  followersCount: number;
  followingCount: number;
  isBanned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUser {
  uid: string;
  email: string;
  themePreference: 'dark' | 'light';
  preferredAudio: AudioTrackOption;
  emailNotifications: boolean;
  spoilerBlur: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WatchlistEntry {
  id: string;
  uid: string;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  coverImage: string;
  status: WatchStatus;
  progress: number;
  totalEpisodes: number;
  score: number;
  notes: string;
  genres: string[];
  studio: string;
  releaseYear: number;
  durationMins: number;
  customCollection: string;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomCollection {
  id: string;
  uid: string;
  name: string;
  description: string;
  mediaIds: number[];
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewItem {
  id: string;
  uid: string;
  authorName: string;
  authorAvatar: string;
  mediaId: number;
  mediaType: MediaType;
  mediaTitle: string;
  mediaCover: string;
  rating: number;
  headline: string;
  body: string;
  hasSpoilers: boolean;
  likesCount: number;
  status: 'PUBLISHED' | 'FLAGGED' | 'REMOVED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityPost {
  id: string;
  uid: string;
  authorName: string;
  authorAvatar: string;
  category: 'ACTIVITY' | 'DISCUSSION' | 'RECOMMENDATION';
  title: string;
  content: string;
  mediaId: number;
  mediaTitle: string;
  mediaCover: string;
  hasSpoilers: boolean;
  likesCount: number;
  commentsCount: number;
  status: 'PUBLISHED' | 'FLAGGED' | 'REMOVED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PostComment {
  id: string;
  uid: string;
  postId: string;
  authorName: string;
  authorAvatar: string;
  content: string;
  hasSpoilers: boolean;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientUid: string;
  actorUid: string;
  actorName: string;
  type: 'FOLLOW' | 'LIKE' | 'COMMENT' | 'SYSTEM';
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ReportItem {
  id: string;
  reporterUid: string;
  targetType: 'POST' | 'REVIEW' | 'USER';
  targetId: string;
  reason: string;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomMediaItem {
  id: string;
  mediaId: number;
  mediaType: MediaType;
  title: string;
  nativeTitle: string;
  synopsis: string;
  coverImage: string;
  bannerImage: string;
  genres: string[];
  episodes: number;
  releaseYear: number;
  status: 'RELEASING' | 'FINISHED' | 'NOT_YET_RELEASED' | 'HIATUS';
  format: 'TV' | 'MOVIE' | 'OVA' | 'ONA' | 'MANGA' | 'NOVEL';
  averageScore: number;
  studio: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MangaReadingMode = 'vertical' | 'single' | 'spread';
export type MangaDirection = 'rtl' | 'ltr';
export type MangaPaperTheme = 'midnight' | 'slate' | 'sepia' | 'paper';
export type MangaLanguage = 'EN' | 'HI';

export interface MangaReaderPrefs {
  mode: MangaReadingMode;
  direction: MangaDirection;
  paper: MangaPaperTheme;
  language: MangaLanguage;
  zoom: number;
}

export type AppView =
  | 'home'
  | 'discover'
  | 'manga'
  | 'schedule'
  | 'tracker'
  | 'community'
  | 'stats'
  | 'profile'
  | 'admin'
  | 'detail'
  | 'read';
