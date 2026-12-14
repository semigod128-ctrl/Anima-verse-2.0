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
  increment
} from "firebase/firestore";
import {
  db,
  handleFirestoreError,
  OperationType,
  BOOTSTRAPPED_ADMIN_EMAIL
} from "./firebase.js";
import { ASSETS } from "./assets.js";
const clampStr = (val, max) => (val || "").trim().slice(0, max);
async function checkIsAdmin(user) {
  if (!user) return false;
  if (user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, "admins", user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}
async function ensureUserProfile(user) {
  const pubRef = doc(db, "publicProfiles", user.uid);
  const privRef = doc(db, "privateUsers", user.uid);
  let publicProfile = null;
  let privateUser = null;
  try {
    const [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
    if (pubSnap.exists()) {
      publicProfile = pubSnap.data();
    } else {
      const baseUsername = clampStr(
        user.displayName || user.email?.split("@")[0] || "AnimeFan",
        40
      );
      const newPub = {
        uid: user.uid,
        username: baseUsername.length >= 2 ? baseUsername : "AnimeFan",
        bio: "Exploring new worlds on AnimeVerse.",
        avatarUrl: clampStr(user.photoURL || "", 500),
        bannerUrl: "",
        favoriteIds: [],
        followersCount: 0,
        followingCount: 0,
        isBanned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(pubRef, newPub);
      publicProfile = { ...newPub };
    }
    if (privSnap.exists()) {
      privateUser = privSnap.data();
    } else {
      const savedTheme = typeof localStorage !== "undefined" && localStorage.getItem("animeverse_theme") === "light" ? "light" : "dark";
      const newPriv = {
        uid: user.uid,
        email: clampStr(user.email || "", 200),
        themePreference: savedTheme,
        preferredAudio: "EN_SUB",
        emailNotifications: true,
        spoilerBlur: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(privRef, newPriv);
      privateUser = { ...newPriv };
    }
    return { publicProfile, privateUser };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicProfiles/${user.uid}`);
  }
}
async function updatePublicProfile(uid, updates) {
  const path = `publicProfiles/${uid}`;
  try {
    const payload = { updatedAt: serverTimestamp() };
    if (updates.username !== void 0) {
      const clean = clampStr(updates.username, 40);
      if (clean.length < 2) throw new Error("Username must be at least 2 characters.");
      payload.username = clean;
    }
    if (updates.bio !== void 0) payload.bio = clampStr(updates.bio, 400);
    if (updates.avatarUrl !== void 0) payload.avatarUrl = clampStr(updates.avatarUrl, 500);
    if (updates.bannerUrl !== void 0) payload.bannerUrl = clampStr(updates.bannerUrl, 500);
    if (updates.favoriteIds !== void 0) payload.favoriteIds = updates.favoriteIds.slice(0, 12);
    await updateDoc(doc(db, "publicProfiles", uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function updatePrivateSettings(uid, updates) {
  const path = `privateUsers/${uid}`;
  try {
    await updateDoc(doc(db, "privateUsers", uid), {
      ...updates,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function fetchUserWatchlist(uid) {
  const path = "watchlist";
  try {
    const q = query(collection(db, path), where("uid", "==", uid), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function fetchPublicWatchlistByUser(uid) {
  const path = "watchlist";
  try {
    const q = query(
      collection(db, path),
      where("uid", "==", uid),
      where("isPublic", "==", true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function saveWatchlistEntry(uid, input) {
  const docId = `${uid}_${input.mediaType}_${input.mediaId}`;
  const ref = doc(db, "watchlist", docId);
  const path = `watchlist/${docId}`;
  const cleanProgress = Math.max(0, Math.min(5e3, Math.floor(input.progress || 0)));
  const cleanTotal = Math.max(0, Math.min(5e3, Math.floor(input.totalEpisodes || 0)));
  const cleanScore = Math.max(0, Math.min(10, Number(input.score || 0)));
  const cleanYear = input.releaseYear >= 1900 && input.releaseYear <= 2100 ? input.releaseYear : 2024;
  const cleanDuration = Math.max(0, Math.min(500, Math.floor(input.durationMins || 24)));
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const updatePayload = {
        status: input.status,
        progress: cleanProgress,
        totalEpisodes: cleanTotal,
        score: cleanScore,
        notes: clampStr(input.notes, 1e3),
        customCollection: clampStr(input.customCollection, 80),
        isPublic: Boolean(input.isPublic),
        updatedAt: serverTimestamp()
      };
      await updateDoc(ref, updatePayload);
      return {
        ...existing.data(),
        ...updatePayload,
        id: docId
      };
    } else {
      const createPayload = {
        uid,
        mediaId: input.mediaId,
        mediaType: input.mediaType,
        title: clampStr(input.title, 200) || "Untitled",
        coverImage: clampStr(input.coverImage, 500),
        status: input.status,
        progress: cleanProgress,
        totalEpisodes: cleanTotal,
        score: cleanScore,
        notes: clampStr(input.notes, 1e3),
        genres: (input.genres || []).slice(0, 10).map((g) => clampStr(g, 40)),
        studio: clampStr(input.studio, 120),
        releaseYear: cleanYear,
        durationMins: cleanDuration,
        customCollection: clampStr(input.customCollection, 80),
        isPublic: Boolean(input.isPublic),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(ref, createPayload);
      return { ...createPayload, id: docId };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
async function removeWatchlistEntry(entryId) {
  const path = `watchlist/${entryId}`;
  try {
    await deleteDoc(doc(db, "watchlist", entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
async function fetchUserCollections(uid) {
  const path = "customCollections";
  try {
    const q = query(collection(db, path), where("uid", "==", uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function createCustomCollection(uid, name, description, isPublic = true) {
  const path = "customCollections";
  const cleanName = clampStr(name, 80);
  if (!cleanName) throw new Error("Collection name is required.");
  try {
    const payload = {
      uid,
      name: cleanName,
      description: clampStr(description, 300),
      mediaIds: [],
      isPublic,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
async function deleteCustomCollection(collectionId) {
  const path = `customCollections/${collectionId}`;
  try {
    await deleteDoc(doc(db, "customCollections", collectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
async function fetchMediaReviews(mediaId) {
  const path = "reviews";
  try {
    const q = query(
      collection(db, path),
      where("mediaId", "==", mediaId),
      where("status", "==", "PUBLISHED"),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function fetchAllReviewsAdmin() {
  const path = "reviews";
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function createReview(uid, authorName, authorAvatar, input) {
  const path = "reviews";
  const headline = clampStr(input.headline, 140);
  const body = clampStr(input.body, 3e3);
  if (headline.length < 3) throw new Error("Review headline must be at least 3 characters.");
  if (body.length < 10) throw new Error("Review body must be at least 10 characters.");
  try {
    const payload = {
      uid,
      authorName: clampStr(authorName, 60) || "AnimeFan",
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
      status: "PUBLISHED",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
async function moderateReview(reviewId, status) {
  const path = `reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, "reviews", reviewId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function fetchCommunityPosts(includeAllForAdmin = false) {
  const path = "posts";
  try {
    const q = includeAllForAdmin ? query(collection(db, path), orderBy("createdAt", "desc"), limit(60)) : query(
      collection(db, path),
      where("status", "==", "PUBLISHED"),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function createCommunityPost(uid, authorName, authorAvatar, input) {
  const path = "posts";
  const content = clampStr(input.content, 2e3);
  if (content.length < 2) throw new Error("Post content is too short.");
  try {
    const payload = {
      uid,
      authorName: clampStr(authorName, 60) || "AnimeFan",
      authorAvatar: clampStr(authorAvatar, 500),
      category: input.category,
      title: clampStr(input.title, 160),
      content,
      mediaId: input.mediaId || 0,
      mediaTitle: clampStr(input.mediaTitle || "", 200),
      mediaCover: clampStr(input.mediaCover || "", 500),
      hasSpoilers: Boolean(input.hasSpoilers),
      likesCount: 0,
      commentsCount: 0,
      status: "PUBLISHED",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const ref = await addDoc(collection(db, path), payload);
    return { id: ref.id, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
async function deleteCommunityPost(postId) {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, "posts", postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
async function moderateCommunityPost(postId, status) {
  const path = `posts/${postId}`;
  try {
    await updateDoc(doc(db, "posts", postId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function fetchPostComments(postId) {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, "posts", postId, "comments"),
      where("postId", "==", postId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function addPostComment(uid, authorName, authorAvatar, post, content, hasSpoilers) {
  const cleanContent = clampStr(content, 1e3);
  if (!cleanContent) throw new Error("Comment cannot be empty.");
  const path = `posts/${post.id}/comments`;
  try {
    const batch = writeBatch(db);
    const commentRef = doc(collection(db, "posts", post.id, "comments"));
    const commentPayload = {
      uid,
      postId: post.id,
      authorName: clampStr(authorName, 60) || "AnimeFan",
      authorAvatar: clampStr(authorAvatar, 500),
      content: cleanContent,
      hasSpoilers: Boolean(hasSpoilers),
      createdAt: serverTimestamp()
    };
    batch.set(commentRef, commentPayload);
    batch.update(doc(db, "posts", post.id), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp()
    });
    if (post.uid !== uid) {
      const notifRef = doc(collection(db, "notifications"));
      batch.set(notifRef, {
        recipientUid: post.uid,
        actorUid: uid,
        actorName: clampStr(authorName, 60) || "AnimeFan",
        type: "COMMENT",
        message: clampStr(`commented on your post: "${cleanContent.slice(0, 60)}"`, 300),
        read: false,
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();
    return { id: commentRef.id, ...commentPayload };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
async function togglePostLike(uid, actorName, post) {
  const likeId = `${post.id}_${uid}`;
  const likeRef = doc(db, "postLikes", likeId);
  const postRef = doc(db, "posts", post.id);
  const path = `postLikes/${likeId}`;
  try {
    const existing = await getDoc(likeRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp()
      });
      await batch.commit();
      return false;
    } else {
      batch.set(likeRef, {
        uid,
        postId: post.id,
        createdAt: serverTimestamp()
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp()
      });
      if (post.uid !== uid) {
        const notifRef = doc(collection(db, "notifications"));
        batch.set(notifRef, {
          recipientUid: post.uid,
          actorUid: uid,
          actorName: clampStr(actorName, 60) || "AnimeFan",
          type: "LIKE",
          message: clampStr(`liked your ${post.category.toLowerCase()} post.`, 300),
          read: false,
          createdAt: serverTimestamp()
        });
      }
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
async function fetchUserLikedPostIds(uid) {
  const path = "postLikes";
  try {
    const q = query(collection(db, path), where("uid", "==", uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().postId)));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
async function fetchPublicProfiles(includeBannedForAdmin = false) {
  const path = "publicProfiles";
  try {
    const q = includeBannedForAdmin ? query(collection(db, path), limit(100)) : query(collection(db, path), where("isBanned", "==", false), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function fetchFollowingIds(uid) {
  const path = "follows";
  try {
    const q = query(collection(db, path), where("followerUid", "==", uid), limit(200));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().targetUid)));
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
async function toggleFollowUser(followerUid, followerName, targetUid) {
  if (followerUid === targetUid) return false;
  const followId = `${followerUid}_${targetUid}`;
  const followRef = doc(db, "follows", followId);
  const path = `follows/${followId}`;
  try {
    const existing = await getDoc(followRef);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.delete(followRef);
      batch.update(doc(db, "publicProfiles", followerUid), {
        followingCount: increment(-1),
        updatedAt: serverTimestamp()
      });
      batch.update(doc(db, "publicProfiles", targetUid), {
        followersCount: increment(-1),
        updatedAt: serverTimestamp()
      });
      await batch.commit();
      return false;
    } else {
      batch.set(followRef, {
        followerUid,
        targetUid,
        createdAt: serverTimestamp()
      });
      batch.update(doc(db, "publicProfiles", followerUid), {
        followingCount: increment(1),
        updatedAt: serverTimestamp()
      });
      batch.update(doc(db, "publicProfiles", targetUid), {
        followersCount: increment(1),
        updatedAt: serverTimestamp()
      });
      const notifRef = doc(collection(db, "notifications"));
      batch.set(notifRef, {
        recipientUid: targetUid,
        actorUid: followerUid,
        actorName: clampStr(followerName, 60) || "AnimeFan",
        type: "FOLLOW",
        message: "started following your AnimeVerse profile.",
        read: false,
        createdAt: serverTimestamp()
      });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
async function fetchNotifications(uid) {
  const path = "notifications";
  try {
    const q = query(collection(db, path), where("recipientUid", "==", uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function markNotificationRead(notifId) {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, "notifications", notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function submitReport(reporterUid, targetType, targetId, reason) {
  const path = "reports";
  const cleanReason = clampStr(reason, 500);
  if (cleanReason.length < 3) throw new Error("Please describe the reason for this report.");
  try {
    await addDoc(collection(db, path), {
      reporterUid,
      targetType,
      targetId: clampStr(targetId, 128),
      reason: cleanReason,
      status: "OPEN",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
async function fetchReportsAdmin() {
  const path = "reports";
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
async function resolveReportAdmin(reportId, status) {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, "reports", reportId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function toggleUserBanAdmin(uid, isBanned) {
  const path = `publicProfiles/${uid}`;
  try {
    await updateDoc(doc(db, "publicProfiles", uid), {
      isBanned,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
async function fetchCustomMedia() {
  const path = "customMedia";
  try {
    const q = query(collection(db, path), where("mediaId", ">=", 9e5), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return [];
  }
}
async function createCustomMediaAdmin(adminUid, input) {
  const path = "customMedia";
  const mediaId = 9e5 + Math.floor(Math.random() * 9e4);
  try {
    const payload = {
      mediaId,
      mediaType: input.mediaType,
      title: clampStr(input.title, 200),
      nativeTitle: clampStr(input.nativeTitle, 200),
      synopsis: clampStr(input.synopsis, 2e3),
      coverImage: clampStr(input.coverImage || ASSETS.heroBackdrop, 500),
      bannerImage: clampStr(input.bannerImage || ASSETS.heroBackdrop, 500),
      genres: (input.genres || []).slice(0, 10).map((g) => clampStr(g, 40)),
      episodes: Math.max(0, Math.min(5e3, Number(input.episodes || 12))),
      releaseYear: Math.max(1900, Math.min(2100, Number(input.releaseYear || 2026))),
      status: input.status,
      format: input.format,
      averageScore: Math.max(0, Math.min(100, Number(input.averageScore || 80))),
      studio: clampStr(input.studio, 120),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    const docId = String(mediaId);
    await setDoc(doc(db, path, docId), payload);
    return { id: docId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
async function deleteCustomMediaAdmin(id) {
  const path = `customMedia/${id}`;
  try {
    await deleteDoc(doc(db, "customMedia", id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
async function deleteUserAccountData(uid) {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, "publicProfiles", uid));
    batch.delete(doc(db, "privateUsers", uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicProfiles/${uid}`);
  }
}
export {
  addPostComment,
  checkIsAdmin,
  createCommunityPost,
  createCustomCollection,
  createCustomMediaAdmin,
  createReview,
  deleteCommunityPost,
  deleteCustomCollection,
  deleteCustomMediaAdmin,
  deleteUserAccountData,
  ensureUserProfile,
  fetchAllReviewsAdmin,
  fetchCommunityPosts,
  fetchCustomMedia,
  fetchFollowingIds,
  fetchMediaReviews,
  fetchNotifications,
  fetchPostComments,
  fetchPublicProfiles,
  fetchPublicWatchlistByUser,
  fetchReportsAdmin,
  fetchUserCollections,
  fetchUserLikedPostIds,
  fetchUserWatchlist,
  markNotificationRead,
  moderateCommunityPost,
  moderateReview,
  removeWatchlistEntry,
  resolveReportAdmin,
  saveWatchlistEntry,
  submitReport,
  toggleFollowUser,
  togglePostLike,
  toggleUserBanAdmin,
  updatePrivateSettings,
  updatePublicProfile
};
