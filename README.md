# Tunza.store

A clean, modern storefront builder for creators, freelancers, and small businesses. Owners can create a storefront, manage products, customize their storefront look and feel in a live studio editor, and share a public link with customers. Administrators get a matching moderation dashboard for overview metrics, stores, users, and reports.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`)
- **UI & Motion:** `lucide-react` icons, `motion` (Framer Motion) animations
- **Backend & Persistence:** Firebase Authentication, Cloud Firestore (named database), Firebase Storage, and Firebase Cloud Functions (`functions/`)
- **Design System:** Apple HIG-inspired light interface (`#F5F5F7` canvas, `#FFFFFF` fixed `256px` sidebar, `rounded-3xl` hairline cards, animated segmented controls and `layoutId` navigation states)

---

## Project Structure

```text
.
├── public/
│   ├── manifest.webmanifest
│   ├── robots.txt
│   └── assets/aistudio/          # Marketing visual asset
├── src/
│   ├── main.tsx                  # App entry point
│   ├── App.tsx                   # Client-side router & top-level shell
│   ├── index.css                 # Tailwind v4 global styles & design tokens
│   ├── types/
│   │   └── tunza.ts              # Shared TypeScript models (Store, Product, User, Report)
│   ├── data/
│   │   └── mockData.ts           # Templates, sample defaults & reference data
│   ├── lib/
│   │   ├── firebase.ts           # Firebase SDK initialization (reads firebase-applet-config.json)
│   │   ├── tunzaFirestore.ts     # All Firestore reads/writes/subscriptions & admin queries
│   │   ├── tunzaStorage.ts       # Firebase Storage image uploads
│   │   ├── analytics.ts          # Visitor/storefront analytics helpers
│   │   └── billingConfig.ts      # Billing configuration (used by billing.test.ts)
│   ├── utils/
│   │   ├── image.ts              # Client-side image compression/helpers
│   │   ├── storage.ts            # Store URL/handle resolution (.tunza.store + legacy .tunza.shop)
│   │   └── suspension.ts         # Account/store suspension formatting & checks
│   ├── assets/images/            # Sample storefront & product photography
│   └── components/
│       ├── marketing/
│       │   └── MarketingPage.tsx         # Public landing page
│       ├── auth/
│       │   └── AuthScreen.tsx            # Login, signup & creator/business onboarding
│       ├── storefront/
│       │   └── StorefrontExperience.tsx  # Public storefront (4 templates + live previewMode)
│       ├── owner/
│       │   ├── OwnerDashboard.tsx        # Owner shell, white sidebar & navigation
│       │   ├── MyStoreView.tsx           # View-first store control panel + edit store/location sheet
│       │   ├── ProductsView.tsx          # Searchable product catalog (grid/list toggle)
│       │   ├── ProductEditorView.tsx     # Create & edit product form with image upload
│       │   ├── ProductsEmptyState.tsx    # Empty catalog state
│       │   ├── StorefrontStudioView.tsx  # Live template, color, font, text & social customizer
│       │   ├── SettingsView.tsx          # Streamlined 2-tab settings (Shareable link & Account)
│       │   └── HelpSupportView.tsx       # Support & issue reporting view
│       ├── admin/
│       │   └── AdminDashboard.tsx        # Admin dashboard (Overview, Stores, Users, Reports)
│       └── common/
│           ├── BrandWordmark.tsx
│           ├── ErrorBoundary.tsx
│           ├── InfoPages.tsx             # Help, Terms, Privacy, Cookies & Acceptable Use
│           ├── NotFoundPage.tsx
│           ├── ProductImage.tsx
│           ├── ReportSentConfirmation.tsx
│           ├── StoreLogo.tsx
│           ├── SuspendedScreen.tsx
│           └── TemplateMiniPreview.tsx   # Template preview thumbnail used during onboarding
├── functions/src/
│   ├── index.ts                  # Cloud Functions entry point
│   ├── domains.ts                # Custom domain helpers
│   └── billing/                  # Billing endpoints, processor & Flutterwave helpers
│       ├── db.ts
│       ├── defaults.ts
│       ├── email.ts
│       ├── endpoints.ts
│       ├── flutterwave.ts
│       ├── processor.ts
│       └── types.ts
├── firebase-applet-config.json   # Firebase project & named Firestore database config
├── firebase-blueprint.json       # Firestore schema blueprint
├── firestore.rules               # Firestore security rules
├── firestore.indexes.json        # Firestore composite indexes
├── storage.rules                 # Firebase Storage security rules
├── security_spec.md              # Security rules reference notes
├── billing.test.ts               # Unit tests for billing config & logic
├── firestore.rules.test.ts       # Firestore rules tests
├── eslint.config.js              # ESLint config (includes security rules plugin)
├── vercel.json                   # SPA rewrite config for Vercel hosting
└── vite.config.ts                # Vite build configuration
```

---

## Routes & Screens

| Path | Component | Purpose |
| --- | --- | --- |
| `/` | `MarketingPage` | Public landing page |
| `/login` | `AuthScreen` | Sign in |
| `/signup` | `AuthScreen` | Sign up & creator/business onboarding |
| `/dashboard` | `OwnerDashboard` | Store owner workspace (My Store, Products, Storefront Studio, Settings, Help) |
| `/?store=<handle>` | `StorefrontExperience` | Public customer-facing storefront |
| `/admin` | `AdminDashboard` | Platform administration (Overview, Stores, Users, Reports) |
| `/help` | `InfoPages` | Help center |
| `/terms` | `InfoPages` | Terms of Service |
| `/privacy` | `InfoPages` | Privacy Policy |
| `/cookies` | `InfoPages` | Cookie Policy |
| `/acceptable-use` | `InfoPages` | Acceptable Use Policy |

---

## Owner Dashboard & Storefront Studio

- **My Store (`MyStoreView.tsx`):** Clean overview of visitors, product count, store details, share/view/customize icons, and a slide-over sheet to edit store info and location.
- **Products (`ProductsView.tsx`, `ProductEditorView.tsx`):** Searchable catalog with grid/list toggle and full create, edit, image upload, and delete flows.
- **Storefront (`StorefrontStudioView.tsx`):** Live side-by-side customizer over `StorefrontExperience` supporting all 4 templates (`minimal`, `modern`, `boutique`, `market`), fonts, background/text/accent colors, SEO title, bio/description, operating hours, and social links.
- **Settings (`SettingsView.tsx`):** Combined two-tab layout for shareable link/URL management and account profile/password controls. Sign out lives inside the bottom sidebar profile menu.

## Admin Dashboard

`AdminDashboard.tsx` shares the same visual layout and spacing as the Owner Dashboard:
- **Overview:** Platform totals and quick links to pending reports and recent stores.
- **Stores:** Searchable and filterable list, live inventory preview, JSON backup export, and timed suspension controls.
- **Users:** Searchable directory with suspension controls and detail drawer.
- **Reports:** Filterable moderation queue with admin replies and resolve/dismiss actions.
- Admin access is restricted to accounts listed in `/admins/{uid}` or the configured allowlist (`kbd.btw1@gmail.com`).

---

## Local Development

```bash
# Install dependencies
npm install

# Run the dev server (http://localhost:3000)
npm run dev

# Type-check the project
npm run lint

# Build for production
npm run build

# Lint Firestore security rules
npx eslint firestore.rules

# Run billing unit tests
npx tsx --test billing.test.ts
```

### Important Firebase Configuration Note

This project uses a **named Firestore database** rather than `(default)`:

- **Project ID:** `reverberant-vertex-rv4kj`
- **Database ID:** `ai-studio-7fa60647-210b-40f4-ace4-72f6b64352ed`

When running or deploying from your own code editor, keep `firebase-applet-config.json` (and the `databaseId` passed in `src/lib/firebase.ts`) intact so the app continues connecting to the right database.

### Deploying Rules & App

- **Frontend:** Run `npm run build` and deploy `dist/` to your host (SPA rewrites are already configured in `vercel.json` and `firebase.json`), or publish directly using the AI Studio Publish button.
- **Firestore & Storage Rules:** Deploy with `firebase deploy --only firestore:rules,storage` after making rule changes.
- **Cloud Functions:** Install and build inside `functions/`, then run `firebase deploy --only functions`.

---

## Tester QA Checklist

Share these steps with testers when verifying a release:

1. **Sign up & Onboarding:** Create a new account, pick **Creator** or **Business**, complete onboarding, and confirm you land in the Owner Dashboard.
2. **Store Info & Location:** Open **My Store**, edit the store name, bio, WhatsApp number, and location, save, and reload to confirm persistence.
3. **Products:** Add a new product with an image, price, and description. Search for it, toggle grid/list views, edit it, and delete a test item.
4. **Storefront Studio:** Open **Storefront**, switch between the 4 templates (`minimal`, `modern`, `boutique`, `market`), change colors/font/text, save, and verify changes appear on the live storefront.
5. **Public Storefront:** Use the **Share** and **View Store** controls from **My Store** (or open `/?store=<handle>`). Check layout on both mobile and desktop, category tabs, and empty/missing-image states.
6. **Customer Inquiry:** Open a product on the public storefront and test the WhatsApp inquiry link.
7. **Settings & Auth:** Open **Settings** to copy the shareable link and inspect account settings. Sign out via the sidebar profile menu, sign back in, and verify protected routes require authentication.
8. **Admin Moderation (Admin account only):** Open `/admin`, review **Overview**, inspect a store's inventory and backup export, test user/store detail drawers, and reply to/resolve a test report.
