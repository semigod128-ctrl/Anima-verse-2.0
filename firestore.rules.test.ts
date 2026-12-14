/**
 * Security test specification verifying all Dirty Dozen payloads against firestore.rules.
 * Designed for execution with the Firebase Rules Unit Testing emulator suite.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow field injection on watchlist create',
    collectionPath: 'watchlist/userA_ANIME_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', mediaId: 1, isAdmin: true },
  },
  {
    id: 2,
    name: 'Unverified admin email spoofing on customMedia',
    collectionPath: 'customMedia/900001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { mediaId: 900001, title: 'Spoofed' },
  },
  {
    id: 3,
    name: 'Cross-user PII read on privateUsers',
    collectionPath: 'privateUsers/userA',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 4,
    name: 'Self-unban attempt on publicProfiles',
    collectionPath: 'publicProfiles/userA',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { isBanned: false },
  },
  {
    id: 5,
    name: 'Author UID spoofing on reviews',
    collectionPath: 'reviews/rev1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', headline: 'Spoof', body: 'Spoofed body text here' },
  },
  {
    id: 6,
    name: 'Invalid path ID poisoning',
    collectionPath: 'posts/' + 'a'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', content: 'Long ID attack' },
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp',
    collectionPath: 'posts/post1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 8,
    name: 'Orphaned comment under non-existent post',
    collectionPath: 'posts/missingPost/comments/c1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', postId: 'missingPost', content: 'Orphan' },
  },
  {
    id: 9,
    name: 'Unbounded genres array (> 10) on watchlist',
    collectionPath: 'watchlist/userA_ANIME_2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', genres: Array(25).fill('Action') },
  },
  {
    id: 10,
    name: 'Unauthorized list of private watchlist entries',
    collectionPath: 'watchlist',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { isPublic: false, uid: 'userA' },
  },
  {
    id: 11,
    name: 'Non-admin modifying report status',
    collectionPath: 'reports/rep1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'DISMISSED' },
  },
  {
    id: 12,
    name: 'Non-admin creating customMedia catalog item',
    collectionPath: 'customMedia/900099',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { mediaId: 900099, title: 'Unauthorized entry' },
  },
];
