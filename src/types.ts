export type ServiceLevel = 'Standard' | 'Lv3';

export type InputCategory = 'Service Order' | 'Part Sale' | 'Screen Protector' | 'Combined';

export type InputTypeSelection = 'service_order' | 'part_sale' | 'screen_protector';

export interface TransactionRecord {
  /** 1-based sheet row number (row 1 is header, data starts at row 2) */
  rowNumber: number;
  /** Column A: Service Order No */
  serviceOrderNo: string;
  /** Column B: Part Sale */
  partSale: string;
  /** Column C: Screen Protector */
  screenProtector: string;
  /** Column D: Cash paid after service */
  cash: number;
  /** Column E: Visa paid after service */
  visa: number;
  /** Column F: Installment paid after service */
  installment: number;
  /** Column G: Deposit / down payment paid before service (cash only) */
  deposit: number;
  /** Column H: Customer service rep who made the transaction */
  by: string;
  /** Column I: Service level (Lv3 or Standard) */
  lv3: boolean;
  /** Calculated: Cash + Visa + Installment */
  orderValue: number;
  /** Calculated: Cash - Deposit */
  actualCash: number;
  /** Column L: Transaction date (YYYY-MM-DD) */
  date: string;
  /** Column M: Receipt reference number */
  receiptNo: string;
  /** Column N: ISO timestamp when logged */
  timestamp: string;
  /** Column O: Auto sequential number (row-based / sheet auto number) */
  autoNo: number;
  /** Column P: Branch name */
  branch: string;
}

export interface TransactionInput {
  serviceOrderNo: string;
  partSale: string;
  screenProtector: string;
  cash: number;
  visa: number;
  installment: number;
  deposit: number;
  by: string;
  lv3: boolean;
  date: string;
  receiptNo?: string;
  branch?: string;
  autoNo?: number;
}

export interface RepSummary {
  rep: string;
  count: number;
  orderValue: number;
  cash: number;
  deposit: number;
  actualCash: number;
  visa: number;
  installment: number;
  lv3Count: number;
}

export interface DailyTrendPoint {
  date: string;
  label: string;
  orderValue: number;
  cash: number;
  visa: number;
  installment: number;
  deposit: number;
  actualCash: number;
  count: number;
}

export interface LedgerTotals {
  count: number;
  orderValue: number;
  cash: number;
  visa: number;
  installment: number;
  deposit: number;
  actualCash: number;
  lv3Count: number;
  lv3Revenue: number;
  standardCount: number;
  standardRevenue: number;
  serviceOrderCount: number;
  partSaleCount: number;
  screenProtectorCount: number;
}

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{
    sheetId: number;
    title: string;
    rowCount: number;
    columnCount: number;
  }>;
}

export interface ConnectedSheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  sheetName: string;
  sheetId: number;
}

export interface BusinessSettings {
  businessName: string;
  businessSubtitle: string;
  currency: string;
  receiptFooter: string;
  reps: string[];
  defaultBranch?: string;
}

export type AppView = 'entry' | 'dashboard' | 'transactions' | 'settings';

export type DateRangePreset = 'today' | '7d' | '30d' | 'all' | 'custom';
