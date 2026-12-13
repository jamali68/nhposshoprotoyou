/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { ParsedSqlTable, TargetEntity, computeColumnMappings } from './sqlParser';

export type DetectedFileFormat = 'xlsx' | 'xls' | 'csv' | 'json' | 'sql' | 'unknown';

export interface SpreadsheetParseResult {
  success: boolean;
  detectedFormat: 'xlsx' | 'xls' | 'csv';
  tables: ParsedSqlTable[];
  error?: string;
}

/**
 * Infer best POS TargetEntity from sheet/file name and column headers
 */
export function guessEntityFromHeaders(tableName: string, columns: string[]): TargetEntity {
  const t = tableName.toLowerCase();
  const cols = columns.map(c => c.toLowerCase());

  const hasAny = (keys: string[]) => keys.some(k => cols.some(c => c === k || c.includes(k)));

  if (
    t.includes('wholesaler') ||
    t.includes('supplier') ||
    t.includes('vendor') ||
    t.includes('dealer') ||
    hasAny(['supplier_number', 'wholesaler_name', 'supplier_name', 'vendor_name'])
  ) {
    return 'wholesalers';
  }
  if (
    t.includes('customer') ||
    t.includes('khata') ||
    t.includes('client') ||
    t.includes('party') ||
    hasAny(['customer_name', 'phone_number', 'remaining_balance', 'udhar'])
  ) {
    return 'customers';
  }
  if (
    t.includes('daily') ||
    t.includes('cash') ||
    t.includes('transaction') ||
    t.includes('ledger') ||
    t.includes('expense') ||
    hasAny(['transaction_date', 'narration', 'particulars', 'cash_type'])
  ) {
    return 'daily_transactions';
  }
  return 'bottle_items';
}

/**
 * Build a ParsedSqlTable from an array of record objects
 */
export function buildParsedTableFromRows(tableName: string, rawRows: Record<string, any>[]): ParsedSqlTable {
  const cleanRows: Record<string, any>[] = [];
  const colSet = new Set<string>();

  rawRows.forEach(row => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return;
    const cleanedRow: Record<string, any> = {};
    let hasNonEmptyValue = false;
    Object.entries(row).forEach(([rawKey, val]) => {
      const key = String(rawKey || '').trim();
      if (!key || key.startsWith('__EMPTY')) {
        // Keep __EMPTY only if it has a real value, renamed cleanly
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          const fallbackKey = key || 'column';
          colSet.add(fallbackKey);
          cleanedRow[fallbackKey] = val;
          hasNonEmptyValue = true;
        }
        return;
      }
      colSet.add(key);
      const normalizedVal = typeof val === 'string' ? val.trim() : val;
      if (normalizedVal !== null && normalizedVal !== undefined && normalizedVal !== '') {
        hasNonEmptyValue = true;
      }
      cleanedRow[key] = normalizedVal;
    });
    if (hasNonEmptyValue) {
      cleanRows.push(cleanedRow);
    }
  });

  const columns = Array.from(colSet);
  const suggestedEntity = guessEntityFromHeaders(tableName, columns);
  const { defaultMappings, unmappedColumns } = computeColumnMappings(columns, suggestedEntity);

  return {
    tableName,
    columns,
    rows: cleanRows,
    suggestedEntity,
    defaultMappings,
    unmappedColumns,
    totalRows: cleanRows.length
  };
}

/**
 * Detect Excel binary formats (.xlsx ZIP header or .xls OLE2 header) from ArrayBuffer magic bytes
 */
export function detectExcelMagicBytes(buffer: ArrayBuffer): 'xlsx' | 'xls' | null {
  if (!buffer || buffer.byteLength < 4) return null;
  const bytes = new Uint8Array(buffer.slice(0, 8));
  // XLSX / ZIP signature: 50 4B 03 04 ("PK..")
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return 'xlsx';
  }
  // Legacy XLS / OLE2 Compound Binary signature: D0 CF 11 E0 A1 B1 1A E1
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return 'xls';
  }
  return null;
}

/**
 * Parse .xlsx or .xls workbook ArrayBuffer into selectable ParsedSqlTable sheets
 */
export function parseExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string,
  formatHint: 'xlsx' | 'xls'
): SpreadsheetParseResult {
  try {
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      return {
        success: false,
        detectedFormat: formatHint,
        tables: [],
        error: 'No worksheets were found inside this Excel file.'
      };
    }

    const tables: ParsedSqlTable[] = [];

    workbook.SheetNames.forEach(sheetName => {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return;
      const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
        defval: '',
        raw: false
      });
      if (jsonRows.length === 0) return;
      const table = buildParsedTableFromRows(sheetName || fileName.replace(/\.(xlsx|xls)$/i, ''), jsonRows);
      if (table.totalRows > 0 && table.columns.length > 0) {
        tables.push(table);
      }
    });

    if (tables.length === 0) {
      return {
        success: false,
        detectedFormat: formatHint,
        tables: [],
        error: 'This Excel workbook has no readable rows or column headers.'
      };
    }

    return {
      success: true,
      detectedFormat: formatHint,
      tables
    };
  } catch (err: any) {
    return {
      success: false,
      detectedFormat: formatHint,
      tables: [],
      error: `Failed to read Excel file: ${err?.message || 'Corrupted or unsupported workbook'}`
    };
  }
}

/**
 * RFC-4180 compliant CSV / TSV / Semicolon-delimited text parser (UTF-8 safe for Urdu & English)
 */
export function parseCsvText(rawText: string, fileName: string): SpreadsheetParseResult {
  try {
    const cleaned = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      return {
        success: false,
        detectedFormat: 'csv',
        tables: [],
        error: 'The selected CSV file is empty.'
      };
    }

    // Auto-detect delimiter from first non-empty line (comma, semicolon, or tab)
    const firstLine = cleaned.split(/\r?\n/)[0] || '';
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semiCount = (firstLine.match(/;/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;
    let delimiter = ',';
    if (tabCount > commaCount && tabCount >= semiCount) {
      delimiter = '\t';
    } else if (semiCount > commaCount) {
      delimiter = ';';
    }

    const matrix: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      const next = cleaned[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentField += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentField += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          currentRow.push(currentField.trim());
          currentField = '';
        } else if (ch === '\r' && next === '\n') {
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell !== '')) matrix.push(currentRow);
          currentRow = [];
          currentField = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell !== '')) matrix.push(currentRow);
          currentRow = [];
          currentField = '';
        } else {
          currentField += ch;
        }
      }
    }

    if (currentField !== '' || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      if (currentRow.some(cell => cell !== '')) matrix.push(currentRow);
    }

    if (matrix.length < 2) {
      return {
        success: false,
        detectedFormat: 'csv',
        tables: [],
        error: 'CSV file must contain a header row and at least one data row.'
      };
    }

    const headers = matrix[0].map((h, idx) => h.trim() || `column_${idx + 1}`);
    const rowObjects: Record<string, any>[] = [];

    for (let r = 1; r < matrix.length; r++) {
      const cells = matrix[r];
      const obj: Record<string, any> = {};
      headers.forEach((header, cIdx) => {
        obj[header] = cells[cIdx] !== undefined ? cells[cIdx] : '';
      });
      rowObjects.push(obj);
    }

    const baseName = fileName.replace(/\.(csv|tsv|txt)$/i, '') || 'csv_data';
    const table = buildParsedTableFromRows(baseName, rowObjects);

    if (table.totalRows === 0 || table.columns.length === 0) {
      return {
        success: false,
        detectedFormat: 'csv',
        tables: [],
        error: 'No valid data rows were found in this CSV file.'
      };
    }

    return {
      success: true,
      detectedFormat: 'csv',
      tables: [table]
    };
  } catch (err: any) {
    return {
      success: false,
      detectedFormat: 'csv',
      tables: [],
      error: `Failed to parse CSV file: ${err?.message || 'Invalid format'}`
    };
  }
}

/**
 * Heuristic check to see if plain text looks like CSV (at least 2 lines with consistent delimiter)
 */
export function looksLikeCsvText(text: string): boolean {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;
  const first = lines[0];
  const second = lines[1];
  for (const delim of [',', ';', '\t']) {
    const c1 = first.split(delim).length - 1;
    const c2 = second.split(delim).length - 1;
    if (c1 >= 1 && c2 >= 1) return true;
  }
  return false;
}
