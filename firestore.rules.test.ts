/**
 * Firestore Security Rules Test Specification (Dirty Dozen Adversarial Suite)
 * Verifies all 12 security invariants documented in security_spec.md.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of dailyLogs',
    operation: 'get',
    path: '/users/u1/dailyLogs/2026-12-17',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user get on another user profile',
    operation: 'get',
    path: '/users/u1',
    auth: { uid: 'u2', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email creating user profile',
    operation: 'create',
    path: '/users/u1',
    auth: { uid: 'u1', email_verified: false },
    payload: { uid: 'u1', displayName: 'Alex', calorieGoal: 650, stepGoal: 10000, theme: 'dark' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing via ownerId mismatch',
    operation: 'create',
    path: '/users/u1/exercises/ex1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u2', dateKey: '2026-12-17', name: 'Bench Press', sets: 4, reps: 10, weightKg: 80, completedSets: 0, muscleGroup: 'Klatka', order: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection on profile create',
    operation: 'create',
    path: '/users/u1',
    auth: { uid: 'u1', email_verified: true },
    payload: { uid: 'u1', displayName: 'Alex', calorieGoal: 650, stepGoal: 10000, theme: 'light', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow update injection on dailyLogs',
    operation: 'update',
    path: '/users/u1/dailyLogs/2026-12-17',
    auth: { uid: 'u1', email_verified: true },
    payload: { calories: 500, role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immortal field tamper on ownerId',
    operation: 'update',
    path: '/users/u1/exercises/ex1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u2', completedSets: 2 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client timestamp forgery (updatedAt != request.time)',
    operation: 'update',
    path: '/users/u1/dailyLogs/2026-12-17',
    auth: { uid: 'u1', email_verified: true },
    payload: { steps: 9000, updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID poisoning with illegal characters',
    operation: 'create',
    path: '/users/u1/exercises/bad$id!poison',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', dateKey: '2026-12-17', name: 'Squat', sets: 4, reps: 8, weightKg: 100, completedSets: 0, muscleGroup: 'Nogi', order: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value poisoning with wrong type or negative steps',
    operation: 'update',
    path: '/users/u1/dailyLogs/2026-12-17',
    auth: { uid: 'u1', email_verified: true },
    payload: { steps: -500 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned subcollection write without parent user doc',
    operation: 'create',
    path: '/users/u_orphan/exercises/ex1',
    auth: { uid: 'u_orphan', email_verified: true },
    payload: { ownerId: 'u_orphan', dateKey: '2026-12-17', name: 'Pull Up', sets: 3, reps: 10, weightKg: 0, completedSets: 0, muscleGroup: 'Plecy', order: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded payload DoS on svgCards',
    operation: 'create',
    path: '/users/u1/svgCards/card1',
    auth: { uid: 'u1', email_verified: true },
    payload: { ownerId: 'u1', title: 'X'.repeat(500), prompt: 'poster', svgContent: '<svg></svg>' },
    expected: 'PERMISSION_DENIED',
  },
];
