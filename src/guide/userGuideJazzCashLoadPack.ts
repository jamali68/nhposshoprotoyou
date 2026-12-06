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
      'Daily SIM ledger for all 4 networks — manage Opening & Closing balances, carry forward yesterday’s closing, auto-merge Daily Cash EasyLoad Purchases, and save cleanly with the Smart Save button.',
    summaryUr:
      'چاروں سموں (جاز، ٹیلی نار، زونگ، یوفون) کا روزانہ اوپننگ اور کلوزنگ بیلنس، کل کے بیلنس کا حوالہ، خودکار خریداری جمع اور اسمارٹ سیو بٹن۔',
    whenToUseEn: 'Use every morning to verify SIM opening balances and at night to enter closing balances so net load sale computes accurately.',
    whenToUseUr: 'صبح چاروں سموں کا اوپننگ بیلنس چیک کرنے اور رات کو کلوزنگ بیلنس درج کر کے کل سیل نکالنے کیلئے۔',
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
        detailEn: 'When you buy retailer load during the day, use EasyLoad Purchase in Daily Cash Book — it adds +2.4% balance here automatically and reverses cleanly if deleted.',
        detailUr: 'دن میں نیا لوڈ خریدنے کیلئے ڈیلی کیش بک میں EasyLoad Purchase استعمال کریں — یہاں +2.4% سم بیلنس خودکار جمع ہوگا اور ڈیلیٹ پر خودکار ریورس بھی ہوگا۔'
      },
      {
        headingEn: 'Watch Smart Save Button (Green = Unsaved, Gray = Saved)',
        headingUr: 'اسمارٹ سیو بٹن (سبز = Unsaved، سرمئی = Saved)',
        detailEn: 'Green "Unsaved Value" means changes are pending; once saved it turns Gray "Saved Successfully" until you edit any number.',
        detailUr: 'سبز بٹن کا مطلب تبدیلی محفوظ ہونا باقی ہے؛ Save دباتے ہی سرمئی "Saved Successfully" ہو جائے گا۔'
      }
    ],
    exampleEn:
      'Example: Jazz Opening = Rs. 5,000, Mid-day Purchase = Rs. 10,000 paid (adds Rs. 10,240 SIM balance), Night Closing = Rs. 3,240. Formula: Sale = 5,000 + 10,240 - 3,240 = Rs. 12,000 load sold + Rs. 240 commission earned!',
    exampleUr:
      'مثال: صبح جاز اوپننگ Rs. 5,000 تھا، دن میں Rs. 10,000 کا لوڈ خریدا (سم میں Rs. 10,240 آئے)، رات کلوزنگ Rs. 3,240 بچا → کل سیل = 5,000 + 10,240 − 3,240 = Rs. 12,000 اور کمیشن Rs. 240 نکلا!',
    tipsEn: 'Ask the Smart Assistant "Aaj ka easyload aur commission batao" anytime to see all 4 networks’ sales at once.',
    tipsUr: 'کسی بھی وقت اسمارٹ اسسٹنٹ سے پوچھیں "آج کا ایزی لوڈ اور کمیشن بتاؤ" اور چاروں نیٹ ورکس کا خلاصہ دیکھیں۔',
    faqs: [
      {
        qEn: 'How is daily EasyLoad sale calculated?',
        qUr: 'روزانہ ایزی لوڈ کی سیل کیسے نکلتی ہے؟',
        aEn: 'For each network (Jazz, Telenor, Zong, Ufone): Sale = Opening Balance + Purchase (incl. 2.4%) - Closing Balance.',
        aUr: 'ہر نیٹ ورک کیلئے: کل سیل = اوپننگ بیلنس + خریداری − کلوزنگ بیلنس۔'
      },
      {
        qEn: 'Why did the Save button turn gray?',
        qUr: 'Save بٹن سرمئی (Gray) کیوں ہو گیا؟',
        aEn: 'Gray "Saved Successfully" confirms your displayed balances already match your saved record — preventing duplicate saves.',
        aUr: 'سرمئی رنگ "Saved Successfully" کا مطلب ہے کہ اسکرین پر موجود بیلنس پہلے ہی محفوظ ہو چکا ہے۔'
      }
    ],
    keywords: ['easyload', 'load', 'jazz', 'zong', 'ufone', 'telenor', 'sim', 'balance', 'commission', 'unsaved', 'closing', 'opening'],
    addedInVersion: '18.0.0'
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
      'Central reporting hub in the Sidebar showing complete date-wise and network-wise EasyLoad Purchase details (Cash Paid, SIM Balance Received, 2.4% Commission), quick date presets, Detailed vs Date-Wise views, CSV download, and Print.',
    summaryUr:
      'سائیڈ بار میں رپورٹس کا مرکزی سیکشن جہاں ہر تاریخ اور نیٹ ورک (Jazz/Telenor/Zong/Ufone) کے مطابق ایزی لوڈ خریداری، نقد ادائیگی، 2.4% کمیشن، ڈیٹیلڈ و ڈیٹ وائز ٹیبل، CSV ڈاؤن لوڈ اور پرنٹ کی سہولت موجود ہے۔',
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
