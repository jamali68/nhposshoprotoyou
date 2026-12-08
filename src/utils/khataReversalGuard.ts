/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CustomerBill, EditHistoryRecord, WholesalerBill } from '../types/pos';

export type KhataPartyType = 'customer' | 'wholesaler';

export type ReversalOperationType =
  | 'restore_deleted_entry'
  | 'delete_daily_transaction';

export interface KhataReversalTarget {
  id: string;
  billId?: string | null;
  partyType?: 'customer' | 'wholesaler' | 'none' | string;
  source?: string;
  transactionType: string;
  amount: number;
  description?: string;
  transactionDate?: string;
}

export interface KhataLedgerStoreSnapshot {
  customers: ReadonlyArray<CustomerBill>;
  wholesalers: ReadonlyArray<WholesalerBill>;
}

export const ORPHANED_KHATA_MESSAGES: Readonly<Record<KhataPartyType, string>> = {
  customer: 'Reversal aborted: Associated Customer Khata has been deleted.',
  wholesaler: 'Reversal aborted: Associated Wholesaler Khata has been deleted.'
};

/**
 * Distinct exception thrown/emitted whenever a financial reversal targets a
 * Customer Khata or Wholesaler Khata parent entity that no longer exists.
 */
export class OrphanedTransactionException extends Error {
  public readonly code = 'ORPHANED_TRANSACTION_EXCEPTION' as const;
  public readonly partyType: KhataPartyType;
  public readonly billId: string | null;
  public readonly transactionId: string;
  public readonly operation: ReversalOperationType;
  public readonly amount: number;
  public readonly transactionDate: string;
  public readonly description: string;
  public readonly userMessage: string;
  public readonly timestamp: string;

  constructor(params: {
    partyType: KhataPartyType;
    billId?: string | null;
    transactionId: string;
    operation: ReversalOperationType;
    amount: number;
    transactionDate?: string;
    description?: string;
  }) {
    const userMessage = ORPHANED_KHATA_MESSAGES[params.partyType];
    super(userMessage);
    this.name = 'OrphanedTransactionException';
    this.partyType = params.partyType;
    this.billId = params.billId ? String(params.billId) : null;
    this.transactionId = params.transactionId;
    this.operation = params.operation;
    this.amount = Number(params.amount) || 0;
    this.transactionDate = params.transactionDate || new Date().toISOString().slice(0, 10);
    this.description = (params.description || '').trim();
    this.userMessage = userMessage;
    this.timestamp = new Date().toISOString();
    Object.setPrototypeOf(this, OrphanedTransactionException.prototype);
  }
}

export type ParentKhataValidationResult =
  | {
      requiresKhataValidation: false;
      valid: true;
      partyType: null;
      parentAccount: null;
    }
  | {
      requiresKhataValidation: true;
      valid: true;
      partyType: 'customer';
      parentAccount: CustomerBill;
    }
  | {
      requiresKhataValidation: true;
      valid: true;
      partyType: 'wholesaler';
      parentAccount: WholesalerBill;
    }
  | {
      requiresKhataValidation: true;
      valid: false;
      partyType: KhataPartyType;
      parentAccount: null;
      exception: OrphanedTransactionException;
    };

/**
 * Normalizes and resolves whether a financial transaction belongs to a
 * Customer Khata or Wholesaler Khata parent entity.
 */
export function resolveKhataPartyType(
  target: Pick<KhataReversalTarget, 'partyType' | 'source'>
): KhataPartyType | null {
  if (target.partyType === 'customer' || target.source === 'customer_khata') {
    return 'customer';
  }
  if (target.partyType === 'wholesaler' || target.source === 'wholesaler_khata') {
    return 'wholesaler';
  }
  return null;
}

/**
 * Unified Synchronous Pre-Reversal Validation Helper (Offline & Online Safe).
 * Verifies against the authoritative local state cache that the parent
 * Customer Khata or Wholesaler Khata still exists before any reversal runs.
 */
export function validateParentKhataExists(
  target: KhataReversalTarget,
  operation: ReversalOperationType,
  store: KhataLedgerStoreSnapshot
): ParentKhataValidationResult {
  // Restoring a deleted Khata Account itself (type === 'khata_account') recreates the parent entity.
  if (target.transactionType === 'khata_account') {
    return {
      requiresKhataValidation: false,
      valid: true,
      partyType: null,
      parentAccount: null
    };
  }

  const partyType = resolveKhataPartyType(target);
  if (!partyType) {
    return {
      requiresKhataValidation: false,
      valid: true,
      partyType: null,
      parentAccount: null
    };
  }

  const normalizedBillId = target.billId ? String(target.billId).trim() : '';

  if (partyType === 'customer') {
    const parentAccount = normalizedBillId
      ? store.customers.find(c => c.id === normalizedBillId) || null
      : null;

    if (!parentAccount) {
      return {
        requiresKhataValidation: true,
        valid: false,
        partyType: 'customer',
        parentAccount: null,
        exception: new OrphanedTransactionException({
          partyType: 'customer',
          billId: normalizedBillId || null,
          transactionId: target.id,
          operation,
          amount: target.amount,
          transactionDate: target.transactionDate,
          description: target.description
        })
      };
    }

    return {
      requiresKhataValidation: true,
      valid: true,
      partyType: 'customer',
      parentAccount
    };
  }

  const parentAccount = normalizedBillId
    ? store.wholesalers.find(w => w.id === normalizedBillId) || null
    : null;

  if (!parentAccount) {
    return {
      requiresKhataValidation: true,
      valid: false,
      partyType: 'wholesaler',
      parentAccount: null,
      exception: new OrphanedTransactionException({
        partyType: 'wholesaler',
        billId: normalizedBillId || null,
        transactionId: target.id,
        operation,
        amount: target.amount,
        transactionDate: target.transactionDate,
        description: target.description
      })
    };
  }

  return {
    requiresKhataValidation: true,
    valid: true,
    partyType: 'wholesaler',
    parentAccount
  };
}

export interface PreReversalExecutionResult<T = void> {
  executed: boolean;
  validation: ParentKhataValidationResult;
  exception?: OrphanedTransactionException;
  result?: T;
}

/**
 * State Modification Wrapper / Validation Middleware.
 * Guarantees that neither Customer Khata nor Wholesaler Khata can execute an
 * orphaned reversal or alter the cash drawer balance when the parent account
 * has been deleted/purged.
 */
export function executeWithPreReversalGuard<T = void>(params: {
  target: KhataReversalTarget;
  operation: ReversalOperationType;
  store: KhataLedgerStoreSnapshot;
  onOrphanedException: (exception: OrphanedTransactionException) => void;
  onExecute: (
    validation: Exclude<ParentKhataValidationResult, { valid: false }>
  ) => T;
}): PreReversalExecutionResult<T> {
  const validation = validateParentKhataExists(
    params.target,
    params.operation,
    params.store
  );

  if (!validation.valid) {
    params.onOrphanedException(validation.exception);
    return {
      executed: false,
      validation,
      exception: validation.exception
    };
  }

  const result = params.onExecute(validation);
  return {
    executed: true,
    validation,
    result
  };
}

export interface OrphanedReversalAuthAuditDoc {
  id: string;
  action: 'orphaned_transaction_reversal_aborted';
  code: 'ORPHANED_TRANSACTION_EXCEPTION';
  party_type: KhataPartyType;
  bill_id: string;
  transaction_id: string;
  operation: ReversalOperationType;
  amount: number;
  note: string;
  description: string;
  transaction_date: string;
  actor: string;
  timestamp: number;
  created_at: string;
  success: false;
}

/**
 * Builds a Firestore-rules-compliant audit trail entry for shops/{shopId}/auth_audit_logs.
 */
export function buildOrphanedAuthAuditPayload(
  exception: OrphanedTransactionException,
  actor: string
): OrphanedReversalAuthAuditDoc {
  const now = Date.now();
  const safeActor = (actor || 'user').slice(0, 120);
  const safeDesc = (exception.description || 'Ledger Entry').slice(0, 500);
  return {
    id: `orphan-rev-${now}-${Math.floor(Math.random() * 1000)}`,
    action: 'orphaned_transaction_reversal_aborted',
    code: exception.code,
    party_type: exception.partyType,
    bill_id: exception.billId || 'MISSING_ACCOUNT_ID',
    transaction_id: exception.transactionId.slice(0, 128),
    operation: exception.operation,
    amount: exception.amount,
    note: `${exception.userMessage} (${safeDesc})`.slice(0, 2000),
    description: safeDesc,
    transaction_date: exception.transactionDate,
    actor: safeActor,
    timestamp: now,
    created_at: exception.timestamp,
    success: false
  };
}

/**
 * Builds an immutable EditHistoryRecord audit entry so admins can inspect
 * blocked orphaned reversals directly in the in-app Audit Trail.
 */
export function buildOrphanedEditHistoryPayload(
  exception: OrphanedTransactionException,
  actor: string
): EditHistoryRecord {
  const safeDesc = (exception.description || 'Ledger Entry').slice(0, 300);
  return {
    id: `eh-orphan-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    transaction_id: exception.transactionId,
    source: 'shop',
    old_amount: exception.amount,
    new_amount: exception.amount,
    edited_by: (actor || 'user').slice(0, 120),
    edited_at: exception.timestamp,
    is_read: false,
    note: `[ORPHANED REVERSAL BLOCKED] ${exception.userMessage} (${safeDesc})`,
    transaction_date: exception.transactionDate
  };
}
