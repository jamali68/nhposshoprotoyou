/**
 * Automated Verification Suite for EasyLoad Purchase Reversal & Reports Center
 * Run with: npx tsx scripts/test-easyload-purchase.ts
 */

import assert from 'node:assert/strict';
import type { DailyTransaction, EasyloadRecord } from '../src/types/pos';
import {
  applyEasyloadPurchaseDelta,
  buildEasyloadPurchaseCsv,
  buildEasyloadPurchaseReport,
  calculateEasyloadPurchaseBreakdown,
  formatEasyloadPurchaseDescription,
  parseEasyloadPurchaseFromTransaction
} from '../src/core/easyloadPurchaseEngine';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('\nRunning EasyLoad Purchase Reversal & Report Tests...\n');

test('Add + Delete EasyLoad purchase completely reverses Dashboard purchase & commission to 0', () => {
  const date = '2026-12-05';
  const breakdown = calculateEasyloadPurchaseBreakdown(10000);
  assert.equal(breakdown.commissionEarned, 240);
  assert.equal(breakdown.simBalanceAdded, 10240);

  let records: Record<string, EasyloadRecord> = {};
  records = applyEasyloadPurchaseDelta(
    records,
    date,
    'jazz',
    breakdown.simBalanceAdded,
    breakdown.commissionEarned
  ).nextRecords;

  assert.equal(records[date].jazz_purchase, 10240);
  assert.equal(records[date].total_commission_earned, 240);

  const tx: DailyTransaction = {
    id: 'dt-1',
    type: 'out',
    amount: 10000,
    description: formatEasyloadPurchaseDescription('jazz', 10000, 10240, 'Jazz Franchise'),
    transaction_date: date,
    created_by: 'admin',
    extra_fields: {
      easyload_purchase: {
        network: 'jazz',
        paidAmount: 10000,
        commissionPercent: 2.4,
        commissionEarned: 240,
        simBalanceAdded: 10240,
        note: 'Jazz Franchise'
      }
    }
  };

  const parsed = parseEasyloadPurchaseFromTransaction(tx);
  assert.ok(parsed);
  assert.equal(parsed.network, 'jazz');
  assert.equal(parsed.simBalanceAdded, 10240);
  assert.equal(parsed.commissionEarned, 240);

  // Reverse on delete
  records = applyEasyloadPurchaseDelta(
    records,
    tx.transaction_date,
    parsed.network,
    -parsed.simBalanceAdded,
    -parsed.commissionEarned
  ).nextRecords;

  assert.equal(records[date].jazz_purchase, 0);
  assert.equal(records[date].total_commission_earned, 0);
});

test('Legacy EasyLoad purchase entry (without extra_fields) parses & reverses accurately on delete', () => {
  const date = '2026-12-04';
  const legacyTx: DailyTransaction = {
    id: 'dt-legacy',
    type: 'out',
    amount: 5000,
    description: 'Easyload Purchase (ZONG) - Paid: Rs. 5,000 | Received: Rs. 5,120 (Morning Load)',
    transaction_date: date,
    created_by: 'cashier'
  };

  let records: Record<string, EasyloadRecord> = applyEasyloadPurchaseDelta(
    {},
    date,
    'zong',
    5120,
    120
  ).nextRecords;

  const parsed = parseEasyloadPurchaseFromTransaction(legacyTx);
  assert.ok(parsed);
  assert.equal(parsed.network, 'zong');
  assert.equal(parsed.paidAmount, 5000);
  assert.equal(parsed.simBalanceAdded, 5120);
  assert.equal(parsed.commissionEarned, 120);
  assert.equal(parsed.note, 'Morning Load');

  records = applyEasyloadPurchaseDelta(
    records,
    date,
    parsed.network,
    -parsed.simBalanceAdded,
    -parsed.commissionEarned
  ).nextRecords;

  assert.equal(records[date].zong_purchase, 0);
  assert.equal(records[date].total_commission_earned, 0);
});

test('Deleting one purchase leaves other purchases on the same date intact', () => {
  const date = '2026-12-05';
  let records: Record<string, EasyloadRecord> = {};
  records = applyEasyloadPurchaseDelta(records, date, 'jazz', 10240, 240).nextRecords;
  records = applyEasyloadPurchaseDelta(records, date, 'jazz', 5120, 120).nextRecords;
  records = applyEasyloadPurchaseDelta(records, date, 'telenor', 2048, 48).nextRecords;

  assert.equal(records[date].jazz_purchase, 15360);
  assert.equal(records[date].telenor_purchase, 2048);
  assert.equal(records[date].total_commission_earned, 408);

  // Delete the Rs. 5,000 Jazz purchase only
  records = applyEasyloadPurchaseDelta(records, date, 'jazz', -5120, -120).nextRecords;

  assert.equal(records[date].jazz_purchase, 10240);
  assert.equal(records[date].telenor_purchase, 2048);
  assert.equal(records[date].total_commission_earned, 288);
});

test('Editing purchase amount & moving date reverses old date and applies to new date', () => {
  const oldDate = '2026-12-04';
  const newDate = '2026-12-05';

  let records = applyEasyloadPurchaseDelta({}, oldDate, 'ufone', 10240, 240).nextRecords;
  const updatedCalc = calculateEasyloadPurchaseBreakdown(4000); // 4096, 96

  records = applyEasyloadPurchaseDelta(records, oldDate, 'ufone', -10240, -240).nextRecords;
  records = applyEasyloadPurchaseDelta(
    records,
    newDate,
    'ufone',
    updatedCalc.simBalanceAdded,
    updatedCalc.commissionEarned
  ).nextRecords;

  assert.equal(records[oldDate].ufone_purchase, 0);
  assert.equal(records[oldDate].total_commission_earned, 0);
  assert.equal(records[newDate].ufone_purchase, 4096);
  assert.equal(records[newDate].total_commission_earned, 96);
});

test('Reversal clamps safely at 0 and never produces negative numbers', () => {
  const date = '2026-12-05';
  const records = applyEasyloadPurchaseDelta({}, date, 'jazz', -5120, -120).nextRecords;
  assert.equal(records[date].jazz_purchase, 0);
  assert.equal(records[date].total_commission_earned, 0);
});

test('Non-EasyLoad Shop Cash transactions are ignored by purchase parser', () => {
  const normalExpense: DailyTransaction = {
    id: 'dt-exp',
    type: 'out',
    amount: 500,
    description: 'Shop Electricity Bill',
    transaction_date: '2026-12-05',
    created_by: 'admin'
  };
  assert.equal(parseEasyloadPurchaseFromTransaction(normalExpense), null);
});

test('EasyLoad Purchase Report builds accurate date-wise, network-wise, filtered totals & CSV', () => {
  const txs: DailyTransaction[] = [
    {
      id: 'p1',
      type: 'out',
      amount: 10000,
      description: formatEasyloadPurchaseDescription('jazz', 10000, 10240, 'Dealer Ali'),
      transaction_date: '2026-12-05',
      created_by: 'admin',
      created_by_name: 'Owner',
      extra_fields: {
        easyload_purchase: {
          network: 'jazz',
          paidAmount: 10000,
          commissionPercent: 2.4,
          commissionEarned: 240,
          simBalanceAdded: 10240,
          note: 'Dealer Ali'
        }
      }
    },
    {
      id: 'p2',
      type: 'out',
      amount: 5000,
      description: 'Easyload Purchase (ZONG) - Paid: Rs. 5,000 | Received: Rs. 5,120 (Evening)',
      transaction_date: '2026-12-05',
      created_by: 'cashier',
      created_by_name: 'Cashier 1'
    },
    {
      id: 'p3',
      type: 'out',
      amount: 2000,
      description: 'Easyload Purchase (TELENOR) - Paid: Rs. 2,000 | Received: Rs. 2,048',
      transaction_date: '2026-12-03',
      created_by: 'admin',
      created_by_name: 'Owner'
    },
    {
      id: 'exp1',
      type: 'out',
      amount: 300,
      description: 'Tea Expense',
      transaction_date: '2026-12-05',
      created_by: 'admin'
    }
  ];

  const report = buildEasyloadPurchaseReport({
    dailyTransactions: txs,
    easyloadRecords: {}
  });

  assert.equal(report.grandTotals.totalEntries, 3);
  assert.equal(report.grandTotals.activeDays, 2);
  assert.equal(report.grandTotals.totalPaid, 17000);
  assert.equal(report.grandTotals.totalReceived, 17408);
  assert.equal(report.grandTotals.totalCommission, 408);
  assert.equal(report.networkTotals.jazz.received, 10240);
  assert.equal(report.networkTotals.zong.received, 5120);
  assert.equal(report.networkTotals.telenor.received, 2048);
  assert.equal(report.dateSummaries[0].date, '2026-12-05');
  assert.equal(report.dateSummaries[0].totalReceived, 15360);

  // Filter by date range + network
  const filtered = buildEasyloadPurchaseReport({
    dailyTransactions: txs,
    easyloadRecords: {},
    fromDate: '2026-12-05',
    toDate: '2026-12-05',
    networkFilter: 'jazz'
  });
  assert.equal(filtered.grandTotals.totalEntries, 1);
  assert.equal(filtered.grandTotals.totalPaid, 10000);

  // CSV export includes header + rows
  const csv = buildEasyloadPurchaseCsv(report.entries);
  assert.match(csv, /^Date,Network,Cash Paid/);
  assert.match(csv, /JAZZ,10000,10240,240,Dealer Ali/);
});

console.log(`\n✅ All ${passed} EasyLoad Purchase Reversal & Report assertions PASSED!\n`);
