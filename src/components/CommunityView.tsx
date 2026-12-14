import React, { useState, useEffect, useCallback } from 'react';
import {
  Heart,
  MessageSquare,
  Flag,
  Trash2,
  Eye,
  UserPlus,
  UserCheck,
  Send,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AnimeMedia,
  CommunityPost,
  PostComment,
  PublicProfile,
} from '../types/index.ts';
import {
  addPostComment,
  createCommunityPost,
  deleteCommunityPost,
  fetchCommunityPosts,
  fetchFollowingIds,
  fetchPostComments,
  fetchPublicProfiles,
  fetchUserLikedPostIds,
  submitReport,
  toggleFollowUser,
  togglePostLike,
} from '../lib/firestoreService.ts';
import { fetchQuickSuggestions, getDisplayTitle } from '../lib/anilist.ts';
import { ASSETS } from '../lib/assets.ts';
import { useToast } from '../context/ToastContext.tsx';

interface CommunityViewProps {
  user: User | null;
  profile: PublicProfile | null;
  onSignIn: () => void;
  onViewProfile: (targetProfile: PublicProfile) => void;
  onSelectMedia: (media: AnimeMedia) => void;
}

export const CommunityView: React.FC<CommunityViewProps> = ({
  user,
  profile,
  onSignIn,
  onViewProfile,
  onSelectMedia,
}) => {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [members, setMembers] = useState<PublicProfile[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [categoryFilter, setCategoryFilter] = useState<
    'ALL' | 'ACTIVITY' | 'DISCUSSION' | 'RECOMMENDATION'
  >('ALL');
  const [loading, setLoading] = useState(true);

  // Composer state
  const [category, setCategory] = useState<'ACTIVITY' | 'DISCUSSION' | 'RECOMMENDATION'>('DISCUSSION');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [hasSpoilers, setHasSpoilers] = useState(false);
  const [attachSearch, setAttachSearch] = useState('');
  const [attachResults, setAttachResults] = useState<AnimeMedia[]>([]);
  const [attachedMedia, setAttachedMedia] = useState<AnimeMedia | null>(null);
  const { notify } = useToast();
  const [posting, setPosting] = useState(false);
  const [formError, setFormError] = useState('');

  // Comments & Spoilers
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [commentText, setCommentText] = useState('');
  const [commentSpoiler, setCommentSpoiler] = useState(false);
  const [revealedSpoilers, setRevealedSpoilers] = useState<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [fetchedPosts, fetchedMembers] = await Promise.all([
        fetchCommunityPosts(false),
        fetchPublicProfiles(),
      ]);
      setPosts(fetchedPosts);
      setMembers(fetchedMembers.filter((m) => !m.isBanned));
      if (user) {
        const [likes, follows] = await Promise.all([
          fetchUserLikedPostIds(user.uid),
          fetchFollowingIds(user.uid),
        ]);
        setLikedIds(likes);
        setFollowingIds(follows);
      }
    } catch (err) {
      console.error('Failed to load community:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!attachSearch.trim() || attachSearch.trim().length < 2) {
      setAttachResults([]);
      return;
    }
    const t = window.setTimeout(async () => {
      const res = await fetchQuickSuggestions(attachSearch);
      setAttachResults(res);
    }, 250);
    return () => window.clearTimeout(t);
  }, [attachSearch]);

  const showToast = (msg: string, tone: 'success' | 'error' | 'info' = 'info') => {
    notify(msg, tone);
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onSignIn();
      return;
    }
    setFormError('');
    if (content.trim().length < 2) {
      setFormError('Please write a message before publishing.');
      return;
    }
    setPosting(true);
    try {
      const created = await createCommunityPost(
        user.uid,
        profile?.username || user.displayName || 'AnimeFan',
        profile?.avatarUrl || user.photoURL || '',
        {
          category,
          title,
          content,
          mediaId: attachedMedia?.id || 0,
          mediaTitle: attachedMedia ? getDisplayTitle(attachedMedia.title) : '',
          mediaCover: attachedMedia?.coverImage.large || '',
          hasSpoilers,
        },
      );
      setPosts((prev) => [created, ...prev]);
      setTitle('');
      setContent('');
      setHasSpoilers(false);
      setAttachedMedia(null);
      setAttachSearch('');
      showToast('Post published to the community feed.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to publish post.');
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (post: CommunityPost) => {
    if (!user) {
      onSignIn();
      return;
    }
    try {
      const nowLiked = await togglePostLike(
        user.uid,
        profile?.username || user.displayName || 'AnimeFan',
        post,
      );
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (nowLiked) next.add(post.id);
        else next.delete(post.id);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, likesCount: Math.max(0, p.likesCount + (nowLiked ? 1 : -1)) }
            : p,
        ),
      );
    } catch (err) {
      console.error('Failed to update like:', err);
      showToast('Could not update like right now. Please try again.', 'error');
    }
  };

  const handleToggleComments = async (postId: string) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    if (!commentsByPost[postId]) {
      try {
        const list = await fetchPostComments(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        console.error('Failed to load comments:', err);
        showToast('Could not load replies right now.', 'error');
      }
    }
  };

  const handleAddComment = async (post: CommunityPost) => {
    if (!user) {
      onSignIn();
      return;
    }
    if (!commentText.trim()) return;
    try {
      const added = await addPostComment(
        user.uid,
        profile?.username || user.displayName || 'AnimeFan',
        profile?.avatarUrl || user.photoURL || '',
        post,
        commentText.trim(),
        commentSpoiler,
      );
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] || []), added],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p)),
      );
      setCommentText('');
      setCommentSpoiler(false);
    } catch (err) {
      console.error('Failed to post reply:', err);
      showToast('Could not publish your reply. Please try again.', 'error');
    }
  };

  const handleFollow = async (target: PublicProfile) => {
    if (!user) {
      onSignIn();
      return;
    }
    try {
      const nowFollowing = await toggleFollowUser(
        user.uid,
        profile?.username || user.displayName || 'AnimeFan',
        target.uid,
      );
      setFollowingIds((prev) => {
        const next = new Set(prev);
        if (nowFollowing) next.add(target.uid);
        else next.delete(target.uid);
        return next;
      });
      setMembers((prev) =>
        prev.map((m) =>
          m.uid === target.uid
            ? { ...m, followersCount: Math.max(0, m.followersCount + (nowFollowing ? 1 : -1)) }
            : m,
        ),
      );
    } catch (err) {
      console.error('Failed to toggle follow:', err);
      showToast('Could not update follow status right now.', 'error');
    }
  };

  const visiblePosts = posts.filter(
    (p) => categoryFilter === 'ALL' || p.category === categoryFilter,
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 mb-8">
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight">
          AnimeVerse Community
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Share recommendations, start spoiler-safe discussions, follow fellow fans, and track live activity.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Feed Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Composer */}
          <form
            onSubmit={handleCreatePost}
            className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(['DISCUSSION', 'RECOMMENDATION', 'ACTIVITY'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      category === cat
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {cat === 'DISCUSSION'
                      ? 'Discussion'
                      : cat === 'RECOMMENDATION'
                        ? 'Recommendation'
                        : 'Activity Update'}
                  </button>
                ))}
              </div>
            </div>

            {formError && <p className="text-xs text-rose-500">{formError}</p>}

            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Optional headline or topic..."
              className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
            />

            <textarea
              rows={3}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What are you watching or recommending today?"
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:border-blue-500"
            />

            {/* Optional attach anime/manga */}
            <div className="relative">
              {attachedMedia ? (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={attachedMedia.coverImage.large}
                      alt={getDisplayTitle(attachedMedia.title)}
                      referrerPolicy="no-referrer"
                      className="w-8 h-11 rounded object-cover"
                    />
                    <span className="text-xs font-semibold truncate">
                      Tagged: {getDisplayTitle(attachedMedia.title)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedMedia(null)}
                    className="text-xs text-rose-500 hover:underline px-2"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={attachSearch}
                    onChange={(e) => setAttachSearch(e.target.value)}
                    placeholder="Optional: Tag an anime or manga title..."
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-blue-500"
                  />
                  {attachResults.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg z-20 divide-y divide-slate-100 dark:divide-slate-800">
                      {attachResults.slice(0, 4).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setAttachedMedia(m);
                            setAttachSearch('');
                            setAttachResults([]);
                          }}
                          className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2"
                        >
                          <img
                            src={m.coverImage.large}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover"
                          />
                          <span className="truncate font-medium">{getDisplayTitle(m.title)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasSpoilers}
                  onChange={(e) => setHasSpoilers(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>Mark as spoiler</span>
              </label>

              <button
                type="submit"
                disabled={posting}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {posting ? 'Posting...' : user ? 'Publish Post' : 'Sign In to Post'}
              </button>
            </div>
          </form>

          {/* Feed Filters */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(['ALL', 'DISCUSSION', 'RECOMMENDATION', 'ACTIVITY'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                {cat === 'ALL' ? 'All Feed' : cat.charAt(0) + cat.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {/* Posts List */}
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-36 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
              ))}
            </div>
          ) : visiblePosts.length === 0 ? (
            <div className="p-12 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No community posts yet
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Start the first discussion or share an anime recommendation above!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {visiblePosts.map((post) => {
                const liked = likedIds.has(post.id);
                const blurred = post.hasSpoilers && !revealedSpoilers.has(post.id);
                const commentsOpen = openCommentsPostId === post.id;
                const postComments = commentsByPost[post.id] || [];

                return (
                  <article
                    key={post.id}
                    className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={post.authorAvatar || ASSETS.defaultAvatar}
                          alt={post.authorName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {post.authorName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {post.category.charAt(0) + post.category.slice(1).toLowerCase()}
                            {post.hasSpoilers ? ' · Spoiler Warning' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {user?.uid === post.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteCommunityPost(post.id);
                                setPosts((prev) => prev.filter((p) => p.id !== post.id));
                                showToast('Post deleted.', 'info');
                              } catch (err) {
                                console.error('Failed to delete post:', err);
                                showToast('Could not delete post right now.', 'error');
                              }
                            }}
                            title="Delete post"
                            className="p-1.5 text-slate-400 hover:text-rose-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user) return onSignIn();
                            try {
                              await submitReport(user.uid, 'POST', post.id, 'Flagged community post');
                              showToast('Post reported for moderator review.', 'success');
                            } catch (err) {
                              console.error('Failed to submit report:', err);
                              showToast('Could not submit report right now.', 'error');
                            }
                          }}
                          title="Report post"
                          className="p-1.5 text-slate-400 hover:text-rose-500"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {post.title && (
                      <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                        {post.title}
                      </h3>
                    )}

                    {blurred ? (
                      <div className="p-4 rounded-lg bg-slate-100 dark:bg-slate-950 flex items-center justify-between">
                        <span className="text-xs text-slate-500">Spoiler hidden.</span>
                        <button
                          type="button"
                          onClick={() => setRevealedSpoilers((prev) => new Set(prev).add(post.id))}
                          className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Reveal</span>
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {post.content}
                      </p>
                    )}

                    {post.mediaId > 0 && post.mediaTitle && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectMedia({
                            id: post.mediaId,
                            type: 'ANIME',
                            title: { romaji: post.mediaTitle, english: post.mediaTitle, native: null },
                            coverImage: { large: post.mediaCover, color: null },
                            genres: [],
                            averageScore: null,
                            status: 'FINISHED',
                            format: 'TV',
                          })
                        }
                        className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-blue-500 text-left w-full"
                      >
                        {post.mediaCover && (
                          <img
                            src={post.mediaCover}
                            alt={post.mediaTitle}
                            referrerPolicy="no-referrer"
                            className="w-9 h-12 rounded object-cover"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                            Featured Title
                          </p>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {post.mediaTitle}
                          </p>
                        </div>
                      </button>
                    )}

                    <div className="flex items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() => handleLike(post)}
                        className={`flex items-center gap-1.5 font-mono-nums transition-colors ${
                          liked
                            ? 'text-rose-500 font-semibold'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                        <span>{post.likesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleComments(post.id)}
                        className="flex items-center gap-1.5 font-mono-nums text-slate-500 hover:text-slate-900 dark:hover:text-white"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>{post.commentsCount} Replies</span>
                      </button>
                    </div>

                    {commentsOpen && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        {postComments.map((c) => (
                          <div
                            key={c.id}
                            className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 text-xs space-y-1"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {c.authorName}
                            </span>
                            <p className="text-slate-700 dark:text-slate-300">{c.content}</p>
                          </div>
                        ))}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={1000}
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Write a reply..."
                            className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs focus:outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddComment(post)}
                            aria-label="Send reply"
                            className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Community Members Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Community Members
            </h2>
            {members.length === 0 ? (
              <p className="text-xs text-slate-500">Sign in to join the member directory.</p>
            ) : (
              <div className="space-y-3">
                {members.slice(0, 12).map((member) => {
                  const isSelf = user?.uid === member.uid;
                  const following = followingIds.has(member.uid);
                  return (
                    <div key={member.uid} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onViewProfile(member)}
                        className="flex items-center gap-2.5 min-w-0 text-left group"
                      >
                        <img
                          src={member.avatarUrl || ASSETS.defaultAvatar}
                          alt={member.username}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-500 truncate">
                            {member.username}
                          </p>
                          <p className="text-xs text-slate-500 font-mono-nums">
                            {member.followersCount} followers
                          </p>
                        </div>
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleFollow(member)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 shrink-0 ${
                            following
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                              : 'bg-blue-600 hover:bg-blue-700 text-white'
                          }`}
                        >
                          {following ? (
                            <>
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
