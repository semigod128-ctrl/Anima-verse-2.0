import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Plus,
  Check,
  Heart,
  Star,
  Flag,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnimeMedia,
  PublicProfile,
  ReviewItem,
  WatchlistEntry,
} from '../types/index.ts';
import {
  cleanSynopsis,
  fetchMediaDetail,
  formatStatusLabel,
  getDisplayTitle,
} from '../lib/anilist.ts';
import { createReview, fetchMediaReviews, submitReport } from '../lib/firestoreService.ts';
import { ASSETS } from '../lib/assets.ts';

interface MediaDetailViewProps {
  initialMedia: AnimeMedia;
  trackedEntry?: WatchlistEntry;
  isFavorite: boolean;
  user: User | null;
  profile: PublicProfile | null;
  onBack: () => void;
  onSelectMedia: (media: AnimeMedia) => void;
  onRead: (media: AnimeMedia) => void;
  onOpenTrack: (media: AnimeMedia) => void;
  onToggleFavorite: (mediaId: number) => void;
  onRequireSignIn: () => void;
}

export const MediaDetailView: React.FC<MediaDetailViewProps> = ({
  initialMedia,
  trackedEntry,
  isFavorite,
  user,
  profile,
  onBack,
  onSelectMedia,
  onRead,
  onOpenTrack,
  onToggleFavorite,
  onRequireSignIn,
}) => {
  const [media, setMedia] = useState<AnimeMedia>(initialMedia);
  const [loadingDetail, setLoadingDetail] = useState(!initialMedia.isCustom);
  const [activeTab, setActiveTab] = useState<'overview' | 'characters' | 'relations' | 'reviews'>(
    'overview',
  );
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());
  const [showSpoilerTags, setShowSpoilerTags] = useState(false);

  // Review composer
  const [headline, setHeadline] = useState('');
  const [body, setBody] = useState('');
  const [rating, setRating] = useState(8);
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const [feedbackToast, setFeedbackToast] = useState('');

  useEffect(() => {
    setMedia(initialMedia);
    setActiveTab('overview');
    let cancelled = false;

    const load = async () => {
      if (!initialMedia.isCustom) {
        setLoadingDetail(true);
        try {
          const full = await fetchMediaDetail(initialMedia.id, initialMedia.type);
          if (!cancelled) setMedia(full);
        } finally {
          if (!cancelled) setLoadingDetail(false);
        }
      }
      try {
        const list = await fetchMediaReviews(initialMedia.id);
        if (!cancelled) setReviews(list);
      } catch {
        // Silently ignore if no reviews yet
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [initialMedia]);

  const title = getDisplayTitle(media.title);
  const studioNames =
    media.studios?.nodes?.map((s) => s.name).join(', ') ||
    (media.type === 'MANGA' ? 'Serialized Manga' : 'TBA');
  const communityAvg = reviews.length
    ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    setReviewError('');
    if (headline.trim().length < 3 || body.trim().length < 10) {
      setReviewError('Please enter a headline (3+ chars) and a detailed review (10+ chars).');
      return;
    }
    setSubmittingReview(true);
    try {
      const created = await createReview(
        user.uid,
        profile?.username || user.displayName || 'AnimeFan',
        profile?.avatarUrl || user.photoURL || '',
        {
          mediaId: media.id,
          mediaType: media.type,
          mediaTitle: title,
          mediaCover: media.coverImage.large,
          rating,
          headline,
          body,
          hasSpoilers,
        },
      );
      setReviews((prev) => [created, ...prev]);
      setHeadline('');
      setBody('');
      setHasSpoilers(false);
      setFeedbackToast('Review published!');
      setTimeout(() => setFeedbackToast(''), 3000);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Failed to publish review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReportReview = async (reviewId: string) => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    try {
      await submitReport(user.uid, 'REVIEW', reviewId, 'Flagged by community member for moderation.');
      setFeedbackToast('Report submitted to moderators.');
      setTimeout(() => setFeedbackToast(''), 3000);
    } catch {
      setFeedbackToast('Could not submit report right now.');
    }
  };

  return (
    <div className="pb-16">
      {/* Banner Header */}
      <div className="relative h-64 sm:h-80 w-full overflow-hidden border-b border-slate-200 dark:border-slate-800">
        <img
          src={media.bannerImage || media.coverImage.extraLarge || media.coverImage.large || ASSETS.heroBackdrop}
          alt={title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/60 to-[#0B1120]/25" />

        <div className="absolute top-4 left-4 sm:left-6">
          <button
            type="button"
            onClick={onBack}
            className="px-3.5 py-2 rounded-lg bg-black/55 hover:bg-black/75 text-white text-xs font-medium backdrop-blur-sm flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="-mt-28 sm:-mt-36 relative z-10 flex flex-col md:flex-row gap-6 sm:gap-8">
          {/* Left Cover & Primary Actions */}
          <div className="w-44 sm:w-56 shrink-0 space-y-3">
            <img
              src={media.coverImage.extraLarge || media.coverImage.large || ASSETS.heroBackdrop}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full aspect-[2/3] object-cover rounded-xl border-2 border-white/10 shadow-2xl bg-slate-800"
            />

            {media.type === 'MANGA' && (
              <button
                type="button"
                onClick={() => onRead(media)}
                className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                <span>Read Manga Free</span>
              </button>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onOpenTrack(media)}
                className={`flex-1 py-2.5 px-3 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  trackedEntry
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white'
                }`}
              >
                {trackedEntry ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span className="truncate">{trackedEntry ? trackedEntry.status : 'Add to List'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(media.id)}
                aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                className={`p-2.5 rounded-lg border transition-colors ${
                  isFavorite
                    ? 'bg-rose-600 border-rose-600 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-500'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>

          {/* Right Title & Core Info */}
          <div className="flex-1 pt-2 md:pt-20 space-y-5 min-w-0">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-4xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
                {title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {[media.title.romaji !== title ? media.title.romaji : null, media.title.native]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            {/* Structured Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Average Rating</p>
                <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>{media.averageScore ? `${(media.averageScore / 10).toFixed(1)} / 10` : 'N/A'}</span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {media.type === 'MANGA' ? 'Chapters / Vols' : 'Episodes'}
                </p>
                <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-white mt-0.5">
                  {media.type === 'MANGA'
                    ? `${media.chapters || '?'} / ${media.volumes || '?'}`
                    : `${media.episodes || 'Ongoing'}${media.duration ? ` (${media.duration}m)` : ''}`}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Release &amp; Status</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1">
                  {media.seasonYear || media.startDate?.year || 'TBA'} · {formatStatusLabel(media.status)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Studio / Format</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate" title={studioNames}>
                  {studioNames} · {media.format}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
              {(
                [
                  ['overview', 'Overview'],
                  ['characters', `Characters & Cast (${media.characters?.edges?.length || 0})`],
                  ['relations', `Related & Sequels (${media.relations?.edges?.length || 0})`],
                  ['reviews', `Community Reviews (${reviews.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === id
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {feedbackToast && (
              <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-medium">
                {feedbackToast}
              </div>
            )}

            {/* Tab Panels */}
            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    Synopsis
                  </h2>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line max-w-3xl">
                    {cleanSynopsis(media.description)}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Genres</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {media.genres?.join(' · ') || 'General'}
                    </p>
                  </div>

                  {media.synonyms && media.synonyms.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Alternative Titles
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {media.synonyms.slice(0, 4).join(' · ')}
                      </p>
                    </div>
                  )}
                </div>

                {media.tags && media.tags.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Tags</h3>
                      <button
                        type="button"
                        onClick={() => setShowSpoilerTags((s) => !s)}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        {showSpoilerTags ? 'Hide spoiler tags' : 'Show spoiler tags'}
                      </button>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {media.tags
                        .filter((t) => showSpoilerTags || !t.isMediaSpoiler)
                        .slice(0, 12)
                        .map((t) => `${t.name} (${t.rank}%)`)
                        .join(' · ')}
                    </p>
                  </div>
                )}

                {media.recommendations?.nodes && media.recommendations.nodes.length > 0 && (
                  <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                      Fans Also Enjoyed
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {media.recommendations.nodes
                        .map((n) => n.mediaRecommendation)
                        .filter(Boolean)
                        .slice(0, 4)
                        .map((rec) => (
                          <button
                            key={rec!.id}
                            type="button"
                            onClick={() =>
                              onSelectMedia({
                                id: rec!.id,
                                type: rec!.type,
                                title: rec!.title,
                                coverImage: rec!.coverImage,
                                genres: [],
                                averageScore: rec!.averageScore,
                                seasonYear: rec!.seasonYear,
                                status: 'FINISHED',
                                format: rec!.format || 'TV',
                              })
                            }
                            className="text-left group space-y-1.5"
                          >
                            <img
                              src={rec!.coverImage.large}
                              alt={getDisplayTitle(rec!.title)}
                              referrerPolicy="no-referrer"
                              className="w-full aspect-[2/3] object-cover rounded-lg bg-slate-800 group-hover:opacity-90 transition-opacity"
                            />
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1 group-hover:text-blue-500">
                              {getDisplayTitle(rec!.title)}
                            </p>
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'characters' && (
              <div className="space-y-4">
                {loadingDetail ? (
                  <p className="text-sm text-slate-500">Loading characters and voice actors...</p>
                ) : !media.characters?.edges?.length ? (
                  <p className="text-sm text-slate-500">No character data available for this entry.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {media.characters.edges.map((edge) => {
                      const jpVa = edge.voiceActors.find((v) => v.languageV2 === 'Japanese');
                      const enVa = edge.voiceActors.find((v) => v.languageV2 === 'English');
                      const primaryVa = jpVa || enVa || edge.voiceActors[0];
                      return (
                        <div
                          key={edge.id}
                          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={edge.node.image.large}
                              alt={edge.node.name.full}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 rounded-lg object-cover shrink-0 bg-slate-800"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {edge.node.name.full}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {edge.role}
                              </p>
                            </div>
                          </div>

                          {primaryVa && (
                            <div className="flex items-center gap-3 text-right min-w-0">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                  {primaryVa.name.full}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {primaryVa.languageV2}
                                  {enVa && jpVa ? ` · EN: ${enVa.name.full}` : ''}
                                </p>
                              </div>
                              <img
                                src={primaryVa.image.large}
                                alt={primaryVa.name.full}
                                referrerPolicy="no-referrer"
                                className="w-12 h-16 rounded-lg object-cover shrink-0 bg-slate-800"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'relations' && (
              <div className="space-y-4">
                {!media.relations?.edges?.length ? (
                  <p className="text-sm text-slate-500">No sequel, prequel, or related adaptations listed.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {media.relations.edges.map((rel, idx) => (
                      <button
                        key={`${rel.node.id}-${idx}`}
                        type="button"
                        onClick={() =>
                          onSelectMedia({
                            id: rel.node.id,
                            type: rel.node.type,
                            title: rel.node.title,
                            coverImage: rel.node.coverImage,
                            genres: [],
                            averageScore: rel.node.averageScore,
                            seasonYear: rel.node.seasonYear,
                            status: rel.node.status || 'FINISHED',
                            format: rel.node.format || 'TV',
                          })
                        }
                        className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left transition-colors"
                      >
                        <img
                          src={rel.node.coverImage.large}
                          alt={getDisplayTitle(rel.node.title)}
                          referrerPolicy="no-referrer"
                          className="w-14 h-20 rounded-lg object-cover shrink-0 bg-slate-800"
                        />
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                            {rel.relationType.replace(/_/g, ' ')}
                          </p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">
                            {getDisplayTitle(rel.node.title)}
                          </p>
                          <p className="text-xs text-slate-500 font-mono-nums">
                            {rel.node.type} · {rel.node.format} · {rel.node.seasonYear || 'TBA'}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'reviews' && (
              <div className="space-y-6">
                {communityAvg && (
                  <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-500">AnimeVerse Community Rating</p>
                      <p className="text-xl font-bold font-mono-nums text-slate-900 dark:text-white">
                        {communityAvg} / 10
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 font-mono-nums">
                      Based on {reviews.length} user {reviews.length === 1 ? 'review' : 'reviews'}
                    </p>
                  </div>
                )}

                {/* Write a review form */}
                <form
                  onSubmit={handleSubmitReview}
                  className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                    Write a Review
                  </h3>

                  {reviewError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{reviewError}</p>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      maxLength={140}
                      placeholder="Review headline..."
                      className="sm:col-span-2 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
                    />
                    <select
                      aria-label="Your review rating"
                      value={rating}
                      onChange={(e) => setRating(Number(e.target.value))}
                      className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums focus:outline-none focus:border-blue-500"
                    >
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>
                          Rating: {n} / 10
                        </option>
                      ))}
                    </select>
                  </div>

                  <textarea
                    rows={4}
                    maxLength={3000}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder="Share your thoughts on animation, story pacing, music, or characters..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasSpoilers}
                        onChange={(e) => setHasSpoilers(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>Contains spoilers (blur by default)</span>
                    </label>
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
                    >
                      {submittingReview ? 'Publishing...' : user ? 'Publish Review' : 'Sign In to Review'}
                    </button>
                  </div>
                </form>

                {/* Review list */}
                <div className="space-y-4">
                  {reviews.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No reviews yet for {title}. Be the first to share your rating!
                    </p>
                  ) : (
                    reviews.map((rev) => {
                      const blurred = rev.hasSpoilers && !revealedSpoilers.has(rev.id);
                      return (
                        <article
                          key={rev.id}
                          className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={rev.authorAvatar || ASSETS.defaultAvatar}
                                alt={rev.authorName}
                                referrerPolicy="no-referrer"
                                className="w-9 h-9 rounded-full object-cover"
                              />
                              <div>
                                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {rev.headline}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                                  By {rev.authorName} · Rated {rev.rating}/10
                                  {rev.hasSpoilers ? ' · Spoiler Warning' : ''}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleReportReview(rev.id)}
                              title="Report review"
                              className="p-1.5 rounded text-slate-400 hover:text-rose-500"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {blurred ? (
                            <div className="p-4 rounded-lg bg-slate-100 dark:bg-slate-950 flex items-center justify-between gap-3">
                              <span className="text-xs text-slate-600 dark:text-slate-400">
                                This review contains plot spoilers.
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedSpoilers((prev) => new Set(prev).add(rev.id))
                                }
                                className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-1"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Reveal</span>
                              </button>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                                {rev.body}
                              </p>
                              {rev.hasSpoilers && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedSpoilers((prev) => {
                                      const next = new Set(prev);
                                      next.delete(rev.id);
                                      return next;
                                    })
                                  }
                                  className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1"
                                >
                                  <EyeOff className="w-3 h-3" />
                                  <span>Hide spoiler</span>
                                </button>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
