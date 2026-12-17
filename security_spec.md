# Kinetik Firestore Security Specification

## 1. Data Invariants
1. **User Isolation (Master Gate)**: All subcollections (`/users/{userId}/dailyLogs`, `/users/{userId}/exercises`, `/users/{userId}/svgCards`) require the parent `/users/{userId}` document to exist with `uid == request.auth.uid`.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `uid` / `ownerId`, `dateKey` (on `dailyLogs`), and `createdAt` can never be mutated after creation. `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
4. **Strict Keys & Volumetric Bounds**: No extra shadow fields allowed (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on every update action). Every string has explicit `.size()` bounds and IDs match `^[a-zA-Z0-9_\\-]+$`.
5. **Query Security**: Every `allow list` verifies `userId == request.auth.uid && resource.data.ownerId == request.auth.uid` so cross-user scraping is impossible even if the client is bypassed.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/u1/dailyLogs/2026-12-17`.
2. **Cross-user get** by `u2` on `/users/u1`.
3. **Unverified email write** (`email_verified: false`) creating `/users/u1`.
4. **Identity spoofing** creating `/users/u1/exercises/ex1` with `ownerId: "u2"`.
5. **Shadow field injection** creating `/users/u1` with extra key `{ "isAdmin": true }`.
6. **Shadow update injection** updating `/users/u1/dailyLogs/2026-12-17` with `{ "calories": 500, "role": "admin" }`.
7. **Immortal field tamper** updating `createdAt` or `ownerId` on `/users/u1/exercises/ex1`.
8. **Client timestamp forgery** setting `updatedAt` to a past timestamp instead of `request.time`.
9. **ID poisoning** creating `/users/u1/exercises/invalid$id!with*badchars` or 200-char ID.
10. **Value poisoning** updating `steps` on `dailyLogs` to a string `"9999"` or negative `-500`.
11. **Orphaned subcollection write** creating `/users/u1/exercises/ex1` when `/users/u1` does not exist.
12. **Unbounded payload DoS** creating `svgCards` with a 300KB `svgContent` string or 500-char `title`.
