# Tunza.shop Security Specification (Phase 0)

## 1. Data Invariants
1. **User Profile Ownership & Role Immutability**: A user profile at `/users/{userId}` can only be created, read, or updated by `request.auth.uid == userId` (verified email) or an authenticated Admin. Users cannot suspend/unsuspend themselves or spoof another `uid`.
2. **Handle Atomicity & Uniqueness**: A handle at `/handles/{handle}` can only be created if it does not already exist, its `ownerUid` matches `request.auth.uid`, and the referenced store belongs to the creator. Handles cannot be listed globally.
3. **Store Ownership & Terminal Moderation**: Only the verified store owner (`ownerUid == request.auth.uid`) can create or edit their store, and owners cannot change `ownerUid`, `status` (Active/Suspended), or `createdAt`.
4. **Master Gate on Store Subcollections**: Products (`/stores/{storeId}/products/{productId}`), daily stats (`/stores/{storeId}/dailyStats/{dateId}`), and notifications (`/stores/{storeId}/notifications/{notifId}`) require verifying parent `/stores/{storeId}` ownership (`get(...).data.ownerUid == request.auth.uid`) on owner writes.
5. **Secure List Queries**: No `get()` or `exists()` inside `allow list` rules; all list rules evaluate `resource.data` directly against `request.auth.uid`, `isPublic`/`storePublished`, or `isAdmin()`.
6. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.

## 2. "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on User**: `POST /users/{uid}` with extra field `{ isAdmin: true }` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Store Create**: User A creates `/stores/s1` with `ownerUid: "userB"` -> `PERMISSION_DENIED`.
3. **Self-Unsuspend on Store Update**: Suspended store owner updates `status: "Active"` -> `PERMISSION_DENIED`.
4. **Cross-Tenant Product Write**: User A writes to `/stores/{userBStoreId}/products/p1` -> `PERMISSION_DENIED`.
5. **Handle Hijack**: User A overwrites `/handles/urban-wear` owned by User B -> `PERMISSION_DENIED`.
6. **PII Blanket Read**: User A attempts `get` or `list` on `/users/{userB}` -> `PERMISSION_DENIED`.
7. **Unverified Email Spoof**: User with `email_verified: false` attempts admin read on `/reports` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Document ID > 128 chars or containing invalid characters (`../../admin`) -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Product `name` > 140 chars or `description` > 1200 chars -> `PERMISSION_DENIED`.
10. **Array Boundary Overflow**: `customCategories` > 30 items or `variants` > 20 items -> `PERMISSION_DENIED`.
11. **Timestamp Forgery**: `createdAt` set to past date instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
12. **Terminal Report Modification**: Non-admin user updates `/reports/{id}` status to `Dismissed` -> `PERMISSION_DENIED`.
13. **Client Subscription Forgery**: Shop owner tries to write `/subscriptions/{storeId}` (`planId: "business"`, `status: "active"`) -> `PERMISSION_DENIED`.
14. **Payment & Invoice Tampering**: Shop owner tries to forge `/payments/{txRef}`, `/invoices/{id}`, or `/trialEligibility/{uid}` -> `PERMISSION_DENIED`.
15. **Cross-Tenant Billing Read**: Shop owner A tries to read `/subscriptions/{storeB}`, `/payments/{txB}`, or `/invoices/{invB}` -> `PERMISSION_DENIED`.
16. **Plan Product Limit Bypass**: Free-plan owner tries to create an 11th product or spoof `productsCount` -> `PERMISSION_DENIED`.

