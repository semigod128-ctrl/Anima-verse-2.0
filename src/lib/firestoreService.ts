import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
  increment,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  OperationType,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from './firebase.ts';
import type {
  AudioTrackOption,
  CommunityPost,
  CustomCollection,
  CustomMediaItem,
  MediaType,
  NotificationItem,
  PostComment,
  PrivateUser,
  PublicProfile,
  ReportItem,
  ReviewItem,
  WatchlistEntry,
  WatchStatus,
} from '../types/index.ts';
import { ASSETS } from './assets.ts';

const clampStr = (val: string, max: number) => (val || '').trim().slice(0, max);

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureUserProfile(user: User): Promise<{
  publicProfile: PublicProfile;
  privateUser: PrivateUser;
}> {
  const pubRef = doc(db, 'publicProfiles', user.uid);
  const privRef = doc(db, 'privateUsers', user.uid);

  let publicProfile: PublicProfile | null = null;
  let privateUser: PrivateUser | null = null;

  try {
    const [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);

    if (pubSnap.exists()) {
      publicProfile = pubSnap.data() as PublicProfile;
    } else {
      const baseUsername = clampStr(
        user.displayName || user.email?.split('@')[0] || 'AnimeFan',
        40,
      );
      const newPub = {
        uid: user.uid,
        username: baseUsername.length >= 2 ? baseUsername : 'AnimeFan',
        bio: 'Exploring new worlds on AnimeVerse.',
        avatarUrl: clampStr(user.photoURL || '', 500),
        bannerUrl: '',
        favoriteIds: [] as number[],
        followersCount: 0,
        followingCount: 0,
        isBanned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(pubRef, newPub);
      publicProfile = { ...newPub };
    }

    if (privSnap.exists()) {
      privateUser = privSnap.data() as PrivateUser;
    } else {
      const savedTheme =
        (typeof localStorage !== 'undefined' &&
          localStorage.getItem('animeverse_theme') === 'light')
          ? 'light'
          : 'dark';
      const newPriv = {
        uid: user.uid,
        email: clampStr(user.email || '', 200),
        themePreference: savedTheme as 'dark' | 'light',
        preferredAudio: 'EN_SUB' as AudioTrackOption,
        emailNotifications: true,
        spoilerBlur: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privRef, newPriv);
      privateUser = { ...newPriv };
    }

    return { publicProfile, privateUser };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${user.uid}`);
  }
}

export async function updatePublicProfile(
  uid: string,
  updates: Partial<Pick<PublicProfile, 'username' | 'bio' | 'avatarUrl' | 'bannerUrl' | 'favoriteIds'>>,
): Promise<void> {
  const path = `publicProfiles/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.username !== undefined) {
      const clean = clampStr(updates.username, 40);
      if (clean.length < 2) throw new Error('Username must be at least 2 characters.');
      payload.username = clean;
    }
    if (updates.bio !== undefined) payload.bio = clampStr(updates.bio, 400);
    if (updates.avatarUrl !== undefined) payload.avatarUrl = clampStr(updates.avatarUrl, 500);
    if (updates.bannerUrl !== undefined) payload.bannerUrl = clampStr(updates.bannerUrl, 500);
    if (updates.favoriteIds !== undefined) payload.favoriteIds = updates.favoriteIds.slice(0, 12);

    await updateDoc(doc(db, 'publicProfiles', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePrivateSettings(
  uid: string,
  updates: Partial<Pick<PrivateUser, 'themePreference' | 'preferredAudio' | 'emailNotifications' | 'spoilerBlur'>>,
): Promise<void> {
  const path = `privateUsers/${uid}`;
  try {
    await updateDoc(doc(db, 'privateUsers', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserWatchlist(uid: string): Promise<WatchlistEntry[]> {
  const path = 'watchlist';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WatchlistEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicWatchlistByUser(uid: string): Promise<WatchlistEntry[]> {
  const path = 'watchlist';
  try {
    const q = query(
      collection(db, path),
      where('uid', '==', uid),
      where('isPublic', '==', true),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WatchlistEntry, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWatchlistEntry(
  uid: string,
  input: {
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
  },
): Promise<WatchlistEntry> {
  const docId = `${uid}_${input.mediaType}_${input.mediaId}`;
  const ref = doc(db, 'watchlist', docId);
  const path = `watchlist/${docId}`;

  const cleanProgress = Math.max(0, Math.min(5000, Math.floor(input.progress || 0)));
  const cleanTotal = Math.max(0, Math.min(5000, Math.floor(input.totalEpisodes || 0)));
  const cleanScore = Math.max(0, Math.min(10, Number(input.score || 0)));
  const cleanYear =
    input.releaseYear >= 1900 && input.releaseYear <= 2100 ? input.releaseYear : 2024;
  const cleanDuration = Math.max(0, Math.min(500, Math.floor(input.durationMins || 24)));

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload = {
        status: input.status,
        progress: cleanProgress,
        totalEpisodes: cleanTotal,
        score: cleanScore,
        notes: clampStr(input.notes, 1000),
        customCollection: clampStr(input.customCollection, 80),
        isPublic: Boolean(input.isPublic),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, updatePayload);
      return {
        ...(existing.data() as Omit<WatchlistEntry, 'id'>),
        ...updatePayload,
        id: docId,
      };
    } else {
      const createPayload = {
        uid,
        mediaId: input.mediaId,
        mediaType: input.mediaType,
        title: clampStr(input.title, 200) || 'Untitled',
        coverImage: clampStr(input.coverImage, 500),
        status: input.status,
        progress: cleanProgress,
        totalEpisodes: cleanTotal,
        score: cleanScore,
        notes: clampStr(input.notes, 1000),
        genres: (input.genres || []).slice(0, 10).map((g) => clampStr(g, 40)),
        studio: clampStr(input.studio, 120),
        releaseYear: cleanYear,
        durationMins: cleanDuration,
        customCollection: clampStr(input.customCollection, 80),
        isPublic: Boolean(input.isPublic),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, createPayload);
      return { ...createPayload, id: docId };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeWatchlistEntry(entryId: string): Promise<void> {
  const path = `watchlist/${entryId}`;
  try {
    await deleteDoc(doc(db, 'watchlist', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserCollections(uid: string): Promise<CustomCollection[]> {
  const path = 'customCollections';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomCollection, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCustomCollection(
  uid: string,
  name: string,
  description: string,
  isPublic = true,
): Promise<CustomCollection> {
  const path = 'customCollections';
  const cleanName = clampStr(name, 80);
  if (!cleanName) throw new Error('Collection name is required.');
  try {
    const payload = {
      uid,
      name: cleanName,
      description: clampStr(description, 300),
      mediaIds: [] as number[],
      isPublic,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomCollection(collectionId: string): Promise<void> {
  const path = `customCollections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'customCollections', collectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMediaReviews(mediaId: number): Promise<ReviewItem[]> {
  const path = 'reviews';
  try {
    const q = query(
      collection(db, path),
      where('mediaId', '==', mediaId),
      where('status', '==', 'PUBLISHED'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllReviewsAdmin(): Promise<ReviewItem[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReviewItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReview(
  uid: string,
  authorName: string,
  authorAvatar: string,
  input: {
    mediaId: number;
    mediaType: MediaType;
    mediaTitle: string;
    mediaCover: string;
    rating: number;
    headline: string;
    body: string;
    hasSpoilers: boolean;
  },
): Promise<ReviewItem> {
  const path = 'reviews';
  const headline = clampStr(input.headline, 140);
  const body = clampStr(input.body, 3000);
  if (headline.length < 3) throw new Error('Review headline must be at least 3 characters.');
  if (body.length < 10) throw new Error('Review body must be at least 10 characters.');

  try {
    const payload = {
      uid,
      authorName: clampStr(authorName, 60) || 'AnimeFan',
      authorAvatar: clampStr(authorAvatar, 500),
      mediaId: input.mediaId,
      mediaType: input.mediaType,
      mediaTitle: clampStr(input.mediaTitle, 200),
      mediaCover: clampStr(input.mediaCover, 500),
      rating: Math.max(1, Math.min(10, Math.round(input.rating))),
      headline,
      body,
      hasSpoilers: Boolean(input.hasSpoilers),
      likesCount: 0,
      status: 'PUBLISHED' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moderateReview(
  reviewId: string,
  status: 'PUBLISHED' | 'FLAGGED' | 'REMOVED',
): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCommunityPosts(includeAllForAdmin = false): Promise<CommunityPost[]> {
  const path = 'posts';
  try {
    const q = includeAllForAdmin
      ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(60))
      : query(
          collection(db, path),
          where('status', '==', 'PUBLISHED'),
          limit(50),
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPost, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityPost(
  uid: string,
  authorName: string,
  authorAvatar: string,
  input: {
    category: 'ACTIVITY' | 'DISCUSSION' | 'RECOMMENDATION';
    title: string;
    content: string;
    mediaId?: number;
    mediaTitle?: string;
    mediaCover?: string;
    hasSpoilers: boolean;
  },
): Promise<CommunityPost> {
  const path = 'posts';
  const content = clampStr(input.content, 2000);
  if (content.length < 2) throw new Error('Post content is too short.');

  try {
    const payload = {
      uid,
      authorName: clampStr(authorName, 60) || 'AnimeFan',
      authorAvatar: clampStr(authorAvatar, 500),
      category: input.category,
      title: clampStr(input.title, 160),
      content,
      mediaId: input.mediaId || 0,
      mediaTitle: clampStr(input.mediaTitle || '', 200),
      mediaCover: clampStr(input.mediaCover || '', 500),
      hasSpoilers: Boolean(input.hasSpoilers),
      likesCount: 0,
      commentsCount: 0,
      status: 'PUBLISHED' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommunityPost(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function moderateCommunityPost(
  postId: string,
  status: 'PUBLISHED' | 'FLAGGED' | 'REMOVED',
): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPostComments(postId: string): Promise<PostComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('postId', '==', postId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addPostComment(
  uid: string,
  authorName: string,
  authorAvatar: string,
  post: CommunityPost,
  content: string,
  hasSpoilers: boolean,
): Promise<PostComment> {
  const cleanContent = clampStr(content, 1000);
  if (!cleanContent) throw new Error('Comment cannot be empty.');
  const path = `posts/${post.id}/comments`;

  try {
    const batch = writeBatch(db);
    const commentRef = doc(collection(db, 'posts', post.id, 'comments'));
    const commentPayload = {
      uid,
      postId: post.id,
      authorName: clampStr(authorName, 60) || 'AnimeFan',
      authorAvatar: clampStr(authorAvatar, 500),
      content: cleanContent,
      hasSpoilers: Boolean(hasSpoilers),
      createdAt: serverTimestamp(),
    };
    batch.set(commentRef, commentPayload);
    batch.update(doc(db, 'posts', post.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    if (post.uid !== uid) {
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        recipientUid: post.uid,
        actorUid: uid,
        actorName: clampStr(authorName, 60) || 'AnimeFan',
        type: 'COMMENT',
        message: clampStr(`commented on your post: "${cleanContent.slice(0, 60)}"`, 300),
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { id: commentRef.id, ...commentPayload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function togglePostLike(
  uid: string,
  actorName: string,
  post: CommunityPost,
): Promise<boolean> {
  const likeId = `${post.id}_${uid}`;
  const likeRef = doc(db, 'postLikes', likeId);
  const postRef = doc(db, 'posts', post.id);
  const path = `postLikes/${likeId}`;

  try {
    const existing = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        uid,
        postId: post.id,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (post.uid !== uid) {
        const notifRef = doc(collection(db, 'notifications'));
        batch.set(notifRef, {
          recipientUid: post.uid,
          actorUid: uid,
          actorName: clampStr(actorName, 60) || 'AnimeFan',
          type: 'LIKE',
          message: clampStr(`liked your ${post.category.toLowerCase()} post.`, 300),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserLikedPostIds(uid: string): Promise<Set<string>> {
  const path = 'postLikes';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().postId)));
  } catch {
    return new Set();
  }
}

export async function fetchPublicProfiles(includeBannedForAdmin = false): Promise<PublicProfile[]> {
  const path = 'publicProfiles';
  try {
    const q = includeBannedForAdmin
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('isBanned', '==', false), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchFollowingIds(uid: string): Promise<Set<string>> {
  const path = 'follows';
  try {
    const q = query(collection(db, path), where('followerUid', '==', uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().targetUid)));
  } catch {
    return new Set();
  }
}

export async function toggleFollowUser(
  followerUid: string,
  followerName: string,
  targetUid: string,
): Promise<boolean> {
  if (followerUid === targetUid) return false;
  const followId = `${followerUid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const path = `follows/${followId}`;

  try {
    const existing = await getDoc(followRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(followRef);
      batch.update(doc(db, 'publicProfiles', followerUid), {
        followingCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', targetUid), {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    } else {
      batch.set(followRef, {
        followerUid,
        targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', followerUid), {
        followingCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', targetUid), {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        recipientUid: targetUid,
        actorUid: followerUid,
        actorName: clampStr(followerName, 60) || 'AnimeFan',
        type: 'FOLLOW',
        message: 'started following your AnimeVerse profile.',
        read: false,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchNotifications(uid: string): Promise<NotificationItem[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('recipientUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitReport(
  reporterUid: string,
  targetType: 'POST' | 'REVIEW' | 'USER',
  targetId: string,
  reason: string,
): Promise<void> {
  const path = 'reports';
  const cleanReason = clampStr(reason, 500);
  if (cleanReason.length < 3) throw new Error('Please describe the reason for this report.');
  try {
    await addDoc(collection(db, path), {
      reporterUid,
      targetType,
      targetId: clampStr(targetId, 128),
      reason: cleanReason,
      status: 'OPEN',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchReportsAdmin(): Promise<ReportItem[]> {
  const path = 'reports';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function resolveReportAdmin(
  reportId: string,
  status: 'RESOLVED' | 'DISMISSED',
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleUserBanAdmin(uid: string, isBanned: boolean): Promise<void> {
  const path = `publicProfiles/${uid}`;
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      isBanned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCustomMedia(): Promise<CustomMediaItem[]> {
  const path = 'customMedia';
  try {
    const q = query(collection(db, path), where('mediaId', '>=', 900000), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CustomMediaItem, 'id'>) }));
  } catch {
    return [];
  }
}

export async function createCustomMediaAdmin(
  adminUid: string,
  input: Omit<CustomMediaItem, 'id' | 'mediaId' | 'createdBy' | 'createdAt' | 'updatedAt'>,
): Promise<CustomMediaItem> {
  const path = 'customMedia';
  const mediaId = 900000 + Math.floor(Math.random() * 90000);
  try {
    const payload = {
      mediaId,
      mediaType: input.mediaType,
      title: clampStr(input.title, 200),
      nativeTitle: clampStr(input.nativeTitle, 200),
      synopsis: clampStr(input.synopsis, 2000),
      coverImage: clampStr(input.coverImage || ASSETS.heroBackdrop, 500),
      bannerImage: clampStr(input.bannerImage || ASSETS.heroBackdrop, 500),
      genres: (input.genres || []).slice(0, 10).map((g) => clampStr(g, 40)),
      episodes: Math.max(0, Math.min(5000, Number(input.episodes || 12))),
      releaseYear: Math.max(1900, Math.min(2100, Number(input.releaseYear || 2026))),
      status: input.status,
      format: input.format,
      averageScore: Math.max(0, Math.min(100, Number(input.averageScore || 80))),
      studio: clampStr(input.studio, 120),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docId = String(mediaId);
    await setDoc(doc(db, path, docId), payload);
    return { id: docId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomMediaAdmin(id: string): Promise<void> {
  const path = `customMedia/${id}`;
  try {
    await deleteDoc(doc(db, 'customMedia', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteUserAccountData(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'publicProfiles', uid));
    batch.delete(doc(db, 'privateUsers', uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicProfiles/${uid}`);
  }
}
