/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GuideChapter } from './types';

export const USER_GUIDE_JAZZCASH_LOAD_PACK: GuideChapter[] = [
  {
    id: 'easyload',
    moduleId: 'easyload',
    order: 16,
    group: 'jazzcash-load',
    categories: ['all', 'jazzcash-load'],
    roles: ['admin', 'manager', 'cashier'],
    actionView: 'easyload',
    titleEn: 'EasyLoad Balance Manager (Jazz, Telenor, Zong, Ufone)',
    titleUr: 'ایزی لوڈ بیلنس مینیجر (جاز، ٹیلی نار، زونگ، یوفون)',
    summaryEn:
      'Daily SIM ledger for all 4 networks — manage Opening & Closing balances, carry forward yesterday’s closing, auto-merge Daily Cash EasyLoad Purchases, and configure custom Shop Cash (default 8%) & EasyLoad (default 2.4%) commission % per date via Set Commissions.',
    summaryUr:
      'چاروں سموں (جاز، ٹیلی نار، زونگ، یوفون) کا روزانہ اوپننگ و کلوزنگ بیلنس، خودکار خریداری جمع، اور Set Commissions سے Shop Cash (ڈیفالٹ 8%) و ہر نیٹ ورک کا کمیشن % تاریخ کے مطابق سیٹ کرنے کی سہولت۔',
    whenToUseEn: 'Use every morning to verify SIM opening balances, at night to enter closing balances, or anytime Admin wants to update Shop Cash or EasyLoad commission percentages.',
    whenToUseUr: 'صبح سم اوپننگ بیلنس چیک کرنے، رات کو کلوزنگ درج کرنے، یا Admin کی طرف سے Shop Cash اور EasyLoad کمیشن % سیٹ/تبدیل کرنے کیلئے۔',
    steps: [
      {
        headingEn: 'Switch TOTAL OPENING vs TOTAL CLOSING Slider',
        headingUr: 'TOTAL OPENING اور TOTAL CLOSING ٹیب استعمال کریں',
        detailEn: 'Tap TOTAL OPENING in the morning (auto-prefills yesterday’s closing if new day) and TOTAL CLOSING at night to enter remaining SIM balances.',
        detailUr: 'صبح TOTAL OPENING اور رات کو بچنے والا بیلنس لکھنے کیلئے TOTAL CLOSING منتخب کریں۔'
      },
      {
        headingEn: 'Record Mid-Day Purchases from Daily Cash Book',
        headingUr: 'دن میں خریدا گیا لوڈ ڈیلی کیش سے درج کریں',
        detailEn: 'When you buy retailer load during the day, use EasyLoad Purchase in Daily Cash Book — it automatically uses that date’s active commission % (default 2.4%) and reverses cleanly if deleted.',
        detailUr: 'دن میں نیا لوڈ خریدنے کیلئے ڈیلی کیش بک میں EasyLoad Purchase استعمال کریں — اس تاریخ کا فعال کمیشن % (ڈیفالٹ 2.4%) خودکار لگے گا اور ڈیلیٹ پر ریورس بھی ہوگا۔'
      },
      {
        headingEn: 'Customize Rates via "Set Commissions" (Admin Only)',
        headingUr: 'Set Commissions سے Shop Cash (8%) اور EasyLoad (%) سیٹ کریں',
        detailEn: 'Open Set Commissions below the balance form to edit Shop Cash Commission (default 8%) and Jazz/Telenor/Zong/Ufone rates (default 2.4%). Choose "From Date Onward" (carries forward to future dates while past dates stay untouched), "Single Date", or "All Dates".',
        detailUr: 'نیچے Set Commissions کھول کر اوپر Shop Cash Commission (ڈیفالٹ 8%) اور نیچے چاروں نیٹ ورکس (ڈیفالٹ 2.4%) کا % لکھیں۔ آپ "From Date Onward" (آگے تمام تاریخوں پر جاری، پرانی محفوظ)، "Single Date" یا "All Dates" منتخب کر کے محفوظ کر سکتے ہیں۔'
      },
      {
        headingEn: 'Watch Smart Save Button (Green = Unsaved, Gray = Saved)',
        headingUr: 'اسمارٹ سیو بٹن (سبز = Unsaved، سرمئی = Saved)',
        detailEn: 'Green "Unsaved Value" means changes are pending; once saved it turns Gray "Saved Successfully" until you edit any number.',
        detailUr: 'سبز بٹن کا مطلب تبدیلی محفوظ ہونا باقی ہے؛ Save دباتے ہی سرمئی "Saved Successfully" ہو جائے گا۔'
      }
    ],
    exampleEn:
      'Example: On 10 Dec Admin opens Set Commissions, sets Shop Cash to 10% and Jazz to 2.3% with "From 2026-12-10 Onward". Dates 01–09 Dec keep their previous 8% / 2.4% in Dashboard & Reports, while 10 Dec and every new future date automatically continue using 10% / 2.3% until changed again!',
    exampleUr:
      'مثال: 10 دسمبر کو Admin نے Set Commissions میں Shop Cash کو 10% اور جاز کو 2.3% کر کے "From 2026-12-10 Onward" پر Save کیا۔ 1 سے 9 دسمبر تک پرانے ریٹ (8% / 2.4%) محفوظ رہیں گے جبکہ 10 دسمبر اور آگے ہر نئی تاریخ پر خودکار 10% / 2.3% لاگو اور رپورٹ میں پرنٹ ہوگا!',
    tipsEn: 'Need to adjust a single past day only? Navigate to that date, open Set Commissions, pick "Single Date", and save — all other dates stay unchanged.',
    tipsUr: 'اگر صرف کسی ایک پرانی تاریخ کا کمیشن بدلنا ہو تو اس تاریخ پر جا کر Set Commissions میں "Single Date" منتخب کریں — باقی تمام تاریخیں محفوظ رہیں گی۔',
    faqs: [
      {
        qEn: 'How is daily EasyLoad sale calculated?',
        qUr: 'روزانہ ایزی لوڈ کی سیل کیسے نکلتی ہے؟',
        aEn: 'For each network (Jazz, Telenor, Zong, Ufone): Sale = Opening Balance + Purchase (incl. that date’s commission %) - Closing Balance.',
        aUr: 'ہر نیٹ ورک کیلئے: کل سیل = اوپننگ بیلنس + خریداری (اس تاریخ کے کمیشن % سمیت) − کلوزنگ بیلنس۔'
      },
      {
        qEn: 'If I change commission from the 10th, will earlier dates change?',
        qUr: 'اگر میں 10 تاریخ سے کمیشن % تبدیل کروں تو کیا پرانی تاریخیں بدل جائیں گی؟',
        aEn: 'No! With "From Date Onward", dates before the 10th keep their previous rate forever unless you visit a past date and update it explicitly.',
        aUr: 'نہیں! "From Date Onward" منتخب کرنے پر 10 تاریخ سے پہلے کی تاریخوں پر پرانا کمیشن ہی برقرار رہے گا جب تک آپ خود اس تاریخ میں جا کر تبدیل نہ کریں۔'
      },
      {
        qEn: 'Where can I change the 8% Shop Cash Commission?',
        qUr: 'دکان کا 8% Shop Cash Commission کہاں سے تبدیل ہوتا ہے؟',
        aEn: 'Inside EasyLoad Ledger -> Set Commissions -> Shop Cash Commission (right above the 4 EasyLoad networks). Dashboard Profit Report updates automatically for the chosen date scope.',
        aUr: 'EasyLoad Ledger میں Set Commissions کھولیں — سب سے اوپر Shop Cash Commission (ڈیفالٹ 8%) موجود ہے۔ تبدیلی کے بعد ڈیش بورڈ کی Profit Report خودکار اپڈیٹ ہو جاتی ہے۔'
      }
    ],
    keywords: ['easyload', 'load', 'jazz', 'zong', 'ufone', 'telenor', 'sim', 'balance', 'commission', 'set commissions', 'shop cash commission', '8%', '2.4%', 'unsaved', 'closing', 'opening'],
    addedInVersion: '18.7.0'
  },
  {
    id: 'jazzcash_transfers',
    moduleId: 'back_cash',
    order: 17,
    group: 'jazzcash-load',
    categories: ['all', 'jazzcash-load'],
    roles: ['admin', 'manager', 'cashier'],
    actionView: 'back_cash',
    titleEn: 'JazzCash / EasyPaisa Sending, Receiving & Commission',
    titleUr: 'جاز کیش / ایزی پیسہ سینڈنگ، ریسیونگ اور کمیشن',
    summaryEn:
      'Complete workflow for JazzCash & EasyPaisa cash-in (Sending), cash-out (Receiving), separate Commission tracking, and saving TID screenshots to Google Drive Vault.',
    summaryUr:
      'جاز کیش اور ایزی پیسہ سینڈنگ، ریسیونگ، الگ کمیشن ریکارڈ اور TID اسکرین شاٹس کو گوگل ڈرائیو میں محفوظ رکھنے کا مکمل طریقہ۔',
    whenToUseEn: 'Use daily for mobile wallet sending/receiving counters alongside your karyana or mobile shop.',
    whenToUseUr: 'موبائل یا کریانہ دکان پر جاز کیش/ایزی پیسہ بھیجنے اور نکالنے کا روزانہ حساب رکھنے کیلئے استعمال کریں۔',
    steps: [
      {
        headingEn: 'Log Receiving & Out with Customer Name or TID',
        headingUr: 'گاہک کے نام اور TID کے ساتھ ریسیونگ اور آؤٹ لکھیں',
        detailEn: 'Record incoming cash (Receiving) and cash payouts (Out) in Back Cash / Daily Cash with clear customer/TID notes.',
        detailUr: 'آنے والی رقم Receiving اور دی جانے والی رقم Out میں گاہک کے نام یا TID کے ساتھ لکھیں۔'
      },
      {
        headingEn: 'Record Service Commission Separately',
        headingUr: 'کمیشن الگ خانے میں لکھیں',
        detailEn: 'Add JazzCash/EasyPaisa fee profit under Commission so wallet principal cash and earned profit never mix.',
        detailUr: 'جاز کیش یا ایزی پیسہ کا منافع الگ Commission میں لکھیں تاکہ اصل رقم اور کمیشن مکس نہ ہوں۔'
      },
      {
        headingEn: 'Save Sending/Receiving Screenshots in Google Drive Vault',
        headingUr: 'اسکرین شاٹس گوگل ڈرائیو والٹ میں محفوظ کریں',
        detailEn: 'Upload high-value transfer screenshots to 15GB Google Drive Receipt Vault for instant dispute proof.',
        detailUr: 'بڑی ٹرانزیکشن کا اسکرین شاٹ مستقل ثبوت کیلئے 15GB گوگل ڈرائیو والٹ میں اپلوڈ کریں۔'
      }
    ],
    exampleEn:
      'Example: Customer gives Rs. 20,000 cash + Rs. 200 fee for JazzCash Sending → You log Rs. 20,000 in Receiving, Rs. 200 in Commission (or separate note), and save the TID screenshot in Drive Vault under Sending.',
    exampleUr:
      'مثال: گاہک نے Rs. 20,000 جاز کیش بھیجنے کیلئے نقد دیے اور Rs. 200 فیس دی → آپ Rs. 20,000 Receiving میں، Rs. 200 Commission میں اور اسکرین شاٹ Drive Vault میں محفوظ کر لیتے ہیں۔',
    tipsEn: 'Keeping Commission separate ensures your cash drawer and wallet SIM balance always match to the exact rupee.',
    tipsUr: 'کمیشن کو اصل رقم سے الگ لکھنے سے رات کو گلے اور موبائل والٹ کا بیلنس پورا پورا ملتا ہے۔',
    faqs: [
      {
        qEn: 'How do I check today’s JazzCash commission?',
        qUr: 'آج کا جاز کیش کمیشن کیسے چیک کریں؟',
        aEn: 'Ask the Smart Assistant "JazzCash aur easyload commission batao" to see combined load & wallet commission immediately.',
        aUr: 'اسمارٹ اسسٹنٹ سے پوچھیں "جاز کیش اور ایزی لوڈ کمیشن بتاؤ" اور فوری تفصیل دیکھیں۔'
      }
    ],
    keywords: ['jazzcash', 'easypaisa', 'sending', 'receiving', 'transfer', 'tid', 'wallet', 'commission'],
    addedInVersion: '18.4.0'
  },
  {
    id: 'reports',
    moduleId: 'reports',
    order: 18,
    group: 'reports-backup',
    categories: ['all', 'jazzcash-load'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'reports',
    titleEn: 'Reports Center & EasyLoad Purchase Report (Export CSV & Print)',
    titleUr: 'رپورٹس سینٹر اور ایزی لوڈ خریداری رپورٹ (CSV اور پرنٹ)',
    summaryEn:
      'Central reporting hub in the Sidebar showing complete date-wise and network-wise EasyLoad Purchase details (Cash Paid, SIM Balance Received, exact date-wise Commission %), quick date presets, Detailed vs Date-Wise views, CSV download, and Print.',
    summaryUr:
      'سائیڈ بار میں رپورٹس کا مرکزی سیکشن جہاں ہر تاریخ اور نیٹ ورک (Jazz/Telenor/Zong/Ufone) کے مطابق ایزی لوڈ خریداری، نقد ادائیگی، اس تاریخ کا درست کمیشن %، ڈیٹیلڈ و ڈیٹ وائز ٹیبل، CSV ڈاؤن لوڈ اور پرنٹ کی سہولت موجود ہے۔',
    whenToUseEn: 'Use whenever you need to audit how much EasyLoad was purchased on each date or network, export spreadsheets, or print reports.',
    whenToUseUr: 'جب یہ چیک کرنا ہو کہ کس کس تاریخ کو کتنا ایزی لوڈ کس نیٹ ورک کا خریدا گیا، یا Excel/CSV اور پرنٹ نکالنا ہو۔',
    steps: [
      {
        headingEn: 'Open Reports from Left Sidebar',
        headingUr: 'سائیڈ بار سے Reports کھولیں',
        detailEn: 'Tap "Reports (رپورٹس)" in the sidebar to enter the central Reports Center.',
        detailUr: 'بائیں سائیڈ بار میں "Reports (رپورٹس)" پر کلک کریں۔'
      },
      {
        headingEn: 'Filter by Date Range, Network & Search',
        headingUr: 'تاریخ، نیٹ ورک اور سرچ سے فلٹر کریں',
        detailEn: 'Use All Dates / Today / Last 7 Days / This Month / Custom Dates and filter by All Networks, Jazz, Telenor, Zong, or Ufone.',
        detailUr: 'Today، Last 7 Days، This Month یا اپنی مرضی کی تاریخیں اور نیٹ ورک منتخب کریں۔'
      },
      {
        headingEn: 'Switch Detailed vs Date-Wise Totals, Export CSV or Print',
        headingUr: 'تفصیلی یا تاریخ وار سمری دیکھیں اور CSV/پرنٹ نکالیں',
        detailEn: 'Toggle between Detailed Entries (every purchase) and Date-Wise Totals (daily matrix), then tap Export CSV or Print.',
        detailUr: 'Detailed Entries یا Date-Wise Totals میں سوئچ کریں اور اوپر سے Export CSV یا Print دبائیں۔'
      }
    ],
    exampleEn:
      'Example: On 05 Dec you bought Rs. 10,000 Jazz and Rs. 5,000 Zong load. Reports -> EasyLoad Purchase Report shows: Total Cash Paid Rs. 15,000, SIM Received Rs. 15,360, Commission Rs. 360. Switch to "Date-Wise Totals" to see 05 Dec in one clean row or click Export CSV for Excel.',
    exampleUr:
      'مثال: 5 دسمبر کو آپ نے Rs. 10,000 جاز اور Rs. 5,000 زونگ خریدا۔ Reports میں فوراً کل نقد Rs. 15,000، سم بیلنس Rs. 15,360 اور کمیشن Rs. 360 نظر آئے گا — اور Date-Wise Totals یا Export CSV میں مکمل ریکارڈ نکال سکتے ہیں۔',
    tipsEn: 'Every time an EasyLoad purchase is added, edited, deleted, or restored in Daily Cash, Reports Center updates in real time.',
    tipsUr: 'ڈیلی کیش میں ایزی لوڈ خریداری شامل کرنے، بدلنے یا ڈیلیٹ کرنے پر رپورٹس سینٹر فوراً خودکار اپڈیٹ ہو جاتا ہے۔',
    faqs: [
      {
        qEn: 'Does Reports Center work offline?',
        qUr: 'کیا رپورٹس سینٹر آف لائن کام کرتا ہے؟',
        aEn: 'Yes! Reports Center computes 100% from your local offline shop records with zero extra cloud reads.',
        aUr: 'جی ہاں! تمام رپورٹس آپ کے لوکل آف لائن ڈیٹا سے بغیر کسی اضافی کلاؤڈ خرچ کے فوراً تیار ہوتی ہیں۔'
      }
    ],
    keywords: ['report', 'reports', 'easyload purchase report', 'csv', 'export', 'print', 'date wise', 'رپورٹ', 'رپورٹس'],
    addedInVersion: '18.6.0'
  }
];
