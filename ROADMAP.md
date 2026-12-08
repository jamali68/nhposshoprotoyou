# NH POS Shop — Development Roadmap

> **Status:** Security Hardening (`v18.3.0`) & Complete Bilingual Guide + Practical Examples (`v18.6.0`) completed — **Planned Features (Pending)** below queued for 1-by-1 implementation while preserving all 10 rules in [`/SECURITY_RULES.md`](./SECURITY_RULES.md).

> **Mandatory Ongoing Policy (User Guide & AI Bot Sync):**
> Har future module ya feature update ke waqt **`src/guide/`** (Bilingual User Guide) mein us module/feature ka **Step-by-Step Guide + FAQs + Real Practical Example (`exampleEn` & `exampleUr`)** update/add karna **LAZMI** hai, taake AI Smart Assistant aur User Guide har user aur owner ko sahi tariqay se samjha sakein. (`Auto-Sync Guard` bhi har naye module ke liye backup safety provide karta hai.)

---

## Planned Features & Fixes (Queued for Upcoming Development)

> **Note:** Development of these items is queued for later — do not modify unrelated existing code when implementing each item one by one.

- [x] **1. All-Modules Complete Reports Suite inside Reports Center (`src/views/ReportsView.tsx` + `src/core/` Report Engines)**
  - Sidebar mein maujood naye **Reports (رپورٹس)** section ko complete multi-module reporting hub banana hai (har report **100% Offline-First / 0 extra Firestore reads**, Date Range presets + Custom From/To dates, Search, Network/Category/Status filters, CSV Export, Print view, aur strict RBAC / Module Lock respect ke sath):
  - **Already Ready:**
    - [x] **EasyLoad Purchase Report** — Date-wise aur Network-wise (Jazz, Telenor, Zong, Ufone) Cash Paid, SIM Balance Received, 2.4% Commission, Detailed + Date-Wise Totals.
    - [x] **Expense & Income Report (آمدن اور اخراجات)** — Separate **Shop Cash**, separate **Back Cash**, aur **Merged Grand Total** Income & Expense breakdown, **User-Wise** count/amount per account + merged total, **Expense Type** breakdown, **Date-Wise** summary, Detailed Entries, CSV Export & Print.
  - **Completed All-Module Reports (15/15 Live):**
    - [x] **1.1 Daily Cash Book (Roznamcha) Report** — *Reading Source:* `dailyTransactions` (`opening`, `in`, `out`, `bill_add`, `payment`, `shift_closing`). *Details:* Date-range Opening Balance, Counter Cash Sales, Customer Recoveries (Wasooli), Wholesaler Payments, Shop Expenses (`out`), Shift Closings, aur Net Cash Flow (Detailed + Date-wise Summary).
    - [x] **1.2 Back Cash & JazzCash/Wallet Report** — *Reading Source:* `backCashTransactions` (`receiving`, `out`, `opening`, `closing`, `closing_minus`, `commission`, `transfer_to_shop`, `transfer_from_shop`). *Details:* Safe reserve inflow/outflow, JazzCash/EasyPaisa Sending & Receiving summary, Wallet Commission, Shop ↔ Back Cash transfers aur Closing Notes breakdown *(Owner/Admin & unlocked Manager RBAC)*.
    - [x] **1.3 EasyLoad Daily Sale & Commission Report** — *Reading Source:* `easyloadRecords` + `dailyTransactions`. *Details:* Har network (Jazz, Telenor, Zong, Ufone) ka Opening, Purchase, Closing, Net Load Sale (`Opening + Purchase - Closing`), aur Daily/Monthly Load Commission summary.
    - [x] **1.4 Customer Udhar Khata (Receivables) Report** — *Reading Source:* `customers` (`CustomerBill`) + `dailyTransactions` (`party_type: 'customer'`). *Details:* All / Pending Only / Paid Only filter, Total Billed, Total Received (Wasooli), Total Remaining Udhar, Customer-wise statement, Phone & Invoice lookup.
    - [x] **1.5 Wholesaler & Dealer Payables Report** — *Reading Source:* `wholesalers` (`WholesalerBill`) + `dailyTransactions` (`party_type: 'wholesaler'`). *Details:* Agency/Dealer-wise Total Purchase Billed, Total Paid, Remaining Payable, Pending vs Paid Bills, aur Supplier Payment History.
    - [x] **1.6 POS Counter Sales & Top-Selling Items Report** — *Reading Source:* POS `dailyTransactions` + `stockTransactions` + `bottleItems`. *Details:* POS invoices count, Cash vs Credit split, Item-wise Quantity Sold, Item Revenue, aur Cashier/Staff-wise billing summary.
    - [x] **1.7 Bottle Stock, Crates & Inventory Valuation Report** — *Reading Source:* `bottleItems` + `stockTransactions` (`add`, `remove`, `reverse`). *Details:* Current Stock On Hand, Low Stock (`1–5`) & Out-of-Stock (`0`) Reorder Alert list, Stock In/Out/Reverse movement history, Retail Value vs Wholesale Value & Expected Stock Profit.
    - [x] **1.8 Items Price List & Margin Sheet Report** — *Reading Source:* `bottleItems`. *Details:* Category-wise printable Price Sheet showing Retail Price (`unit_price`), Wholesale Cost (`commission_per_unit`), Salesman Rate (`salesman_price`), aur Per-Unit Margin.
    - [x] **1.9 Monthly Cash, Bachat & Expense Analytics Report** — *Reading Source:* `dailyTransactions`, `backCashTransactions`, `easyloadRecords`. *Details:* Month-by-Month comparison table of Shop Cash In, Shop Expenses, EasyLoad & Wallet Commission, aur Net Monthly Bachat *(Owner/Admin RBAC only)*.
    - [x] **1.10 Reminders & Recovery Follow-Up Report** — *Reading Source:* `reminders` (`ShopReminder`). *Details:* Pending, Overdue, Completed, aur Incomplete/Rescheduled reminders with type filter, staff target, aur remarks audit.
    - [x] **1.11 Audit, Edit History & Deleted Logs Report** — *Reading Source:* `editHistory` + `deletedHistory`. *Details:* Amount/Date changes (`old_amount → new_amount`, editor) aur Deleted/Restored records across Shop Cash, Back Cash, Customer, Wholesaler & EasyLoad *(Owner/Admin RBAC only)*.
    - [x] **1.12 Staff Activity & Counter Performance Report** — *Reading Source:* `staffAccounts` + `dailyTransactions`, `backCashTransactions`, `stockTransactions`. *Details:* Har `NH-` staff member ki shift entries count, cash handled, recoveries collected, aur stock updates *(Owner/Admin RBAC only)*.
    - [x] **1.13 Google Drive Receipt Vault Log Report** — *Reading Source:* Local receipt vault metadata. *Details:* Category-wise upload summary (Sending, Receiving, Electricity Bills, Loan Repayment banks, Wholesaler Bills) with date & amount filter *(0 extra Google Drive API calls)*.

---

## Planned Features & Fixes (Completed & Verified)

- [x] **1. Dashboard Top Greeting & Date Header Cleanup (`src/views/DashboardView.tsx`)**
  - Top line par sirf `Assalam-o-Alaikum 👋` show ho, aur us ke neechay alag line par logged-in **User Name** (e.g. `Jam Imtiaz Ali`) show ho.
  - Beech wali redundant `Date: 30 Nov 2026` line khatam ki jaye, kyunki neechay Date Picker (`< 30/11/2026 >`) aur `Today` button pehle se maujood hain.
- [x] **2. Fix `Firebase: Error (auth/internal-error)` on Google Drive Vault Sign-In (`netlify.toml`, `src/services/googleDriveVaultService.ts`, `src/views/GoogleDriveVaultView.tsx`)**
  - Google Drive Vault mein **Sign in with Google** par aanay walay `Firebase: Error (auth/internal-error)` ko fix karna (CSP `script-src`/`connect-src`/`frame-src` mein `https://*.gstatic.com` / `ssl.gstatic.com` aur `https://*.google.com` allow کر کے اور Firebase Auth `browserPopupRedirectResolver` + primary/in-memory fallback flow کے ذریعے) taake Google Sign-In 100% kaam karay aur security bhi tight rahay.
- [x] **3. Shop Admin-Only Staff Password Reveal (`src/views/StaffManagementView.tsx`, `src/context/POSContext.tsx`, `src/utils/staffPasswordVault.ts`, `firestore.rules`)**
  - **Edit Staff Account** modal aur Staff card list mein Shop Admin ko Eye button se staff ka maujooda password dekhne ki sahoolat dena taake staff ke bhoolne par Admin foran dekh kar bata sakay ya account open kar sakay (har baar naya password reset na karna paray).
  - **Security-First Design:** `staff_directory` mein kabhi plaintext password nahi jaye ga (sirf 120k PBKDF2 hash + salt rahay ga); Admin-only view ke liye password ko **AES-256-GCM encrypted** (`passwordCipher`) form mein sirf owner-restricted `shops/{shopId}/staff_accounts` mein rakha gaya hai jo sirf authenticated Shop Admin / Super Admin hi decrypt kar sakta hai.
- [x] **4. Complete Delete History, Reversal & Pre-Reversal Validation Guard (`src/context/POSContext.tsx`, `src/utils/khataReversalGuard.ts`, `src/components/AppDialogHost.tsx`, `src/views/DeletedHistoryView.tsx`)**
  - Wholesaler (`Naya Bill / Payment`) aur Customer (`Udhaar / Wasooli`) ki entries Shop Cash se delete karne par linked Khata ka **Total Bill, Ada/Received aur Baqi Balance** bhi sath hi reverse hota hai aur Restore karne par bina double hue exact balance wapas aa jata hai.
  - Poora Customer ya Wholesaler **Khata Delete** karne par ab woh bhi **Deleted Logs (90 Days)** mein `KHATA_ACCOUNT` snapshot ke sath save hota hai aur exact original ID aur balance ke sath wapas Restore ho sakta hai.
  - Unified Pre-Reversal Validation Guard (`OrphanedTransactionException`) offline aur online dono mein check karta hai; agar kisi entry ka asal Customer ya Wholesaler Khata maujood na ho to reversal foran abort hota hai, audit trail mein log hota hai aur English Notice Pop-up show hota hai.
- [x] **5. Google Drive Vault — Loan Repayment Category & Custom Bank Names (`src/views/GoogleDriveVaultView.tsx`, `src/services/googleDriveVaultService.ts`, `src/guide/userGuideUniversal.ts`)**
  - Upload category selection mein **Loan Repayment** (`قرض ادائیگی`) category add kar di gayi hai, jis ke andar default bank names **Akhuwat**, **Kashf**, **Halan** maujood hain.
  - Sath hi **`+ Add New`** button add kiya gaya hai taake har shop/customer apni marzi ka koi bhi bank/institution naam add kar sake (shop-scoped offline-first storage, bank filter pills, search, aur card/lightbox bank badge ke sath).
- [x] **6. Super Admin 90-Day Permanent Delete Archive — "Delete Entries" Sidebar Option (`src/core/permanentDeleteArchiveCore.ts`, `src/superadmin/permanentDeleteArchiveService.ts`, `src/superadmin/SuperAdminDeletedEntriesPanel.tsx`, `src/components/Sidebar.tsx`, `src/superadmin/SuperAdminView.tsx`, `src/context/POSContext.tsx`, `firestore.rules`, `firebase-blueprint.json`)**
  - Kisi bhi shop/user ki taraf se **Delete Permanently** ki gayi har entry (Shop Cash, Back Cash, Customer/Wholesaler Khata, Items, Staff Accounts, Reminders) offline-first queue ke zariye **Super Admin** ke `super_admin_deleted_entries` archive mein **90 days** ke liye safely save hoti hai (zero credentials stored, active-shop append-only rules, read/manage strictly Super Admin only).
  - Super Admin ke Sidebar mein **Delete Entries** ka dedicated option live count badge ke sath aur Super Admin Portal mein dedicated **Delete Entries** tab add kar diya gaya hai (search, shop/source/time filters, remaining days indicator, expandable details & CSV export ke sath).
- [x] **7. Dedicated Expenses Manager & Complete Income/Expense Reports (`src/core/expenseReportEngine.ts`, `src/views/ExpensesView.tsx`, `src/components/ExpenseIncomeReportSection.tsx`, `src/views/ReportsView.tsx`, `src/components/Sidebar.tsx`, `src/guide/userGuideUniversal.ts`)**
  - Sidebar mein naya **Expenses (اخراجات)** section add kar diya gaya hai jahan **Admin aur har Staff User** alag alag apna expense add kar sakta hai.
  - Form ke sab se top par **Expense Type se pehle Expense Account Category (`Shop Cash` vs `Back Cash`)** selector diya gaya hai (ek hi user dono categories select kar ke alag alag expenses add kar sakta hai) aur sath **`+ Add New Type`** custom expense category creator bhi shamil hai.
  - **Reports Center** mein mukammal **Expense & Income Report (آمدن اور اخراجات)** tab add kiya gaya hai jo har account category (**Shop Cash**, **Back Cash**) aur **Merged Grand Total** ki total income, total expense, net cash, **User-Wise** dono categories ka count/amount aur total, **Expense Type** share, **Date-Wise** summary, Detailed Entries, CSV export aur Print provide karta hai (100% offline-first / 0 extra Firestore reads).

---

## Pending Test Modules (1-by-1 Review Checklist)

> Ye tamam modules aur **v18.1.2** ke baad ki updates abhi review/testing ke liye pending hain. Aik aik kar ke check karne ke baad inhein `[x]` mark kiya jaye ga.

### A. Shop & Khata Modules (Main Store Views)
- [ ] **1. Login & Shop Registration (`src/views/LoginView.tsx`)** — Admin Login (Sign In / Create New Shop + Province/District/City selection), Staff Login (`NH-`), Live Demo button, Google OAuth & Password Reset popup.
- [ ] **2. Dashboard (`src/views/DashboardView.tsx`)** — Back Cash, Shop Cash, Pending Market Balance, Bottle Stock, Sales summary, Easyload & Commission overview, Date Filter, aur Privacy Toggle (`****`).
- [ ] **3. Daily Cash Book (`src/views/DailyCashView.tsx`)** — Rozana Opening/Closing Cash, Cash In / Cash Out entries, edit/delete logs aur history.
- [ ] **4. Back Cash Manager (`src/views/BackCashView.tsx`)** — Safe reserve cash, bank deposits, shop-to-back transfers, aur **Sticky Compact Header** (scroll par 50% compact frosted-glass bar).
- [ ] **5. EasyLoad Ledger (`src/views/EasyloadLedgerView.tsx`)** — Jazz, Telenor, Zong, Ufone opening/purchase/closing load, commission calculation, aur Smart `Unsaved Value` / `Saved Successful` button.
- [ ] **6. Bottle Stock (`src/views/BottleStockView.tsx`)** — Empty PET bottles, crates aur stock in/out transactions.
- [ ] **7. Items Price List (`src/views/ItemsPriceView.tsx`)** — Retail, wholesale aur salesman item rates.
- [ ] **8. Wholesaler Ledger (`src/views/WholesalerBillsView.tsx`)** — Agency/Wholesaler bills, Pay/New Bill buttons, **Edit Details modal**, **JPG / Binary PDF Slip / WhatsApp Share** (`src/utils/ledgerExport.ts`), History Ledger modal, aur **Sticky Compact Header**.
- [ ] **9. Customer Khata (`src/views/CustomerBillsView.tsx`)** — Customer udhaar, Raqam/Receive/New Bill/Pay buttons, **Edit Details modal**, **JPG / Binary PDF Slip / WhatsApp Share**, aur **Sticky Compact Header**.
- [ ] **10. New Sale / POS Counter (`src/views/POSSaleView.tsx`)** — Fast cart billing aur thermal receipt print (`src/components/PrintReceiptModal.tsx`).
- [ ] **11. Monthly Cash & Trends (`src/views/MonthlySummaryView.tsx`)** — Bachat profit calculator, monthly charts aur profit analytics.
- [ ] **12. 15GB Google Drive Vault (`src/views/GoogleDriveVaultView.tsx`)** — Har Admin/Staff ki personal Google Drive par Sending/Receiving/Bill receipts upload aur Grid 1x/2x/3x/List + Lightbox viewer.
- [ ] **13. Staff & Permissions (`src/views/StaffManagementView.tsx`, `src/components/Sidebar.tsx`)** — `NH-` staff accounts, role-wise (`manager`, `cashier`, `salesman`) aur user-wise Lock/Unlock controls.
- [ ] **14. Deleted Logs & Edit History (`src/views/DeletedHistoryView.tsx`, `src/views/EditHistoryLogsView.tsx`)** — Trash bin recovery, permanent delete, aur edit history audit.

### B. Super Admin Portal (`src/superadmin/SuperAdminView.tsx` — 7 Tabs)
- [ ] **15. Shops Tab** — Registered dukanon ki list, Province/District/City location, Active/Suspended toggle, Package tier & daily bypass reset, aur owner password reset.
- [ ] **16. Quota & Usage Tracker Tab** — Firebase Reads/Writes/Deletes aur Netlify Requests/Bandwidth ka Daily/Weekly/Monthly/Yearly 99% usage tracker, charts, aur calibration modal.
- [ ] **17. Modules & Packages Tab** — 3-Tier Packages (`Free` / `Basic` / `Pro`), PKR pricing + Special Offer discount, Auto-Sync Timer (`30m`/`20m`/`15m`), Shared Daily Bypass Limit, Data Update Delay (Loading Wheel), aur Global Cloud Demo Store Manager.
- [ ] **18. Geo Push & Popup Ads Studio Tab (`src/superadmin/SuperAdminPushPanel.tsx`)** — Province/District/City/Shop target kar ke Rich Push Notifications aur Seasonal/Private Popup Ads.
- [ ] **19. Diagnostics Tab** — Auth, POS, Cloud Sync aur Super Admin modules ke automated health tests.
- [ ] **20. Analytics Tab** — Platform-wide shop metrics aur database health overview.
- [ ] **21. Security Tab** — Master secret key management aur Global System Maintenance Broadcast.

### C. Profile, Backup, Sync & v18.1.2 ke Baad ki Updates (`v18.2.2` → `v18.2.4`)
- [ ] **22. Admin Profile & 14-Item Package Breakdown (`src/components/AdminProfileModal.tsx`)** — Shop/Owner profile edit aur Free/Basic/Pro packages ke Unlocked/Locked features ka comparison.
- [ ] **23. JSON Backup & Smart `.SQL` Import (`src/components/SqlImportModal.tsx`)** — JSON export/restore aur `.sql` dump import testing.
- [ ] **24. Splash & Brand Logo (`index.html`, `src/assets/nhPosLogoData.ts`, `src/components/TajLogo.tsx`)** — Slow net / offline par Base64 code-embedded logo bina text/broken icon ke load hona.
- [ ] **25. Cloud Sync, Package Timer & Bypass Counter (`v18.2.2` → `v18.2.4`)** — `Sync Now` button par pending entries ka cloud par sync hona, bypass count (`10/10` → `9/10`) kam hona, `Pro` (15m) / `Basic` (20m) / `Free` (30m) timer ka 30s loop mein na phansna, aur offline entries ka internet milte hi background (`public/sw.js`) mein sync hona.

---

## Completed & Verified Features & Fixes

### 1. Smart Dirty-State Save Button (`Unsaved Value` Green vs. `Saved Successful` Gray)
- **Status:** `Completed & Verified`
- **Screen:** Easy Load Balance Manager (`/src/views/EasyloadLedgerView.tsx` — across both **TOTAL CLOSING** and **TOTAL OPENING** tabs).
- **Implemented Behavior:**
  1. **Unsaved / Pending Changes → Green (`Unsaved Value`):** When a date has not been saved yet, or when any network balance differs from the saved record, the button displays **Green** with the text **`Unsaved Value`**.
  2. **Saved / Already Up-to-Date → Gray (`Saved Successful`):** Once the user presses Save (or opens a date whose values already match the saved record), the button immediately turns **Gray** with the text **`Saved Successful`** and disables redundant duplicate saves.
  3. **Any Value Modified → Automatically Back to Green (`Unsaved Value`):** Changing any network value (Jazz, Telenor, Zong, or Ufone) on either tab immediately switches the button back to **Green (`Unsaved Value`)**.
  4. **Reverted to Original Saved Value → Automatically Back to Gray (`Saved Successful`):** Typing back the exact same saved value immediately returns the button to **Gray (`Saved Successful`)**.

### 2. Auto-Sync Timer & Manual Bypass Sync (`Sync Now`) Reliability Audit & Fix
- **Status:** `Completed & Verified`
- **Fixes Applied:**
  - Wired `syncNowRef` into the 1-second timer and all network/visibility listeners (eliminating stale closures).
  - Added strict per-operation timeouts (7.5s SDK + automatic Direct Firestore REST API fallback with 8.5s `AbortController` timeout) and a 25-second stuck-sync watchdog + `finally` lock release so `Syncing...` can **never** get stuck.
  - Switched queue flushing to fast parallel batches (chunks of 5) and removed only entries that actually succeeded (preserving failed/new edits safely).
  - Moved full timer reset (`15m`/`30m`) and manual bypass deduction to happen **only after** sync succeeds; failed uploads automatically retry in **30 seconds** without wasting a bypass count.
  - Updated IndexedDB mirror (`bgSyncStore.ts`) and `public/sw.js` to honor the shop's live package timer (`autoSyncIntervalMinutes`) with `AbortController` timeouts.

### 3. Sticky Compact Title Bar & Back Button on Scroll (50% Shrink Frosted-Glass Effect)
- **Status:** `Completed & Verified`
- **Target Screens:**
  1. **Customer Credit Ledger** (`/src/views/CustomerBillsView.tsx`)
  2. **Wholesaler Ledger** (`/src/views/WholesalerBillsView.tsx`)
  3. **Back Cash Manager** (`/src/views/BackCashView.tsx`)
- **Implemented Behavior:**
  - Created reusable `/src/components/StickyPageHeader.tsx` that dynamically tracks the main top navbar height via `ResizeObserver` and pins the page header right underneath it (`position: sticky`).
  - At the top of the page, the full white card (`p-3.5`, `rounded-2xl`) stays identical to the original design.
  - On scroll, neither the `← Back` button nor the Page Title hides — the white bar smoothly shrinks ~50% (`py-1.5 px-2.5`) with a frosted-glass backdrop blur (`bg-white/88 backdrop-blur-md shadow-md`) and zero-jitter scroll sentinel hysteresis.

### 4. Splash Screen Logo — Instant Code-Embedded Load Priority (Zero Missing Logo / Alt-Text)
- **Status:** `Completed & Verified`
- **Implemented Behavior:**
  - Embedded the official NH POS logo (`public/icon-192.png`) directly inline as a Base64 data URI inside `/index.html` (`#pwa-splash`) AND inside `/src/assets/nhPosLogoData.ts` (used by `/src/components/TajLogo.tsx`).
  - Eliminated external network fetches for the splash and app brand logo so it paints **first** at frame 0 with 0ms delay even on slow or offline connections, followed smoothly by the text & spinner reveal.
  - Removed raw `alt="NH POS Official Logo"` rendering (using `alt=""` with accessible `role="img" aria-label="NH POS Shop"` on the wrapper) so broken image icons or clipped alt text can never appear.
