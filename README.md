# NH POS Shop — Cloud POS, Daily Cash Book, Easy Load & Khata System (`v18.3.1`)

## 🛡️ Mandatory Version-Update & Security Gate Protocol
> **IMPORTANT FOR ALL FUTURE UPDATES:**  
> Before performing any **Version Update** or production release, **always read [`/SECURITY_RULES.md`](./SECURITY_RULES.md) first**.  
> Every new update must be checked against the **10 Mandatory Rules (9 Security Invariants + 1 Minus-Sale Accounting Rule)** in [`/SECURITY_RULES.md`](./SECURITY_RULES.md) to guarantee that no existing security shield or calculation fix is broken.

---

## 🚀 Current Production Release: `v18.3.1` (Market Launch & 15-Layer Security Hardened)

### Summary of Hardened Security & Core Fixes Completed in `v18.3.0` → `v18.3.1`
1. **Zero-Trust Firestore Security Rules (`firestore.rules`):**
   - Default-deny catch-all, Super-Admin-only global settings (`platform_settings`, `shop_directory_index`, `system_settings`), tenant query isolation (`limit <= 5`), suspended-shop write freeze, immutable package/quota/role fields, monotonic daily manual sync counters, PII protection on `/users`, and permanent device revocation enforcement on `/device_trust`.
2. **Serverless Auth Token Forgery Prevention (`netlify/functions/auth.js`):**
   - `verify-password` is strictly a stateless boolean PBKDF2 verifier and never mints session tokens or elevates roles.
3. **120,000-Iteration PBKDF2-SHA256 Staff Passwords (`POSContext.tsx`, `StaffManagementView.tsx`, `firestore.rules`):**
   - All staff passwords (`nh-*`) are salted and hashed with 120,000 PBKDF2-SHA256 iterations (`v2$120000$<hex>`); plaintext staff passwords are stripped and blocked by Firestore rules.
4. **Legacy `'123456'` Default Password Backdoor Removed (`authCore.js`, `auth.js`, `authApi.ts`, `AdminProfileModal.tsx`, `POSContext.tsx`):**
   - Weak/default passwords (`123456`, `000000`, `password`, etc.) and no-salt plaintext fallbacks are permanently banned across server and client.
5. **Client Session Sealing & WebCrypto HMAC Device Trust (`deviceSecurity.ts`, `securityShield.ts`, `authApi.ts`, `superAdminService.ts`):**
   - Per-installation 256-bit Web Crypto HMAC-SHA256 signatures protect device trust records and user session state (`taj_pos_user_sig`); unverified base64 Google JWT decoding is removed; in-memory lockout mirrors block DevTools `localStorage` tampering.
6. **Private 15GB Google Drive Receipt Vault (`googleDriveVaultService.ts`, `GoogleDriveVaultView.tsx`):**
   - Public `type: 'anyone'` link sharing is removed; uploaded receipts stay private to the uploader's Drive and only share `role: 'reader'` with the verified Store Owner email (`currentShop?.owner_email`) when uploaded by staff.
7. **Serverless Perimeter Origin Firewall & Disk-Backed Anti-Replay (`authCore.js`, `auth.js`, `send-otp.js`, `api.js`):**
   - Strict `isTrustedOrigin` allowlist blocks unknown `Origin`/`Referer` headers (`403`), cross-site requests (`403`), non-JSON POST payloads (`415`), and automated CLI/bot User-Agents (`403`). Consumed nonces, OTP digests, and IP/account lockouts persist to `/tmp/.nh_pos_shield_state_v18.json`.
8. **Strict 2-Email Super Admin Lockdown & Clean Auth Modal (`authCore.js`, `superAdminService.ts`, `securityShield.ts`, `SuperAdminAuthModal.tsx`, `firestore.rules`):**
   - Super Admin access is restricted strictly to `helpgoodforyouofficial@gmail.com` and `aliimtiaz1126@gmail.com`. Pre-filled emails and clickable email hint chips are removed from `SuperAdminAuthModal.tsx`, and unverified `loginAsOwnerDirect` is disabled.
9. **Hardened CSP Headers, Tabnabbing Protection & Zero Package Vulnerabilities (`netlify.toml`, `index.html`, `public/pwa-bootstrap.js`, `ReportModal.tsx`, `package.json`):**
   - Removed `'unsafe-inline'` from `script-src` in `netlify.toml` by externalizing startup scripts to `/public/pwa-bootstrap.js`, replaced `window.open` with `rel="noopener noreferrer"` anchor links, and patched `@grpc/grpc-js` to `^1.13.6` (`0 vulnerabilities` in `bun audit`).
10. **Accurate Minus (`-`) Sale Calculation (`POSContext.tsx` & `DashboardView.tsx`):**
    - `Calculated Yesterday Sale` and `Shop Sale` (`Shop Profit (8% of Rs. ...)`) display exact negative numbers (e.g. `Rs. -8,000` or `Rs. -123,456`) instead of clamping negative sales to `0`.

---

## 📋 Quick Version-Update Checklist (For Future Releases)
1. Read [`/SECURITY_RULES.md`](./SECURITY_RULES.md) and verify all 10 invariants remain intact.
2. Bump version in `/src/utils/version.ts`, `/public/sw.js`, `/package.json`, `/netlify/functions/auth.js`, `/netlify/functions/api.js`, `/netlify.toml`, `/SECURITY_RULES.md`, and `/README.md`.
3. Run `compile_applet` (which automatically updates `dist/version.json`, `docs/version.json`, `dist/sw.js`, and `docs/sw.js`) and `lint_applet`.
