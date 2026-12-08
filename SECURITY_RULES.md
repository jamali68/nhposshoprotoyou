# NH POS Shop — Security Constitution & Mandatory Version-Update Rules (`v18.6.3`)

> **MANDATORY PRE-RELEASE / VERSION-UPDATE GATE:**  
> Whenever the owner requests a **Version Update** (or before launching/publishing any future code change), you **MUST** read this file first and verify that none of the 9 Hardened Security Rules or the Accounting Accuracy Rule below have been weakened, bypassed, or regressed.

---

## 1. The 9 Mandatory Security Invariants (Never Regress)

### Rule #1 — Zero-Trust Firestore Security Rules (`firestore.rules` & `firebase-blueprint.json`)
- **Default-Deny Catch-All:** `match /{document=**} { allow read, write: if false; }` must remain at the top of `firestore.rules`.
- **Super Admin Exclusive Collections:** `platform_settings/*`, `platform_settings/shop_directory_index`, and `system_settings/*` must remain **write-only (and `shop_directory_index` read/write-only) for Super Admins** (`isSuperAdmin()`).
- **Anti-Scraping & Tenant Isolation:** `/shops` and `/account_registry` must never allow open unauthenticated `list` scraping; queries must be scoped (`limit <= 5`) and isolated to the owner or Super Admin.
- **Master Suspension & Quota Immutability:** Suspended shops (`status == 'suspended'` or `isSuspended == true`) are blocked from writing/deleting on `/shops/{shopId}` and all subcollections. Non-Super-Admins cannot modify billing, package, quota, or role fields, and `daily_bypass_state.usedCount` must remain strictly monotonic on the same date.
- **PII & Device Revocation Protection:** `/users/{userId}` requires authenticated access (`isSignedIn()`), and revoked devices in `/device_trust/{trustId}` (`status == 'revoked'`) can never self-unrevoke without Super Admin authorization.

### Rule #2 — Stateless `verify-password` (Zero Token Minting on Client-Supplied Hashes)
- **File:** `/netlify/functions/auth.js` (`case 'verify-password'`)
- **Invariant:** Because `verify-password` evaluates a `storedHash` and `salt` passed in the request payload, it must remain a **pure boolean PBKDF2 verification utility** (`{ success: true, mustChangePassword, isLegacy }`). It must **NEVER** mint a `sessionToken` or grant `super_admin`/`admin` privileges. Session tokens are minted ONLY by `verify-google-token` (cryptographic RS256 Google/Firebase JWT) or `verify-super-admin` (server-side `SUPER_ADMIN_SECRET_KEY`).

### Rule #3 — Staff Password Hashing (120,000-Iteration PBKDF2-SHA256 & Shop-Admin-Only AES-256-GCM Vault)
- **Files:** `/src/context/POSContext.tsx`, `/src/views/StaffManagementView.tsx`, `/src/utils/staffPasswordVault.ts`, `/firestore.rules`
- **Invariant:** Staff accounts (`nh-*`) in `staff_directory/{username}` must store **only** `password_hash` (`v2$120000$<hex>`) and `password_salt` (zero plaintext or reversible fields). In owner-restricted `shops/{shopId}/staff_accounts/{staffId}` and local storage, plaintext `password` is strictly forbidden (`!('password' in incoming())`); only `passwordHash`, `passwordSalt`, and the Shop-Admin-only AES-256-GCM encrypted `passwordCipher` (`v1:<iv>:<cipher>`) are stored so the authenticated Store Admin can reveal staff passwords via the Eye toggle.

### Rule #4 — Permanent Ban on Legacy `'123456'` Default Password & Plaintext Fallback
- **Files:** `/netlify/functions/core/authCore.js`, `/netlify/functions/auth.js`, `/src/services/authApi.ts`, `/src/components/AdminProfileModal.tsx`, `/src/context/POSContext.tsx`
- **Invariant:**
  - `BANNED_DEFAULT_PASSWORDS` (`123456`, `12345678`, `000000`, `password`, etc.) must always be rejected in both `hashPassword` and `verifyPassword`.
  - No account lacking `passwordHash`/`passwordSalt` may ever fall back to `'123456'` or plaintext comparison.
  - `AdminProfileModal.tsx` must keep the password input blank (`Optional`) unless the owner explicitly enters a new password.

### Rule #5 — Client-Side Session Sealing, Per-Install WebCrypto HMAC & Verified Google JWTs
- **Files:** `/src/services/authApi.ts`, `/src/utils/deviceSecurity.ts`, `/src/utils/securityShield.ts`, `/src/superadmin/superAdminService.ts`, `/src/context/POSContext.tsx`
- **Invariant:**
  - `verifyGoogleIdToken` in `src/services/authApi.ts` must never fall back to unverified client-side base64 JWT decoding; it must verify via the server or Google's official `https://oauth2.googleapis.com/tokeninfo` endpoint.
  - `deviceSecurity.ts` must sign device trust records and `taj_pos_user_sig` (`persistSealedUserSession` / `verifySealedUserSession`) using a per-installation 256-bit Web Crypto HMAC-SHA256 key (`_nh_pos_device_kmat_v18`), and check cloud revocation before trusting local tokens.
  - `inMemoryRateLimitMirror` and `inMemoryClientLockMirror` must stay active so clearing `localStorage` in DevTools cannot reset lockouts.
  - `nh-*` staff accounts can never hold `admin` or `super_admin` roles (`verifyStoredUserRoleIntegrity`).

### Rule #6 — Private Google Drive Receipt Vault (Zero Public `anyone` Sharing)
- **Files:** `/src/services/googleDriveVaultService.ts`, `/src/views/GoogleDriveVaultView.tsx`
- **Invariant:** Uploaded receipt screenshots must **NEVER** call `permissions.create` with `type: 'anyone'`. Files stay private to the uploader's Google Drive, and only grant a targeted `type: 'user', role: 'reader'` permission to the Store Owner's verified email (`currentShop?.owner_email`) when uploaded from a staff member's different Gmail account.

### Rule #7 — Serverless Perimeter Firewall & Disk-Backed Anti-Replay/Rate-Limit State
- **Files:** `/netlify/functions/core/authCore.js`, `/netlify/functions/auth.js`, `/netlify/functions/send-otp.js`, `/netlify/functions/api.js`
- **Invariant:**
  - `verifyRequestPerimeter(event)` and `isTrustedOrigin(origin, event)` must run at the entry of every serverless `handler(event)` (`OPTIONS`, `GET`, `POST`), blocking unknown `Origin` or `Referer` domains (`403`), cross-site `Sec-Fetch-Site` requests (`403`), non-JSON `POST` `Content-Type` (`415`), and bot/CLI User-Agents (`403`).
  - `buildSecurityHeaders` must never use wildcard `*` or reflect untrusted origins in `Access-Control-Allow-Origin`.
  - Anti-AI Proof-of-Work (`X-NH-PoW`), `X-NH-Nonce`, `X-NH-Timestamp`, `X-Requested-With: NH-POS-Client`, consumed OTP digests, and rate-limit lockouts must persist to `/tmp/.nh_pos_shield_state_v18.json` via `loadShieldStateFromDisk()` and `flushShieldStateToDisk()`.

### Rule #8 — Strict 2-Email Super Admin Allowlist & Zero UI Email Hints
- **Files:** `/netlify/functions/core/authCore.js`, `/src/superadmin/superAdminService.ts`, `/src/utils/securityShield.ts`, `/src/superadmin/SuperAdminAuthModal.tsx`, `/src/components/AdminProfileModal.tsx`, `/src/context/POSContext.tsx`, `/firestore.rules`
- **Invariant:**
  - **ONLY 2** master emails are EVER authorized as Super Admin: **`aliimtiaz1126@gmail.com`** and **`helpgoodforyouofficial@gmail.com`** — **bas ye do hi hain, aur koi bhi email (including `imtiazali11242026@gmail.com`) Super Admin nahi ho sakti**.
  - `SuperAdminAuthModal.tsx` must initialize email state as empty (`''`), set `autoComplete="off"`, and never render clickable email hint chips or pre-filled master emails.
  - `loginAsOwnerDirect` in `POSContext.tsx` must remain permanently disabled.
  - **README.md Policy:** Do NOT modify `README.md` on routine feature updates — update `README.md` ONLY when the owner explicitly requests it.

### Rule #9 — Hardened Content-Security-Policy (CSP), Reverse-Tabnabbing & Dependency Audit
- **Files:** `/netlify.toml`, `/index.html`, `/public/pwa-bootstrap.js`, `/src/components/ReportModal.tsx`, `/package.json`
- **Invariant:**
  - `netlify.toml` `Content-Security-Policy` `script-src` must **never** include `'unsafe-inline'` or `'unsafe-eval'`, and must include `frame-ancestors` and `upgrade-insecure-requests`.
  - `index.html` must keep all startup logic in external `/public/pwa-bootstrap.js` with zero inline `<script>` blocks and zero inline `onclick="..."` attributes.
  - External links (such as WhatsApp sharing in `ReportModal.tsx` and `ledgerExport.ts`) must use `<a target="_blank" rel="noopener noreferrer">` instead of raw `window.open`.
  - `bun audit` must report **0 vulnerabilities** (`@grpc/grpc-js` pinned to `^1.13.6`, `websocket-driver` pinned to `^0.8.1`, `ws` pinned to `^8.23.0` in `overrides`/`resolutions`).

---

## 2. Core Accounting & Calculation Rule (Never Regress)

### Rule #10 — Negative (Minus) Sale Display on Dashboard & Profit Summary
- **File:** `/src/context/POSContext.tsx` (`getCalculatedYesterdaySale` & `getBachatProfit`)
- **Invariant:**
  - `getCalculatedYesterdaySale(date)` must compute `const baseSale = todayStats.opening - yClosing; return baseSale + dayBeforeCommission;` without clamping negative values to `0`.
  - `getBachatProfit(date)` must compute `const calculatedShopSale = calculatedYesterdaySale - dayBeforeLoadSale - dayBeforeCommission;` without `Math.max(0, ...)`, so negative sales (e.g. `Rs. -8,000` or `Rs. -123,456`) and their 8% shop profit/loss (`Rs. -640`) are always displayed accurately on the Dashboard instead of `Rs. 0`.

---

## 3. Fast Pre-Version-Update Verification Protocol

Whenever the user asks to **update the version** (`version update kar deen`):
1. **Read `/SECURITY_RULES.md`** (this file) first.
2. **Audit recent changes** against Rules #1–#10 above to ensure no new feature or edit introduced a regression.
3. **Strict Sequential Version Increment (+1 Only, Never Skip Numbers):**
   - Always increment the patch number by **+1 in exact series** (e.g., `v18.5.0` → `v18.5.1` → `v18.5.2` → ... → `v18.5.9` → `v18.6.0`). **Never skip any version numbers** (e.g., do not jump from `.4.0` to `.5.0`).
   - Update the version consistently across:
     - `/src/utils/version.ts` (`DEFAULT_APP_VERSION`)
     - `/public/sw.js` (`SW_VERSION`)
     - `/package.json` (`"version"` — always edit via `replace_file_content`)
     - `/netlify/functions/auth.js` & `/netlify/functions/api.js` (`version`)
     - `/netlify.toml` (header version comment)
     - `/SECURITY_RULES.md` (latest release version header)
   - **README.md Rule:** Do **NOT** edit `/README.md` on routine updates — only update `/README.md` when the owner explicitly asks for it.
4. **Run verification:**
   - If `firestore.rules` changed, deploy via `fax.DeployRules`.
   - Run `bun audit` (must show `No vulnerabilities found`).
   - Run `compile_applet` (which also runs `scripts/ensure-pwa.js` to sync `sw.js` and `version.json` in `dist/` and `docs/`) and `lint_applet`.

---

## 4. Owner Authorization & Access Scope (Firebase & Repository Operations)

- **Owner-Authorized Operations:** The project owner has explicitly granted standing permission to directly update and deploy Firebase Security Rules (`firestore.rules` via Firebase deployment tools), manage Firestore schema blueprints (`firebase-blueprint.json`), and maintain application source files, Netlify functions, security configurations, and version releases in this workspace/GitHub repository whenever needed for fixes or security hardening.
- **Platform Boundary Note (Google Cloud Console APIs):** While Firebase rules deployment and workspace/code updates can be executed directly, enabling or disabling Google Cloud Platform enterprise APIs (such as `drive.googleapis.com` in Google Cloud Console) is not exposed to sandboxed development tools and requires a one-time click by the GCP project owner in Google Cloud Console.

