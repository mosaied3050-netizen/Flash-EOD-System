import type {
  DailyTrendPoint,
  DateRangePreset,
  InputCategory,
  LedgerTotals,
  RepSummary,
  TransactionInput,
  TransactionRecord,
} from '../types';

/** Round monetary numbers safely to 2 decimal places */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Parse arbitrary cell or input string into a clean number */
export function parseMoney(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? roundMoney(raw) : 0;
  }
  if (typeof raw !== 'string') return 0;
  const cleaned = raw.replace(/[^0-9.-]/g, '').trim();
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? roundMoney(parsed) : 0;
}

/**
 * Core Formula 1: Order Value = Cash (D) + Visa (E) + Installment (F)
 * Used on customer receipts and total revenue summaries.
 */
export function calculateOrderValue(cash: number, visa: number, installment: number): number {
  return roundMoney(parseMoney(cash) + parseMoney(visa) + parseMoney(installment));
}

/**
 * Core Formula 2: Actual Cash = Cash (D) - Deposit (G)
 * Used to calculate the physical cash collected by each Customer Service rep.
 */
export function calculateActualCash(cash: number, deposit: number): number {
  return roundMoney(parseMoney(cash) - parseMoney(deposit));
}

/** Interpret Google Sheets cell values for Lv3 column (I) */
export function parseLv3Flag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw > 0;
  if (typeof raw !== 'string') return false;
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return false;
  return ['yes', 'y', 'true', '1', 'lv3', 'lv 3', 'level 3', 'l3', 'x', '✓'].includes(normalized);
}

/** Classify a transaction based on populated columns A, B, C */
export function classifyInputCategory(record: Pick<TransactionInput, 'serviceOrderNo' | 'partSale' | 'screenProtector'>): InputCategory {
  const hasSO = record.serviceOrderNo.trim().length > 0;
  const hasPart = record.partSale.trim().length > 0;
  const hasScreen = record.screenProtector.trim().length > 0;
  const activeCount = [hasSO, hasPart, hasScreen].filter(Boolean).length;

  if (activeCount > 1) return 'Combined';
  if (hasSO) return 'Service Order';
  if (hasPart) return 'Part Sale';
  if (hasScreen) return 'Screen Protector';
  return 'Service Order';
}

/** Format a local YYYY-MM-DD date string */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Normalize common date string formats into YYYY-MM-DD */
export function normalizeDateString(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const trimmed = raw.trim();

  // Already YYYY-MM-DD (optionally followed by time)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Fallback parse
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return getLocalDateString(parsed);
  }
  return '';
}

/** Format YYYY-MM-DD to a short chart label like "Dec 29" */
export function formatShortDate(dateStr: string): string {
  if (!dateStr) return 'Undated';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Format currency figure cleanly with 2 decimals and thousands separator */
export function formatMoney(amount: number, currency = 'EGP'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return currency.trim() ? `${currency.trim()} ${formatted}` : formatted;
}

/** Format bare numeric money (for dense tables where currency is in header) */
export function formatNumber(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Generate a readable unique receipt number like "RCP-20261229-4821" */
export function generateReceiptNo(dateStr: string = getLocalDateString()): string {
  const compactDate = dateStr.replace(/-/g, '') || getLocalDateString().replace(/-/g, '');
  const randomPart = String(Math.floor(1000 + Math.random() * 9000));
  return `RCP-${compactDate}-${randomPart}`;
}

/** Validate a transaction form entry before sending to Google Sheets */
export interface ValidationResult {
  valid: boolean;
  errors: Partial<Record<'input' | 'cash' | 'visa' | 'installment' | 'deposit' | 'by' | 'date', string>>;
  warnings: string[];
}

export function validateTransactionInput(input: TransactionInput): ValidationResult {
  const errors: ValidationResult['errors'] = {};
  const warnings: string[] = [];

  const hasAnyInput =
    input.serviceOrderNo.trim().length > 0 ||
    input.partSale.trim().length > 0 ||
    input.screenProtector.trim().length > 0;

  if (!hasAnyInput) {
    errors.input = 'Enter at least one of Service Order No (A), Part Sale (B), or Screen Protector (C).';
  }

  if (!input.by.trim()) {
    errors.by = 'Customer service rep (By) is required.';
  }

  if (!input.date.trim() || !normalizeDateString(input.date)) {
    errors.date = 'Choose a valid transaction date.';
  }

  if (!Number.isFinite(input.cash) || input.cash < 0) {
    errors.cash = 'Cash cannot be negative.';
  }
  if (!Number.isFinite(input.visa) || input.visa < 0) {
    errors.visa = 'Visa cannot be negative.';
  }
  if (!Number.isFinite(input.installment) || input.installment < 0) {
    errors.installment = 'Installment cannot be negative.';
  }
  if (!Number.isFinite(input.deposit) || input.deposit < 0) {
    errors.deposit = 'Deposit cannot be negative.';
  }

  const orderValue = calculateOrderValue(input.cash, input.visa, input.installment);
  const actualCash = calculateActualCash(input.cash, input.deposit);

  if (orderValue === 0 && input.deposit === 0) {
    warnings.push('All payment fields are zero. Confirm if this is a warranty or zero-value entry.');
  }
  if (actualCash < 0) {
    warnings.push(
      `Deposit (${formatNumber(input.deposit)}) exceeds Cash (${formatNumber(input.cash)}). Actual Cash will be ${formatNumber(actualCash)}.`
    );
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    warnings,
  };
}

export interface DuplicateCheckResult {
  hasDuplicate: boolean;
  column?: 'A' | 'B' | 'C';
  label?: string;
  value?: string;
  existingRowNumber?: number;
  existingAutoNo?: number;
  message?: string;
}

/**
 * Prevent duplicate values in Column A (Service Order No), Column B (Part Sale),
 * and Column C (Screen Protector). Matching is trimmed and case-insensitive.
 */
export function findDuplicateEntryValue(
  input: Pick<TransactionInput, 'serviceOrderNo' | 'partSale' | 'screenProtector'>,
  existingRecords: TransactionRecord[],
  excludeRowNumber?: number
): DuplicateCheckResult {
  const checks: Array<{
    column: 'A' | 'B' | 'C';
    label: string;
    field: 'serviceOrderNo' | 'partSale' | 'screenProtector';
  }> = [
    { column: 'A', label: 'Service Order No', field: 'serviceOrderNo' },
    { column: 'B', label: 'Part Sale', field: 'partSale' },
    { column: 'C', label: 'Screen Protector', field: 'screenProtector' },
  ];

  for (const check of checks) {
    const rawValue = (input[check.field] ?? '').trim();
    if (!rawValue) continue;
    const target = rawValue.toLowerCase();

    const match = existingRecords.find((record) => {
      if (excludeRowNumber !== undefined && record.rowNumber === excludeRowNumber) {
        return false;
      }
      return (record[check.field] ?? '').trim().toLowerCase() === target;
    });

    if (match) {
      return {
        hasDuplicate: true,
        column: check.column,
        label: check.label,
        value: rawValue,
        existingRowNumber: match.rowNumber,
        existingAutoNo: match.autoNo,
        message: `Duplicate ${check.label} (Column ${check.column}): "${rawValue}" already exists on row #${match.rowNumber} (No. #${match.autoNo}).`,
      };
    }
  }

  return { hasDuplicate: false };
}

/** Extract a Google Spreadsheet ID from either a full Google Sheets URL or a bare ID */
export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(trimmed);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  // Raw spreadsheet IDs are typically alphanumeric with hyphens/underscores, >= 20 chars
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

/** Canonical header row for newly created End of Day spreadsheets */
export const EOD_SHEET_HEADERS = [
  'Service Order No',
  'Part Sale',
  'Screen Protector',
  'Cash',
  'Visa',
  'Installment',
  'Deposite',
  'By',
  'Lv3',
  'Order Value',
  'Actual Cash',
  'Date',
  'Receipt No',
  'Timestamp',
  'Auto No',
  'Branch',
] as const;

/** Check whether row 1 looks like a header row rather than real transaction data */
export function isHeaderRow(row: unknown[]): boolean {
  if (!row || row.length === 0) return false;
  const joined = row.slice(0, 9).map((c) => String(c ?? '').trim().toLowerCase()).join(' ');
  return (
    joined.includes('service order') ||
    joined.includes('screen protector') ||
    joined.includes('installment') ||
    joined.includes('deposite') ||
    joined.includes('deposit')
  );
}

/** Parse Google Sheets matrix rows (starting at row 1) into TransactionRecord[] */
export function parseSheetRows(values: unknown[][]): TransactionRecord[] {
  if (!Array.isArray(values) || values.length === 0) return [];

  const hasHeader = isHeaderRow(values[0]);
  const startIndex = hasHeader ? 1 : 0;
  const records: TransactionRecord[] = [];

  for (let i = startIndex; i < values.length; i++) {
    const row = values[i] ?? [];
    // Skip completely empty rows
    const nonEmpty = row.some((cell) => String(cell ?? '').trim() !== '');
    if (!nonEmpty) continue;

    const serviceOrderNo = String(row[0] ?? '').trim();
    const partSale = String(row[1] ?? '').trim();
    const screenProtector = String(row[2] ?? '').trim();
    const cash = parseMoney(row[3]);
    const visa = parseMoney(row[4]);
    const installment = parseMoney(row[5]);
    const deposit = parseMoney(row[6]);
    const by = String(row[7] ?? '').trim() || 'Unassigned';
    const lv3 = parseLv3Flag(row[8]);

    // Always compute authoritatively using core formulas
    const orderValue = calculateOrderValue(cash, visa, installment);
    const actualCash = calculateActualCash(cash, deposit);

    const rawDate = normalizeDateString(row[11]);
    const rawTimestamp = String(row[13] ?? '').trim();
    const fallbackDate = rawDate || normalizeDateString(rawTimestamp) || '';
    const receiptNo = String(row[12] ?? '').trim();
    const rawAutoNo = row[14];
    const parsedAutoNo =
      rawAutoNo !== undefined && rawAutoNo !== null && String(rawAutoNo).trim() !== ''
        ? Number.parseInt(String(rawAutoNo).replace(/[^0-9]/g, ''), 10)
        : NaN;
    const autoNo = Number.isFinite(parsedAutoNo) && parsedAutoNo > 0 ? parsedAutoNo : i;
    const branch = String(row[15] ?? '').trim();

    records.push({
      rowNumber: i + 1,
      serviceOrderNo,
      partSale,
      screenProtector,
      cash,
      visa,
      installment,
      deposit,
      by,
      lv3,
      orderValue,
      actualCash,
      date: fallbackDate,
      receiptNo,
      timestamp: rawTimestamp,
      autoNo,
      branch,
    });
  }

  return records;
}

/** Convert a transaction into a Google Sheets row array (A–P) with live formulas in J, K, and O */
export function serializeTransactionRow(
  input: TransactionInput,
  rowNumberForFormula?: number,
  existingTimestamp?: string
): Array<string | number> {
  const receiptNo = input.receiptNo?.trim() || generateReceiptNo(input.date);
  const timestamp = existingTimestamp || new Date().toISOString();

  // Live Google Sheets formulas when row number is known (USER_ENTERED)
  const orderValueCell: string | number = rowNumberForFormula
    ? `=SUM(D${rowNumberForFormula}:F${rowNumberForFormula})`
    : calculateOrderValue(input.cash, input.visa, input.installment);

  const actualCashCell: string | number = rowNumberForFormula
    ? `=D${rowNumberForFormula}-G${rowNumberForFormula}`
    : calculateActualCash(input.cash, input.deposit);

  const autoNoCell: string | number = rowNumberForFormula
    ? `=IF(AND(A${rowNumberForFormula}="",B${rowNumberForFormula}="",C${rowNumberForFormula}=""),"",ROW()-1)`
    : input.autoNo ?? '';

  return [
    input.serviceOrderNo.trim(),
    input.partSale.trim(),
    input.screenProtector.trim(),
    roundMoney(input.cash),
    roundMoney(input.visa),
    roundMoney(input.installment),
    roundMoney(input.deposit),
    input.by.trim(),
    input.lv3 ? 'Lv3' : 'Standard',
    orderValueCell,
    actualCashCell,
    normalizeDateString(input.date) || getLocalDateString(),
    receiptNo,
    timestamp,
    autoNoCell,
    (input.branch ?? '').trim(),
  ];
}

/** Compute overall ledger totals */
export function computeLedgerTotals(records: TransactionRecord[]): LedgerTotals {
  const totals: LedgerTotals = {
    count: records.length,
    orderValue: 0,
    cash: 0,
    visa: 0,
    installment: 0,
    deposit: 0,
    actualCash: 0,
    lv3Count: 0,
    lv3Revenue: 0,
    standardCount: 0,
    standardRevenue: 0,
    serviceOrderCount: 0,
    partSaleCount: 0,
    screenProtectorCount: 0,
  };

  for (const r of records) {
    totals.orderValue = roundMoney(totals.orderValue + r.orderValue);
    totals.cash = roundMoney(totals.cash + r.cash);
    totals.visa = roundMoney(totals.visa + r.visa);
    totals.installment = roundMoney(totals.installment + r.installment);
    totals.deposit = roundMoney(totals.deposit + r.deposit);
    totals.actualCash = roundMoney(totals.actualCash + r.actualCash);

    if (r.lv3) {
      totals.lv3Count += 1;
      totals.lv3Revenue = roundMoney(totals.lv3Revenue + r.orderValue);
    } else {
      totals.standardCount += 1;
      totals.standardRevenue = roundMoney(totals.standardRevenue + r.orderValue);
    }

    if (r.serviceOrderNo.trim()) totals.serviceOrderCount += 1;
    if (r.partSale.trim()) totals.partSaleCount += 1;
    if (r.screenProtector.trim()) totals.screenProtectorCount += 1;
  }

  return totals;
}

/** Aggregate totals per Customer Service Rep (Column H: By) */
export function computeRepSummaries(records: TransactionRecord[]): RepSummary[] {
  const map = new Map<string, RepSummary>();

  for (const r of records) {
    const key = r.by.trim() || 'Unassigned';
    const existing = map.get(key) ?? {
      rep: key,
      count: 0,
      orderValue: 0,
      cash: 0,
      deposit: 0,
      actualCash: 0,
      visa: 0,
      installment: 0,
      lv3Count: 0,
    };

    existing.count += 1;
    existing.orderValue = roundMoney(existing.orderValue + r.orderValue);
    existing.cash = roundMoney(existing.cash + r.cash);
    existing.deposit = roundMoney(existing.deposit + r.deposit);
    existing.actualCash = roundMoney(existing.actualCash + r.actualCash);
    existing.visa = roundMoney(existing.visa + r.visa);
    existing.installment = roundMoney(existing.installment + r.installment);
    if (r.lv3) existing.lv3Count += 1;

    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => b.orderValue - a.orderValue);
}

/** Aggregate revenue trend by day (sorted ascending chronologically) */
export function computeDailyTrends(records: TransactionRecord[]): DailyTrendPoint[] {
  const map = new Map<string, DailyTrendPoint>();

  for (const r of records) {
    const key = r.date || 'Undated';
    const existing = map.get(key) ?? {
      date: key,
      label: formatShortDate(key),
      orderValue: 0,
      cash: 0,
      visa: 0,
      installment: 0,
      deposit: 0,
      actualCash: 0,
      count: 0,
    };

    existing.orderValue = roundMoney(existing.orderValue + r.orderValue);
    existing.cash = roundMoney(existing.cash + r.cash);
    existing.visa = roundMoney(existing.visa + r.visa);
    existing.installment = roundMoney(existing.installment + r.installment);
    existing.deposit = roundMoney(existing.deposit + r.deposit);
    existing.actualCash = roundMoney(existing.actualCash + r.actualCash);
    existing.count += 1;

    map.set(key, existing);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.date === 'Undated') return 1;
    if (b.date === 'Undated') return -1;
    return a.date.localeCompare(b.date);
  });
}

/** Filter records by date preset, custom range, rep, Lv3, input type, and search term */
export interface FilterCriteria {
  datePreset: DateRangePreset;
  customStart?: string;
  customEnd?: string;
  rep: string;
  branch?: string;
  lv3: 'all' | 'lv3' | 'standard';
  inputType: 'all' | 'service_order' | 'part_sale' | 'screen_protector';
  search?: string;
  todayStr?: string;
}

export function filterTransactions(records: TransactionRecord[], criteria: FilterCriteria): TransactionRecord[] {
  const today = criteria.todayStr || getLocalDateString();
  const todayDate = new Date(`${today}T00:00:00`);

  let startBound = '';
  let endBound = '';

  if (criteria.datePreset === 'today') {
    startBound = today;
    endBound = today;
  } else if (criteria.datePreset === '7d') {
    const d = new Date(todayDate);
    d.setDate(d.getDate() - 6);
    startBound = getLocalDateString(d);
    endBound = today;
  } else if (criteria.datePreset === '30d') {
    const d = new Date(todayDate);
    d.setDate(d.getDate() - 29);
    startBound = getLocalDateString(d);
    endBound = today;
  } else if (criteria.datePreset === 'custom') {
    startBound = criteria.customStart || '';
    endBound = criteria.customEnd || '';
  }

  const query = (criteria.search ?? '').trim().toLowerCase();

  return records.filter((r) => {
    if (startBound || endBound) {
      if (!r.date) return false;
      if (startBound && r.date < startBound) return false;
      if (endBound && r.date > endBound) return false;
    }

    if (criteria.rep !== 'all' && r.by.toLowerCase() !== criteria.rep.toLowerCase()) {
      return false;
    }

    if (
      criteria.branch &&
      criteria.branch !== 'all' &&
      (r.branch || '').trim().toLowerCase() !== criteria.branch.trim().toLowerCase()
    ) {
      return false;
    }

    if (criteria.lv3 === 'lv3' && !r.lv3) return false;
    if (criteria.lv3 === 'standard' && r.lv3) return false;

    if (criteria.inputType === 'service_order' && !r.serviceOrderNo.trim()) return false;
    if (criteria.inputType === 'part_sale' && !r.partSale.trim()) return false;
    if (criteria.inputType === 'screen_protector' && !r.screenProtector.trim()) return false;

    if (query) {
      const haystack = [
        r.serviceOrderNo,
        r.partSale,
        r.screenProtector,
        r.by,
        r.receiptNo,
        r.date,
        r.branch,
        String(r.autoNo),
        r.lv3 ? 'lv3' : 'standard',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

/** Escape a single value safely for RFC-4180 CSV */
function csvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Export transactions to a CSV string matching columns A–P */
export function transactionsToCsv(records: TransactionRecord[]): string {
  const headerLine = EOD_SHEET_HEADERS.map(csvCell).join(',');
  const dataLines = records.map((r) =>
    [
      r.serviceOrderNo,
      r.partSale,
      r.screenProtector,
      r.cash.toFixed(2),
      r.visa.toFixed(2),
      r.installment.toFixed(2),
      r.deposit.toFixed(2),
      r.by,
      r.lv3 ? 'Lv3' : 'Standard',
      r.orderValue.toFixed(2),
      r.actualCash.toFixed(2),
      r.date,
      r.receiptNo,
      r.timestamp,
      r.autoNo,
      r.branch,
    ]
      .map(csvCell)
      .join(',')
  );
  return [headerLine, ...dataLines].join('\r\n');
}

/** Map a single dropdown input type + value into the exact A/B/C columns (leaving the other two blank) */
export function mapSingleInputToColumns(
  inputType: 'service_order' | 'part_sale' | 'screen_protector',
  value: string
): { serviceOrderNo: string; partSale: string; screenProtector: string } {
  const cleaned = value.trim();
  return {
    serviceOrderNo: inputType === 'service_order' ? cleaned : '',
    partSale: inputType === 'part_sale' ? cleaned : '',
    screenProtector: inputType === 'screen_protector' ? cleaned : '',
  };
}

/** Parse Google Sheets Reps tab rows (column A) into a clean deduplicated list of rep names */
export function parseRepsRows(values: unknown[][]): string[] {
  if (!Array.isArray(values) || values.length === 0) return [];

  const headerCandidates = new Set([
    'rep',
    'reps',
    'rep name',
    'name',
    'names',
    'by',
    'customer service rep',
    'customer service reps',
    'staff',
    'employee',
    'agent',
    'username',
    'user name',
    'user',
  ]);

  const firstCell = String(values[0]?.[0] ?? '').trim().toLowerCase();
  const startIndex = headerCandidates.has(firstCell) ? 1 : 0;

  const seen = new Map<string, string>();
  for (let i = startIndex; i < values.length; i++) {
    const raw = String(values[i]?.[0] ?? '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, raw);
    }
  }

  return Array.from(seen.values());
}

export interface RepCredential {
  username: string;
  password: string;
}

/** Parse Google Sheets Reps tab rows (Column A = Username, Column C = Password) */
export function parseRepCredentialsRows(values: unknown[][]): RepCredential[] {
  if (!Array.isArray(values) || values.length === 0) return [];

  const usernameHeaders = new Set([
    'rep',
    'reps',
    'rep name',
    'username',
    'user name',
    'user',
    'name',
    'names',
    'by',
    'customer service rep',
    'customer service reps',
    'staff',
    'employee',
    'agent',
  ]);
  const passwordHeaders = new Set(['password', 'pass', 'pin', 'passcode', 'code', 'pwd']);

  const firstA = String(values[0]?.[0] ?? '').trim().toLowerCase();
  const firstC = String(values[0]?.[2] ?? '').trim().toLowerCase();
  const startIndex = usernameHeaders.has(firstA) || passwordHeaders.has(firstC) ? 1 : 0;

  const seen = new Map<string, RepCredential>();
  for (let i = startIndex; i < values.length; i++) {
    const username = String(values[i]?.[0] ?? '').trim();
    const password = String(values[i]?.[2] ?? '').trim();
    if (!username) continue;
    const key = username.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, { username, password });
    }
  }

  return Array.from(seen.values());
}

function safeStringEquals(a: string, b: string): boolean {
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const codeA = i < a.length ? a.charCodeAt(i) : 0;
    const codeB = i < b.length ? b.charCodeAt(i) : 0;
    diff |= codeA ^ codeB;
  }
  return diff === 0;
}

/** Verify a rep username (Column A, case-insensitive) and password (Column C, case-sensitive) */
export function verifyRepCredentials(
  credentials: RepCredential[],
  usernameInput: string,
  passwordInput: string
): { ok: true; username: string } | { ok: false } {
  const userTrimmed = usernameInput.trim();
  const passTrimmed = passwordInput.trim();
  if (!userTrimmed || !passTrimmed) {
    return { ok: false };
  }

  const targetKey = userTrimmed.toLowerCase();
  const match = credentials.find((c) => c.username.toLowerCase() === targetKey);
  if (!match || !match.password) {
    safeStringEquals(passTrimmed, '');
    return { ok: false };
  }

  if (!safeStringEquals(match.password, passTrimmed)) {
    return { ok: false };
  }

  return { ok: true, username: match.username };
}

/** True only when a logged-in rep matches the exact username in cell A2 of the Reps tab */
export function isSheetAdminRep(activeRepUser: string | null | undefined, repsCellA2: string | null | undefined): boolean {
  const active = (activeRepUser ?? '').trim().toLowerCase();
  const cellA2 = (repsCellA2 ?? '').trim().toLowerCase();
  return active.length > 0 && cellA2.length > 0 && active === cellA2;
}

/** True only when a logged-in rep matches one of the allowed Rep tab cells (e.g. A2:A6) */
export function isRepInAllowedCells(
  activeRepUser: string | null | undefined,
  allowedCells: Array<string | null | undefined>
): boolean {
  const active = (activeRepUser ?? '').trim().toLowerCase();
  if (!active) return false;
  return allowedCells.some((cell) => {
    const normalized = (cell ?? '').trim().toLowerCase();
    return normalized.length > 0 && normalized === active;
  });
}

/** Validate rep username format: must contain "_" strictly in the middle with no spaces (e.g. hossam_hassan, Laila_elwy) */
export function validateRepUsernameFormat(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = raw.trim();
  if (!normalized) {
    return {
      valid: false,
      normalized,
      error: 'Enter a username containing "_" in the middle (e.g. hossam_hassan or Laila_elwy).',
    };
  }
  if (!/^[^\s_]+(?:_[^\s_]+)+$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username must contain an underscore "_" in the middle with no spaces (e.g. hossam_hassan or Laila_elwy).',
    };
  }
  return { valid: true, normalized };
}

/** Format rep name for receipts: show only the name before the first underscore (e.g. omar_zidan -> omar) */
export function formatRepReceiptName(repName: string | null | undefined): string {
  const trimmed = (repName ?? '').trim();
  if (!trimmed) return '';
  const underscoreIndex = trimmed.indexOf('_');
  if (underscoreIndex === -1) return trimmed;
  const before = trimmed.slice(0, underscoreIndex).trim();
  return before || trimmed;
}

/** Default branches seeded when creating a "Branches" tab */
export const DEFAULT_BRANCHES = [
  'Smouha',
  'Elseyouf',
  'Kafr Eldawar',
  'Matrouh',
  'Agami',
  'Van',
  'Other Collections',
] as const;

/** Parse Google Sheets Branches tab rows (column A) into a clean deduplicated list of branch names */
export function parseBranchesRows(values: unknown[][]): string[] {
  if (!Array.isArray(values) || values.length === 0) return [];

  const headerCandidates = new Set([
    'branch',
    'branches',
    'branch name',
    'branch names',
    'location',
    'locations',
    'store',
    'store name',
    'name',
  ]);

  const firstCell = String(values[0]?.[0] ?? '').trim().toLowerCase();
  const startIndex = headerCandidates.has(firstCell) ? 1 : 0;

  const seen = new Map<string, string>();
  for (let i = startIndex; i < values.length; i++) {
    const raw = String(values[i]?.[0] ?? '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, raw);
    }
  }

  return Array.from(seen.values());
}

/** Predict the next Auto No matching the Google Sheet formula (=ROW()-1) */
export function getNextAutoNo(records: TransactionRecord[]): number {
  if (!Array.isArray(records) || records.length === 0) return 1;
  const maxRow = records.reduce((max, r) => (r.rowNumber > max ? r.rowNumber : max), 1);
  return Math.max(1, maxRow);
}

/** Resolve the effective value for the Input Type field (Screen Protector locks to Auto No) */
export function resolveEntryInputValue(
  inputType: 'service_order' | 'part_sale' | 'screen_protector',
  manualValue: string,
  nextAutoNo: number
): string {
  if (inputType === 'screen_protector') {
    return String(Math.max(1, nextAutoNo));
  }
  return manualValue;
}

/** Extract unique sorted customer service rep names from existing transactions + configured list */
export function mergeRepOptions(records: TransactionRecord[], configuredReps: string[]): string[] {
  const seen = new Map<string, string>();
  for (const name of configuredReps) {
    const trimmed = name.trim();
    if (trimmed && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  for (const r of records) {
    const trimmed = r.by.trim();
    if (trimmed && trimmed !== 'Unassigned' && !seen.has(trimmed.toLowerCase())) {
      seen.set(trimmed.toLowerCase(), trimmed);
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}
