# Tunza.shop

Multi-tenant East African SaaS storefront platform built with **React 19 + TypeScript + Vite + Tailwind CSS v4** on the frontend and **Firebase (Auth, named Firestore Enterprise database, Storage, Cloud Functions v2) + Flutterwave v3** on the backend.

Each merchant signs up, receives a unique Store ID (`store-...`) and public storefront handle (`/?store=<handle>`), manages store-isolated inventory and branding, receives customer orders over WhatsApp, and upgrades plans via country-specific Mobile Money or Card checkout.

---

## 1. Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), `motion/react`, `lucide-react`, `qrcode`, `jsqr`
- **Backend / Serverless:** Firebase Cloud Functions v2 (`us-central1`, Node 22, TypeScript)
- **Database:** Cloud Firestore Enterprise Edition (**named database** `ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed`)
- **Authentication:** Firebase Authentication (Google Sign-In)
- **File Storage:** Firebase Storage (`storage.rules`) with automatic compressed inline Data URL fallback (`src/lib/tunzaStorage.ts`)
- **Payments:** Flutterwave API v3 (MTN MoMo, Airtel Money, M-Pesa, Tigo Pesa, HaloPesa, Visa/Mastercard)
- **Optional Transactional Email:** Resend API (`RESEND_API_KEY`) for receipts and renewal alerts

---

## 2. Repository Structure

```text
.
├── index.html                        # HTML entry point & meta tags
├── metadata.json                     # App metadata
├── package.json                      # Frontend dependencies & scripts
├── vite.config.ts                    # Vite + Tailwind v4 + src/assets bundle copy
├── vercel.json                       # SPA rewrites & security headers for hosting
├── .env.example                      # Frontend optional env vars (VITE_ANALYTICS_ENDPOINT)
├── .firebaserc                       # Firebase project alias (reverberant-vertex-rv4kj)
├── firebase.json                     # Firestore DB id, rules, indexes, storage, functions, hosting rewrites
├── firebase-applet-config.json       # Web Firebase SDK config (projectId, firestoreDatabaseId, etc.)
├── firebase-blueprint.json           # Canonical JSON Schema IR for all Firestore entities & paths
├── firestore.rules                   # Hardened Firestore security rules
├── firestore.indexes.json            # Firestore index definitions
├── storage.rules                     # Firebase Storage image upload/read rules (<= 2 MB)
├── eslint.config.js                  # ESLint config with @firebase/eslint-plugin-security-rules
├── firestore.rules.test.ts           # Firestore security rules test suite (requires Firebase Emulator + Java)
├── billing.test.ts                   # Unit tests for regional pricing, entitlements & Flutterwave mapping
├── security_spec.md                  # Security architecture specification
│
├── functions/                        # Firebase Cloud Functions v2 (Node 22 / TypeScript)
│   ├── package.json                  # Functions deps (firebase-admin, firebase-functions)
│   ├── tsconfig.json
│   ├── .env.example                  # FLUTTERWAVE_SECRET_KEY, FLUTTERWAVE_SECRET_HASH, APP_BASE_URL, RESEND_*
│   └── src/
│       ├── index.ts                  # Exports trackStoreAnalytics + all billing Cloud Functions
│       └── billing/
│           ├── db.ts                 # Admin SDK init bound to named DB, Auth/Admin guards, rate limiter
│           ├── defaults.ts           # Plan catalog defaults, country/currency/payment catalog, entitlements
│           ├── types.ts              # Backend billing types
│           ├── flutterwave.ts        # Flutterwave v3 API client, payment_options mapper, webhook HMAC/hash check
│           ├── email.ts              # Idempotent billing/receipt email sender (Resend + notification log)
│           ├── processor.ts          # Trial, checkout, verification, webhook, renewals, staff, admin actions
│           └── endpoints.ts          # onCall, onRequest, and scheduled Cloud Functions exports
│
└── src/
    ├── main.tsx                      # React root + ErrorBoundary
    ├── App.tsx                       # Central state router, Firebase Auth/Firestore subscriptions, handlers
    ├── index.css                     # Global Tailwind v4 styles & typography tokens
    ├── types/tunza.ts                # Shared frontend TypeScript models
    ├── data/mockData.ts              # Empty initial objects, category/country/template constants
    ├── lib/
    │   ├── firebase.ts               # Firebase App, named DB (`db`), Auth, Storage, Functions, handleFirestoreError
    │   ├── tunzaFirestore.ts         # All Firestore CRUD, atomic store creation & product transactions
    │   ├── tunzaStorage.ts           # Image compression, Storage upload (4s timeout), inline Data URL fallback
    │   ├── tunzaBilling.ts           # Callable wrappers & real-time subscriptions for plans/subscriptions/invoices
    │   ├── billingConfig.ts          # Plan defaults, regional currency rules, entitlement resolver
    │   └── analytics.ts              # Session-deduplicated public storefront visit & product view tracker
    ├── utils/
    │   ├── image.ts                  # Image decoding, WebP/JPEG compression, source size cap (12 MB)
    │   ├── storage.ts                # Slug normalization, URL/handle extraction, onboarding draft localStorage
    │   ├── suspension.ts             # Timed suspension evaluation helpers
    │   └── qr.ts                     # QR matrix generation for Store QR Business Cards
    └── components/
        ├── marketing/
        │   ├── MarketingPage.tsx     # Landing page, hero, workflow showcase, testimonials, footer
        │   ├── AppWorkflowShowcase.tsx
        │   └── PricingPage.tsx       # Public pricing page (Monthly/Yearly + currency selector triad)
        ├── auth/
        │   └── AuthScreen.tsx        # Google login + 7-step store onboarding wizard (Free plan default)
        ├── owner/
        │   ├── OwnerDashboard.tsx    # Store owner workspace (Overview, Products, Store, Analytics, Billing, Settings)
        │   ├── MyStoreSection.tsx    # Store profile, categories, URL/SEO, contact, theme, team, QR (Store ID kept backend-only)
        │   ├── ProductFormModal.tsx  # Two-column rectangular window for adding/editing products & photos
        │   ├── ProductsEmptyState.tsx
        │   ├── BillingSection.tsx    # Subscription status, renewal/expiry dates, payment history, plan changes
        │   ├── CheckoutModal.tsx     # Legacy modal wrapper (full checkout now uses CheckoutPage)
        │   ├── VisitorChart.tsx      # 7-day / 30-day chart (30-day unlocked on Pro)
        │   └── QrBusinessCard.tsx    # Public link sharing (Free) + printable/downloadable QR business card (Pro)
        ├── billing/
        │   ├── PaywallPage.tsx       # Dedicated full-screen Free -> Pro upgrade/paywall page
        │   └── CheckoutPage.tsx      # Dedicated full-page Flutterwave checkout & return verification screen
        ├── storefront/
        │   └── StorefrontExperience.tsx # Public customer-facing shop (4 templates, cart/WhatsApp inquiry, report)
        ├── admin/
        │   ├── AdminDashboard.tsx    # Platform super-admin console (stores, users, reports, moderation)
        │   └── AdminBillingSection.tsx # Plan editor, manual overrides, refunds, payment/audit logs
        └── common/
            ├── BrandWordmark.tsx
            ├── ErrorBoundary.tsx
            ├── InfoPages.tsx         # Terms, Privacy, Cookies, Acceptable Use, Help pages
            ├── NotFoundPage.tsx
            ├── PaymentBrandIcons.tsx # SVG brand icons (Flutterwave, MTN MoMo, Airtel, M-Pesa, Visa, Mastercard)
            ├── PlanCardsTriad.tsx    # Side-by-side Free vs Pro pricing cards + feature comparison table
            ├── ProductImage.tsx      # Safe image renderer with graceful fallback
            ├── ReportSentConfirmation.tsx
            ├── StoreLogo.tsx
            ├── SuspendedScreen.tsx
            └── TemplateMiniPreview.tsx
```

---

## 3. Critical Firebase Setup Rules (Read Before Editing Code)

1. **Named Firestore Database (CRITICAL):**
   - Project ID: `reverberant-vertex-rv4kj`
   - Database ID: `ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed`
   - Every Firestore SDK initialization **must** explicitly pass the database ID:
     - Frontend (`src/lib/firebase.ts`): `getFirestore(app, firebaseConfig.firestoreDatabaseId)`
     - Functions (`functions/src/index.ts` & `functions/src/billing/db.ts`): `getFirestore(adminApp, 'ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed')`
   - `firebase.json` already binds `"database": "ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed"` for rules and indexes.
2. **Do Not Store Secrets in Frontend Files:**
   - Never expose `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_SECRET_HASH`, or `RESEND_API_KEY` in `src/` or `vite.config.ts`. All payment calls run server-side inside `functions/src/billing/`.
3. **Keep `firebase-blueprint.json` and `firestore.rules` Synchronized:**
   - Whenever you add/modify document fields or collections, update `firebase-blueprint.json` and `firestore.rules`, then run `npx eslint firestore.rules` and redeploy rules.
4. **Structured Error Handling:**
   - All client Firestore calls wrap errors with `handleFirestoreError(error, OperationType.*, path)` (`src/lib/firebase.ts`) which logs and throws JSON containing `error`, `operationType`, `path`, and `authInfo`.

---

## 4. Frontend Routing & User Flows

`src/App.tsx` resolves views from both `window.location.pathname` and query parameters (no external router dependency):

- **Landing Page (`/`):** `MarketingPage` with header navigation, workflow showcase, and CTA to `/signup` or `/pricing`.
- **Pricing (`/pricing` or `/plans`):** `PricingPage` with Monthly/Yearly toggle, currency switcher (`UGX`, `KES`, `TZS`, `RWF`), and plan cards routing into onboarding or `/checkout`.
- **Auth & Onboarding (`/login`, `/signup`):** `AuthScreen` handles Google/Email Sign-In, checks existing store via `subscribeToOwnerStore`, or walks new merchants through a 7-step Free store creation wizard (`createStoreAtomic`).
- **Owner Dashboard (`experience === 'owner'`):** `OwnerDashboard` manages Overview KPIs, Products (`ProductFormModal` + `addProductAtomic`/`updateProductAtomic`/`deleteProductAtomic`), Store settings (`MyStoreSection`), Analytics, Billing (`BillingSection`), and Account/Safety settings.
  - **Store ID:** Every store has a permanent backend `store.id` (`store-...`) kept strictly internal (never exposed in customer or seller UI).
- **Paywall & Full-Page Checkout (`/paywall`, `/checkout`):**
  - `PaywallPage` triggers when hitting product limits (`product-limit`), analytics limits (`analytics`), promo features (`promos`), branding, etc.
  - `CheckoutPage` collects country, currency, Mobile Money or Card option, phone number (if MoMo), and auto-renew toggle, calls `billingInitiateCheckout`, redirects to Flutterwave hosted checkout, and verifies `?billing_tx_ref=` / `?transaction_id=` on return via `billingVerifyPayment`.
- **Public Storefront (`/?store=<handle>` or `/?s=<handle>`):** `StorefrontExperience` renders the merchant's public store and published products in one of 4 templates (`minimal`, `modern`, `boutique`, `market`) with WhatsApp inquiry links and customer safety reporting.
- **Platform Admin (`/admin` or `/?admin=1`):** `AdminDashboard` + `AdminBillingSection` (gated by `isAdmin()` in `firestore.rules` and `assertAdmin()` in `functions/src/billing/db.ts`; currently bootstrapped for `kbd.btw1@gmail.com` or docs in `/admins/{uid}`).

---

## 5. Firestore Data Model & Security Rules

All entities are defined in `firebase-blueprint.json` and enforced by `firestore.rules`:

| Path | Purpose | Read Access | Write Access |
| :--- | :--- | :--- | :--- |
| `/users/{userId}` | Merchant account & alert prefs | Owner or Admin | Owner (restricted fields) / Admin (suspension) |
| `/handles/{handle}` | Unique URL slug → `storeId` lookup | Public (`get` only) | Owner atomic batch with `/stores/{storeId}` |
| `/stores/{storeId}` | Public storefront config, theme, counters | Public if `published == true`, or Owner / Admin | Owner (`create` atomic, `update` clean fields / counters) / Admin |
| `/stores/{storeId}/private/info` | Restricted merchant PII (`email`, `phone`, `whatsapp`, moderation notes) | Owner or Admin only | Owner / Admin |
| `/stores/{storeId}/members/{memberUid}` | Staff members (Business plan) | Self, Store Owner, Admin | Server-only (`billingManageStaff`) |
| `/stores/{storeId}/products/{productId}` | Store catalog items (`<= 500k` image string, variants, stock, pricing) | Public if `storePublished == true` & store `Active`; else Owner / Member / Admin | Active Store Owner or Active Member (`canCreateProductInStore` enforces plan `maxProductsLimit`) |
| `/stores/{storeId}/dailyStats/{dateId}` | Daily visitor & product view counts | Store Owner or Admin | Server-only (`trackStoreAnalytics`) |
| `/stores/{storeId}/analyticsSessions/{sessionId}` | 30-min session deduplication | Denied to clients | Server-only (`trackStoreAnalytics`) |
| `/stores/{storeId}/notifications/{notifId}` | Low-stock, billing & test alert feed | Store Owner or Admin | Owner / Admin / Server |
| `/reports/{reportId}` | Customer/merchant safety reports | Reporter or Admin | Signed-in (`create`), Admin (`update`) |
| `/plans/{planId}` | Two-plan catalog (`free` = 10 products / UGX 0; `pro` = unlimited `-1` / UGX 20,000 mo or UGX 200,000 yr) | Public | Server-only (`billingSeedPlans` / `billingAdminAction`) |
| `/subscriptions/{storeId}` | Authoritative store plan, status & `maxProductsLimit` | Store Owner or Admin | Server-only (Cloud Functions) |
| `/payments/{txRef}` | Payment transaction ledger | Owner or Admin | Server-only |
| `/invoices/{invoiceId}` | Paid/refunded receipts | Owner or Admin | Server-only |
| `/billingCustomers/{ownerUid}` | Saved billing preferences/card summary | Owner or Admin | Server-only |
| `/trialEligibility/{ownerUid}` | One-time 7-day trial lock per owner | Owner or Admin | Server-only |
| `/paymentEvents/{eventId}` | Webhook idempotency log | Admin | Server-only |
| `/billingAuditLogs/{logId}` | Admin billing override audit trail | Admin | Server-only |

### Image Uploads (`src/lib/tunzaStorage.ts` & `src/utils/image.ts`)
- Accepts images up to **12 MB** source size and compresses client-side to WebP/JPEG (`<= 600 KB` for Storage, `<= 250 KB` for logos).
- Attempts Firebase Storage upload at `stores/{ownerUid}/{storeId}/{folder}/{fileName}` (guarded by `storage.rules`, max `2 MB`).
- If Storage is unreachable or times out (4s initial / 8s stall), automatically compresses to a compact inline Data URL (`<= 320,000` chars) so product and logo uploads still save inside Firestore (`isValidProduct` allows up to `500,000` chars).

---

## 6. Cloud Functions v2 & Flutterwave Billing

Exported from `functions/src/index.ts` (all deployed to `us-central1`):

- **Analytics HTTP endpoint:**
  - `trackStoreAnalytics` (`onRequest`, rewritten from `/api/analytics/track` in `firebase.json`) — counts deduplicated storefront visits and product views.
- **Billing & Team Callables (`onCall`):**
  - `billingSeedPlans` — seeds default `plans/{planId}` docs if missing.
  - `billingStartTrial` — disabled (`failed-precondition`); Pro activates strictly after verified Flutterwave payment.
  - `billingInitiateCheckout` — creates pending payment record and initializes Flutterwave Standard hosted payment link (`FLUTTERWAVE_SECRET_KEY`) for Pro (Monthly/Yearly).
  - `billingVerifyPayment` — verifies `transaction_id` / `tx_ref` directly against Flutterwave `/v3/transactions/:id/verify` (or marks failed if cancelled), activates Pro only on verified `successful` confirmation, and creates invoice.
  - `billingManageSubscription` — cancel at period end, resume auto-renew, or schedule downgrade to Free.
  - `billingManageStaff` — invite/revoke staff in `/stores/{storeId}/members/{uid}` (Pro plan).
  - `billingAdminAction` — admin plan editing, manual status/expiry overrides, refunds, and plan sync.
- **Webhook & Scheduled Jobs:**
  - `flutterwaveWebhook` (`onRequest` POST) — verifies `verif-hash` header against `FLUTTERWAVE_SECRET_HASH` and idempotently processes charges/refunds.
  - `billingLifecycleCron` (`onSchedule`, `every 6 hours`) — transitions expired trials/periods into grace period, downgrades expired accounts, and triggers renewal emails.

### Supported Countries, Currencies & Methods (`src/lib/billingConfig.ts` & `functions/src/billing/defaults.ts`)
- **Uganda (`UG` / `UGX`):** MTN Mobile Money, Airtel Money, Card
- **Kenya (`KE` / `KES`):** M-Pesa, Card
- **Tanzania (`TZ` / `TZS`):** Airtel Money, Tigo Pesa, HaloPesa, Card
- **Rwanda (`RW` / `RWF`):** MTN Mobile Money, Airtel Money, Card
- **South Sudan (`SS` / `SSP`, `USD`):** Free tier supported; online checkout disabled (`checkoutEnabled: false`) until local rails are enabled.

---

## 7. Local Development, Testing & Deployment

### Prerequisites
- Node.js **22+**
- Firebase CLI (`npm i -g firebase-tools` and `firebase login`)
- (Optional, for `firestore.rules.test.ts`) Java JDK + Firebase Emulator Suite

### Install Dependencies
```bash
npm install
cd functions && npm install && cd ..
```

### Run Locally
```bash
# Start frontend dev server on http://localhost:3000
npm run dev
```

### Build & Lint Checks
```bash
# Frontend TypeScript check & production build
npm run lint
npm run build

# Lint Firestore security rules with @firebase/eslint-plugin-security-rules
npx eslint firestore.rules

# Run billing configuration & state-machine unit tests
npx tsx --test billing.test.ts

# Backend Cloud Functions TypeScript check & build
cd functions
npm run lint
npm run build
cd ..
```

### Configure Flutterwave & Functions Secrets
Copy `functions/.env.example` to `functions/.env` (for local deploy) or configure Firebase secrets:
```bash
FLUTTERWAVE_SECRET_KEY=FLWSECK_TEST-xxxxxxxxxxxxxxxxxxxx-X
FLUTTERWAVE_SECRET_HASH=your_custom_webhook_secret_hash
APP_BASE_URL=https://your-production-domain.com
RESEND_API_KEY=re_xxxxxxxxx            # Optional
RESEND_FROM_EMAIL=Tunza.shop Billing <billing@tunza.shop>
```
Or via Firebase Secrets Manager:
```bash
firebase functions:secrets:set FLUTTERWAVE_SECRET_KEY
firebase functions:secrets:set FLUTTERWAVE_SECRET_HASH
```

### Deploy to Firebase
```bash
# Build frontend and functions
npm run build
cd functions && npm run build && cd ..

# Deploy everything (or pick targets)
firebase deploy --only firestore:rules,firestore:indexes,storage,functions,hosting
```
After deploying `flutterwaveWebhook`, copy its `https://us-central1-reverberant-vertex-rv4kj.cloudfunctions.net/flutterwaveWebhook` URL into **Flutterwave Dashboard → Settings → Webhooks** and set the matching **Secret Hash** (`FLUTTERWAVE_SECRET_HASH`).

---

## 8. Current Status & What To Do Next

If you are picking up this project in Codex on your laptop, here is the current state and remaining setup/work checklist:

### Already Implemented & Verified
- Full multi-tenant React + Firebase app (`MarketingPage`, `PricingPage`, `PaywallPage`, `CheckoutPage`, `AuthScreen`, `OwnerDashboard`, `MyStoreSection`, `StorefrontExperience`, `AdminDashboard`, `AdminBillingSection`).
- Two-plan pricing & subscription flow (`Free` at UGX 0 forever up to 10 products; `Pro` at UGX 20,000/month or UGX 200,000/year saving UGX 40,000 with unlimited products `-1` sentinel, backend verification, and expiry-enforced entitlements).
- Store IDs (`store.id`) hidden across merchant and storefront UIs and kept strictly in backend paths/API calls (still visible in Super Admin console).
- Store-isolated Firestore rules (`firestore.rules`) verified with ESLint (`npx eslint firestore.rules` clean) and deployed for atomic product creation (`addProductAtomic`) + Pro entitlement enforcement.
- Rectangular two-column `ProductFormModal` with drag-and-drop photo upload + Storage/Data-URL compression fallback.
- Complete Cloud Functions v2 billing & analytics backend in `functions/src/`.
- Frontend `tsc --noEmit`, `vite build`, and `billing.test.ts` unit suite pass cleanly.

### Pending Setup & Tasks To Complete
1. **Configure & Deploy Cloud Functions (`functions/`):**
   - Add real Flutterwave test/live keys (`FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_SECRET_HASH`) and `APP_BASE_URL` (plus optional `RESEND_API_KEY`) to `functions/.env` or Firebase secrets.
   - Run `cd functions && npm install && npm run build` and deploy with `firebase deploy --only functions,storage`.
   - Confirm `storage.rules` is deployed (`firebase deploy --only storage`) so product and logo photos upload to Cloud Storage instead of hitting the inline Data URL fallback.
2. **Connect Flutterwave Webhook & Seed Plans:**
   - Set the deployed `flutterwaveWebhook` URL + secret hash in the Flutterwave Dashboard.
   - Sign in as an admin/user and invoke `billingSeedPlans` (or open Admin Billing) so `/plans/{free,pro}` are populated in Firestore.
3. **Verify End-to-End Flows in Live/Preview App:**
   - Test creating/editing a product with and without an uploaded image as the store owner (`Add product` → check Firestore `/stores/{storeId}/products/{productId}`).
   - Test upgrading Free → Pro via `/pricing` or `/paywall` → `/checkout` with Flutterwave Mobile Money / Card test credentials and returning to `/?billing_tx_ref=...` for backend verification.
   - Verify `VITE_ANALYTICS_ENDPOINT` in `.env` / hosting env vars points to the deployed `trackStoreAnalytics` function URL if analytics tracking should be active.
4. **Security & Testing Hardening:**
   - Run `firestore.rules.test.ts` with Java + Firebase Emulator (`firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"`).
   - Review admin email allowlist in `firestore.rules` (`isAdmin()`) and `functions/src/billing/db.ts` before launching to production.
