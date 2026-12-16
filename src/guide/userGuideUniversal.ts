/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GuideChapter } from './types';

export const USER_GUIDE_UNIVERSAL_CHAPTERS: GuideChapter[] = [
  {
    id: 'dashboard',
    moduleId: 'dashboard',
    order: 1,
    group: 'daily-ops',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier', 'salesman', 'user'],
    actionView: 'dashboard',
    titleEn: 'Business Dashboard & Daily Overview',
    titleUr: 'بزنس ڈیش بورڈ اور روزانہ خلاصہ',
    summaryEn:
      'Your central command screen with Dual Dashboard Mode: JazzCash & Karyana Mode (Shop Cash, Back Cash, Pending Khata, EasyLoad today vs yesterday) OR Inventory Mode (Daily/Monthly POS Sales, dynamic Automatic Profit % based on actual Sale − Purchase difference, Stock Valuation, and Expiry/Low-Stock alerts).',
    summaryUr:
      'آپ کی مین اسکرین دو موڈز کے ساتھ: جاز کیش و کریانہ موڈ (شاپ کیش، بیک کیش، باقی ادھار اور ایزی لوڈ) یا انوینٹری موڈ (روزانہ و ماہانہ POS سیل، سیل − پرچیز فرق سے خودکار منافع فیصد %، اسٹاک مالیت اور ایکسپائری/کم اسٹاک الرٹس)۔',
    whenToUseEn: 'Open every morning to review your opening position and at night before closing the counter.',
    whenToUseUr: 'صبح دکان کھولتے وقت اور رات کو بند کرنے سے پہلے تمام کھاتوں کا مجموعی جائزہ لینے کیلئے استعمال کریں۔',
    steps: [
      {
        headingEn: 'Check Today’s Live Summary Cards (or Switch Dashboard Mode)',
        headingUr: 'آج کے لائیو سمری کارڈز چیک کریں (یا ڈیش بورڈ موڈ بدلیں)',
        detailEn: 'Review Shop Cash, Back Cash, Pending Customer Udhar, Wholesaler Payable, and Stock levels right at the top — or switch to Inventory Mode for automatic dynamic Profit %, 30-day sales trends, and expiry alerts.',
        detailUr: 'سب سے اوپر دکان کا کیش، بیک کیش، کسٹمر ادھار، ہول سیلر بقایا اور اسٹاک کی صورتحال دیکھیں — یا انوینٹری موڈ میں روزانہ خودکار منافع %، 30 دن کے ٹرینڈز اور ایکسپائری الرٹس دیکھیں۔'
      },
      {
        headingEn: 'Inspect EasyLoad Today vs Yesterday',
        headingUr: 'آج اور کل کا ایزی لوڈ موازنہ دیکھیں',
        detailEn: 'Compare Jazz, Telenor, Zong, and Ufone load purchases and net daily sales side-by-side.',
        detailUr: 'جاز، ٹیلی نار، زونگ اور یوفون کی آج کی خریداری اور کل کی سیل آمنے سامنے چیک کریں۔'
      },
      {
        headingEn: 'Use Date Filter & Privacy Eye Toggle',
        headingUr: 'تاریخ فلٹر اور پرائیویسی آئیکون استعمال کریں',
        detailEn: 'Pick any past date in the top bar to inspect historical totals, or tap the Eye icon to mask amounts when customers are nearby.',
        detailUr: 'اوپر بار سے کسی بھی پرانی تاریخ کا ریکارڈ دیکھیں یا کاؤنٹر پر رقم چھپانے کیلئے آنکھ (Privacy) کا بٹن دبائیں۔'
      }
    ],
    exampleEn:
      'Example: On 05 Dec, Dashboard shows Shop Cash Rs. 28,500, Customer Pending Rs. 14,200, and Jazz Load Purchase Rs. 10,240. In Inventory Mode, if today’s POS net sales are Rs. 1,000 with Rs. 100 real profit, it automatically displays "10% of Rs. 1,000: Rs. 100" without any fixed percentage.',
    exampleUr:
      'مثال: جاز کیش موڈ میں 5 دسمبر کا شاپ کیش اور ایزی لوڈ سامنے آتا ہے، جبکہ انوینٹری موڈ میں اگر آج Rs. 1,000 کی سیل پر Rs. 100 اصل بچت ہوئی تو خودکار "10% of Rs. 1,000: Rs. 100" نظر آتا ہے — کوئی فکس فیصد نہیں۔',
    tipsEn: 'NH POS Shop saves every entry offline first — you can run your entire shop without internet and sync automatically when online.',
    tipsUr: 'این ایچ پی او ایس شاپ پہلے آف لائن ڈیٹا محفوظ کرتا ہے — انٹرنیٹ نہ بھی ہو تو پوری دکان بلا رکاوٹ چلائیں۔',
    faqs: [
      {
        qEn: 'Does NH POS Shop work without internet?',
        qUr: 'کیا این ایچ پی او ایس بغیر انٹرنیٹ کے چلتا ہے؟',
        aEn: 'Yes! All billing, cash book, khata, stock, reports, and the Smart Assistant work 100% offline using your device’s local storage.',
        aUr: 'جی ہاں! بلنگ، کیش بک، کھاتہ، اسٹاک، رپورٹس اور اسمارٹ اسسٹنٹ 100 فیصد آف لائن لوکل ڈیٹا پر چلتے ہیں۔'
      },
      {
        qEn: 'How do I hide sensitive amounts on screen?',
        qUr: 'اسکرین پر حساس رقم کیسے چھپائیں؟',
        aEn: 'Tap the Privacy Eye icon in the top header to replace amounts with **** while customers stand at the counter.',
        aUr: 'اوپر ہیڈر بار میں آنکھ (Privacy Eye) کے آئیکون پر کلک کریں تو تمام رقم **** میں چھپ جائے گی۔'
      }
    ],
    keywords: ['home', 'overview', 'dashboard', 'dual mode', 'inventory mode', 'summary', 'offline', 'privacy', 'date filter', 'example'],
    addedInVersion: '18.9.0'
  },
  {
    id: 'daily_cash',
    moduleId: 'daily_cash',
    order: 2,
    group: 'daily-ops',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier'],
    actionView: 'daily_cash',
    titleEn: 'Daily Cash Book (Roznamcha), Shift Closing & Load Purchase',
    titleUr: 'روزانہ کیش بک (روزنامچہ)، شفٹ کلوزنگ اور لوڈ خریداری',
    summaryEn:
      'Record morning Opening Cash, counter Cash In, shop expenses (Cash Out), EasyLoad Purchases (using your configured date-wise commission %, default 2.4%, with auto-reversal on delete), Back Cash transfers, and multi-shift Shift Closing.',
    summaryUr:
      'صبح کا اوپننگ کیش، کیش ان، دکان کے اخراجات (کیش آؤٹ)، ایزی لوڈ خریداری (آپ کے سیٹ کردہ کمیشن %، ڈیفالٹ 2.4% اور ڈیلیٹ پر خودکار ریورس)، بیک کیش ٹرانسفر اور شفٹ کلوزنگ کا مکمل روزنامچہ۔',
    whenToUseEn: 'Use throughout the day for every rupee entering or leaving the shop cash drawer, purchasing EasyLoad balance, or closing a shift.',
    whenToUseUr: 'پورا دن گلے میں آنے یا جانے والے ہر روپے، ایزی لوڈ خریدنے اور شفٹ کلوزنگ کے وقت استعمال کریں۔',
    steps: [
      {
        headingEn: 'Set Morning Opening Cash',
        headingUr: 'صبح کا اوپننگ کیش درج کریں',
        detailEn: 'Enter drawer starting cash (or carry forward Yesterday Closing Cash). If yesterday’s shift closing was missed, the smart prompt lets you close it in 1 tap.',
        detailUr: 'صبح گلے میں موجود رقم درج کریں یا کل کا کلوزنگ کیش آگے لائیں۔ اگر کل کی کلوزنگ رہ گئی ہو تو اسمارٹ پاپ اپ سے فوراً مکمل کریں۔'
      },
      {
        headingEn: 'Log Cash In, Cash Out & EasyLoad Purchase',
        headingUr: 'کیش ان، خرچہ اور ایزی لوڈ خریداری درج کریں',
        detailEn: 'Tap Cash In for sales, Cash Out for expenses, or EasyLoad Purchase to buy Jazz/Telenor/Zong/Ufone load (automatically deducts cash & adds SIM balance with that date’s commission %; deleting reverses both!).',
        detailUr: 'سیل کیلئے Cash In، خرچے کیلئے Cash Out، اور لوڈ خریدنے کیلئے EasyLoad Purchase استعمال کریں (کیش سے رقم نکلے گی اور سم میں اس تاریخ کے سیٹ کمیشن % سمیت لوڈ جمع ہوگا — ڈیلیٹ کرنے پر دونوں خودکار ریورس ہو جائیں گے)۔'
      },
      {
        headingEn: 'Close Shift & Match Drawer Cash',
        headingUr: 'شفٹ کلوزنگ اور گنتی مکمل کریں',
        detailEn: 'Use Shift Closing to enter physical cash counted at shift change or night closing; multi-user shifts automatically compute per-shift net sale.',
        detailUr: 'شفٹ تبدیلی یا رات کو گلے میں موجود اصل نقد گن کر Shift Closing درج کریں — نظام ہر شفٹ کی خالص سیل خودکار نکال دے گا۔'
      }
    ],
    exampleEn:
      'Example: Morning Opening = Rs. 5,000. You buy Rs. 10,000 Jazz Load via EasyLoad Purchase → Daily Cash Out logs Rs. 10,000, Jazz SIM gets Rs. 10,240 (+Rs. 240 commission). If entered by mistake and deleted, Daily Cash AND Dashboard Jazz Purchase both reverse back by Rs. 10,240 automatically!',
    exampleUr:
      'مثال: صبح اوپننگ Rs. 5,000 تھی۔ آپ نے Rs. 10,000 کا جاز لوڈ خریدا → کیش بک میں Rs. 10,000 آؤٹ درج ہوگا اور جاز سم بیلنس میں Rs. 10,240 (Rs. 240 کمیشن سمیت) جمع ہوگا۔ اگر غلطی سے ڈل جائے اور آپ ڈیلیٹ کریں تو کیش بک اور ڈیش بورڈ دونوں سے خودکار ریورس ہو جائے گا۔',
    tipsEn: 'Always write clear descriptions (e.g., "Tea & Milk", "Shop Electricity Bill") so monthly summaries and the Smart Assistant stay accurate.',
    tipsUr: 'ہر انٹری کے ساتھ واضح تفصیل لکھیں تاکہ ماہانہ خلاصہ اور اسمارٹ اسسٹنٹ بالکل درست جواب دیں۔',
    faqs: [
      {
        qEn: 'What happens if I delete an EasyLoad Purchase entry from Daily Cash?',
        qUr: 'اگر ڈیلی کیش سے ایزی لوڈ خریداری کی انٹری ڈیلیٹ کر دیں تو کیا ہوتا ہے؟',
        aEn: 'Both the Shop Cash Out entry AND the Dashboard / EasyLoad Ledger purchase & commission reverse automatically to keep all numbers 100% accurate.',
        aUr: 'دکان کے کیش آؤٹ کے ساتھ ڈیش بورڈ اور ایزی لوڈ کھاتہ سے اس نیٹ ورک کی خریداری اور کمیشن بھی خودکار ریورس ہو جاتا ہے۔'
      },
      {
        qEn: 'How do I check today’s total cash sales?',
        qUr: 'آج کی کل کیش سیل کیسے دیکھیں؟',
        aEn: 'Open Daily Cash Book or ask the Smart Assistant "Aaj ki sale kitni hui?" for an instant offline summary.',
        aUr: 'ڈیلی کیش بک کھولیں یا اسمارٹ اسسٹنٹ سے پوچھیں "آج کی سیل کتنی ہوئی؟" فوراً جواب ملے گا۔'
      }
    ],
    keywords: ['cash', 'roznamcha', 'daily cash', 'cashbook', 'expense', 'kharcha', 'opening', 'closing', 'shift', 'easyload purchase', 'reverse'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'back_cash',
    moduleId: 'back_cash',
    order: 3,
    group: 'daily-ops',
    categories: ['all', 'jazzcash-load'],
    roles: ['admin', 'manager'],
    actionView: 'back_cash',
    titleEn: 'Back Cash Manager (Safe Reserve, Wallet & Denomination Closing)',
    titleUr: 'بیک کیش مینیجر (محفوظ کیش، والٹ اور نوٹوں کی کلوزنگ)',
    summaryEn:
      'Track owner safe cash, JazzCash/EasyPaisa/bank Receiving & Out, daily service Commissions, Closing & Closing-Minus currency note counts, and linked Shop ↔ Back Cash transfers.',
    summaryUr:
      'مالک کا محفوظ بیک کیش، جاز کیش/ایزی پیسہ/بینک ریسیونگ اور آؤٹ، روزانہ کمیشن، کلوزنگ و مائنس کلوزنگ اور دکان کے گلے کے ساتھ لنکڈ ٹرانسفرز۔',
    whenToUseEn: 'Use whenever moving surplus cash from counter to safe, handing change back to counter, logging JazzCash/bank transactions, or counting notes at night.',
    whenToUseUr: 'جب کاؤنٹر سے اضافی رقم محفوظ کرنی ہو، جاز کیش/بینک کا حساب لکھنا ہو یا رات کو نوٹ گن کر کلوزنگ کرنی ہو۔',
    steps: [
      {
        headingEn: 'Record Receiving, Out & Commission',
        headingUr: 'ریسیونگ، آؤٹ اور کمیشن درج کریں',
        detailEn: 'Choose Receiving for incoming cash/bank funds, Out for payouts, or Commission for JazzCash/service profit.',
        detailUr: 'آنے والی رقم Receiving میں، ادائیگی Out میں اور کمائی Commission میں درج کریں۔'
      },
      {
        headingEn: 'Transfer Cash Between Safe & Counter',
        headingUr: 'بیک کیش اور دکان کے درمیان ٹرانسفر',
        detailEn: 'Use Transfer to Shop or Transfer from Shop — a single entry updates BOTH Back Cash and Daily Cash automatically (and deleting one deletes its linked pair).',
        detailUr: 'Transfer to Shop یا Transfer from Shop استعمال کریں — ایک کلک پر دونوں کھاتے برابر رہتے ہیں اور ایک ڈیلیٹ کرنے پر دوسرا بھی صاف ہو جاتا ہے۔'
      },
      {
        headingEn: 'Log Closing & Currency Note Breakdown',
        headingUr: 'نوٹوں کی گنتی سے کلوزنگ کریں',
        detailEn: 'Record Closing or Closing Minus entries to match physical safe cash against computed closing.',
        detailUr: 'سیف میں موجود نوٹوں کے مطابق Closing یا Closing Minus درج کر کے اصل بیلنس میچ کریں۔'
      }
    ],
    exampleEn:
      'Example: Counter has Rs. 40,000 extra cash at 3 PM. You log "Transfer to Back Cash" Rs. 40,000 → Shop Cash decreases by Rs. 40,000 AND Back Cash increases by Rs. 40,000 automatically with zero double work.',
    exampleUr:
      'مثال: سہ پہر کو گلے میں Rs. 40,000 اضافی ہو جائیں تو "Transfer to Back Cash" میں Rs. 40,000 لکھیں → دکان کے کیش سے 40,000 کم ہو کر بیک کیش میں خودکار جمع ہو جائیں گے۔',
    tipsEn: 'Back Cash owner reserves are protected by RBAC — staff/cashiers cannot query owner Back Cash balances via the Smart Assistant.',
    tipsUr: 'بیک کیش کا ریکارڈ محفوظ ہے — عام عملہ اسمارٹ اسسٹنٹ سے مالک کا بیک کیش بیلنس نہیں دیکھ سکتا۔',
    faqs: [
      {
        qEn: 'Can cashiers see Back Cash totals?',
        qUr: 'کیا کیشیئر بیک کیش دیکھ سکتا ہے؟',
        aEn: 'No, unless explicitly unlocked by the Store Admin. By default Back Cash owner reserves are restricted to Admin/Owner.',
        aUr: 'نہیں، جب تک ایڈمن خود پرمیشن نہ دے، بیک کیش صرف مالک/ایڈمن کیلئے محفوظ رہتا ہے۔'
      }
    ],
    keywords: ['back cash', 'safe', 'vault', 'reserve', 'bank', 'transfer', 'commission', 'receiving', 'closing minus'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'pos',
    moduleId: 'pos',
    order: 4,
    group: 'daily-ops',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'pos',
    titleEn: 'New Sale (POS Billing Counter & Thermal Receipt)',
    titleUr: 'نئی سیل (پی او ایس بلنگ کاؤنٹر اور تھرمل رسید)',
    summaryEn:
      'Fast counter checkout with product search, cart quantity +/- controls, live stock cap check, automatic Daily Cash & stock deduction, and thermal receipt printing.',
    summaryUr:
      'تیز رفتار کاؤنٹر بلنگ، آئٹم سرچ، کارٹ میں مقدار کم/زیادہ، دستیاب اسٹاک چیک، خودکار کیش انٹری، اسٹاک کٹوتی اور تھرمل رسید پرنٹنگ۔',
    whenToUseEn: 'Use at the counter whenever a customer buys karyana items or beverages and needs a fast itemized bill or printed receipt.',
    whenToUseUr: 'جب گاہک متعدد اشیاء خریدے اور فوری بل یا پرنٹ رسید دینی ہو تو پی او ایس کاؤنٹر استعمال کریں۔',
    steps: [
      {
        headingEn: 'Add Items from Catalog to Cart',
        headingUr: 'فہرست سے اشیاء کارٹ میں شامل کریں',
        detailEn: 'Tap items with available stock (> 0) or search by name; adjust quantities inside the cart (never exceeds available stock).',
        detailUr: 'اسٹاک میں موجود اشیاء پر کلک کر کے کارٹ میں ڈالیں اور مقدار سیٹ کریں۔'
      },
      {
        headingEn: 'Complete Sale & Deduct Stock',
        headingUr: 'بل مکمل کریں اور اسٹاک کٹوتی کریں',
        detailEn: 'Tap Complete Sale — it records the total in Daily Cash Book and automatically deducts sold quantities from Bottle/Item Stock.',
        detailUr: 'Complete Sale دبائیں — کل رقم خودکار ڈیلی کیش بک میں شامل ہوگی اور فروخت شدہ مقدار اسٹاک سے کم ہو جائے گی۔'
      },
      {
        headingEn: 'Print Thermal Receipt',
        headingUr: 'تھرمل رسید پرنٹ کریں',
        detailEn: 'Print or save a clean itemized receipt immediately from the Print Receipt modal.',
        detailUr: 'پرنٹ رسید موڈل سے فوراً صاف ستھری بل رسید پرنٹ کریں۔'
      }
    ],
    exampleEn:
      'Example: Customer buys 2 packs of Sugar (Rs. 160 each) + 1 Cooking Oil 1L (Rs. 550). Cart totals Rs. 870. Pressing Complete Sale adds Rs. 870 to Today’s Daily Cash In, deducts 2 Sugar + 1 Oil from Stock, and opens the printable Rs. 870 receipt.',
    exampleUr:
      'مثال: گاہک نے 2 پیکٹ چینی (160×2 = 320) اور 1 لیٹر آئل (550) لیا۔ کل بل Rs. 870 بنا۔ Complete Sale دباتے ہی Rs. 870 ڈیلی کیش ان میں شامل، اسٹاک سے 2 چینی و 1 آئل کم، اور پرنٹ رسید تیار ہو جائے گی۔',
    tipsEn: 'Keep Items Price List and Bottle Stock updated so POS billing takes under 5 seconds per customer.',
    tipsUr: 'پرائس لسٹ اور اسٹاک اپڈیٹ رکھیں تاکہ ہر گاہک کا بل 5 سیکنڈ میں بن جائے۔',
    faqs: [
      {
        qEn: 'Why can’t I add an item to the POS cart?',
        qUr: 'کوئی آئٹم پی او ایس کارٹ میں ایڈ کیوں نہیں ہو رہا؟',
        aEn: 'Items with 0 stock cannot be added to POS cart. Add stock via Bottle Stock -> Stock In first.',
        aUr: 'جس آئٹم کا اسٹاک 0 ہو وہ کارٹ میں شامل نہیں ہوتا — پہلے بوتل اسٹاک میں Stock In سے مال شامل کریں۔'
      }
    ],
    keywords: ['pos', 'sale', 'billing', 'cart', 'receipt', 'counter', 'invoice', 'print', 'thermal'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'monthly_summary',
    moduleId: 'monthly_summary',
    order: 5,
    group: 'reports-backup',
    categories: ['all'],
    roles: ['admin'],
    actionView: 'monthly_summary',
    titleEn: 'Monthly Cash, Trends & Bachat (Profit) Analytics',
    titleUr: 'ماہانہ خلاصہ، ٹرینڈز اور بچت (منافع) کیلکولیٹر',
    summaryEn:
      'Owner-only financial report combining monthly cash inflows, expenses, EasyLoad sales & commission, shop margin, and Net Bachat trends.',
    summaryUr:
      'صرف مالک/ایڈمن کیلئے ماہانہ آمدنی، اخراجات، ایزی لوڈ سیل و کمیشن، دکان کے مارجن اور خالص بچت (منافع) کا مکمل گرافیکل تجزیہ۔',
    whenToUseEn: 'Use weekly or at month-end to measure true shop profitability and compare expenses against income.',
    whenToUseUr: 'ہفتہ وار یا مہینے کے آخر میں دکان کا اصل منافع اور اخراجات کا جائزہ لینے کیلئے استعمال کریں۔',
    steps: [
      {
        headingEn: 'Pick Month or Date Comparison',
        headingUr: 'مہینہ منتخب کریں',
        detailEn: 'Select any month to view daily bar/line trends and total Cash In vs Cash Out.',
        detailUr: 'موجودہ یا کسی بھی پچھلے مہینے کا انتخاب کر کے روزانہ آمدن اور خرچ کا موازنہ دیکھیں۔'
      },
      {
        headingEn: 'Review Net Bachat Breakdown',
        headingUr: 'خالص بچت کی تفصیل چیک کریں',
        detailEn: 'See Shop Sale Bachat + EasyLoad Sale Bachat + Commission Bachat combined into Total Net Bachat.',
        detailUr: 'دکان کی بچت، ایزی لوڈ بچت اور کمیشن بچت کو ملا کر مجموعی خالص منافع ایک نظر میں دیکھیں۔'
      }
    ],
    exampleEn:
      'Example: In a month, Shop Cash In = Rs. 450,000, Expenses = Rs. 35,000, EasyLoad + Wallet Commission = Rs. 14,500. Net Monthly Summary displays exact cash margin and combined Total Net Bachat in one Owner-only dashboard.',
    exampleUr:
      'مثال: پورے مہینے میں کیش ان Rs. 450,000، اخراجات Rs. 35,000 اور ایزی لوڈ/والٹ کمیشن Rs. 14,500 رہا — ماہانہ خلاصہ آپ کو فوراً خالص بچت اور منافع کی مکمل تصویر دکھاتا ہے۔',
    tipsEn: 'This report is strictly Owner-only. Staff accounts cannot view Monthly Summary or query profit figures from the Smart Assistant.',
    tipsUr: 'یہ رپورٹ صرف مالک کیلئے ہے۔ عملہ نہ یہ اسکرین دیکھ سکتا ہے اور نہ اسسٹنٹ سے منافع پوچھ سکتا ہے۔',
    faqs: [
      {
        qEn: 'Why can’t my cashier see Monthly Profit?',
        qUr: 'کیشیئر کو ماہانہ منافع کیوں نظر نہیں آتا؟',
        aEn: 'For business privacy, profit and monthly expense reports are locked to Owner/Admin accounts by default.',
        aUr: 'کاروباری رازداری کیلئے منافع اور ماہانہ اخراجات صرف مالک/ایڈمن اکاؤنٹ تک محدود ہیں۔'
      }
    ],
    keywords: ['monthly', 'summary', 'profit', 'bachat', 'munafa', 'report', 'trends', 'analytics'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'google_drive_vault',
    moduleId: 'google_drive_vault',
    order: 6,
    group: 'reports-backup',
    categories: ['all', 'jazzcash-load', 'wholesale'],
    roles: ['admin', 'manager'],
    actionView: 'google_drive_vault',
    titleEn: '15GB Google Drive Receipt Vault (Main & Sub-Categories + Date Picker)',
    titleUr: '15 جی بی گوگل ڈرائیو رسید والٹ (کیٹیگری، سب کیٹیگری اور ڈیٹ پکر)',
    summaryEn:
      'Save JazzCash/EasyPaisa Sending & Receiving screenshots, Bill Payments, EasyLoad, and Loan Repayment receipts privately inside your personal 15GB Google Drive — featuring a unified "+ Add Category / Sub" panel to create custom Main Categories OR Sub-Categories inside ANY existing category, a clear formatted Date Picker, Offline Upload Queue, and 1x/2x/3x/List gallery with Fullscreen Lightbox zoom.',
    summaryUr:
      'جاز کیش سینڈنگ/ریسیونگ اسکرین شاٹس، بل ادائیگی، ایزی لوڈ اور قرض ادائیگی (Loan Repayment) کی رسیدیں اپنے ذاتی 15GB گوگل ڈرائیو میں محفوظ کریں — ایک ہی "+ Add Category / Sub" پینل سے نئی مین کیٹیگری یا کسی بھی کیٹیگری کے اندر سب کیٹیگری (جیسے نئے بینک نام) بنائیں، واضح Date Picker سے فلٹر کریں اور فل اسکرین زوم میں دیکھیں۔',
    whenToUseEn: 'Use whenever you want permanent cloud photo proof of money transfers, supplier/electricity bills, or loan installments organized by category, sub-category, and date without filling up phone storage.',
    whenToUseUr: 'جب بھی جاز کیش، سپلائر/بجلی بل یا قرض کی قسط (Loan Repayment) کے اسکرین شاٹس فون میموری بھرے بغیر کیٹیگری، سب کیٹیگری اور تاریخ کے ساتھ مستقل محفوظ کرنے ہوں۔',
    steps: [
      {
        headingEn: '1. Connect Your Google Account (Personal 15GB Drive)',
        headingUr: '1. اپنا گوگل اکاؤنٹ کنیکٹ کریں (ذاتی 15GB ڈرائیو)',
        detailEn: 'Tap Sign in with Google once to create your private NH POS Receipts folder inside your own Google Drive. If internet is offline, screenshots queue locally and auto-upload once online.',
        detailUr: 'ایک بار گوگل سائن ان کریں — آپ کے اپنے گوگل ڈرائیو میں محفوظ رسید فولڈر بن جائے گا۔ انٹرنیٹ نہ ہونے پر رسید آف لائن کیو میں محفوظ ہو کر نیٹ آتے ہی خودکار اپلوڈ ہو جاتی ہے۔'
      },
      {
        headingEn: '2. Create Main Categories OR Sub-Categories via "+ Add Category / Sub"',
        headingUr: '2. "+ Add Category / Sub" سے مین کیٹیگری یا سب کیٹیگری بنائیں',
        detailEn: 'Tap "+ Add Category / Sub" in either the Filter Bar or Upload Modal. Choose "Main Category" to create a brand-new category, OR switch to "Sub-Category", pick ANY existing or custom Parent Category (e.g., Loan Repayment, Bill Payment, Sending, Receiving, EasyLoad, Other), and add custom sub-categories (like new bank names alongside Akhuwat, Kashf, Halan) from one unified place.',
        detailUr: 'فلٹر بار یا اپلوڈ فارم میں "+ Add Category / Sub" دبائیں۔ نئی مین کیٹیگری بنانے کیلئے "Main Category" چنیں، یا "Sub-Category" منتخب کر کے کسی بھی پہلے سے موجود یا نئی کیٹیگری (مثلاً Loan Repayment، Bill Payment، Sending، وغیرہ) کے اندر نئی سب کیٹیگری یا بینک کا نام شامل کریں۔'
      },
      {
        headingEn: '3. Upload Receipt with Category, Sub-Category, Amount & Clear Date Picker',
        headingUr: '3. کیٹیگری، سب کیٹیگری، رقم اور واضح Date Picker کے ساتھ اپلوڈ کریں',
        detailEn: 'Select or capture the receipt screenshot, pick Category and Sub-Category (if any), enter Party Name, Amount, optional TID/Note, and check the formatted Date Picker (shows calendar icon + readable date like 15 Dec 2026 on mobile & desktop), then upload.',
        detailUr: 'اسکرین شاٹ منتخب کریں، کیٹیگری اور سب کیٹیگری چنیں، پارٹی کا نام، رقم، TID/نوٹ اور Date Picker میں واضح تاریخ (جیسے 15 Dec 2026) چیک کر کے اپلوڈ کریں۔'
      },
      {
        headingEn: '4. Filter by Category, Sub-Category, Date Picker & Inspect in Lightbox Zoom',
        headingUr: '4. کیٹیگری، سب کیٹیگری، تاریخ فلٹر اور فل اسکرین زوم استعمال کریں',
        detailEn: 'Filter receipts by Category, Sub-Category, Staff, Search, or tap the formatted Date Picker box (with "All" badge when unfiltered and "Clear Date" button when filtered). Switch between 1x, 2x, 3x, or List view and tap any receipt for Lightbox Zoom & Rotate.',
        detailUr: 'کیٹیگری، سب کیٹیگری، اسٹاف، سرچ یا اوپر موجود واضح Date Picker باکس سے رسیدیں فلٹر کریں، 1x/2x/3x/List ویو بدلیں اور کسی بھی رسید پر کلک کر کے فل اسکرین زوم/روٹیٹ میں TID صاف پڑھیں۔'
      }
    ],
    exampleEn:
      'Example: To add "NRSP Bank" under Loan Repayment or "LESCO" under Bill Payment, tap "+ Add Category / Sub" → switch to "Sub-Category" → pick Loan Repayment (or Bill Payment) as Parent Category → type the name and tap Add. It instantly appears in both the Upload form and Filter bar, and custom sub-categories sync across team receipts.',
    exampleUr:
      'مثال: اگر Loan Repayment میں "NRSP Bank" یا Bill Payment میں "LESCO" شامل کرنا ہو تو "+ Add Category / Sub" دبائیں → "Sub-Category" منتخب کریں → Parent Category میں Loan Repayment یا Bill Payment چنیں → نام لکھ کر Add کر دیں۔ یہ فوراً اپلوڈ فارم اور فلٹر بار دونوں میں نظر آ جائے گا۔',
    tipsEn: 'Your screenshots stay strictly inside YOUR own 15GB Google Drive — never stored on shared servers. Default Loan Repayment banks (Akhuwat, Kashf, Halan) are protected, while any custom Main or Sub-Category you add can be removed anytime with its × button.',
    tipsUr: 'آپ کے تمام اسکرین شاٹس صرف آپ کے ذاتی 15GB گوگل ڈرائیو میں محفوظ رہتے ہیں۔ ڈیفالٹ بینک (Akhuwat، Kashf، Halan) محفوظ رہتے ہیں جبکہ آپ کی بنائی گئی کسٹم کیٹیگری یا سب کیٹیگری کسی بھی وقت × بٹن سے ہٹائی جا سکتی ہے۔',
    faqs: [
      {
        qEn: 'How do I add a custom Main Category or Sub-Category (like a new bank under Loan Repayment)?',
        qUr: 'نئی مین کیٹیگری یا کسی کیٹیگری کے اندر سب کیٹیگری (مثلاً Loan Repayment میں نیا بینک) کیسے بنائیں؟',
        aEn: 'Tap "+ Add Category / Sub" (available in both the main Filter Bar and the Upload Modal). Pick "Main Category" for a new top-level category, or pick "Sub-Category", select the Parent Category (such as Loan Repayment, Bill Payment, Sending, etc.), enter the name, and click Add.',
        aUr: 'فلٹر بار یا Upload Modal میں "+ Add Category / Sub" بٹن دبائیں۔ نئی مین کیٹیگری کیلئے "Main Category" اور کسی موجودہ کیٹیگری کے اندر سب کیٹیگری (مثلاً Loan Repayment میں نیا بینک) شامل کرنے کیلئے "Sub-Category" منتخب کریں، Parent Category چنیں، نام لکھیں اور Add دبائیں۔'
      },
      {
        qEn: 'How does the Date Picker work on mobile?',
        qUr: 'موبائل پر Date Picker کیسے کام کرتا ہے؟',
        aEn: 'Both the Filter Bar and Upload Modal date boxes clearly display a calendar icon and formatted date (e.g., 15 Dec 2026) — tap anywhere on the box to open your phone’s calendar, and tap "Clear Date" in the Filter Bar to view all dates again.',
        aUr: 'فلٹر بار اور اپلوڈ فارم دونوں کے Date Picker باکس میں کیلنڈر آئیکون کے ساتھ صاف تاریخ (مثلاً 15 Dec 2026) نظر آتی ہے۔ باکس پر ٹیپ کرنے سے کیلنڈر کھل جاتا ہے اور فلٹر ہٹانے کیلئے "Clear Date" بٹن موجود ہے۔'
      },
      {
        qEn: 'What if Google Drive Vault shows Locked?',
        qUr: 'اگر گوگل ڈرائیو والٹ لاک (Locked) نظر آئے تو؟',
        aEn: 'Google Drive Vault depends on your active shop package. Contact Super Admin / Software Provider to enable it on your plan.',
        aUr: 'یہ فیچر آپ کے پیکج پر منحصر ہے۔ ان لاک کروانے کیلئے سپر ایڈمن / سافٹ ویئر پرووائیڈر سے رابطہ کریں۔'
      }
    ],
    keywords: ['google drive', 'vault', 'screenshot', 'ss', 'receipt', 'photo', '15gb', 'proof', 'electricity', 'loan repayment', 'akhuwat', 'kashf', 'halan', 'bank', 'add category', 'sub category', 'subcategory', 'date picker'],
    addedInVersion: '18.9.0'
  },
  {
    id: 'reminders',
    moduleId: 'reminders',
    order: 7,
    group: 'daily-ops',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'reminders',
    titleEn: 'Reminders & Scheduled Push Alerts',
    titleUr: 'ریمائنڈر اور پش الرٹس',
    summaryEn:
      'Set Instant or Scheduled reminders for payment recovery, damaged/expired items, or staff follow-ups with target user selection and Complete/Incomplete remarks.',
    summaryUr:
      'ادھار وصولی، خراب/ایکسپائر آئٹمز یا عملے کے کاموں کیلئے فوری یا وقت کے مطابق پش الرٹ ریمائنڈر اور Complete/Incomplete ریمارکس۔',
    whenToUseEn: 'Use whenever a customer promises payment on a future date or you want to assign a task alert to yourself or a staff member.',
    whenToUseUr: 'جب کوئی گاہک کسی تاریخ کو ادائیگی کا وعدہ کرے یا عملے کو کوئی اہم کام یاد دلانا ہو۔',
    steps: [
      {
        headingEn: 'Create Instant or Scheduled Reminder',
        headingUr: 'فوری یا شیڈولڈ ریمائنڈر بنائیں',
        detailEn: 'Choose Reminder Type (e.g. Recovery Amount), enter message, select Instant or date/time, and assign to Self, Specific Staff, or All.',
        detailUr: 'ریمائنڈر کی قسم (مثلاً Recovery Amount)، پیغام، تاریخ/وقت اور خود یا متعلقہ عملے کا نام منتخب کریں۔'
      },
      {
        headingEn: 'Mark Complete or Incomplete with Remarks',
        headingUr: 'مکمل یا نامکمل اسٹیٹس اپڈیٹ کریں',
        detailEn: 'When the alert pops up, mark it Completed or Incomplete with a short remark (e.g. "Promised next Monday").',
        detailUr: 'الرٹ آنے پر کام پورا ہونے کی صورت میں Complete یا وجہ لکھ کر Incomplete مارک کریں۔'
      }
    ],
    exampleEn:
      'Example: Customer Haji Akram promises Rs. 8,000 on Friday at 4:00 PM. You create a Recovery reminder for Friday 04:00 PM assigned to Cashier. At 4:00 PM, NH POS rings/pushes a notification straight on screen.',
    exampleUr:
      'مثال: حاجی اکرم نے جمعہ شام 4 بجے Rs. 8,000 دینے کا وعدہ کیا۔ آپ جمعہ 4:00 PM کا Recovery ریمائنڈر کیشیئر کے نام سیٹ کر دیتے ہیں — ٹھیک 4 بجے اسکرین پر پش الرٹ آ جائے گا۔',
    tipsEn: 'Ask the Smart Assistant "Pending reminders dikhao" anytime to view all due tasks in 1 second.',
    tipsUr: 'کسی بھی وقت اسمارٹ اسسٹنٹ سے پوچھیں "پینڈنگ ریمائنڈرز دکھاؤ" اور فوری لسٹ دیکھیں۔',
    faqs: [
      {
        qEn: 'How do I receive notifications on my phone?',
        qUr: 'موبائل پر نوٹیفکیشن کیسے آن کریں؟',
        aEn: 'Tap "Enable Phone Alerts" at the bottom of the left sidebar and allow browser notifications.',
        aUr: 'سائیڈ بار کے نیچے "Enable Phone Alerts" بٹن دبائیں اور نوٹیفکیشن کی اجازت دیں۔'
      }
    ],
    keywords: ['reminder', 'alert', 'notification', 'task', 'due', 'follow up', 'yaad dahani', 'push'],
    addedInVersion: '18.3.0'
  },
  {
    id: 'deleted_history',
    moduleId: 'deleted_history',
    order: 8,
    group: 'reports-backup',
    categories: ['all'],
    roles: ['admin', 'manager'],
    actionView: 'deleted_history',
    titleEn: 'Deleted Logs (90-Day Trash) & Restore',
    titleUr: 'ڈیلیٹ شدہ ریکارڈز (90 دن ٹریش) اور بحالی',
    summaryEn:
      'Safety bin holding deleted Shop Cash, Back Cash, Customer, Wholesaler, and EasyLoad Purchase entries for 90 days so accidental deletions can be restored to any date.',
    summaryUr:
      '90 دن کا محفوظ ٹریش بن جہاں ڈیلیٹ ہونے والی کیش، بیک کیش، کسٹمر، ہول سیلر اور ایزی لوڈ خریداری کی انٹریز رہتی ہیں اور کسی بھی تاریخ پر واپس بحال ہو سکتی ہیں۔',
    whenToUseEn: 'Use whenever an entry was deleted by mistake and needs to be restored, or to check who deleted a record.',
    whenToUseUr: 'جب کوئی انٹری غلطی سے ڈیلیٹ ہو جائے اور واپس لانی ہو یا دیکھنا ہو کہ کس نے ڈیلیٹ کیا۔',
    steps: [
      {
        headingEn: 'Inspect Source Badge & Timestamp',
        headingUr: 'ڈیلیٹ ریکارڈ اور وقت چیک کریں',
        detailEn: 'Latest deletions appear at the top with Shop Cash, Back Cash, Customer, or Wholesaler tags and deleter role.',
        detailUr: 'تازہ ترین ڈیلیٹ انٹریز سب سے اوپر سیکشن بیج اور ڈیلیٹ کرنے والے کے نام/رول کے ساتھ نظر آتی ہیں۔'
      },
      {
        headingEn: 'Restore to Original or Custom Date',
        headingUr: 'پرانی یا نئی تاریخ پر بحال (Restore) کریں',
        detailEn: 'Tap Restore, confirm or adjust the target date, and the entry returns cleanly (including re-applying khata/EasyLoad balances!).',
        detailUr: 'Restore دبائیں اور تاریخ کنفرم کریں — انٹری کھاتے اور ایزی لوڈ سمیت دوبارہ بحال ہو جائے گی۔'
      },
      {
        headingEn: 'Permanent Delete & 90-Day Super Admin Safety Archive',
        headingUr: 'مستقل ڈیلیٹ اور سپر ایڈمن کا 90 دن کا محفوظ آرکائیو',
        detailEn: 'If any entry is Permanently Deleted, it is cleared from the shop trash bin but safely archived in Super Admin’s "Delete Entries" sidebar panel for 90 days for support & verification.',
        detailUr: 'اگر کوئی انٹری Permanent Delete کر دی جائے تو وہ دکان کے ٹریش سے ختم ہو کر 90 دن کیلئے سپر ایڈمن کے Delete Entries آرکائیو میں محفوظ رہتی ہے۔'
      }
    ],
    exampleEn:
      'Example: Cashier accidentally deletes a Rs. 5,000 Jazz EasyLoad Purchase. In Deleted Logs, tapping Restore puts Rs. 5,000 back into Daily Cash AND automatically restores Rs. 5,120 SIM balance + Rs. 120 commission on the chosen date. Even if a shop user clicks Permanent Delete, Super Admin can still verify the record in "Delete Entries" for 90 days.',
    exampleUr:
      'مثال: غلطی سے Rs. 5,000 جاز ایزی لوڈ خریداری ڈیلیٹ ہو گئی۔ Deleted Logs میں Restore دباتے ہی Rs. 5,000 ڈیلی کیش میں اور Rs. 5,120 لوڈ + Rs. 120 کمیشن دوبارہ ایزی لوڈ کھاتے میں واپس آ جائیں گے۔ اگر کوئی Permanent Delete بھی کر دے تو سپر ایڈمن کے Delete Entries سیکشن میں 90 دن تک ریکارڈ محفوظ رہتا ہے۔',
    tipsEn: 'Deleted items are excluded from all live totals and Smart Assistant answers so your calculations stay 100% clean.',
    tipsUr: 'ڈیلیٹ شدہ ریکارڈز کسی بھی لائیو ٹوٹل یا اسمارٹ اسسٹنٹ کے جواب میں شامل نہیں ہوتے۔',
    faqs: [
      {
        qEn: 'Do deleted records affect today’s sales total?',
        qUr: 'کیا ڈیلیٹ شدہ انٹریز آج کی سیل میں شامل ہوتی ہیں؟',
        aEn: 'No. Deleted records are completely excluded from cash totals, khata balances, and Smart Assistant reports.',
        aUr: 'نہیں، ڈیلیٹ شدہ ریکارڈز سیل، کھاتہ اور اسمارٹ اسسٹنٹ کے حساب میں بالکل شامل نہیں ہوتے۔'
      },
      {
        qEn: 'What happens if someone clicks Permanent Delete by mistake?',
        qUr: 'اگر کوئی غلطی سے Permanent Delete دبا دے تو کیا ریکارڈ بالکل غائب ہو جاتا ہے؟',
        aEn: 'It disappears from the shop immediately, while an encrypted audit copy stays archived in Super Admin’s "Delete Entries" panel for 90 days so Super Admin can look up the details if the shop asks.',
        aUr: 'دکان سے انٹری فوراً ختم ہو جاتی ہے، لیکن اس کا ریکارڈ 90 دن تک سپر ایڈمن کے Delete Entries آپشن میں محفوظ رہتا ہے تاکہ دکاندار کے پوچھنے پر تفصیل بتائی جا سکے۔'
      }
    ],
    keywords: ['delete', 'trash', 'restore', 'audit', 'logs', 'history', 'permanent delete', 'delete entries', 'super admin archive', '90 days'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'edit_logs',
    moduleId: 'edit_logs',
    order: 9,
    group: 'reports-backup',
    categories: ['all'],
    roles: ['admin', 'manager'],
    actionView: 'edit_logs',
    titleEn: 'Edit History Logs (Amount & Date Audit Trail)',
    titleUr: 'ایڈٹ ہسٹری لاگز (رقم اور تاریخ تبدیلی کا آڈٹ)',
    summaryEn:
      'Automatic tamper-proof audit log recording every amount or date change in Shop Cash or Back Cash, showing Old Amount → New Amount, editor name, and timestamp.',
    summaryUr:
      'شاپ کیش یا بیک کیش میں رقم یا تاریخ کی ہر تبدیلی کا خودکار آڈٹ ریکارڈ: پرانی رقم ← نئی رقم، بدلنے والے کا نام اور وقت۔',
    whenToUseEn: 'Use to audit why a cash amount changed or verify staff edits made during a busy shift.',
    whenToUseUr: 'جب یہ چیک کرنا ہو کہ کسی انٹری کی رقم یا تاریخ کس نے اور کتنی تبدیل کی۔',
    steps: [
      {
        headingEn: 'Check Unread Edit Alerts',
        headingUr: 'نئے ایڈٹ الرٹس چیک کریں',
        detailEn: 'Open Edit History Logs to see highlighted unread changes with Old Amount vs New Amount clearly compared.',
        detailUr: 'Edit History Logs کھول کر بغیر پڑھی گئی تمام تبدیلیاں پرانی اور نئی رقم کے فرق کے ساتھ دیکھیں۔'
      },
      {
        headingEn: 'Mark Edits Reviewed',
        headingUr: 'ایڈٹ چیک کر کے کلئیر کریں',
        detailEn: 'Tap Mark All as Read once you have verified the changes with your cashier or manager.',
        detailUr: 'عملے سے تصدیق کے بعد Mark All as Read دبا کر الرٹس کلئیر کر دیں۔'
      }
    ],
    exampleEn:
      'Example: A cashier first saves "Tea Expense" as Rs. 200 and later edits it to Rs. 350. Edit History Logs immediately records: Old Amount Rs. 200 → New Amount Rs. 350, Edited by Cashier, with exact time.',
    exampleUr:
      'مثال: کیشیئر نے پہلے چائے کا خرچہ Rs. 200 لکھا اور بعد میں بدل کر Rs. 350 کر دیا۔ Edit History Logs میں فوراً پرانی رقم Rs. 200 ← نئی رقم Rs. 350 وقت اور نام سمیت محفوظ ہو جائے گی۔',
    tipsEn: 'Even if a staff member corrects an entry multiple times, every step stays visible in Edit History for full owner transparency.',
    tipsUr: 'عملہ جتنی بار بھی رقم بدلے، مالک کی مکمل تسلی کیلئے ہر تبدیلی کا ریکارڈ محفوظ رہتا ہے۔',
    faqs: [
      {
        qEn: 'Can someone edit an amount without leaving a log?',
        qUr: 'کیا کوئی رقم تبدیل کر کے لاگ چھپا سکتا ہے؟',
        aEn: 'No. Every amount or date modification automatically writes an audit entry into Edit History Logs.',
        aUr: 'نہیں۔ رقم یا تاریخ کی ہر تبدیلی خودکار طریقے سے Edit History Logs میں ریکارڈ ہوتی ہے۔'
      }
    ],
    keywords: ['edit log', 'edit history', 'audit', 'old amount', 'new amount', 'tamper', 'changed'],
    addedInVersion: '18.1.0'
  },
  {
    id: 'backup_sync_guide',
    moduleId: 'dashboard',
    order: 10,
    group: 'reports-backup',
    categories: ['all'],
    roles: ['admin'],
    actionView: 'dashboard',
    titleEn: 'Cloud Sync, Offline Storage, JSON Backup & Smart SQL Import',
    titleUr: 'کلاؤڈ سنک، آف لائن سیو، JSON بیک اپ اور اسمارٹ SQL امپورٹ',
    summaryEn:
      'Understand how NH POS saves data offline first, auto-syncs per your package timer (15m/20m/30m), uses the shared Sync Now bypass counter, and lets Owners export JSON backups or import .sql files.',
    summaryUr:
      'سمجھیں کہ NH POS پہلے آف لائن محفوظ کیسے ہوتا ہے، پیکج ٹائمر (15/20/30 منٹ) سے آٹو سنک کیسے چلتا ہے، Sync Now بائی پاس کیسے کام کرتا ہے اور JSON بیک اپ یا .sql فائل کیسے امپورٹ کی جاتی ہے۔',
    whenToUseEn: 'Use whenever taking a manual safety backup before changing devices, importing an old SQL database, or checking cloud sync status.',
    whenToUseUr: 'نئے موبائل/کمپیوٹر پر شفٹ ہوتے وقت JSON بیک اپ لینے، پرانا .sql ڈیٹا لانے یا کلاؤڈ سنک چیک کرنے کیلئے۔',
    steps: [
      {
        headingEn: 'Check Cloud Sync Card in Sidebar or Top Header',
        headingUr: 'سائیڈ بار یا اوپر ہیڈر میں سنک اسٹیٹس دیکھیں',
        detailEn: 'Green "Synced" means all local records match Cloud. Red "Pending" entries stay safe offline and auto-upload on the next timer cycle or internet reconnect.',
        detailUr: 'سبز Synced کا مطلب ڈیٹا کلاؤڈ پر محفوظ ہے۔ لال Pending انٹریز ڈیوائس پر محفوظ رہتی ہیں اور انٹرنیٹ آتے ہی یا ٹائمر پر اپلوڈ ہو جاتی ہیں۔'
      },
      {
        headingEn: 'Use "Sync Now" Shared Bypass Carefully',
        headingUr: 'فوری اپلوڈ کیلئے Sync Now استعمال کریں',
        detailEn: 'Auto-sync cycles are Unlimited. Manual "Sync Now" uses your shop’s shared daily bypass quota (10 Free / 50 Basic / higher Pro).',
        detailUr: 'آٹو سنک لامحدود (Unlimited) چلتا ہے۔ فوری Sync Now دبانے پر آپ کے پیکج کا روزانہ بائی پاس کاؤنٹ استعمال ہوتا ہے۔'
      },
      {
        headingEn: 'Export JSON Backup or Run Smart SQL Import',
        headingUr: 'JSON بیک اپ یا SQL امپورٹ استعمال کریں',
        detailEn: 'Open Sidebar -> Data Backup & Restore to download a full JSON backup, restore a JSON file, or convert & import a legacy .sql file.',
        detailUr: 'سائیڈ بار میں Data Backup & Restore کھول کر پورا JSON بیک اپ ڈاؤن لوڈ کریں، ری اسٹور کریں یا پرانی .sql فائل امپورٹ کریں۔'
      }
    ],
    exampleEn:
      'Example: Your shop loses Wi-Fi for 4 hours while billing 60 customers. All 60 bills save offline instantly on your device. When Wi-Fi returns, Background Sync uploads those 60 bills automatically — and you can also download a JSON backup file anytime.',
    exampleUr:
      'مثال: اگر دکان کا انٹرنیٹ 4 گھنٹے بند رہے اور آپ 60 بل بنائیں، تو تمام 60 بل فوراً آف لائن محفوظ ہو جائیں گے۔ نیٹ آتے ہی تمام بل خودکار کلاؤڈ پر سنک ہو جائیں گے، اور آپ چاہیں تو JSON بیک اپ بھی سیو کر سکتے ہیں۔',
    tipsEn: 'Data Backup, Restore, and SQL Import are visible ONLY to Store Owners/Admins — staff cannot download or overwrite shop backups.',
    tipsUr: 'JSON بیک اپ، ری اسٹور اور SQL امپورٹ صرف دکان کے مالک/ایڈمن کو نظر آتے ہیں، عملے کو نہیں۔',
    faqs: [
      {
        qEn: 'Will I lose data if I close the browser while offline?',
        qUr: 'آف لائن حالت میں ایپ بند کرنے سے ڈیٹا ضائع تو نہیں ہوگا؟',
        aEn: 'No! Every entry is immediately written to local storage and IndexedDB before any cloud sync happens.',
        aUr: 'بالکل نہیں! ہر انٹری پہلے آپ کی ڈیوائس کی لوکل میموری اور IndexedDB میں محفوظ ہو جاتی ہے۔'
      }
    ],
    keywords: ['backup', 'restore', 'json', 'sql', 'import', 'sync', 'cloud', 'bypass', 'offline', 'timer'],
    addedInVersion: '18.4.0'
  },
  {
    id: 'smart_bot_guide',
    moduleId: 'user_guide',
    order: 11,
    group: 'daily-ops',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier', 'salesman', 'user'],
    actionView: 'user_guide',
    titleEn: 'How to Use NH POS Smart AI Assistant (Offline Rs. 0 Bot)',
    titleUr: 'NH POS اسمارٹ AI اسسٹنٹ استعمال کرنے کا طریقہ',
    summaryEn:
      'Tap the bottom-right green Robot button anytime to ask live questions in English, Roman Urdu, or Urdu about your shop’s sales, khata, wholesalers, EasyLoad/JazzCash, stock, or how to use any module — 100% offline with 0 extra server cost.',
    summaryUr:
      'نیچے دائیں کونے میں سبز روبوٹ بٹن دبا کر انگریزی، رومن اردو یا اردو میں اپنی دکان کی سیل، کھاتہ، ہول سیلر، ایزی لوڈ، اسٹاک یا کسی بھی فیچر کا طریقہ پوچھیں — 100% آف لائن اور بالکل مفت۔',
    whenToUseEn: 'Use whenever you want an instant balance lookup, customer check, or step-by-step help without switching screens.',
    whenToUseUr: 'جب اسکرین بدلے بغیر فوری حساب، گاہک کا بقایا یا کسی آپشن کا طریقہ پوچھنا ہو۔',
    steps: [
      {
        headingEn: 'Tap the Floating Green Robot or 1-Tap Chips',
        headingUr: 'سبز روبوٹ بٹن یا فوری بٹن (Chips) دبائیں',
        detailEn: 'Open chat from the bottom-right FAB and tap quick chips like "Pending Khata", "Today’s Sale", "EasyLoad & JazzCash", or "Low Stock".',
        detailUr: 'روبوٹ بٹن دبا کر چیٹ کھولیں اور فوری بٹن جیسے Pending Khata یا Today’s Sale پر کلک کریں۔'
      },
      {
        headingEn: 'Ask Naturally in English, Roman Urdu, or اردو',
        headingUr: 'اپنی زبان میں سیدھا سوال لکھیں',
        detailEn: 'Switch EN/اردو or Light/Dark mode in the chat header anytime, and tap "Open Screen" inside bot replies to jump straight to that ledger.',
        detailUr: 'ہیڈر سے EN/اردو یا لائٹ/ڈارک تھیم بدلیں اور بوٹ کے جواب میں موجود Open Screen لنک سے سیدھا اس سیکشن میں جائیں۔'
      },
      {
        headingEn: 'Turn Bot ON/OFF Anytime',
        headingUr: 'بوٹ کو کسی بھی وقت آن/آف کریں',
        detailEn: 'Use the OFF button in the chat header, the User Guide switch, or the AI Assistant toggle in Sidebar.',
        detailUr: 'چیٹ ہیڈر میں OFF بٹن، یوزر گائیڈ یا سائیڈ بار سوئچ سے بوٹ کو جب چاہیں آن یا آف کریں۔'
      }
    ],
    exampleEn:
      'Example Questions You Can Ask:\n• "Aaj ki sale aur wasooli batao"\n• "Inventory profit aur percentage batao" / "Expired items dikhao"\n• "Kis se paise lene hain?" / "Ali ka khata dikhao"\n• "Bill #105 check karo"\n• "Expense edit kaise karein?"\n• "Google Drive Vault mein sub category kaise banayein?"\n• "EasyLoad aur JazzCash commission batao"',
    exampleUr:
      'مثال کے طور پر آپ یہ سوالات پوچھ سکتے ہیں:\n• "آج کی سیل اور وصولی بتاؤ"\n• "انوینٹری منافع اور فیصد بتاؤ" / "ایکسپائر آئٹمز دکھاؤ"\n• "کس سے پیسے لینے ہیں؟" / "علی کا کھاتہ دکھاؤ"\n• "Bill #105 چیک کرو"\n• "خرچہ ایڈٹ کیسے کریں؟"\n• "گوگل ڈرائیو والٹ میں سب کیٹیگری کیسے بنائیں؟"\n• "ایزی لوڈ اور جاز کیش کمیشن بتاؤ"',
    tipsEn: 'Your shop’s data never leaves your device when chatting with the bot, and staff roles automatically hide Owner-only totals like Profit, Inventory Margin & Back Cash.',
    tipsUr: 'بوٹ سے بات کرتے وقت آپ کا ڈیٹا ڈیوائس سے باہر نہیں جاتا اور عملے سے مالک کا منافع، انوینٹری مارجن و بیک کیش محفوظ رہتا ہے۔',
    faqs: [
      {
        qEn: 'Does using the AI Assistant cost money or cloud quota?',
        qUr: 'کیا AI اسسٹنٹ استعمال کرنے سے کوئی کلاؤڈ کوٹہ یا پیسے لگتے ہیں؟',
        aEn: 'Zero cost! It runs 100% locally in your browser from your offline database and built-in User Guide.',
        aUr: 'بالکل مفت (Rs. 0)! یہ 100 فیصد آپ کے لوکل آف لائن ڈیٹا اور بلٹ ان یوزر گائیڈ سے چلتا ہے۔'
      }
    ],
    keywords: ['ai', 'bot', 'assistant', 'chatbot', 'help', 'how to use', 'guide', 'robot', 'inventory profit', 'سوال', 'مدد'],
    addedInVersion: '18.9.0'
  },
  {
    id: 'expenses',
    moduleId: 'expenses',
    order: 12,
    group: 'daily-ops',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier', 'salesman', 'user'],
    actionView: 'expenses',
    titleEn: 'Expenses Manager (Modern UI, Edit & Delete) & Income/Expense Reports',
    titleUr: 'اخراجات منیجر (جدید UI، ایڈٹ/ڈیلیٹ) اور آمدن و اخراجات رپورٹس',
    summaryEn:
      'Record, edit, filter, and delete expenses cleanly by Admin and each Staff user, choosing Shop Cash or Back Cash at the top before selecting or creating an Expense Type. Every saved expense card includes both Edit and Delete actions with automatic cash recalculation, Edit History audit logging, and complete Shop/Back/Merged Income & Expense Reports.',
    summaryUr:
      'ایڈمن اور ہر اسٹاف یوزر جدید کارڈ ڈیزائن میں شاپ کیش یا بیک کیش کے اخراجات درج، ایڈٹ اور ڈیلیٹ کر سکتا ہے۔ ہر محفوظ شدہ خرچے کے کارڈ پر Delete کے ساتھ Edit بٹن بھی موجود ہے جس سے رقم، کیٹیگری، تاریخ یا نوٹ فوراً تبدیل کیا جا سکتا ہے اور کیش بک و ایڈٹ ہسٹری خودکار اپ ڈیٹ ہو جاتے ہیں۔',
    whenToUseEn: 'Use whenever paying shop rent, electricity, tea/food, transport, salary, or any expense from either Shop Cash or Back Cash — or when correcting a saved expense entry.',
    whenToUseUr: 'جب دکان کا کرایہ، بجلی بل، چائے کھانا، ٹرانسپورٹ، تنخواہ یا کوئی بھی خرچ شاپ کیش یا بیک کیش سے درج کرنا ہو یا کسی پرانی انٹری میں ترمیم (Edit) کرنی ہو۔',
    steps: [
      {
        headingEn: '1. Select Expense Account Category First (Top of Form)',
        headingUr: '1. سب سے اوپر اکاؤنٹ کیٹیگری (Shop Cash / Back Cash) منتخب کریں',
        detailEn: 'Open Sidebar → Expenses (اخراجات). At the very top — BEFORE Expense Type — choose whether the money is being paid from Shop Cash (دکان کیش) or Back Cash (بیک کیش). The same user can switch between Shop Cash and Back Cash anytime.',
        detailUr: 'سائیڈ بار سے Expenses (اخراجات) کھولیں۔ فارم کے بالکل اوپر ایکسپینس ٹائپ سے پہلے منتخب کریں کہ خرچ شاپ کیش سے ہو رہا ہے یا بیک کیش سے۔ ایک ہی یوزر دونوں اکاؤنٹ سے الگ الگ خرچ درج کر سکتا ہے۔'
      },
      {
        headingEn: '2. Choose Expense Type or Tap "+ Add New Type"',
        headingUr: '2. ایکسپینس ٹائپ منتخب کریں یا "+ Add New Type" سے نیا شامل کریں',
        detailEn: 'Select from built-in types (Tea & Food, Electricity Bill, Shop Rent, Staff Salary, Transport, Maintenance, Packaging, Internet, etc.) or tap "+ Add New Type" to save your own custom category for this shop.',
        detailUr: 'تیار شدہ اقسام (چائے کھانا، بجلی بل، کرایہ، تنخواہ، ٹرانسپورٹ، مرمت وغیرہ) چنیں یا "+ Add New Type" دبا کر اپنی دکان کے لیے نئی قسم محفوظ کریں۔'
      },
      {
        headingEn: '3. Save, Edit or Delete Any Expense Entry',
        headingUr: '3. خرچہ محفوظ کریں، ایڈٹ (Edit) کریں یا ڈیلیٹ کریں',
        detailEn: 'Enter Amount, Date, and optional Note, then tap Save Expense. To fix a typo or change amount/type/date later, tap the "Edit" button right next to "Delete" on that expense card — your Shop Cash / Back Cash ledger and Edit History Logs update automatically.',
        detailUr: 'رقم، تاریخ اور نوٹ لکھ کر محفوظ کریں۔ اگر بعد میں رقم، کیٹیگری، تاریخ یا نوٹ بدلنا ہو تو اس کارڈ پر Delete کے ساتھ موجود "Edit" بٹن دبائیں — شاپ کیش / بیک کیش بیلنس اور ایڈٹ ہسٹری خودکار اپ ڈیٹ ہو جائیں گے۔'
      },
      {
        headingEn: '4. Open Full Income & Expense Report in Reports Center',
        headingUr: '4. رپورٹس سینٹر میں مکمل آمدن اور اخراجات رپورٹ دیکھیں',
        detailEn: 'Go to Sidebar → Reports → Expense & Income Report (آمدن اور اخراجات) to see separate Shop Cash Income/Expense, separate Back Cash Income/Expense, Merged Grand Total, User-Wise Breakdown (amount & count per account), Expense Type share, Date-Wise table, CSV export, and Print.',
        detailUr: 'سائیڈ بار → Reports → Expense & Income Report کھولیں جہاں شاپ کیش اور بیک کیش کی آمدن اور اخراجات الگ الگ اور مرج (Merged) دونوں، ہر یوزر کی تعداد و کل خرچ، ٹائپ کے مطابق حساب، تاریخ وار شیٹ، CSV ایکسپورٹ اور پرنٹ موجود ہے۔'
      }
    ],
    exampleEn:
      'Practical Example:\n• Admin pays Rs. 1,200 Electricity Bill from Back Cash → Account: Back Cash, Type: Electricity Bill.\n• If Rs. 1,200 was entered as Rs. 1,000 by mistake, tap "Edit" on that expense card, update Amount to Rs. 1,200, and tap Save Changes — Back Cash and Reports update instantaneously.\n• Cashier Ali pays Rs. 350 Tea from Shop Cash AND Rs. 500 Fuel from Back Cash → Reports shows separate Shop Cash, separate Back Cash, Merged Grand Total, and User-Wise counts.',
    exampleUr:
      'عملی مثال:\n• ایڈمن نے بیک کیش سے 1,200 روپے بجلی کا بل ادا کیا۔ اگر غلطی سے 1,000 درج ہو گیا ہو تو اسی کارڈ پر "Edit" بٹن دبا کر 1,200 کر کے محفوظ کریں — بیک کیش اور رپورٹس فوراً درست ہو جائیں گے۔\n• کیشیئر علی نے شاپ کیش سے 350 روپے چائے اور بیک کیش سے 500 روپے پیٹرول خرچ کیا → رپورٹس میں شاپ کیش، بیک کیش اور مجموعی (Merged) اخراجات یوزر وائز الگ الگ نظر آئیں گے۔',
    tipsEn: 'Expenses deduct directly from Daily Cash Book or Back Cash Manager, so Edit History Logs, Delete Recovery (Deleted Logs), and Offline-First sync work automatically with 0 extra server reads.',
    tipsUr: 'اخراجات براہِ راست ڈیلی کیش بک یا بیک کیش منیجر سے جڑے ہوتے ہیں، اس لیے ایڈٹ ہسٹری، ڈیلیٹ ریکوری اور آف لائن سنک بغیر کسی اضافی سرور ریڈ کے خودکار کام کرتے ہیں۔',
    faqs: [
      {
        qEn: 'How do I edit an already saved expense entry?',
        qUr: 'پہلے سے محفوظ خرچے کی انٹری کو کیسے ایڈٹ (Edit) کریں؟',
        aEn: 'Tap the blue Edit (pencil) button beside Delete on any expense card in the Expenses list, change the Amount, Expense Type, Date, or Note in the Edit modal, and press Save Changes.',
        aUr: 'اخراجات کی لسٹ میں کسی بھی کارڈ پر Delete کے ساتھ موجود Edit (پنسل) بٹن دبائیں، رقم، کیٹیگری، تاریخ یا نوٹ تبدیل کریں اور Save Changes پر کلک کریں۔'
      },
      {
        qEn: 'Can the same user add both Shop Cash and Back Cash expenses?',
        qUr: 'کیا ایک ہی یوزر شاپ کیش اور بیک کیش دونوں کے اخراجات الگ الگ ڈال سکتا ہے؟',
        aEn: 'Yes! Simply select Shop Cash or Back Cash at the very top of the Expense form before choosing the Expense Type. The User-Wise report automatically separates that user’s Shop Cash count/total, Back Cash count/total, and combined Merged total.',
        aUr: 'جی ہاں! فارم کے بالکل اوپر ایکسپینس ٹائپ سے پہلے شاپ کیش یا بیک کیش منتخب کریں۔ یوزر وائز رپورٹ خودکار طور پر اس یوزر کے شاپ کیش، بیک کیش اور دونوں کے مجموعی اخراجات و تعداد الگ الگ دکھائے گی۔'
      },
      {
        qEn: 'Can Staff users see other users’ expenses in Reports?',
        qUr: 'کیا اسٹاف یوزر رپورٹس میں دوسرے یوزرز کے اخراجات دیکھ سکتے ہیں؟',
        aEn: 'Admin/Owner sees every user’s breakdown plus Grand Totals across both accounts, while regular Staff users see their own recorded expenses so owner privacy stays protected.',
        aUr: 'ایڈمن/مالک تمام یوزرز اور دونوں اکاؤنٹس کا مکمل حساب دیکھ سکتا ہے، جبکہ عام اسٹاف کو صرف اپنے درج کردہ اخراجات نظر آتے ہیں تاکہ مالک کی پرائیویسی محفوظ رہے۔'
      }
    ],
    keywords: ['expense', 'expenses', 'edit expense', 'kharch', 'ikhrajat', 'shop cash expense', 'back cash expense', 'income report', 'user wise expense', 'اخراجات', 'خرچ', 'خرچہ ایڈٹ', 'آمدن'],
    addedInVersion: '18.9.0'
  },
  {
    id: 'reports_center',
    moduleId: 'reports',
    order: 13,
    group: 'reports-backup',
    categories: ['all'],
    roles: ['admin', 'manager', 'cashier', 'salesman', 'user'],
    actionView: 'reports',
    titleEn: 'Complete Reports Center (Reports Center / رپورٹس سینٹر — All 15 Reports)',
    titleUr: 'مکمل رپورٹس سینٹر (تمام 15 آف لائن شاپ رپورٹس)',
    summaryEn:
      'One unified bilingual Reporting Hub with a crisp English + Urdu top header covering Daily Cash Book, Back Cash & Wallet, EasyLoad Purchase, EasyLoad Sale & Commission, Expenses & Income, Customer Udhar Khata, Wholesaler Payables, POS Counter Sales & Top Items, Bottle Stock & Valuation, Items Price & Margin Sheet, Monthly Bachat Analytics, Reminders Follow-Up, Audit/Edit/Deleted Logs, Staff Performance, and Drive Receipt Vault Log — 100% offline with CSV Export and Print.',
    summaryUr:
      'انگلش اور اردو ہیڈنگ کے ساتھ مکمل رپورٹس سینٹر جس میں ڈیلی کیش بک، بیک کیش/والٹ، ایزی لوڈ خریداری و سیل، آمدن و اخراجات، کسٹمر ادھار کھاتہ، ہول سیلر واجبات، پی او ایس کاؤنٹر سیل، بوتل اسٹاک و مالیت، پرائس و مارجن لسٹ، ماہانہ بچت، ریمائنڈرز، آڈٹ/ایڈٹ/ڈیلیٹ لاگز، اسٹاف کارکردگی اور گوگل ڈرائیو رسید لاگ شامل ہیں — 100% آف لائن، CSV ایکسپورٹ اور پرنٹ کے ساتھ۔',
    whenToUseEn: 'Open anytime you want date-range summaries, printable price/stock/khata sheets, CSV spreadsheets, or owner-level audit and profitability analytics.',
    whenToUseUr: 'جب بھی کسی تاریخ کا مکمل حساب، پرنٹ ایبل پرائس لسٹ/اسٹاک/کھاتہ شیٹ، CSV فائل یا ایڈمن آڈٹ اور منافع کی رپورٹ دیکھنی ہو۔',
    steps: [
      {
        headingEn: '1. Choose Any Permitted Report Tab (Auto RBAC Filtered)',
        headingUr: '1. اپنی مطلوبہ رپورٹ منتخب کریں (خودکار RBAC حفاظت)',
        detailEn: 'On desktop tap any of the 15 report tabs; on mobile pick cleanly from the Select Report dropdown right below the clear English & Urdu Reports Center header. Sensitive reports respect Admin/Manager permissions automatically.',
        detailUr: 'کمپیوٹر پر اوپر 15 رپورٹس بٹنوں سے اور موبائل پر واضح انگلش/اردو ہیڈنگ کے نیچے Select Report ڈراپ ڈاؤن سے رپورٹ چنیں۔ ماہانہ بچت، آڈٹ لاگز، اسٹاف پرفارمنس اور بیک کیش صرف مجاز ایڈمن/مینیجر کو نظر آتے ہیں۔'
      },
      {
        headingEn: '2. Filter by Date Preset, Custom Range, Status & Search',
        headingUr: '2. تاریخ، اسٹیٹس اور سرچ فلٹرز لگائیں',
        detailEn: 'Switch between All Dates, Today, Last 7 Days, This Month, Last Month, or Custom From/To dates. Search by customer name, phone, invoice number, item name, expense type, or staff.',
        detailUr: 'آج، پچھلے 7 دن، اس مہینے، پچھلے مہینے یا اپنی مرضی کی تاریخ چنیں، اور نام، فون، انوائس، آئٹم یا نوٹ کے ذریعے سرچ کریں۔'
      },
      {
        headingEn: '3. Export Safe CSV or Print Immediately',
        headingUr: '3. محفوظ CSV ڈاؤن لوڈ کریں یا پرنٹ نکالیں',
        detailEn: 'Tap Export CSV to download a formula-safe spreadsheet (.csv) with summary totals, or tap Print for a clean paper/PDF report.',
        detailUr: 'ایکسسل شیٹ کیلئے Export CSV دبائیں یا کاغذ/PDF پرنٹ کیلئے Print بٹن استعمال کریں۔'
      }
    ],
    exampleEn:
      'Example: Before paying your beverage distributor, switch to Wholesaler Payables → Pending Payable Only to see exact dues, or open Bottle Stock & Valuation → Out / Low Stock to print a reorder list — all in 1 second with 0 extra cloud reads.',
    exampleUr:
      'مثال: ڈسٹری بیوٹر کو ادائیگی سے پہلے Wholesaler Payables میں Pending منتخب کر کے بقایا دیکھیں، یا Bottle Stock & Valuation میں Out / Low Stock فلٹر کر کے نئے مال کی لسٹ پرنٹ کریں — سب 100% آف لائن اور فوری۔',
    tipsEn: 'Every calculation reads directly from your synced offline store data (0 extra Firestore or Google Drive API reads), keeping your daily cloud quota untouched.',
    tipsUr: 'تمام 15 رپورٹس آپ کے لوکل آف لائن ڈیٹا سے بنتی ہیں جس سے کوئی اضافی کلاؤڈ ریڈ یا گوگل ڈرائیو API کال خرچ نہیں ہوتی۔',
    faqs: [
      {
        qEn: 'Why do Staff users see fewer report tabs than the Shop Owner?',
        qUr: 'اسٹاف یوزرز کو مالک کے مقابلے میں کم رپورٹس کیوں نظر آتی ہیں؟',
        aEn: 'Reports Center enforces strict RBAC and module locks: Monthly Bachat, Audit/Edit/Deleted Logs, Staff Performance, and Back Cash stay hidden from unauthorized staff.',
        aUr: 'کاروباری رازداری کیلئے ماہانہ منافع، ایڈٹ/ڈیلیٹ آڈٹ لاگز، اسٹاف پرفارمنس اور بیک کیش صرف مالک/مجاز مینیجر کیلئے محفوظ رہتے ہیں۔'
      },
      {
        qEn: 'Does opening the Google Drive Vault Log Report use Google Drive API quota?',
        qUr: 'کیا Drive Receipt Vault Log رپورٹ کھولنے سے گوگل ڈرائیو API کوٹہ خرچ ہوتا ہے؟',
        aEn: 'No! It reads strictly from your local cached receipt metadata with 0 Google Drive API calls.',
        aUr: 'بالکل نہیں! یہ صرف آپ کی ڈیوائس پر محفوظ لوکل رسید ریکارڈ سے چلتی ہے (0 اضافی API کالز)۔'
      }
    ],
    keywords: ['reports', 'report center', 'csv', 'export', 'print', 'daily cash report', 'customer khata report', 'wholesaler report', 'pos report', 'stock valuation', 'price list', 'monthly analytics', 'audit log', 'staff performance', 'drive vault report', 'رپورٹس', 'رپورٹس سینٹر'],
    addedInVersion: '18.9.0'
  }
];
