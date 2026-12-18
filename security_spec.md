# Security Specification — AutoShorts Engine

## 1. Data Invariants
1. Every document in `channels`, `topics`, `contents`, `publishingQueue`, `analyticsSnapshots`, and `workflowRuns` must have `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. A user profile at `/users/{userId}` can only be read, created, or updated when `request.auth.uid == userId`.
3. Child documents (`topics`, `contents`, `publishingQueue`, `analyticsSnapshots`, `workflowRuns`) must reference an existing `channelId` whose `userId` matches `request.auth.uid`.
4. `userId` and `createdAt` are immutable after document creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. Terminal `PUBLISHED` items in `publishingQueue` cannot be overwritten back to `QUEUED` or modified after completion.
6. Every document ID must match `^[a-zA-Z0-9_-]+$` and be `<= 128` characters.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read/write on `/channels/{channelId}`.
2. Unverified email user (`email_verified: false`) attempting write on `/channels/{channelId}`.
3. Cross-user read/list (`where('userId', '==', otherUid)`) on `/contents`.
4. Cross-user `get` on `/users/{otherUserId}` (PII isolation).
5. Identity spoofing: `create` on `/topics` with `userId: otherUid`.
6. Shadow field injection: `create` on `/channels` with extra `isAdmin: true` ghost key.
7. Orphaned record: `create` on `/contents` referencing a non-existent `channelId`.
8. Parent hijacking: `create` on `/topics` referencing another user's `channelId`.
9. Oversized ID poisoning: `create` on `/contents/{200-char-id}` or invalid characters in ID.
10. Oversized string DoW attack: `create` on `/contents` with a `title` > 120 chars.
11. Unbounded array attack: `create` on `/topics` with 50 items in `sources`.
12. Terminal state mutation: `update` on `/publishingQueue/{id}` when `existing().status == 'PUBLISHED'`.
