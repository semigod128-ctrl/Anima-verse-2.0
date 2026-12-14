import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Users,
  Film,
  Flag,
  MessageSquareWarning,
  Trash2,
  Plus,
  Check,
  Ban,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { User } from 'firebase/auth';
import type {
  CommunityPost,
  CustomMediaItem,
  MediaType,
  PublicProfile,
  ReportItem,
  ReviewItem,
} from '../types/index.ts';
import {
  createCustomMediaAdmin,
  deleteCustomMediaAdmin,
  fetchAllReviewsAdmin,
  fetchCommunityPosts,
  fetchCustomMedia,
  fetchPublicProfiles,
  fetchReportsAdmin,
  moderateCommunityPost,
  moderateReview,
  resolveReportAdmin,
  toggleUserBanAdmin,
} from '../lib/firestoreService.ts';
import { ANIME_GENRES } from '../lib/anilist.ts';
import { useToast } from '../context/ToastContext.tsx';

interface AdminViewProps {
  user: User | null;
  isAdmin: boolean;
  onCatalogChanged: () => void;
}

export const AdminView: React.FC<AdminViewProps> = ({ user, isAdmin, onCatalogChanged }) => {
  const [tab, setTab] = useState<'analytics' | 'users' | 'catalog' | 'moderation' | 'reports'>(
    'analytics',
  );
  const [users, setUsers] = useState<PublicProfile[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [customMedia, setCustomMedia] = useState<CustomMediaItem[]>([]);
  const { notify: pushToast } = useToast();
  const [loading, setLoading] = useState(true);

  // Custom Media Form
  const [mediaType, setMediaType] = useState<MediaType>('ANIME');
  const [title, setTitle] = useState('');
  const [nativeTitle, setNativeTitle] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [studio, setStudio] = useState('');
  const [episodes, setEpisodes] = useState(12);
  const [releaseYear, setReleaseYear] = useState(2026);
  const [selectedGenre, setSelectedGenre] = useState('Action');
  const [averageScore, setAverageScore] = useState(85);
  const [coverImage, setCoverImage] = useState('');

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [u, p, r, rep, cm] = await Promise.all([
        fetchPublicProfiles(true),
        fetchCommunityPosts(true),
        fetchAllReviewsAdmin(),
        fetchReportsAdmin(),
        fetchCustomMedia(),
      ]);
      setUsers(u);
      setPosts(p);
      setReviews(r);
      setReports(rep);
      setCustomMedia(cm);
    } catch (err) {
      console.error('Admin load error:', err);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const notify = (msg: string, tone: 'success' | 'error' | 'info' = 'success') => {
    pushToast(msg, tone);
  };

  if (!user || !isAdmin) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center space-y-3">
        <Shield className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-500">
          This moderation and catalog management console is restricted to verified AnimeVerse administrators.
        </p>
      </div>
    );
  }

  const chartData = [
    { metric: 'Users', total: users.length },
    { metric: 'Posts', total: posts.length },
    { metric: 'Reviews', total: reviews.length },
    { metric: 'Reports', total: reports.length },
    { metric: 'Custom Titles', total: customMedia.length },
  ];

  const handleAddMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !synopsis.trim()) return;
    try {
      const created = await createCustomMediaAdmin(user.uid, {
        mediaType,
        title: title.trim(),
        nativeTitle: nativeTitle.trim(),
        synopsis: synopsis.trim(),
        coverImage: coverImage.trim(),
        bannerImage: coverImage.trim(),
        genres: [selectedGenre],
        episodes,
        releaseYear,
        status: 'RELEASING',
        format: mediaType === 'MANGA' ? 'MANGA' : 'TV',
        averageScore,
        studio: studio.trim() || 'Independent Studio',
      });
      setCustomMedia((prev) => [created, ...prev]);
      setTitle('');
      setNativeTitle('');
      setSynopsis('');
      setStudio('');
      setCoverImage('');
      onCatalogChanged();
      notify(`Added "${created.title}" to the catalog.`);
    } catch (err) {
      console.error('Failed to add custom media:', err);
      notify('Could not publish custom title. Please check inputs and try again.', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 pb-16">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-blue-500" />
            <span>Admin Dashboard</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage users, catalog additions, community reviews, moderation queue, and live analytics.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium self-start sm:self-auto"
        >
          Refresh Data
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(
          [
            ['analytics', 'Analytics', Shield],
            ['users', `Users (${users.length})`, Users],
            ['catalog', `Catalog (${customMedia.length})`, Film],
            ['moderation', `Posts & Reviews (${posts.length + reviews.length})`, MessageSquareWarning],
            ['reports', `Reports (${reports.filter((r) => r.status === 'OPEN').length} open)`, Flag],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap flex items-center gap-1.5 ${
              tab === id
                ? 'bg-blue-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/70 animate-pulse" />
      ) : (
        <>
          {tab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {chartData.map((item) => (
                  <div
                    key={item.metric}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <p className="text-xs text-slate-500">{item.metric}</p>
                    <p className="text-2xl font-bold font-mono-nums text-slate-900 dark:text-white mt-1">
                      {item.total}
                    </p>
                  </div>
                ))}
              </div>
              <div className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold font-display mb-4">Platform Records Overview</h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                      <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="total" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="py-3 px-4">Username</th>
                    <th className="py-3 px-4">UID</th>
                    <th className="py-3 px-4">Followers</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-3 px-4 font-semibold">{u.username}</td>
                      <td className="py-3 px-4 font-mono-nums text-xs text-slate-500">{u.uid.slice(0, 12)}...</td>
                      <td className="py-3 px-4 font-mono-nums">{u.followersCount}</td>
                      <td className="py-3 px-4 text-xs">
                        {u.isBanned ? (
                          <span className="text-rose-500 font-semibold">Suspended</span>
                        ) : (
                          <span className="text-emerald-500 font-semibold">Active</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.uid !== user.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await toggleUserBanAdmin(u.uid, !u.isBanned);
                                setUsers((prev) =>
                                  prev.map((x) =>
                                    x.uid === u.uid ? { ...x, isBanned: !u.isBanned } : x,
                                  ),
                                );
                                notify(`${u.username} ${u.isBanned ? 'restored' : 'suspended'}.`);
                              } catch (err) {
                                console.error('Failed to update user status:', err);
                                notify('Could not update user status right now.', 'error');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>{u.isBanned ? 'Restore' : 'Suspend'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'catalog' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddMedia}
                className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <h2 className="text-base font-bold font-display">Add Custom Anime or Manga</h2>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={mediaType}
                    onChange={(e) => setMediaType(e.target.value as MediaType)}
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    <option value="ANIME">Anime</option>
                    <option value="MANGA">Manga</option>
                  </select>
                  <select
                    value={selectedGenre}
                    onChange={(e) => setSelectedGenre(e.target.value)}
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    {ANIME_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title *"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <input
                  type="text"
                  value={nativeTitle}
                  onChange={(e) => setNativeTitle(e.target.value)}
                  placeholder="Native / Alternative Title"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <textarea
                  rows={3}
                  required
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Synopsis *"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={episodes}
                    onChange={(e) => setEpisodes(Number(e.target.value))}
                    placeholder="Eps"
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums"
                  />
                  <input
                    type="number"
                    min={1950}
                    max={2030}
                    value={releaseYear}
                    onChange={(e) => setReleaseYear(Number(e.target.value))}
                    placeholder="Year"
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={averageScore}
                    onChange={(e) => setAverageScore(Number(e.target.value))}
                    placeholder="Score %"
                    className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm font-mono-nums"
                  />
                </div>
                <input
                  type="text"
                  value={studio}
                  onChange={(e) => setStudio(e.target.value)}
                  placeholder="Studio / Publisher"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <input
                  type="url"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="Optional Cover Image URL"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Publish to Catalog</span>
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h2 className="text-base font-bold font-display">
                  Custom Database Entries ({customMedia.length})
                </h2>
                {customMedia.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No custom entries added yet. Entries created here merge directly into Discover &amp; Manga.
                  </p>
                ) : (
                  customMedia.map((cm) => (
                    <div
                      key={cm.id}
                      className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{cm.title}</p>
                        <p className="text-xs text-slate-500 font-mono-nums">
                          {cm.mediaType} · {cm.releaseYear} · {cm.studio} · Score {(cm.averageScore / 10).toFixed(1)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await deleteCustomMediaAdmin(cm.id);
                            setCustomMedia((prev) => prev.filter((x) => x.id !== cm.id));
                            onCatalogChanged();
                            notify('Entry removed.');
                          } catch (err) {
                            console.error('Failed to delete custom media:', err);
                            notify('Could not remove catalog entry.', 'error');
                          }
                        }}
                        className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'moderation' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h2 className="text-base font-bold font-display">Community Posts ({posts.length})</h2>
                {posts.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{p.authorName} · {p.category}</span>
                      <span className="font-mono-nums text-slate-500">{p.status}</span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 line-clamp-2">{p.content}</p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const next = p.status === 'PUBLISHED' ? 'REMOVED' : 'PUBLISHED';
                          try {
                            await moderateCommunityPost(p.id, next);
                            setPosts((prev) => prev.map((x) => (x.id === p.id ? { ...x, status: next } : x)));
                            notify(`Post marked ${next}.`);
                          } catch (err) {
                            console.error('Failed to moderate post:', err);
                            notify('Could not moderate post right now.', 'error');
                          }
                        }}
                        className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        {p.status === 'PUBLISHED' ? 'Hide Post' : 'Restore Post'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-bold font-display">User Reviews ({reviews.length})</h2>
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        {rev.authorName} on {rev.mediaTitle} ({rev.rating}/10)
                      </span>
                      <span className="font-mono-nums text-slate-500">{rev.status}</span>
                    </div>
                    <p className="text-sm font-medium">{rev.headline}</p>
                    <button
                      type="button"
                      onClick={async () => {
                        const next = rev.status === 'PUBLISHED' ? 'REMOVED' : 'PUBLISHED';
                        try {
                          await moderateReview(rev.id, next);
                          setReviews((prev) =>
                            prev.map((x) => (x.id === rev.id ? { ...x, status: next } : x)),
                          );
                          notify(`Review marked ${next}.`);
                        } catch (err) {
                          console.error('Failed to moderate review:', err);
                          notify('Could not moderate review right now.', 'error');
                        }
                      }}
                      className="px-3 py-1 rounded border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      {rev.status === 'PUBLISHED' ? 'Remove Review' : 'Restore Review'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-3">
              {reports.length === 0 ? (
                <p className="text-sm text-slate-500">No moderation reports filed.</p>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-mono-nums text-slate-500">
                        {rep.targetType} · Target ID: {rep.targetId} · Status: {rep.status}
                      </p>
                      <p className="text-sm text-slate-900 dark:text-white">{rep.reason}</p>
                    </div>
                    {rep.status === 'OPEN' && (
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await resolveReportAdmin(rep.id, 'RESOLVED');
                              setReports((prev) =>
                                prev.map((r) => (r.id === rep.id ? { ...r, status: 'RESOLVED' } : r)),
                              );
                              notify('Report resolved.');
                            } catch (err) {
                              console.error('Failed to resolve report:', err);
                              notify('Could not resolve report right now.', 'error');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Resolve</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await resolveReportAdmin(rep.id, 'DISMISSED');
                              setReports((prev) =>
                                prev.map((r) => (r.id === rep.id ? { ...r, status: 'DISMISSED' } : r)),
                              );
                              notify('Report dismissed.');
                            } catch (err) {
                              console.error('Failed to dismiss report:', err);
                              notify('Could not dismiss report right now.', 'error');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
