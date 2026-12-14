# AnimeVerse Firestore Security Specification

## 1. Core Data Invariants
1. **PII Isolation**: Private user emails and preferences live strictly in `/privateUsers/{userId}` and can only be read or written by the owning verified user or an admin. `/publicProfiles/{userId}` contains zero PII.
2. **No Self-Privilege Escalation**: Users can never write to `/admins/{userId}` and can never set or modify `isBanned` on their own `/publicProfiles/{userId}` document.
3. **Identity & Ownership Integrity**: Watchlist entries, custom collections, reviews, posts, comments, likes, follows, and reports must bind their author/owner UID field strictly to `request.auth.uid` on create and keep it immutable on update.
4. **Master Gate Relational Integrity**: Comments under `/posts/{postId}/comments/{commentId}` require the parent post `/posts/{postId}` to exist and match `incoming().postId == postId`.
5. **Atomicity Guarantee**: Creating or deleting `/postLikes/{likeId}` must atomically update `/posts/{postId}.likesCount`, and creating or deleting `/follows/{followId}` must atomically update `/publicProfiles/{followerUid}.followingCount` and `/publicProfiles/{targetUid}.followersCount`.
6. **Strict Schema & Bounds**: Every string and array enforces explicit max length bounds matching `firebase-blueprint.json`; timestamps must match `request.time`; unknown shadow fields are rejected via `hasOnly()`.
7. **Secure List Queries**: Every `allow list` explicitly restricts `resource.data` (e.g., `resource.data.uid == request.auth.uid`, `resource.data.isPublic == true`, or `resource.data.status == 'PUBLISHED'`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection**: Creating a `watchlist` doc with an extra field `isAdmin: true`.
2. **Email Spoofing**: Attempting admin moderation with `email == 'semigod128@gmail.com'` when `email_verified == false`.
3. **PII Blanket Read**: User B reading `/privateUsers/userA`.
4. **Self-Unban / Role Tamper**: User A updating `isBanned: false` on `/publicProfiles/userA`.
5. **Identity Spoofing**: User B creating a `/reviews/{id}` doc with `uid: 'userA'`.
6. **ID Poisoning**: Creating a document with a 300-character ID or invalid characters (`../admin`).
7. **Timestamp Forgery**: Creating a post with client-forged `createdAt` instead of `request.time`.
8. **Orphaned Comment**: Creating a comment under `/posts/nonexistent/comments/c1`.
9. **Unbounded Array Bomb**: Saving 50 genres into a `watchlist` entry (limit is 10).
10. **Private Watchlist Scrape**: User B listing `/watchlist` entries where `isPublic == false` owned by User A.
11. **Terminal Report Re-open**: Non-admin modifying `/reports/{id}` status after creation.
12. **Custom Media Tampering**: Non-admin creating or deleting `/customMedia/{mediaId}`.
