/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SlipPartyCategory = 'customer' | 'wholesaler';

interface SlipSequenceStore {
  nextNumber: number;
  assignedByRecordId: Record<string, string>;
}

const MEMORY_FALLBACK_STORES: Record<string, SlipSequenceStore> = {};

function getStorageKey(shopId: string, category: SlipPartyCategory): string {
  const cleanShopId = (shopId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'default';
  return `nh_pos_slip_invoice_seq_v1_${cleanShopId}_${category}`;
}

function readStore(key: string): SlipSequenceStore {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SlipSequenceStore>;
      if (parsed && typeof parsed === 'object') {
        const nextNumber =
          typeof parsed.nextNumber === 'number' && Number.isFinite(parsed.nextNumber) && parsed.nextNumber >= 1
            ? Math.floor(parsed.nextNumber)
            : 1;
        const assignedByRecordId: Record<string, string> = {};
        if (parsed.assignedByRecordId && typeof parsed.assignedByRecordId === 'object') {
          for (const [k, v] of Object.entries(parsed.assignedByRecordId)) {
            if (typeof v === 'string' && v.trim()) {
              assignedByRecordId[k] = v.trim();
            }
          }
        }
        return { nextNumber, assignedByRecordId };
      }
    }
  } catch {
    // Fallback to in-memory store below
  }

  if (!MEMORY_FALLBACK_STORES[key]) {
    MEMORY_FALLBACK_STORES[key] = { nextNumber: 1, assignedByRecordId: {} };
  }
  return MEMORY_FALLBACK_STORES[key];
}

function writeStore(key: string, store: SlipSequenceStore): void {
  MEMORY_FALLBACK_STORES[key] = store;
  try {
    localStorage.setItem(key, JSON.stringify(store));
  } catch {
    // Ignore quota/private-mode storage errors; memory fallback still protects the active session
  }
}

/**
 * Returns the permanent, unchangeable per-shop sequential slip invoice number
 * starting at 01:
 *   - Customer -> "Customer 01", "Customer 02", ...
 *   - Wholesaler -> "Wholesaler 01", "Wholesaler 02", ...
 */
export function getOrAssignPermanentSlipInvoice(
  shopId: string,
  category: SlipPartyCategory,
  recordId: string
): string {
  const cleanRecordId = String(recordId || '').trim();
  const prefix = category === 'customer' ? 'Customer' : 'Wholesaler';
  if (!cleanRecordId) return `${prefix} 01`;

  const key = getStorageKey(shopId, category);
  const store = readStore(key);

  const existing = store.assignedByRecordId[cleanRecordId];
  if (existing) {
    return existing;
  }

  const nextNum = Math.max(1, store.nextNumber || 1);
  const formatted = `${prefix} ${String(nextNum).padStart(2, '0')}`;

  store.assignedByRecordId[cleanRecordId] = formatted;
  store.nextNumber = nextNum + 1;
  writeStore(key, store);

  return formatted;
}
