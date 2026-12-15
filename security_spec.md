# Firestore Security Specification

## 1. Data Invariants
1. Every `users/{userId}/private/info` document belongs exclusively to `userId` and cannot be read or modified by any other user.
2. Every `projects/{projectId}` document has an immutable `ownerId == request.auth.uid` set at creation, and server-validated `createdAt == request.time` and `updatedAt == request.time`.
3. Subcollections (`members`, `bimModel`, `rabItems`, `scheduleTasks`, `annotations`) enforce the Master Gate: the caller must be either the parent project's `ownerId` or an existing collaborator in `projects/{projectId}/members/{request.auth.uid}`.
4. Terminal lock: once a project reaches `status == 'completed'`, structural project metadata, BIM model, RAB items, and schedule tasks cannot be mutated.
5. `allow list` on `/projects` is restricted to `resource.data.ownerId == request.auth.uid` so unauthorized users cannot scrape all projects.

## 2. The Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/projects/proj_1`.
2. Creating `/projects/proj_1` with `ownerId` set to another user's UID (Identity Spoofing).
3. Creating `/projects/proj_1` with a shadow field `isVerified: true` (Shadow Update / Extra Key).
4. Creating `/projects/proj_1` with a 2KB document ID string (ID Poisoning).
5. Creating `/projects/proj_1` with forged past `createdAt` timestamp instead of `request.time`.
6. Updating `/projects/proj_1` to change `ownerId` or `createdAt` (Immortal Field tampering).
7. Updating `/projects/proj_1` after `status == 'completed'` (Terminal State Locking).
8. Non-owner, non-member reading `/projects/proj_1/rabItems/item_1` (Master Gate bypass).
9. Non-owner listing `/projects` without ownership filter (Query Scraping).
10. Reading `/users/other_uid/private/info` as a signed-in non-owner (PII Leak).
11. Unverified email user attempting to create a project or annotation (`email_verified == false`).
12. Passing oversized `rooms` array (> 64 entries) or invalid string length in `title` (> 140 chars) (Value Poisoning).
