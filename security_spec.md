# SciFlow Lab — Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}/researchRuns/{runId}` and `/users/{userId}/curriculumProgress/{objectiveId}` is strictly private to `userId`.
2. `request.auth.uid == userId`, `request.auth.token.email_verified == true`, and `data.ownerId == request.auth.uid` are required on writes.
3. No blanket `isSignedIn()` reads or deletes are permitted anywhere; all `list` queries explicitly enforce `resource.data.ownerId == request.auth.uid`.
4. All document IDs (`userId`, `runId`, `objectiveId`) are validated with `isValidId()` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) on single-document operations (`get`, `create`, `update`, `delete`).
5. No PII (`email`, `phone`, `address`) is stored in any Firestore document.
6. Every string and array field has an explicit `.size()` upper bound matching `firebase-blueprint.json`.
7. `createdAt` and `updatedAt` are strictly validated against `request.time`; `ownerId` and `createdAt` are immutable on update.
8. Exact key allowlists prevent shadow/ghost field injection on create (`hasAll` + `hasOnly`) and update (`diff().affectedKeys().hasOnly(...)`).

## Dirty Dozen Adversarial Test Cases
1. Unauthenticated read on `/users/u1/researchRuns/run1` -> DENY.
2. Unverified email write (`email_verified: false`) on `/users/u1/researchRuns/run1` -> DENY.
3. Cross-user read: user `u2` reading `/users/u1/researchRuns/run1` -> DENY.
4. Cross-user list scraping: user `u2` listing `/users/u1/researchRuns` -> DENY.
5. Identity spoofing: user `u1` creating run with `ownerId: "u2"` -> DENY.
6. Shadow field injection: user `u1` adding `isVerified: true` on create -> DENY.
7. Ghost field on update: user `u1` modifying `ownerId` or `createdAt` -> DENY.
8. Invalid ID poisoning: `runId` containing spaces or exceeding 128 chars -> DENY.
9. Oversized payload: `reportMarkdown` exceeding 60,000 chars -> DENY.
10. Unbounded array poisoning: `completedStepIds` with 25 items -> DENY.
11. Spoofed timestamp: `updatedAt` set to client date instead of `request.time` -> DENY.
12. Terminal state tampering: changing `status` on an already finalized run via disallowed fields -> DENY.
