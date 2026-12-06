/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GuideChapter, GuideChecklistItem } from './types';

export const USER_GUIDE_ROLES_CHAPTERS: GuideChapter[] = [
  {
    id: 'admin_master_guide',
    moduleId: 'dashboard',
    order: 19,
    group: 'roles',
    categories: ['all'],
    roles: ['admin'],
    actionView: 'dashboard',
    titleEn: 'Shop Owner / Admin Complete Control Guide',
    titleUr: 'دکان کے مالک (ایڈمن) کی مکمل کنٹرول گائیڈ',
    summaryEn:
      'Complete owner handbook covering Shop Profile setup, Staff creation & password vault, Permissions (Lock/Unlock), Monthly Profit, Back Cash safe, Data Backups, Audit Logs, and 15GB Drive Vault.',
    summaryUr:
      'دکان کے مالک (ایڈمن) کیلئے مکمل گائیڈ: دکان کا نام و پروفائل، عملے کے اکاؤنٹس، پرمیشنز (لاک/ان لاک)، ماہانہ منافع، بیک کیش، JSON/SQL بیک اپ، آڈٹ لاگز اور گوگل ڈرائیو والٹ۔',
    whenToUseEn: 'Essential master guide for Shop Owners who want full control over staff, accounts, privacy, and backups.',
    whenToUseUr: 'دکان کے مالک کیلئے مکمل رہنمائی تاکہ عملے، حساب کتاب، رازداری اور بیک اپ پر 100% کنٹرول رہے۔',
    steps: [
      {
        headingEn: 'Configure Shop Profile & Staff Logins First',
        headingUr: 'سب سے پہلے دکان کا پروفائل اور عملے کے لاگ ان سیٹ کریں',
        detailEn: 'Tap the user card at the top of Sidebar to update Shop Name/Owner Name, then open Staff & Users to issue separate NH- accounts for each staff member.',
        detailUr: 'سائیڈ بار کے اوپر کارڈ پر کلک کر کے دکان اور مالک کا نام اپڈیٹ کریں، پھر Staff & Users سے ہر ملازم کی الگ NH- آئی ڈی بنائیں۔'
      },
      {
        headingEn: 'Lock Sensitive Screens & Actions via Permissions',
        headingUr: 'حساس اسکرینز اور بٹنز پر Permissions سے لاک لگائیں',
        detailEn: 'Lock Monthly Summary, Back Cash, Edit/Delete buttons, or Manage Prices for Cashiers & Salesmen while keeping billing fast.',
        detailUr: 'کیشیئر یا سیلز مین کیلئے ماہانہ منافع، بیک کیش، ایڈٹ/ڈیلیٹ یا قیمت تبدیلی کو لاک کر دیں تاکہ کوئی غلط تبدیلی نہ کر سکے۔'
      },
      {
        headingEn: 'Audit Edits, Trash & Take Regular Backups',
        headingUr: 'ایڈٹ لاگز، ٹریش چیک کریں اور بیک اپ لیں',
        detailEn: 'Check Edit History Logs and Deleted Logs (90 Days) weekly, and use Data Backup in Sidebar to save a JSON backup copy safely.',
        detailUr: 'ہفتہ وار Edit History اور Deleted Logs چیک کریں اور سائیڈ بار سے Data Backup ڈاؤن لوڈ کر کے محفوظ رکھیں۔'
      }
    ],
    exampleEn:
      'Example: As Owner, you create cashier "NH-Bilal", lock his "Monthly Cash", "Wholesaler Ledger", and "Delete Entry" permissions, keep "POS Counter" and "Customer Khata" open, and check Edit Logs every night in 30 seconds.',
    exampleUr:
      'مثال: بطور مالک آپ نے کیشیئر "NH-Bilal" بنایا، اس کیلئے Monthly Cash، Wholesaler اور Delete بٹن لاک کر دیا، جبکہ POS اور Customer Khata کھلا رکھا — اب بلال صرف بل بنا سکتا ہے اور آپ رات کو Edit Logs میں ہر تبدیلی دیکھ سکتے ہیں۔',
    tipsEn: 'Your Owner account has full access to Smart Assistant analytics (including Monthly Profit, Expenses, Stock Value & Back Cash) while blocking those totals from staff.',
    tipsUr: 'بطور مالک آپ اسمارٹ اسسٹنٹ سے منافع، اخراجات، اسٹاک مالیت اور بیک کیش سب کچھ پوچھ سکتے ہیں، جبکہ عملے کیلئے یہ سب محفوظ رہتا ہے۔',
    faqs: [
      {
        qEn: 'How can I view a staff member’s forgotten password?',
        qUr: 'اگر عملہ اپنا پاس ورڈ بھول جائے تو مالک کیسے دیکھ سکتا ہے؟',
        aEn: 'Open Staff & Users -> tap the Eye icon or Edit on that staff card to decrypt & view the password securely (Owner-only).',
        aUr: 'Staff & Users کھولیں اور متعلقہ عملے کے کارڈ پر آنکھ (Eye) کے آئیکون پر کلک کریں — صرف مالک پاس ورڈ دیکھ سکتا ہے۔'
      }
    ],
    keywords: ['admin', 'owner', 'master', 'control', 'shop profile', 'malik', 'مالک', 'ایڈمن'],
    addedInVersion: '18.6.0'
  },
  {
    id: 'staff_management',
    moduleId: 'staff_management',
    order: 20,
    group: 'roles',
    categories: ['all'],
    roles: ['admin'],
    actionView: 'staff_management',
    titleEn: 'Staff & Users Management (Create NH- Logins & Password Reveal)',
    titleUr: 'عملے کے اکاؤنٹس (NH- لاگ ان اور پاس ورڈ مینجمنٹ)',
    summaryEn:
      'Create unique NH- logins for Managers, Cashiers, and Salesmen with 120k PBKDF2 security + Owner-only encrypted password reveal, active/inactive toggle, and instant username validation.',
    summaryUr:
      'مینیجر، کیشیئر اور سیلز مین کیلئے منفرد NH- لاگ ان بنائیں، ضرورت پڑنے پر مالک کے ذریعے پاس ورڈ چیک کریں اور اکاؤنٹ ایکٹو یا بند کریں۔',
    whenToUseEn: 'Use when hiring new shop staff, changing someone’s role/password, or disabling access for a former worker.',
    whenToUseUr: 'جب دکان پر نیا عملہ رکھنا ہو، رول یا پاس ورڈ بدلنا ہو یا پرانے ملازم کا اکاؤنٹ بند کرنا ہو۔',
    steps: [
      {
        headingEn: 'Create a New Staff Account (NH- ID)',
        headingUr: 'نیا اسٹاف اکاؤنٹ بنائیں',
        detailEn: 'Enter Full Name, Phone, Role (Manager/Cashier/Salesman), unique NH- Username, and a minimum 6-character password.',
        detailUr: 'پورا نام، فون نمبر، رول، منفرد NH- یوزر نیم اور کم از کم 6 حروف کا پاس ورڈ درج کریں۔'
      },
      {
        headingEn: 'Reveal Password or Toggle Active Status',
        headingUr: 'پاس ورڈ دیکھیں یا اکاؤنٹ ایکٹو/بند کریں',
        detailEn: 'Tap the Eye button on any staff card to reveal their password if forgotten, or deactivate an account in 1 tap.',
        detailUr: 'پاس ورڈ بھولنے کی صورت میں کارڈ پر آنکھ کے بٹن سے پاس ورڈ دیکھیں یا کسی ملازم کا اکاؤنٹ فوری بند کریں۔'
      }
    ],
    exampleEn:
      'Example: You hire a new evening cashier "Zain". You enter Username "zain" (system formats NH-zain), set 6+ char password, pick Cashier role → Zain logs in immediately from his phone using NH-zain.',
    exampleUr:
      'مثال: آپ نے شام کی شفٹ کیلئے نیا کیشیئر "زین" رکھا۔ یوزر نیم میں zain لکھا (خودکار NH-zain بن گیا)، 6 حروف کا پاس ورڈ دیا اور Cashier منتخب کیا → زین فوراً اپنے موبائل سے NH-zain لاگ ان کر سکتا ہے۔',
    tipsEn: 'The Smart Assistant strictly blocks all password queries — only authenticated Store Owners in Staff Management can decrypt staff passwords.',
    tipsUr: 'اسمارٹ اسسٹنٹ پاس ورڈ سے متعلق ہر سوال کو بلاک کر دیتا ہے — صرف مالک اسٹاف مینجمنٹ میں پاس ورڈ دیکھ سکتا ہے۔',
    faqs: [
      {
        qEn: 'Can staff see other staff members’ passwords?',
        qUr: 'کیا عملہ ایک دوسرے کے پاس ورڈ دیکھ سکتا ہے؟',
        aEn: 'Never! Staff accounts cannot access Staff Management, and the Smart Assistant strictly blocks all password queries.',
        aUr: 'بالکل نہیں! عملہ اسٹاف مینجمنٹ نہیں کھول سکتا اور اسمارٹ اسسٹنٹ پاس ورڈ کے ہر سوال کو بلاک کر دیتا ہے۔'
      }
    ],
    keywords: ['staff', 'users', 'nh-', 'password', 'reveal', 'create staff', 'manager', 'cashier', 'salesman'],
    addedInVersion: '18.5.0'
  },
  {
    id: 'permissions',
    moduleId: 'permissions',
    order: 21,
    group: 'roles',
    categories: ['all'],
    roles: ['admin'],
    actionView: 'permissions',
    titleEn: 'Permissions (Lock / Unlock Screens & Actions)',
    titleUr: 'پرمیشنز (اسکرینز اور بٹنز کو لاک / ان لاک کریں)',
    summaryEn:
      'Control exactly which screens (Daily Cash, Back Cash, Wholesaler, Monthly Profit, Drive Vault) and actions (Add, Edit, Delete, Manage Prices) each role or individual NH- user can use.',
    summaryUr:
      'طے کریں کہ کون سا رول یا کون سا مخصوص ملازم کون سی اسکرین کھول سکے اور کون سے بٹن (شامل کرنا، ایڈٹ کرنا، ڈیلیٹ کرنا، ریٹ بدلنا) استعمال کر سکے۔',
    whenToUseEn: 'Use whenever you want to restrict a cashier or salesman from deleting entries, editing amounts, or viewing wholesale rates.',
    whenToUseUr: 'جب کسی کیشیئر یا سیلز مین کو انٹری ڈیلیٹ کرنے، رقم بدلنے یا ہول سیلر/منافع دیکھنے سے روکنا ہو۔',
    steps: [
      {
        headingEn: 'Configure Role-Wise Default Locks',
        headingUr: 'رول کے مطابق بنیادی لاک لگائیں',
        detailEn: 'Select Manager, Cashier, or Salesman tab to set default unlocked modules and Add/Edit/Delete/Price permissions for that role.',
        detailUr: 'Manager، Cashier یا Salesman منتخب کر کے طے کریں کہ ان کیلئے کون سے سیکشن کھلے یا لاک رہیں گے۔'
      },
      {
        headingEn: 'Set Individual User Overrides When Needed',
        headingUr: 'کسی خاص ملازم کیلئے الگ پابندی یا اجازت دیں',
        detailEn: 'Override permissions for a specific NH- employee (e.g. allow Senior Cashier to edit entries while keeping Junior Cashiers Add-only).',
        detailUr: 'اگر ایک سینئر کیشیئر کو زیادہ اختیار اور نئے کیشیئر کو کم اختیار دینا ہو تو اس کے نام پر الگ سیٹنگ لگائیں۔'
      }
    ],
    exampleEn:
      'Example: You lock "allowDeleteEntry" for Cashiers. Now Cashiers can add sales and recoveries freely, but if they try to delete any entry, a clear Lock notice blocks deletion.',
    exampleUr:
      'مثال: آپ نے کیشیئر کیلئے "Delete Entry" لاک کر دیا۔ اب کیشیئر سیل اور وصولی تو لکھ سکے گا لیکن غلطی سے یا جان بوجھ کر کوئی انٹری ڈیلیٹ نہیں کر سکے گا۔',
    tipsEn: 'The User Guide and Smart Assistant automatically hide locked modules and block data from locked screens in real time.',
    tipsUr: 'اسمارٹ اسسٹنٹ اور یوزر گائیڈ خودکار طور پر لاک شدہ اسکرینز کا ڈیٹا عملے سے چھپا کر رکھتے ہیں۔',
    faqs: [
      {
        qEn: 'Do permission locks apply offline too?',
        qUr: 'کیا پرمیشنز لاک آف لائن بھی کام کرتے ہیں؟',
        aEn: 'Yes, permissions are cached locally per shop and enforced whether online or offline.',
        aUr: 'جی ہاں، پرمیشنز لوکل ڈیوائس پر محفوظ رہتی ہیں اور آف لائن حالت میں بھی پوری طرح لاگو رہتی ہیں۔'
      }
    ],
    keywords: ['permissions', 'lock', 'unlock', 'allowdelete', 'allowedit', 'allowadd', 'role override', 'پرمیشنز', 'لاک'],
    addedInVersion: '18.5.0'
  },
  {
    id: 'role_cashier',
    moduleId: 'daily_cash',
    order: 22,
    group: 'roles',
    categories: ['all'],
    roles: ['cashier', 'manager', 'admin'],
    actionView: 'daily_cash',
    titleEn: 'Cashier Daily Routine Guide (Morning to Closing)',
    titleUr: 'کیشیئر کی روزانہ ڈیوٹی گائیڈ (صبح سے رات تک)',
    summaryEn:
      'Complete shift checklist for counter cashiers handling Opening Cash, POS Billing, Customer Udhar & Wasooli, EasyLoad SIM balances, and Shift Closing.',
    summaryUr:
      'کاؤنٹر کیشیئر کیلئے صبح اوپننگ کیش سے لے کر پی او ایس بلنگ، کسٹمر ادھار و وصولی، ایزی لوڈ اور رات شفٹ کلوزنگ تک کا مکمل طریقہ۔',
    whenToUseEn: 'Ideal training reference for new cashiers starting their shop counter shift.',
    whenToUseUr: 'نئے کیشیئر کی ٹریننگ اور روزانہ شفٹ کے دوران رہنمائی کیلئے بہترین گائیڈ۔',
    steps: [
      {
        headingEn: 'Morning Start: Verify Opening Cash & SIM Balances',
        headingUr: 'صبح آغاز: اوپننگ کیش اور سم بیلنس چیک کریں',
        detailEn: 'Confirm drawer opening cash in Daily Cash Book and verify Jazz/Zong/Ufone/Telenor opening balances in EasyLoad.',
        detailUr: 'ڈیلی کیش بک میں صبح کا کیش اور ایزی لوڈ میں چاروں سموں کا بیلنس درج کریں۔'
      },
      {
        headingEn: 'During Shift: Log Sales, Udhar, Wasooli & Load Purchases',
        headingUr: 'شفٹ کے دوران سیل، ادھار، وصولی اور لوڈ خریداری لکھیں',
        detailEn: 'Use POS Counter for item bills, Customer Khata for udhar/wasooli, and EasyLoad Purchase in Daily Cash when buying load.',
        detailUr: 'آئٹم بل کیلئے پی او ایس، ادھار/وصولی کیلئے کسٹمر کھاتہ اور نیا لوڈ لینے پر EasyLoad Purchase استعمال کریں۔'
      },
      {
        headingEn: 'Shift End: Record Shift Closing & Check Sync',
        headingUr: 'شفٹ کے اختتام پر کلوزنگ درج کریں اور سنک چیک کریں',
        detailEn: 'Count physical cash in drawer, submit Shift Closing in Daily Cash Book, and enter EasyLoad Closing balances.',
        detailUr: 'گلے کا نقد گن کر Shift Closing درج کریں اور ایزی لوڈ کے رات والے کلوزنگ بیلنس محفوظ کریں۔'
      }
    ],
    exampleEn:
      'Example: Cashier starts shift with Rs. 3,000 opening, collects Rs. 18,000 POS sales + Rs. 4,000 khata wasooli, spends Rs. 500 tea/ice, and enters Rs. 24,500 Shift Closing at 9 PM — Net Shift Sale calculates cleanly.',
    exampleUr:
      'مثال: کیشیئر نے Rs. 3,000 اوپننگ سے شفٹ شروع کی، Rs. 18,000 سیل + Rs. 4,000 ادھار وصولی کی، Rs. 500 خرچہ کیا، اور رات 9 بجے Rs. 24,500 Shift Closing درج کر دی۔',
    tipsEn: 'Use the Smart Assistant’s 1-tap chips ("Today’s Sale", "Pending Khata", "Low Stock") to answer questions in 1 second.',
    tipsUr: 'فوری جواب دینے کیلئے اسمارٹ اسسٹنٹ کے 1-ٹیپ بٹن استعمال کریں۔',
    faqs: [
      {
        qEn: 'What if a module says Locked by Store Admin?',
        qUr: 'اگر کوئی اسکرین "Locked by Store Admin" دکھائے تو؟',
        aEn: 'That section is restricted by your shop owner. Contact your Store Admin if you need access for your shift.',
        aUr: 'وہ سیکشن دکان کے مالک نے محدود رکھا ہے۔ رسائی کیلئے اپنے ایڈمن سے رابطہ کریں۔'
      }
    ],
    keywords: ['cashier', 'shift', 'counter', 'routine', 'duty', 'training'],
    addedInVersion: '18.5.0'
  },
  {
    id: 'role_salesman',
    moduleId: 'items_price',
    order: 23,
    group: 'roles',
    categories: ['all', 'karyana', 'wholesale'],
    roles: ['salesman', 'manager', 'admin'],
    actionView: 'items_price',
    titleEn: 'Salesman & Field Recovery Guide',
    titleUr: 'سیلز مین اور فیلڈ وصولی گائیڈ',
    summaryEn:
      'Quick guide for field salesmen checking Salesman Prices, available bottle/crate stock, customer udhar balances, and assigned reminders — even offline in weak-signal areas.',
    summaryUr:
      'فیلڈ سیلز مین کیلئے سیلز مین ریٹ دیکھنے، دستیاب بوتل/کریٹ اسٹاک، گاہکوں کا باقی ادھار اور ریمائنڈرز مکمل کرنے کی مکمل گائیڈ۔',
    whenToUseEn: 'Use while taking market orders, confirming available crates, or collecting pending customer payments.',
    whenToUseUr: 'مارکیٹ میں آرڈر لیتے وقت، اسٹاک چیک کرتے وقت یا ادھار وصولی کے دوران استعمال کریں۔',
    steps: [
      {
        headingEn: 'Check Salesman Rates & Available Crates',
        headingUr: 'سیلز مین ریٹ اور دستیاب اسٹاک چیک کریں',
        detailEn: 'Open Items Price List or Bottle Stock to confirm Salesman Price and exact crates available before promising delivery.',
        detailUr: 'آرڈر پکا کرنے سے پہلے پرائس لسٹ میں Salesman Rate اور بوتل اسٹاک میں موجودہ مقدار چیک کریں۔'
      },
      {
        headingEn: 'Verify Pending Customer Udhar Before New Credit',
        headingUr: 'نئے ادھار سے پہلے گاہک کا پرانا بقایا چیک کریں',
        detailEn: 'Ask the Smart Assistant by customer name (e.g. "Hamza ka khata batao") before taking another credit order.',
        detailUr: 'نیا ادھار دینے سے پہلے اسمارٹ اسسٹنٹ میں گاہک کا نام لکھ کر اس کا پرانا بقایا چیک کر لیں۔'
      }
    ],
    exampleEn:
      'Example: In the market with no mobile internet, Salesman opens NH POS, asks AI Bot "Rashid General Store ka khata", sees Rs. 12,000 pending, collects Rs. 5,000 recovery, and everything syncs once back in signal.',
    exampleUr:
      'مثال: مارکیٹ میں سگنل نہ ہونے پر بھی سیلز مین AI بوٹ سے "راشد جنرل اسٹور کا کھاتہ" پوچھ کر Rs. 12,000 بقایا دیکھ لیتا ہے، Rs. 5,000 وصول کر کے درج کرتا ہے اور سگنل آتے ہی خودکار سنک ہو جاتا ہے۔',
    tipsEn: 'Works 100% offline in the market — never waits for internet during customer visits.',
    tipsUr: 'مارکیٹ میں نیٹ نہ ہونے پر بھی 100 فیصد آف لائن چلتا ہے۔',
    faqs: [
      {
        qEn: 'Can a salesman view shop profit or owner expenses?',
        qUr: 'کیا سیلز مین دکان کا منافع یا اخراجات دیکھ سکتا ہے؟',
        aEn: 'No. Profit, owner expenses, and Back Cash vault are protected and hidden from salesman accounts.',
        aUr: 'نہیں۔ منافع، اخراجات اور بیک کیش صرف مالک کیلئے محفوظ ہوتے ہیں۔'
      }
    ],
    keywords: ['salesman', 'field', 'order', 'crates', 'delivery', 'recovery'],
    addedInVersion: '18.5.0'
  }
];

export const DAY_ONE_SETUP_CHECKLIST: GuideChecklistItem[] = [
  {
    id: 'day1_opening_cash',
    order: 1,
    roles: ['admin', 'manager', 'cashier'],
    moduleId: 'daily_cash',
    actionView: 'daily_cash',
    titleEn: 'Enter Morning Opening Cash',
    titleUr: 'صبح کا اوپننگ کیش درج کریں',
    detailEn: 'Record the exact cash currently in your shop drawer in Daily Cash Book.',
    detailUr: 'روزانہ کیش بک میں دکان کے گلے میں موجود ابتدائی رقم درج کریں۔'
  },
  {
    id: 'day1_items_price',
    order: 2,
    roles: ['admin', 'manager', 'cashier', 'salesman'],
    moduleId: 'items_price',
    actionView: 'items_price',
    titleEn: 'Add Top Karyana / Shop Items',
    titleUr: 'اہم کریانہ اور دکان کی اشیاء شامل کریں',
    detailEn: 'Add at least 5 fast-moving items with selling prices for instant POS billing.',
    detailUr: 'تیز بلنگ کیلئے کم از کم 5 زیادہ بکنے والی اشیاء قیمت کے ساتھ شامل کریں۔'
  },
  {
    id: 'day1_easyload_sim',
    order: 3,
    roles: ['admin', 'manager', 'cashier'],
    moduleId: 'easyload',
    actionView: 'easyload',
    titleEn: 'Set EasyLoad SIM Opening Balances',
    titleUr: 'ایزی لوڈ سمز کا اوپننگ بیلنس سیٹ کریں',
    detailEn: 'Enter Jazz, Zong, Ufone, and Telenor SIM balances to auto-track daily commission.',
    detailUr: 'جاز، زونگ، یوفون اور ٹیلی نار کا بیلنس درج کریں تاکہ کمیشن خودکار نکل سکے۔'
  },
  {
    id: 'day1_customer_khata',
    order: 4,
    roles: ['admin', 'manager', 'cashier'],
    moduleId: 'customer',
    actionView: 'customer',
    titleEn: 'Add Existing Customer Udhar Balances',
    titleUr: 'پرانے گاہکوں کا باقی ادھار درج کریں',
    detailEn: 'Transfer pending udhar from your paper register into Customer Khata with phone numbers.',
    detailUr: 'کاغذی رجسٹر سے پرانے گاہکوں کا بقایا ادھار فون نمبر کے ساتھ درج کریں۔'
  },
  {
    id: 'day1_wholesaler_bills',
    order: 5,
    roles: ['admin', 'manager'],
    moduleId: 'wholesaler',
    actionView: 'wholesaler',
    titleEn: 'Log Pending Wholesaler / Dealer Bills',
    titleUr: 'ہول سیلر اور ڈیلر کے باقی بل درج کریں',
    detailEn: 'Enter unpaid distributor bills so your payable ledger is always clear.',
    detailUr: 'ایجنسی اور ڈیلر کے واجب الادا بل درج کریں تاکہ حساب صاف رہے۔'
  },
  {
    id: 'day1_staff_accounts',
    order: 6,
    roles: ['admin'],
    moduleId: 'staff_management',
    actionView: 'staff_management',
    titleEn: 'Create Staff Logins & Permissions',
    titleUr: 'عملے کے لاگ ان اور پرمیشنز سیٹ کریں',
    detailEn: 'Create separate NH- logins for your cashier/salesman and lock sensitive screens.',
    detailUr: 'کیشیئر اور سیلز مین کے الگ NH- اکاؤنٹ بنائیں اور حساس اسکرینز لاک کریں۔'
  }
];
