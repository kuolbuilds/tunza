# Security Summary

**Reviewed Files**: 47 (`src/` TypeScript/React modules, `firestore.rules`, `storage.rules`, `functions/` config/tests, and `package.json`)
**Issues Resolved**: 2

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Admin Authorization Pre-Check | `src/components/admin/AdminDashboard.tsx` | 196 | The admin moderation console attached real-time listeners to all `stores`, `users`, and `reports` collections as soon as any user signed in, triggering `permission-denied` listener errors for non-admin accounts before UI access was gated. | Medium | Fixed | Added `checkCurrentUserAdminAccess(currentUser)` (`src/lib/tunzaFirestore.ts:1746`) to verify `emailVerified`, bootstrapped admin status, or `/admins/{uid}` membership before subscribing to `subscribeToAdminOverview`. Server-side `firestore.rules` continues to enforce admin access independently. |
| Auth Provider Metadata Integrity | `src/lib/tunzaFirestore.ts` | 302 | `mapDocToAccount` defaulted `provider` to `'google'` whenever Firestore metadata omitted `provider`, mislabeling email/password owners and affecting password-management UI state. | Low | Fixed | Added `resolveAuthProviderForUid` (`src/lib/tunzaFirestore.ts:302`) to check Firebase Auth's active `providerData` before falling back, keeping password-based accounts accurate across sessions. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Firestore Access & RBAC | `firestore.rules` | Enforces owner-only writes on `/stores/{storeId}`, `/stores/{storeId}/products/{productId}`, and `/users/{uid}`; isolates private owner PII in `/stores/{storeId}/private/info`; restricts `/admins/{uid}` and platform-wide queries to verified admins; prevents unauthenticated writes and self-escalation of `status`, `planId`, or `visitorsCount`. |
| Firebase Storage Uploads | `storage.rules` | Requires matching authenticated `ownerUid == request.auth.uid`, caps uploads at 5 MB, and enforces `image/.*` MIME type on `stores/{ownerUid}/...` paths while allowing public reads of uploaded storefront assets. |
| Image & URL Sanitization | `src/utils/image.ts`, `src/utils/storage.ts` | `sanitizeSafeImageSrc` blocks unsafe protocols (`javascript:`, arbitrary `data:` MIME types) and allows only `https:`, `http:`, `/assets/`, or validated `data:image/*` strings. `sanitizeSocialUrl` and `formatWhatsAppLink` strip unsafe characters and validate allowed domains/schemes. |
| Safe Rendering | `src/` | Verified zero uses of `dangerouslySetInnerHTML`, `window.alert`, or `window.open`; all user-generated store names, descriptions, and product text render through React's default escaping. |
| Storefront Private Info Isolation | `src/lib/tunzaFirestore.ts` | Public storefront hydration queries only public `/stores` fields and published `/products` (`storePublished == true`), never reading `/stores/{storeId}/private/info` for anonymous visitors. |
| Bounded Queries & Atomic Handle Reservation | `src/lib/tunzaFirestore.ts` | `createStoreAtomic` claims `/handles/{handle}`, `/stores/{storeId}`, `/stores/{storeId}/private/info`, and `/users/{uid}` in a single Firestore transaction; `subscribeToStoreNotifications` caps reads with `limit(50)`. |
| Webhook Signature Verification | `functions/src/billing/*`, `billing.test.ts` | Verified in `billing.test.ts` that Flutterwave `verif-hash` checks use constant-time comparison and reject missing or mismatched signatures. |
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` surfaced 5 transitive advisories inside upstream Firebase compat (`@grpc/grpc-js`, `websocket-driver`) and ESLint (`minimatch`) packages, with 0 vulnerabilities in Tunza.shop application code. |

---

## PoC Verification

### 1. Unauthorized Non-Admin User Opening Admin Console

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Client-Side Authorization Pre-Check Before Privileged Listeners |
| Impact | Medium |
| Affected File | `src/components/admin/AdminDashboard.tsx:196` & `src/lib/tunzaFirestore.ts:1746` |
| Test Scenario | A signed-in, non-admin store owner (`user.emailVerified === true`, email !== bootstrapped admin, no `/admins/{uid}` document) navigates to `/?admin=1` or `/admin`. |

#### How It Was Fixed
Before attaching any Firestore `onSnapshot` listeners for platform-wide `stores`, `users`, or `reports`, `AdminDashboard` now awaits `checkCurrentUserAdminAccess(currentUser)` to confirm `emailVerified` and either bootstrapped admin identity or `/admins/{uid}` document existence.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Non-admin signed-in user opens `/admin`, mounting `AdminDashboard` with `currentUser` | `useEffect` at `src/components/admin/AdminDashboard.tsx:182` runs |
| 2 | Calls `checkCurrentUserAdminAccess(currentUser)` (`src/lib/tunzaFirestore.ts:1746`) | Checks `user.emailVerified`, compares against `BOOTSTRAPPED_ADMIN_EMAIL` (`1750`), and reads `/admins/{uid}` (`1754`) |
| 3 | `/admins/{uid}` does not exist -> returns `false` | Reaches `if (!allowed)` at `src/components/admin/AdminDashboard.tsx:199` |
| 4 | `setPermissionDenied(true)` is called and `return` exits before `subscribeToAdminOverview` | **Handled Safely** — Zero privileged collection listeners are attached, and `firestore.rules` separately blocks any direct client read attempts |

#### Conclusion
**Fix Verified** - Non-admin users no longer trigger privileged admin collection listeners or permission errors when loading the admin route, while Firestore security rules enforce server-side denial regardless of client state.

---

### 2. Email/Password Owner Account Provider Misclassification

#### Summary
| Field | Value |
|---|---|
| Issue Type | Incorrect Auth Provider Fallback on Account Hydration |
| Impact | Low |
| Affected File | `src/lib/tunzaFirestore.ts:302` & `src/lib/tunzaFirestore.ts:325` |
| Test Scenario | An owner signed in with email and password whose `/users/{uid}` Firestore document lacks a stored `provider` field loads their dashboard. |

#### How It Was Fixed
Added `resolveAuthProviderForUid(uid, data.provider)` to inspect the live `auth.currentUser.providerData` entries whenever `data.provider` is not `'google'` or `'password'`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Firestore `/users/{uid}` snapshot arrives with `data.provider === undefined` | `mapDocToAccount` (`src/lib/tunzaFirestore.ts:318`) runs |
| 2 | Calls `resolveAuthProviderForUid(uid, data.provider)` (`src/lib/tunzaFirestore.ts:302`) | Sees `activeUser.uid === uid` and finds `providerId === 'password'` (`311`) |
| 3 | Returns `'password'` instead of defaulting to `'google'` | **Handled Safely** — Account state and password-change controls reflect the true authentication method |

#### Conclusion
**Fix Verified** - Email/password owners retain accurate provider metadata across refreshes even when legacy user documents omit the `provider` field.
