/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GuideChapter } from './types';

export const USER_GUIDE_KARYANA_PACK: GuideChapter[] = [
  {
    id: 'customer',
    moduleId: 'customer',
    order: 12,
    group: 'karyana-khata',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'customer',
    titleEn: 'Customer Udhar Khata (Receivables, Slips & WhatsApp Share)',
    titleUr: 'کسٹمر ادھار کھاتہ (وصولی، سلپ اور واٹس ایپ شیئر)',
    summaryEn:
      'Manage customer udhar bills with Raqam/Receive, New Bill/Pay, Edit Details, History Ledger, JPG/PDF Slip download, and 1-tap WhatsApp balance sharing.',
    summaryUr:
      'گاہکوں کے ادھار بل، رقم وصولی (Receive)، نیا بل، تفصیل ایڈٹ، کھاتہ ہسٹری، JPG/PDF رسید اور واٹس ایپ شیئر کا مکمل نظام۔',
    whenToUseEn: 'Use whenever a customer buys on credit (udhar), pays installments, or requests a printed/WhatsApp statement.',
    whenToUseUr: 'جب گاہک ادھار سامان لے جائے، قسط جمع کروائے یا واٹس ایپ پر پرچی مانگے۔',
    steps: [
      {
        headingEn: 'Add Customer Credit Bill',
        headingUr: 'نیا ادھار بل شامل کریں',
        detailEn: 'Tap Add Bill, enter Customer Name, Phone, Invoice #, Total Bill, and upfront cash received — remaining udhar calculates automatically.',
        detailUr: 'Add Bill دبا کر گاہک کا نام، موبائل نمبر، انوائس نمبر، کل بل اور پیشگی رقم لکھیں — باقی ادھار خودکار نکل آئے گا۔'
      },
      {
        headingEn: 'Record Payment Recovery (Receive) or Add More Credit',
        headingUr: 'وصولی یا نیا ادھار درج کریں',
        detailEn: 'Use Receive Payment when the customer pays cash (updates Daily Cash automatically) or New Bill/Add Amount if they take more goods.',
        detailUr: 'رقم ملنے پر Receive Payment (جو خودکار ڈیلی کیش میں بھی جاتا ہے) اور مزید ادھار کیلئے Add Amount استعمال کریں۔'
      },
      {
        headingEn: 'Export JPG / PDF Slip or Share on WhatsApp',
        headingUr: 'JPG / PDF رسید یا واٹس ایپ پر شیئر کریں',
        detailEn: 'Open any customer ledger to generate a clean Urdu/English slip image or PDF and send directly on WhatsApp.',
        detailUr: 'کسی بھی گاہک کا کھاتہ کھول کر خوبصورت JPG یا PDF سلپ ڈاؤن لوڈ کریں یا سیدھا واٹس ایپ پر بھیجیں۔'
      }
    ],
    exampleEn:
      'Example: Customer "Muhammad Ali" takes karyana goods worth Rs. 10,000 (Bill #105) and pays Rs. 4,000 cash → Remaining Balance = Rs. 6,000 (Pending). Next week he pays Rs. 6,000 → Status flips to Paid and Daily Cash records Rs. 6,000 recovery.',
    exampleUr:
      'مثال: گاہک "محمد علی" نے Rs. 10,000 کا سودا (بل #105) لیا اور Rs. 4,000 نقد دیے → باقی ادھار Rs. 6,000 رہ گیا۔ اگلے ہفتے جب وہ Rs. 6,000 جمع کروائیں گے تو کھاتہ Paid ہو جائے گا اور ڈیلی کیش میں Rs. 6,000 وصولی آ جائے گی۔',
    tipsEn: 'Always save customer phone numbers so WhatsApp sharing and Smart Assistant phone search work in 1 tap.',
    tipsUr: 'ہر گاہک کا فون نمبر ضرور لکھیں تاکہ واٹس ایپ شیئر اور فون نمبر سے تلاش 1 کلک میں ہو سکے۔',
    faqs: [
      {
        qEn: 'How can I see everyone who owes me money?',
        qUr: 'کن کن گاہکوں سے پیسے لینے ہیں کیسے دیکھیں؟',
        aEn: 'Open Customer Khata (Pending filter) or tap "Pending Khata" in the Smart Assistant to get the exact total and top pending customers.',
        aUr: 'کسٹمر کھاتہ کھولیں یا اسمارٹ اسسٹنٹ میں "Pending Khata" دبائیں، تمام باقی ادھار کی لسٹ مل جائے گی۔'
      },
      {
        qEn: 'Does receiving khata cash update Daily Cash Book?',
        qUr: 'کیا ادھار وصولی ڈیلی کیش بک میں بھی آتی ہے؟',
        aEn: 'Yes! Customer payment recoveries automatically add to Daily Cash In so your cash drawer stays accurate.',
        aUr: 'جی ہاں! گاہک کی وصولی خودکار طریقے سے روزانہ کیش بک میں شامل ہو جاتی ہے۔'
      }
    ],
    keywords: ['customer', 'khata', 'udhar', 'credit', 'receivable', 'wasooli', 'recovery', 'pending', 'gahak', 'whatsapp', 'pdf', 'slip'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'wholesaler',
    moduleId: 'wholesaler',
    order: 13,
    group: 'karyana-khata',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager'],
    actionView: 'wholesaler',
    titleEn: 'Wholesaler & Dealer Bills (Payables, History & Slips)',
    titleUr: 'ہول سیلر اور ڈیلر کھاتہ (واجب الادا بل اور سلپ)',
    summaryEn:
      'Track distributor/agency bills, invoice numbers, dealer contacts, partial/full supplier payments, JPG/PDF slips, WhatsApp confirmation, and full payment history.',
    summaryUr:
      'ایجنسی اور ہول سیلر کے خریداری بل، انوائس نمبر، ڈیلر نمبر، قسط وار ادائیگی، ہسٹری لیجر اور JPG/PDF یا واٹس ایپ رسید۔',
    whenToUseEn: 'Use whenever stock arrives from a wholesaler, beverage agency, or karyana supplier, or when paying an agency bill.',
    whenToUseUr: 'جب کسی ڈیلر، ایجنسی یا ہول سیلر سے مال آئے یا آپ ان کے بل کی ادائیگی کریں۔',
    steps: [
      {
        headingEn: 'Log Wholesaler / Agency Invoice',
        headingUr: 'ہول سیلر کا بل درج کریں',
        detailEn: 'Enter agency/wholesaler name, invoice number, dealer/supplier phone, total bill, and any upfront cash paid.',
        detailUr: 'ایجنسی کا نام، بل نمبر، سپلائر فون نمبر، کل رقم اور موقع پر ادا کی گئی رقم درج کریں۔'
      },
      {
        headingEn: 'Pay Pending Balances (Syncs to Daily Cash Out)',
        headingUr: 'باقی ادائیگی درج کریں',
        detailEn: 'Tap Pay on a pending wholesaler bill — it reduces your remaining payable AND logs the Cash Out inside Daily Cash Book automatically.',
        detailUr: 'Pay بٹن دبا کر ادائیگی لکھیں — واجب الادا کم ہوگا اور ڈیلی کیش بک میں خودکار کیش آؤٹ درج ہو جائے گا۔'
      },
      {
        headingEn: 'Download Slip or Share on WhatsApp',
        headingUr: 'سلپ ڈاؤن لوڈ یا واٹس ایپ کریں',
        detailEn: 'Send a clear JPG/PDF payment ledger summary to your distributor right from the History Ledger modal.',
        detailUr: 'ہسٹری لیجر سے ڈیلر کو ادائیگی اور بقایا کی JPG/PDF سلپ فوراً واٹس ایپ کریں۔'
      }
    ],
    exampleEn:
      'Example: Pepsi Agency delivers Rs. 40,000 stock (Invoice #W-901) and you pay Rs. 15,000 cash → Remaining Payable = Rs. 25,000. Asking the Smart Assistant "Wholesaler ko kitne dene hain?" immediately shows Rs. 25,000.',
    exampleUr:
      'مثال: پیپسی ایجنسی کا Rs. 40,000 کا بل (#W-901) آیا اور آپ نے Rs. 15,000 نقد دیے → باقی واجب الادا Rs. 25,000 بچا۔ اسمارٹ اسسٹنٹ سے "ہول سیلر کو کتنے دینے ہیں؟" پوچھنے پر فوراً Rs. 25,000 دکھا دے گا۔',
    tipsEn: 'If you ever delete a wholesaler payment entry from Daily Cash, NH POS automatically adds that amount back to the wholesaler’s pending balance.',
    tipsUr: 'اگر آپ ڈیلی کیش سے کسی ہول سیلر کی ادائیگی ڈیلیٹ کریں تو وہ رقم خودکار واپس ہول سیلر بقایا میں شامل ہو جاتی ہے۔',
    faqs: [
      {
        qEn: 'Can I look up a specific wholesaler bill by invoice number?',
        qUr: 'کیا بل نمبر سے ہول سیلر کا بل تلاش کر سکتے ہیں؟',
        aEn: 'Yes! Search the invoice number in Wholesaler Ledger or type "Bill #W-901" into the Smart Assistant.',
        aUr: 'جی ہاں! ہول سیلر کھاتہ میں تلاش کریں یا اسمارٹ اسسٹنٹ میں "Bill #W-901" لکھیں۔'
      }
    ],
    keywords: ['wholesaler', 'dealer', 'supplier', 'agency', 'payable', 'purchase', 'mal', 'dene hain', 'invoice'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'items_price',
    moduleId: 'items_price',
    order: 14,
    group: 'inventory',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'items_price',
    titleEn: 'Items Price List (Retail, Wholesale & Salesman Rates)',
    titleUr: 'اشیاء کی قیمتیں (ریٹیل، ہول سیل اور سیلز مین ریٹ)',
    summaryEn:
      'Maintain a searchable catalog of karyana & cold-drink products with Retail selling price, Wholesale/Commission cost, and Salesman price.',
    summaryUr:
      'کریانہ اور مشروبات کی مکمل فہرست جس میں ریٹیل قیمت، ہول سیل قیمت/کمیشن اور سیلز مین ریٹ الگ الگ محفوظ رہتے ہیں۔',
    whenToUseEn: 'Use when adding new shop products, updating daily market prices, or checking rates quickly for counter or field orders.',
    whenToUseUr: 'نئے آئٹم شامل کرنے، روزانہ مارکیٹ ریٹ اپڈیٹ کرنے یا سیلز مین و کاؤنٹر ریٹ چیک کرنے کیلئے۔',
    steps: [
      {
        headingEn: 'Add Item with 3 Price Tiers',
        headingUr: 'نیا آئٹم اور 3 ریٹ شامل کریں',
        detailEn: 'Enter Item Name, Category, Unit Price (Retail), Wholesale/Commission Price, and Salesman Price.',
        detailUr: 'آئٹم کا نام، کیٹیگری، عام فروخت کی قیمت، ہول سیل قیمت اور سیلز مین ریٹ درج کریں۔'
      },
      {
        headingEn: 'Update Market Rates Instantly',
        headingUr: 'مارکیٹ ریٹ فوری اپڈیٹ کریں',
        detailEn: 'Edit any item’s price anytime — the new rate immediately syncs to the POS Counter and stock valuation.',
        detailUr: 'ریٹ تبدیل ہوتے ہی نیا ریٹ فوراً پی او ایس کاؤنٹر اور اسٹاک مالیت پر لاگو ہو جاتا ہے۔'
      }
    ],
    exampleEn:
      'Example: You add "Cooking Oil 1L" with Retail Price = Rs. 550, Wholesale Price = Rs. 520, Salesman Price = Rs. 540. Cashiers bill at Rs. 550 in POS, salesmen quote Rs. 540 in the field, and asking the AI Bot "Cooking Oil price" returns Rs. 550 instantly.',
    exampleUr:
      'مثال: آپ نے "Cooking Oil 1L" شامل کیا: ریٹیل قیمت Rs. 550، ہول سیل Rs. 520، سیلز مین ریٹ Rs. 540۔ کاؤنٹر پر 550 میں بل بنے گا، سیلز مین 540 میں آرڈر لے گا اور AI بوٹ سے پوچھنے پر فوراً قیمت اور اسٹاک بتائے گا۔',
    tipsEn: 'Item creation and price edits respect the "Allow Manage Prices" permission so cashiers cannot change rates without Owner approval.',
    tipsUr: 'قیمتیں تبدیل کرنے کا اختیار "Allow Manage Prices" پرمیشن سے کنٹرول ہوتا ہے تاکہ عملہ اجازت کے بغیر ریٹ نہ بدل سکے۔',
    faqs: [
      {
        qEn: 'Can salesmen see their special salesman price?',
        qUr: 'کیا سیلز مین اپنا مخصوص ریٹ دیکھ سکتے ہیں؟',
        aEn: 'Yes, each item supports Retail Unit Price, Wholesale/Cost Price, and Salesman Price.',
        aUr: 'جی ہاں، ہر آئٹم میں عام ریٹ اور سیلز مین ریٹ الگ الگ محفوظ کیا جا سکتا ہے۔'
      }
    ],
    keywords: ['items', 'price', 'rate', 'catalog', 'product', 'karyana', 'list', 'qeemat', 'salesman price'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'bottle_stock',
    moduleId: 'bottle_stock',
    order: 15,
    group: 'inventory',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    actionView: 'bottle_stock',
    titleEn: 'Bottle Stock, Crates & Inventory Control',
    titleUr: 'بوتل، کریٹ اور اسٹاک کنٹرول',
    summaryEn:
      'Track physical stock quantities, empty PET/glass bottles & crates, Stock-In deliveries, Stock-Out/Reversal entries, and Low/Out-of-Stock alerts.',
    summaryUr:
      'دکان کا موجودہ اسٹاک، خالی بوتلیں/کریٹ، مال کی آمد (Stock In)، فروخت/واپسی (Stock Out / Reverse) اور کم اسٹاک الرٹ۔',
    whenToUseEn: 'Use whenever new stock arrives from a dealer, bottles/crates are issued or returned, or before placing a supplier order.',
    whenToUseUr: 'جب ڈیلر سے نیا مال آئے، بوتلیں/کریٹ نکالے یا واپس آئیں، یا نیا آرڈر لگانے سے پہلے کم اسٹاک دیکھنا ہو۔',
    steps: [
      {
        headingEn: 'Log Stock In / Stock Out / Reverse',
        headingUr: 'اسٹاک ان، آؤٹ یا ریورس درج کریں',
        detailEn: 'Select an item, choose Add (Stock In), Remove (Stock Out), or Reverse, enter quantity & note — every movement logs cleanly with user name & time.',
        detailUr: 'آئٹم چن کر Stock In، Stock Out یا Reverse درج کریں — ہر حرکت نام اور وقت سمیت اسٹاک ہسٹری میں محفوظ ہوتی ہے۔'
      },
      {
        headingEn: 'Check Low Stock (1–5) & Out of Stock (0)',
        headingUr: 'کم یا ختم شدہ اسٹاک چیک کریں',
        detailEn: 'Items at 0 or <= 5 units highlight clearly; ask the Smart Assistant "Low stock items dikhao" or "Stock value kitni hai?" anytime.',
        detailUr: '5 یا 0 یونٹ والے آئٹمز فوراً نمایاں ہوتے ہیں — اسمارٹ اسسٹنٹ سے "کم اسٹاک دکھاؤ" یا "اسٹاک کی مالیت" پوچھیں۔'
      }
    ],
    exampleEn:
      'Example: You receive 25 crates of 1.5L Cold Drinks → Stock In (+25). Later POS sells 3 crates → Stock automatically becomes 22. When Sugar drops to 4 packs, AI Bot flags "Sugar 1kg Pack: 4 left (Low Stock)".',
    exampleUr:
      'مثال: 25 کریٹ بوتل آئے تو Stock In (+25) کیا۔ پی او ایس سے 3 کریٹ بکے تو اسٹاک خودکار 22 رہ گیا۔ جب چینی 4 پیکٹ رہ جائے تو AI بوٹ فوراً Low Stock الرٹ دکھاتا ہے۔',
    tipsEn: 'Check "Low Stock Items" via the Smart Assistant every evening before your wholesaler visits next morning.',
    tipsUr: 'ہر شام اسمارٹ اسسٹنٹ سے "Low Stock" چیک کر کے اگلے دن کے آرڈر کی لسٹ تیار رکھیں۔',
    faqs: [
      {
        qEn: 'How do I check total value of my remaining stock?',
        qUr: 'موجودہ اسٹاک کی کل مالیت کیسے پتہ چلے گی؟',
        aEn: 'Ask the Smart Assistant "Stock value kitni hai?" — it calculates quantity × unit price offline in milliseconds.',
        aUr: 'اسمارٹ اسسٹنٹ سے پوچھیں "اسٹاک کی مالیت کتنی ہے؟" — یہ فوراً آف لائن حساب لگا کر بتا دے گا۔'
      }
    ],
    keywords: ['stock', 'bottle', 'crate', 'inventory', 'low stock', 'out of stock', 'khatam', 'maal', 'stock value'],
    addedInVersion: '18.0.0'
  },
  {
    id: 'inventory_dashboard',
    moduleId: 'dashboard',
    order: 15.5,
    group: 'inventory',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['admin', 'manager'],
    actionView: 'dashboard',
    titleEn: 'Inventory Dashboard & Automatic Daily Profit % (Sale − Purchase)',
    titleUr: 'انوینٹری ڈیش بورڈ اور خودکار روزانہ منافع فیصد (سیل − خریداری)',
    summaryEn:
      'Dedicated Inventory Mode dashboard showing Net Sales, real automatic Profit % computed strictly from Sale Rate minus Purchase Rate (never a fixed 25%), Cost vs Retail Stock Valuation, 30-Day Sales & Profit trends, Top Products, Low/Out-of-Stock items, and Expired / Near-Expiry alerts.',
    summaryUr:
      'انوینٹری موڈ ڈیش بورڈ جہاں روزانہ و ماہانہ سیل، اصل سیل ریٹ اور پرچیز ریٹ کے فرق سے خودکار بدلنے والا منافع فیصد (%)، اسٹاک لاگت بمقابلہ ریٹیل مالیت، 30 دن کا سیل/منافع ٹرینڈ، ٹاپ آئٹمز، کم اسٹاک اور ایکسپائری الرٹس ایک ہی جگہ نظر آتے ہیں۔',
    whenToUseEn: 'Use daily for inventory-focused karyana, medical, general, or wholesale shops to measure true profit margin, stock value, and expiry health.',
    whenToUseUr: 'کریانہ، جنرل اسٹور یا ہول سیل انوینٹری دکان پر روزانہ اصل منافع فیصد، اسٹاک مالیت اور ایکسپائری چیک کرنے کیلئے استعمال کریں۔',
    steps: [
      {
        headingEn: '1. Enter Accurate Purchase Rate, Sale Rate & Optional Expiry Date',
        headingUr: '1. ہر آئٹم کا درست پرچیز ریٹ، سیل ریٹ اور ایکسپائری درج کریں',
        detailEn: 'In Items Price List / Bottle Stock, save each product’s real Purchase Rate, Sale Rate, Min Stock level, and Expiry Date (if applicable).',
        detailUr: 'آئٹمز پرائس لسٹ یا اسٹاک میں ہر پروڈکٹ کا اصل Purchase Rate (خریداری ریٹ)، Sale Rate (فروخت ریٹ)، کم از کم اسٹاک اور ضرورت ہو تو Expiry Date محفوظ کریں۔'
      },
      {
        headingEn: '2. Track Real-Time Automatic Profit % (Never Fixed!)',
        headingUr: '2. روزانہ خودکار منافع فیصد (%) دیکھیں (کوئی فکس % نہیں)',
        detailEn: 'Every POS bill calculates Net Profit = Net Sales − Net Cost of Goods Sold − Damage Loss, and automatically displays Profit % = (Net Profit ÷ Net Sales) × 100 alongside total sales for each day and month.',
        detailUr: 'ہر POS بل کے بعد سسٹم خودکار طریقے سے اصل منافع (فروخت − خریداری − نقصان) نکالتا ہے اور اس دن کی کل سیل کے حساب سے درست % خودکار اپ ڈیٹ کر کے دکھاتا ہے۔'
      },
      {
        headingEn: '3. Monitor Stock Valuation, Low Stock, Expiry & 30-Day Trends',
        headingUr: '3. اسٹاک مالیت، کم اسٹاک، ایکسپائری اور 30 دن کے ٹرینڈز چیک کریں',
        detailEn: 'Inspect Total Cost Value vs Retail Value, Potential Stock Profit, Out/Low-Stock lists, Expired & Near-Expiry warnings, Top Selling Products, and Customer Recovery vs Wholesaler Payables.',
        detailUr: 'کل اسٹاک کی خریداری مالیت بمقابلہ فروخت مالیت، متوقع منافع، ختم/کم اسٹاک، ایکسپائر یا جلد ایکسپائر ہونے والے آئٹمز اور 30 دن کا گراف ایک ہی اسکرین پر دیکھیں۔'
      }
    ],
    exampleEn:
      'Example: On Day 1 you sell items worth Rs. 200 (cost Rs. 150) → Profit = Rs. 50 and Dashboard automatically shows "25% of Rs. 200: Rs. 50". On Day 2 you sell items worth Rs. 1,000 (cost Rs. 900) → Profit = Rs. 100 and Dashboard automatically updates to "10% of Rs. 1,000: Rs. 100".',
    exampleUr:
      'مثال: پہلے دن Rs. 200 کی سیل ہوئی (خریداری Rs. 150) → اصل بچت Rs. 50 بنی اور ڈیش بورڈ خودکار "25% of Rs. 200: Rs. 50" دکھائے گا۔ اگلے دن Rs. 1,000 کی سیل ہوئی (خریداری Rs. 900) → بچت Rs. 100 بنی اور خودکار "10% of Rs. 1,000: Rs. 100" نظر آئے گا۔',
    tipsEn: 'You can ask the AI Assistant "Inventory profit aur percentage batao" or "Expired items dikhao" anytime for an instant offline check.',
    tipsUr: 'کسی بھی وقت AI اسسٹنٹ سے "انوینٹری منافع اور فیصد بتاؤ" یا "ایکسپائر آئٹمز دکھاؤ" پوچھ کر فوری آف لائن خلاصہ حاصل کریں۔',
    faqs: [
      {
        qEn: 'Is Inventory Profit fixed at 25%?',
        qUr: 'کیا انوینٹری کا منافع 25% پر فکس ہوتا ہے؟',
        aEn: 'No! Profit is never fixed. It is calculated strictly from the real difference between Sale Rate and Purchase Rate (minus discounts, customer returns, and damage loss), and the daily/monthly % adjusts automatically every day.',
        aUr: 'بالکل نہیں! منافع کبھی فکس نہیں ہوتا بلکہ ہر آئٹم کے سیل ریٹ اور پرچیز ریٹ کے اصل فرق سے نکلتا ہے اور روزانہ سیل و بچت کے حساب سے فیصد خودکار بدلتا رہتا ہے۔'
      },
      {
        qEn: 'How do I switch between JazzCash/Karyana Mode and Inventory Mode?',
        qUr: 'جاز کیش/کریانہ موڈ اور انوینٹری موڈ کے درمیان کیسے بدلیں؟',
        aEn: 'Shop Admin can switch Dashboard Mode anytime from the Dashboard mode toggle or Shop Profile setup without losing any existing records.',
        aUr: 'شاپ ایڈمن کسی بھی وقت ڈیش بورڈ یا شاپ پروفائل سے موڈ تبدیل کر سکتا ہے — آپ کا کوئی بھی پرانا ریکارڈ ضائع نہیں ہوتا۔'
      }
    ],
    keywords: ['inventory dashboard', 'inventory mode', 'auto profit', 'profit percentage', 'sale minus purchase', 'margin', 'expiry', 'near expiry', 'stock valuation', 'انوینٹری ڈیش بورڈ', 'منافع فیصد', 'ایکسپائری'],
    addedInVersion: '18.9.0'
  }
];
