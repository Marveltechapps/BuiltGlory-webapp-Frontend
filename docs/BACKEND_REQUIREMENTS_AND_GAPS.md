# Builtglory Web App — backend requirements and gaps

Use this when building or checking a backend for the web app. Status is as of **7 Dec 2026**, checked against `BG-Service`.

- **Part A** — what any backend must do for the current web app to work (compatibility checklist).
- **Part B** — features that were originally gaps, and where each one stands now.
- **Part C** — backend behaviours the web app used to work around, and their status.
- **Part D** — security notes.

Exact request and response shapes are in [API_CALLS_AND_CONTRACTS.md](./API_CALLS_AND_CONTRACTS.md) and in the backend's generated `openapi.json`.

---

## Part A — compatibility checklist

### A1. Transport

- [ ] Base path `/api/v1` (web default `http://localhost:5001/api/v1`, configurable with `NEXT_PUBLIC_API_BASE_URL`).
- [ ] CORS allows the web origin(s) — `http://localhost:3000`, `http://localhost:5173`, production domain — with headers `Authorization`, `Content-Type`, `x-device-id`, and methods `GET, POST, PATCH, PUT, DELETE`. The Socket.IO `/chat` namespace uses the same origin list.
- [ ] Success: `{ data, meta: { requestId, page?, limit?, total?, totalPages? } }`.
- [ ] Error: `{ error: { code, message, details: [{ field, message }] }, meta }`, with human-readable messages (shown to users as-is).
- [ ] `204` allowed for `DELETE /properties/:id/save`.

### A2. Auth

- [ ] `POST /auth/customer/otp/send` → `{ requestId, expiresInSeconds, canResendAt }`; 10-digit phone; `purpose` `login | change_phone`.
- [ ] `POST /auth/customer/otp/verify` with a **6-digit** OTP → `{ accessToken, refreshToken, expiresInSeconds, user }` for login; `{ verified, phone, phoneNormalized }` for change_phone. Accepts an optional `socialToken` (see below).
- [ ] First login creates the customer (no separate sign-up endpoint is called).
- [ ] Password: `POST /auth/customer/password/login { identifier, password }`, `PUT /me/password { password }`, `POST /auth/customer/password/forgot { phone }`, `POST /auth/customer/password/reset { phone, otp, requestId, newPassword }`.
- [ ] Google / Apple: `POST /auth/customer/oauth/google { idToken, nonce? }` and `POST /auth/customer/oauth/apple { identityToken, nonce?, name? }`.
  - Returns a session when the identity belongs to an account with a phone.
  - Otherwise returns `{ needsPhoneVerification: true, socialToken, expiresInSeconds, profile }`; the web then runs the OTP flow and passes `socialToken` to `/otp/verify`, which links the identity.
  - `503` means the provider is not configured on the server (`GOOGLE_CLIENT_IDS` / `APPLE_CLIENT_IDS` empty); `409` means the identity is linked to another account.
- [ ] Bearer auth on every customer route; expired token → **401**.
- [ ] `POST /auth/refresh { refreshToken }` → new pair (rotation OK).
- [ ] `POST /auth/logout { refreshToken }` (with Bearer) revokes.

### A3. Data the screens depend on

- [ ] `GET /me` returns the user fields listed in the contracts file, including `notificationPreferences` (5 channels), `bankDetails`, `kycStatus`, `profilePhoto`, `privacy`, `authProviders`.
- [ ] `PATCH /me` returns the **updated user** and deep-merges `notificationPreferences` per channel.
- [ ] `GET /properties` supports `type, maxPrice, bhk (CSV), amenities (CSV), verified, search, sort (relevance|price_asc|price_desc), featured, upcoming, recentlySold, limit` and returns `meta.total`.
- [ ] Property documents expose `media.*`, `specs.*`, `advantages`, `nearbyPlaces`, `highlights`, `metrics.{views, enquiries, savedCount}`, plus `isVerified`, `verification { title, legal, site }`, `offer { label, price, expiresAt } | null` (null once expired), `rating`, `assignedAdvisor { name, phone, rating, ratingCount } | null`.
- [ ] `GET /properties/:id` also opens **sold** listings (read-only).
- [ ] `GET /me/buy-enquiries` returns each enquiry with `visits[]`, `deal`, `customerStage`, `customerStageLabel`, `propertySnapshot.coverPhoto`, `nri`.
- [ ] `GET /me/visits` and `GET /me/deals` (buyer and seller rows, with `coverPhoto`).
- [ ] `GET /visits/availability` returns `days[].slots[].{time, available}` for `physical` and `virtual`; slot times are IST.
- [ ] `GET /me/sell-requests/:id/activity` returns `sellRequest, acquisition, offer, payoutSchedule, registration, metrics`; `GET /me/sell-requests/:id/documents` lists the term sheet / sale deed.
- [ ] `POST /documents` (multipart) returns a **browser-loadable `url`** for images used in `<img>`; `purpose: profile_photo` is accepted.
- [ ] `GET /content?section=faq|legal|about` with seeded items (seeded by `scripts/seed.js`, not by the GET).
- [ ] `GET /organic/page` and `GET /organic/bytes` serve the Organic page and Built Glory Bytes published from the dashboard.
- [ ] `GET /app/config` returns `support.{phone, supportEmail, whatsappUrl, telUrl}`, `versions.current`, `storeUrls`, `stats.{cities, appRating}`.
- [ ] In-app notifications (`channel: in_app`) with `title`, `message`, `isRead`, `createdAt` and a target id.

---

## Part B — former gaps

All of the contracts proposed in the first version of this document now exist in `BG-Service`. "Web" says whether the web app calls it.

| # | Feature | Backend | Web |
| --- | --- | --- | --- |
| B1 | Password login, set password, forgot / reset | `/auth/customer/password/*`, `PUT /me/password` | ✅ |
| B2 | Google / Apple sign-in | `/auth/customer/oauth/google`, `/apple` + phone linking via `socialToken` | ✅ (needs `NEXT_PUBLIC_GOOGLE_CLIENT_ID` / `NEXT_PUBLIC_APPLE_CLIENT_ID`) |
| B3 | Customer visits list | `GET /me/visits` | ✅ |
| B4 | Customer deals list | `GET /me/deals`, `/me/deals/:id`, `/me/deals/:id/documents` | ✅ |
| B5 | Deal documents (term sheet, sale deed) | `GET /me/sell-requests/:id/documents` + `GET /documents/:id/read-url` | ✅ |
| B6 | Seller confirmations | `POST /me/sell-requests/:id/payout-schedule/confirm`, `…/registration/confirm { documentsReady }` | ✅ ("Confirm Deal" still re-sends `offer-decision accepted`, which is fine) |
| B7 | Enquiry cancel reason | `PATCH /me/buy-enquiries/:id/cancel { reason }` | ✅ |
| B7 | NRI plan, country, services | `POST /buy-enquiries { nri: { plan, country, services[] } }`; shown to admins in the dashboard's NRI care data, and admin plan changes write back to the enquiry | ✅ |
| B7 | NRI call language | `POST /visits { preferredLanguage }` | ✅ |
| B7 | Remove one recent search | `DELETE /me/searches/:term` | ❌ not wired — web only lists and adds terms |
| B7 | App language | `PATCH /me { preferences: { language } }` (`en, ta, hi, kn` or the English names) | ❌ not wired — no language setting in the web UI |
| B7 | Privacy toggles | `PATCH /me { privacy: { … } }` | ✅ |
| B7 | Cancel account deletion | `DELETE /me/account-deletion` | ✅ |
| B8 | Advisor on property / enquiry / visit | `assignedAdvisor` | ✅ |
| B8 | "Legally verified" badge | `isVerified` + `verification`; set from the dashboard property page (title, legal, site checks) | ✅ |
| B8 | Photo on enquiries and deals | `propertySnapshot.coverPhoto`, `coverPhoto` on `/me/deals` rows | ✅ |
| B8 | Organic page and Built Glory Bytes | `GET /organic/page`, `/organic/bytes` | ✅ |
| B8 | Listing offer | `offer { label, price, expiresAt }`; edited on the dashboard property page | ✅ |
| B8 | Compare "Rating" row | `rating { average, count }` | ✅ |
| B8 | Visit "Seller" line | `sellerDisplayName` | ✅ |
| B8 | "18 Cities", "4.8★" | `GET /app/config` → `stats` | ✅ |
| B8 | Offer countdown | `acquisition.negotiation.deadline` is always set when an offer is sent | ✅ |
| B8 | Registration appointment | `{ date, time, office, address }` | ✅ |
| B9 | Realtime instead of polling | Socket.IO `/chat` (Bearer + CORS) exists | ❌ web still polls (chat and ticket every 10 s, unread count every 60 s) |

---

## Part C — backend behaviours the web worked around

| # | Area | Status |
| --- | --- | --- |
| C1 | CORS | ✅ `.env.example` lists `http://localhost:3000`; add the production web domain to `CORS_ORIGINS` when deploying |
| C2 | `PATCH /me` `notificationPreferences` | ✅ deep-merged per channel |
| C3 | Visit time zone | ✅ slots are parsed as `Asia/Kolkata` |
| C4 | Verified filter | ✅ `verified=true` filters on `verification.isVerified` |
| C5 | `GET /content` writing defaults | ✅ defaults are inserted by `scripts/seed.js` only |
| C6 | Profile photo upload | ✅ `purpose: profile_photo` |
| C7 | Sell submission role | ✅ a buyer is promoted to `both` on submit |
| C8 | Buy-enquiry cancel reason | ✅ `{ reason }` accepted |
| C9 | Ticket "Mark as resolved" | ✅ `resolve: true` is accepted without a message |
| C10 | Duplicate sign-in mount (`/api/signin/*` and `/api/v1/signin/*`) | Kept for the mobile app; the web does not use it |
| C11 | `GET /properties/:id` for sold listings | ✅ sold listings open read-only |

---

## Part D — security notes

1. The SMS vendor URL in `BG-Service/.env.example`, `.env.staging.example` and `.env.production.example` now uses placeholders instead of a real username and password. An older committed version contained the real password, so **rotate that password** if it has not been rotated already.
2. `.env` (MongoDB Atlas URI, AWS keys, JWT secrets, OAuth client settings) is git-ignored — keep it that way. During the frontend work the AWS **access key ID** from `.env` was printed in a local tool log (the secret key was not); rotate it if you treat key IDs as sensitive.
3. The web app stores access and refresh tokens in `localStorage` (required for Bearer auth from the browser). Keep access tokens short-lived (currently 900 s) and refresh tokens revocable.
4. Bank details: the web sends only `accountNumberLast4`. Keep the API rejecting full account numbers.
5. Uploaded files are rendered by URL. Serve them from a bucket/CDN that sets correct `Content-Type` and does not allow HTML/SVG uploads for image purposes (current allow-list: jpeg, png, webp, mp4, pdf).
6. Google / Apple ID tokens are verified against the providers' published keys (RS256, issuer, audience = configured client IDs) and each token can be used once.
