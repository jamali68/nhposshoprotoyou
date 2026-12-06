# NH POS Shop — Complete Modules & Functions Testing Checklist

> **Maqsad (Purpose):** Har naye update, bug fix, ya naye module ke baad website ke tamam modules aur un ke har aik function ko step-by-step verify karne ke liye Master QA Checklist — taake koi bhi function kharab ya break hone par user se pehle hum khud pakar sakein.
>
> **How to Use:**
> - **Har Update Ke Baad:** Pehle **Section 1 (5-Minute Quick Smoke Test)** lazmi check karein, phir jis module mein update ki hai us ka section + **Section 4 (Cloud Sync & Data Safety)** verify karein.
> - **Complete Audit:** Kisi bhi waqt poori app check karni ho to upar se neechay har `[ ]` box test kar ke `[x]` mark karein aur neechay **Last Verification Log** update karein.
> - **Note:** Kisi checkbox ke fail hone par us ke aage `(ISSUE: ...)` likh dein taake foran fix kiya ja sake.

---

## 1. Quick Pre-Release Smoke Test (Har Update Ke Baad Lazmi — 5 Mins)

- [ ] **App Boot & Splash Logo:** App khulne par NH POS logo turant load ho (offline/slow net par bhi koi broken icon ya alt-text na aaye).
- [ ] **Login Flow:** Admin login, `NH-` Staff login, aur Live Demo teeno bina error ke open hon.
- [ ] **Add → Edit → Delete Test:** Kam az kam aik entry add karein, edit karein, aur delete kar ke Trash (Deleted History) se restore check karein.
- [ ] **Zero Data Loss & Refresh Persistence:** Browser/App reload (`F5` / reopen) karne par nayi entries ghaib na hon aur purana cloud data miss na ho.
- [ ] **Online/Offline Sync Check:** Top bar ke Online dot par click kar ke **Sync Now** dabayein — pending queue clear ho, timer reset ho, aur koi stuck `Syncing...` na ho.
- [ ] **No Console / Build Errors:** `npm run lint` (`tsc --noEmit`) aur `npm run build` clean pass hon.

---

## 2. Authentication, Landing & Shop Setup

### 2.1 Landing Page (`src/views/LandingPageView.tsx`)
- [ ] Landing page hero, features showcase, pricing/packages cards, aur WhatsApp contact link sahi open hon.
- [ ] `Sign In`, `Create Shop`, aur `Try Live Demo` buttons sahi Login/Signup tab par le jayein.

### 2.2 Login, Registration & Demo (`src/views/LoginView.tsx`, `src/services/authApi.ts`)
- [ ] **Admin Sign In (Email/Password):** Valid credentials se login ho; galat password par clear error aur brute-force throttle/lockout kaam kare.
- [ ] **Google OAuth Sign In / Sign Up:** Google popup/redirect flow se login aur shop linking kaam kare.
- [ ] **Create New Shop (Registration):** Shop Name, Owner Name, Email, Mobile Number, Province / District / City, Address aur Strong Password validation (honeypot/bot shield ke sath) pass ho aur shop Firestore mein save ho.
- [ ] **Staff Login (`NH-`):** `NH-` username + password se staff login ho (`staff_directory` + PBKDF2 verify), aur sirf apni shop ka data load ho.
- [ ] **Live Demo Mode:** Demo button se demo banner (`Reset Demo Now`, `Exit Demo / Sign In`, countdown timer) chale aur demo changes real shops ko affect na karein.
- [ ] **Force Password Change (`src/components/ForcePasswordChangeModal.tsx`):** Temporary/weak legacy password wale user ko naya strong password set karne ka prompt aaye.
- [ ] **Shop Profile Setup (`src/components/ShopSetupModal.tsx`):** Adhoori shop details (location/phone) complete karne ka modal sahi save kare.
- [ ] **Admin Profile & Package Modal (`src/components/AdminProfileModal.tsx`):**
  - [ ] Shop Name, Owner Name, Phone, Province/District/City, Address aur Password update ho kar cloud par sync ho.
  - [ ] **14-Item Package Breakdown:** Free / Basic / Pro tiers ke Unlocked vs Locked features aur live PKR pricing/discount sahi dikhein.

---

## 3. Core Shop & Khata Modules (Main Views)

### 3.1 Dashboard (`src/views/DashboardView.tsx`)
- [ ] Top greeting (`Assalam-o-Alaikum` + logged-in User Name) aur `DateNavigator` (`< Date >` + `Today` button) sahi kaam karein.
- [ ] Live summary cards (Back Cash, Shop Cash, Pending Market Balance, Bottle Stock, Sales Summary, Easyload & Commission, Bachat) selected date ke mutabiq accurate calculate hon.
- [ ] **Privacy Toggle (`****`):** Global aur individual box Eye buttons amount hide/unhide karein.
- [ ] Locked modules par Lock badge show ho aur click par restriction dikhe.

### 3.2 Daily Cash Book (`src/views/DailyCashView.tsx`)
- [ ] **Opening Cash:** Din ka opening cash set/update ho aur pichle din se carry-over logic theek chale.
- [ ] **Cash In / Cash Out Entries:** Nayi entries add hon, `AmountInput` formatting sahi chale, aur description/suggestions memory (`suggestionMemory.ts`) kaam kare.
- [ ] **Shift Closing:** Shift closing entry aur closing cash calculation accurate ho.
- [ ] **Edit & Delete:** Kisi bhi entry ko edit karne par **Edit History Log** record ho aur delete karne par **Trash** mein jaye.

### 3.3 Back Cash Manager (`src/views/BackCashView.tsx`)
- [ ] **Sticky Compact Header (`StickyPageHeader.tsx`):** Scroll karne par header ~50% compact frosted-glass bar mein shrink ho bina jitter ke.
- [ ] **Receiving / Out / Opening / Closing / Closing Minus / Commission:** Har transaction type add, edit, aur delete ho.
- [ ] **Shop ↔ Back Cash Transfers:** `Transfer to Shop` aur `Transfer from Shop` dono ledgers (Daily Cash aur Back Cash) mein linked transaction (`linked_transfer_id`) banayein aur delete par sync rahein.
- [ ] **Closing Breakdown:** User-wise closings, prior pending, aur minus deductions accurate calculate hon.

### 3.4 EasyLoad Ledger & Purchase (`src/views/EasyloadLedgerView.tsx`, `src/core/easyloadPurchaseEngine.ts`)
- [ ] **Network Rows (Jazz, Telenor, Zong, Ufone):**
  - [ ] `TOTAL CLOSING` aur `TOTAL OPENING` dono tabs switch hon.
  - [ ] Network name ke saath selected date ki **Purchase Load Amount** (`Purchase: Rs. ...`) sahi show ho (inline `4%` commission text na ho).
  - [ ] `AmountInput` layout mobile par clean fit ho.
- [ ] **Smart Dirty-State Save Button:** Unsaved / modified values par Green **`Unsaved Value`**, save hone ya matching saved record par Gray **`Saved Successful`**, aur wapas purani value likhne par auto Gray ho.
- [ ] **Load Purchase & Commission Panel:** Purchase add karne par Daily Cash / Back Cash / Commission impact aur net load sale (`Opening + Purchase - Closing`) sahi calculate ho.
- [ ] **Custom Commission Rates:** Shop Cash aur charo networks ke custom `%` rates `from_date_onward` / specific date rule se save aur apply hon.

### 3.5 Bottle Stock & Crates (`src/views/BottleStockView.tsx`)
- [ ] Naye bottle/crate items add, edit, aur stock in/out/reverse transactions record hon.
- [ ] Low stock (`1–5`) aur out-of-stock (`0`) counts dashboard aur stock view mein match karein.
- [ ] Stock transaction history (add/remove/reverse with user name & note) sahi dikhe.

### 3.6 Items Price List (`src/views/ItemsPriceView.tsx`)
- [ ] Items catalog add, edit, search, category filter, aur delete kaam kare.
- [ ] Retail Price (`unit_price`), Wholesale Cost (`commission_per_unit`), aur Salesman Price (`salesman_price`) aur margin sahi save hon.

### 3.7 Wholesaler Ledger (`src/views/WholesalerBillsView.tsx`, `src/utils/ledgerExport.ts`)
- [ ] **Sticky Compact Header:** Scroll par smooth compact bar chale.
- [ ] **Wholesaler Accounts & Bills:** Naya bill (`New Bill`), payment (`Pay`), pending/paid status aur `remaining_balance` accurate update hon.
- [ ] **Edit Details Modal:** Supplier name, invoice, dealer number, order/supply days edit hon.
- [ ] **History Ledger Modal:** Tamam bills aur payments ki date-wise history aur receipt detail dikhe.
- [ ] **Export & Share:** **JPG Slip**, **PDF Slip**, aur **WhatsApp Share** clean generate hon.

### 3.8 Customer Khata (`src/views/CustomerBillsView.tsx`, `src/utils/ledgerExport.ts`)
- [ ] **Sticky Compact Header:** Scroll par smooth compact bar chale.
- [ ] **Customer Udhar & Wasooli:** Naya udhar bill (`New Bill`), recovery (`Receive`), partial/full payments, aur total pending market balance accurate update hon.
- [ ] **Edit Details Modal:** Customer name, phone, address, invoice, order/supply days edit hon.
- [ ] **History Ledger & Export:** **JPG Slip**, **PDF Slip**, aur **WhatsApp Share** sahi kaam karein.

### 3.9 New Sale / POS Counter (`src/views/POSSaleView.tsx`, `src/components/PrintReceiptModal.tsx`)
- [ ] Items search/tap kar ke cart mein add, quantity +/- , discount, aur total calculate ho.
- [ ] Cash sale aur Credit (Customer Udhar) sale complete karne par stock minus ho aur Daily Cash / Customer Khata update ho.
- [ ] **Thermal Receipt Print:** `PrintReceiptModal` par shop name, items, total, date/time print preview sahi aaye.

### 3.10 Monthly Cash & Trends (`src/views/MonthlySummaryView.tsx`)
- [ ] Month selector change karne par monthly Cash In, Expenses, EasyLoad/Wallet Commission, aur Net Bachat accurate calculate ho.
- [ ] Charts/summaries bina crash ya `NaN` ke render hon.

### 3.11 Reports Center (`src/views/ReportsView.tsx`)
- [ ] **EasyLoad Purchase Report:** Date presets (`Today`, `7D`, `Month`, `Last Month`, `Custom`, `All`), Network filter, Search, `Detailed` / `Date-Wise` table toggle kaam karein.
- [ ] **CSV Export & Print View:** Report CSV download aur print layout clean nikle (0 extra Firestore reads).
- [ ] RBAC aur Module Lock rules follow hon.

### 3.12 15GB Google Drive Receipt Vault (`src/views/GoogleDriveVaultView.tsx`, `src/services/googleDriveVaultService.ts`)
- [ ] **Sign in with Google:** Account chooser popup/redirect se personal Google Drive connect ho aur disconnect/reconnect kaam kare.
- [ ] **Upload & Offline Queue:** Sending / Receiving / Wholesaler Bill / Electricity Bill screenshots upload hon; offline hone par queue mein save ho kar online par auto-upload hon.
- [ ] **Views & Filters:** Grid 1x, Grid 2x, Grid 3x, List view, category/date/search filters, aur storage quota bar kaam karein.
- [ ] **Lightbox Inspector:** Image zoom (1x–3x), rotate 90°, prev/next, Open in Drive, Download, aur Delete Confirmation (Drive + local vault) kaam karein.
- [ ] **Admin Team View:** Store Admin staff members ke connected Gmail accounts aur receipts inspect kar sake.

### 3.13 Reminders & Team Alerts (`src/views/RemindersView.tsx`, `src/components/ReminderHostModal.tsx`, `src/services/reminderService.ts`)
- [ ] **Create Reminder:** 9 business types (Recovery Amount, Expired Items, Damaged Item, etc.), Instant ya Scheduled (Date + 12h AM/PM), aur Target (Specific Staff / Admin / All) save ho.
- [ ] **Bell Icon & Popup:** Due reminders aur unread replies par header Bell badge bounce ho aur click par `ReminderHostModal` open ho.
- [ ] **Complete / Incomplete Remarks:** Recipient response + remarks submit kare aur sender ko feedback dikhe.
- [ ] **Delete & Sync:** Reminder delete aur Firestore `reminders` subcollection sync sahi chale.

### 3.14 Staff Management & Permissions (`src/views/StaffManagementView.tsx`, `src/utils/staffPasswordVault.ts`)
- [ ] **Create & Edit Staff (`NH-`):** Naya staff create ho, username availability check chale, role (`manager`, `cashier`, `salesman`) aur active/inactive toggle kaam kare.
- [ ] **Admin-Only Password Reveal (Eye Button):** Shop Admin AES-256-GCM encrypted staff password decrypt kar ke dekh sake (staff directory mein plaintext password leak na ho).
- [ ] **Role-wise & User-wise RBAC Lock/Unlock:** Manager/Cashier/Salesman ya kisi khas staff ke liye module lock/unlock aur action permissions (add/edit/delete/export) cloud par save hon aur staff phone par turant enforce hon.

### 3.15 Deleted History (Trash) & Edit History Logs (`src/views/DeletedHistoryView.tsx`, `src/views/EditHistoryLogsView.tsx`)
- [ ] **Deleted Logs (Trash):** Deleted transactions/bills list hon, **Restore** karne par wapas original module mein aayein, aur **Delete Permanently** karne par clean remove hon.
- [ ] **Edit History Logs:** Har amount/date/detail edit par `old -> new`, editor badge (`Admin` / staff name), aur timestamp show ho; `Mark All Read` badge clear kare.

### 3.16 User Guide & Smart Assistant (`src/views/UserGuideView.tsx`, `src/components/SmartAssistantWidget.tsx`, `src/guide/`)
- [ ] Bilingual (English + Urdu) User Guide chapters, search, aur practical examples open hon.
- [ ] Sidebar toggle se **Smart Assistant Bot** ON/OFF ho aur offline QA answers sahi de.

---

## 4. Cloud Sync Engine, Offline Persistence, PWA & Global Shell

### 4.1 Firestore Sync & Data Integrity (`src/context/POSContext.tsx`, `src/utils/bgSyncStore.ts`, `public/sw.js`)
- [ ] **Zero Data Loss Protection:** Nayi entry/edit par local state + `localStorage` + IndexedDB mirror (`nh_pos_bg_sync_db`) update ho aur **Pending Sync Queue** mein track ho.
- [ ] **Auto-Sync & Manual Bypass (`Sync Now`):**
  - [ ] Package-based auto-sync timer (`Free: 30m`, `Basic: 20m`, `Pro: 15m`) countdown aur reset sirf successful sync par ho.
  - [ ] `Sync Now` click karne par pending entries upload hon, shared daily bypass count (`10/10 -> 9/10`) kam ho, aur `No Pending Data` par count zaya na ho.
  - [ ] Failed sync par entries queue se delete na hon aur 30s retry chale.
- [ ] **SDK + Direct REST Fallback:** Firebase SDK hang/timeout (7.5s) par automatic Firestore REST fallback (`patchFirestoreDocDirect`, `listFirestoreCollectionDirect` pagination) data miss na hone de.
- [ ] **Monotonic Pulse & Cloud Reconciliation:** Doosri device par entry hone par pulse detection + periodic/new-day reconciliation naya cloud data pull kare, bina local unsynced pending edits ko overwrite kiye.
- [ ] **Service Worker Background Sync (`public/sw.js`):** Offline edits internet aane par background mein sync hon aur `reminders` samet sab collections allowlist mein hon.

### 4.2 Backups & `.SQL` Import (`src/components/Sidebar.tsx`, `src/components/SqlImportModal.tsx`)
- [ ] **JSON Export & Restore:** Full shop JSON backup download ho aur import karne par shop data restore ho.
- [ ] **Smart `.SQL` Import:** `.sql` file parse ho kar preview aur selective import sahi kaam kare.

### 4.3 PWA, Navigation & Global Overlays (`src/App.tsx`, `src/utils/pwaUpdater.ts`, `src/components/`)
- [ ] **PWA Install & Silent Updater:** `PWAInstallBanner` / `PWAInstallGuideModal` kaam kare; app update form typing ke dauran page reload na kare aur navigation par clean apply ho.
- [ ] **Hardware Back Button:** Mobile back button pehle open modal/sidebar close kare, phir view step-back kare, aur Dashboard par double-back exit toast dikhaye.
- [ ] **PC Auto-Open Toggle (Desktop only):** Sidebar mein sirf desktop/laptop par show ho aur Windows/Browser setup helper kaam kare.
- [ ] **Global Modals & Loaders:** `Data Update Loading Wheel` (`mutationLoader`), `WhatsNewModal`, `PushNotificationHost`, `PackageExpiryNoticeHost`, aur `MaintenanceModal` clean trigger aur close hon.

---

## 5. Super Admin Portal (`src/superadmin/` — 7 Tabs)

- [ ] **Master Auth Gate (`SuperAdminAuthModal.tsx`):** Sirf authorized Master Super Admin emails + secret key verification se open ho; Gmail verify button Firestore Master rules authorize kare.
- [ ] **Tab 1 — Shops Tab:**
  - [ ] Registered shops list, search, Province/District/City location, Active/Suspended toggle kaam karein.
  - [ ] **Eye Button (Store Inspection Modal):** Admin/Owner Name, Owner Email, Mobile Number + clickable **WhatsApp icon**, Account Created Date, Active Package (`FREE`/`BASIC`/`PRO` + Trial + Start Date + End Date + Remaining Days), Shop Address, Location, Unique Shop ID, Operating Status, aur Export Full Backup sahi dikhein.
  - [ ] **Inspection Modal Reminder Sender:** `Package Expiry` / `Payment Due` quick templates, custom message, **Send App Reminder** (specific shop push), aur **WhatsApp Message** button sahi kaam karein.
  - [ ] **Password Reset Modal:** Shop owner password PBKDF2 hash se reset ho, Copy aur WhatsApp credentials share kaam kare.
  - [ ] **Per-Shop Package & Bypass Override:** Shop tier, duration preset, expiry date, aur bypass limit save aur shop par live apply hon.
- [ ] **Tab 2 — Quota & Usage Tracker Tab:** Daily/Weekly/Monthly/Yearly Firebase Reads/Writes/Deletes aur Netlify usage bars/charts aur calibration modal kaam karein.
- [ ] **Tab 3 — Modules & Packages Tab:** Global/Shop module locks, 3-Tier PKR pricing + discount offers, Auto-Sync timers, Daily bypass limits, Data update delay slider, aur Global Cloud Demo Store publish/clear kaam karein.
- [ ] **Tab 4 — Geo Push & Popup Ads Studio (`SuperAdminPushPanel.tsx`):** Province/District/City/Shop + Role targeting ke saath Rich Push Notifications aur Private/Seasonal Popup Ads launch, pause/resume, preview, aur history delete kaam karein.
- [ ] **Tab 5 — Diagnostics Tab:** Auth, POS, Sync, aur Super Admin automated health tests pass hon.
- [ ] **Tab 6 — Analytics Tab:** Platform-wide shops, active/expired counts, aur audit logs accurately load hon.
- [ ] **Tab 7 — Security Tab:** Master Secret Key update aur Global/Targeted System Maintenance Notice broadcast (presets + duration) kaam karein.

---

## 6. Security Rules & Data Protection (`firestore.rules`, `SECURITY_RULES.md`)

- [ ] **`firestore.rules` Deployment:** Rules latest hain aur `staff_directory` mein kabhi `password` / `passwordCipher` / plaintext secret write nahi hota.
- [ ] **Cross-Shop Isolation:** Aik shop ka user/staff doosri shop ka data read/write na kar sake (except Master Super Admin).
- [ ] **Input Sanitization & Role Integrity:** XSS/script payloads `sanitizeDeepPayload` se clean hon aur `localStorage` role tampering block ho.

---

## 7. Last Verification Log (Har Test Ke Baad Yahan Record Likhein)

| Date | App Version / Update | Checked Sections | Result (Pass / Issues Found) | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `2026-12-06` | `v18.6.0 (Inspect Modal + EasyLoad Purchase + Sync Engine + Rules Fix)` | `Full Code Audit (Sections 1–6) + Build + tsc --noEmit + Firestore Rules Deploy` | `Pass (1 Rule Issue Fixed & Deployed)` | `platform_settings` read rule updated for `push_broadcasts` & `popup_ads`; live browser/mobile quick checks ready for user |
