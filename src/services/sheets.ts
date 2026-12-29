import type { ConnectedSheetConfig, SheetMetadata, TransactionInput, TransactionRecord } from '../types';
import {
  DEFAULT_BRANCHES,
  EOD_SHEET_HEADERS,
  parseBranchesRows,
  parseRepCredentialsRows,
  parseRepsRows,
  parseSheetRows,
  serializeTransactionRow,
  type RepCredential,
} from '../utils/ledger';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

async function sheetsFetch<T>(url: string, accessToken: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `Google Sheets request failed (${res.status}).`;
    try {
      const data = await res.json();
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // Keep default message
    }
    throw new SheetsApiError(message, res.status);
  }

  if (res.status === 204) {
    return {} as T;
  }
  return res.json() as Promise<T>;
}

/** Quote a sheet tab name safely for A1 notation */
export function quoteSheetName(sheetName: string): string {
  const escaped = sheetName.replace(/'/g, "''");
  return `'${escaped}'`;
}

/** Fetch spreadsheet metadata and real sheet tab names (never hardcoding "Sheet1") */
export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string
): Promise<SheetMetadata> {
  const fields = 'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,gridProperties)';
  const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${encodeURIComponent(fields)}`;
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(url, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1',
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
    })),
  };
}

/** Create a brand-new formatted End of Day spreadsheet with live header & summary tabs */
export async function createEodSpreadsheet(
  title: string,
  accessToken: string
): Promise<ConnectedSheetConfig> {
  const safeTitle = title.trim() || 'Flash3050 End of Day Ledger';
  const createBody = {
    properties: {
      title: safeTitle,
    },
    sheets: [
      {
        properties: {
          sheetId: 0,
          title: 'Transactions',
          index: 0,
          gridProperties: {
            rowCount: 1000,
            columnCount: 16,
            frozenRowCount: 1,
          },
        },
      },
      {
        properties: {
          sheetId: 1,
          title: 'Daily Summary',
          index: 1,
          gridProperties: {
            rowCount: 200,
            columnCount: 8,
            frozenRowCount: 1,
          },
        },
      },
      {
        properties: {
          sheetId: 2,
          title: 'Reps',
          index: 2,
          gridProperties: {
            rowCount: 200,
            columnCount: 3,
            frozenRowCount: 1,
          },
        },
      },
      {
        properties: {
          sheetId: 3,
          title: 'Branches',
          index: 3,
          gridProperties: {
            rowCount: 200,
            columnCount: 2,
            frozenRowCount: 1,
          },
        },
      },
    ],
  };

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const spreadsheetId = created.spreadsheetId;

  // Populate header rows for both Transactions and Daily Summary (live SUMIF/COUNTIF formulas)
  const repFormulaRows = Array.from({ length: 25 }, (_, idx) => {
    const r = 12 + idx;
    return [
      idx === 0 ? '=IFERROR(UNIQUE(FILTER(Transactions!H2:H,Transactions!H2:H<>"")),"")' : '',
      `=IF(A${r}="","",COUNTIF(Transactions!H2:H,A${r}))`,
      `=IF(A${r}="","",SUMIF(Transactions!H2:H,A${r},Transactions!J2:J))`,
      `=IF(A${r}="","",SUMIF(Transactions!H2:H,A${r},Transactions!D2:D))`,
      `=IF(A${r}="","",SUMIF(Transactions!H2:H,A${r},Transactions!G2:G))`,
      `=IF(A${r}="","",D${r}-E${r})`,
      `=IF(A${r}="","",SUMIF(Transactions!H2:H,A${r},Transactions!E2:E))`,
      `=IF(A${r}="","",SUMIF(Transactions!H2:H,A${r},Transactions!F2:F))`,
    ];
  });

  const summaryRows = [
    ['Metric', 'Formula / Source', 'Total'],
    ['Total Entries', 'Count of logged transaction rows', '=COUNTA(Transactions!H2:H)'],
    ['Total Cash (D)', 'Sum of Cash paid after service', '=SUM(Transactions!D2:D)'],
    ['Total Visa (E)', 'Sum of Visa paid after service', '=SUM(Transactions!E2:E)'],
    ['Total Installment (F)', 'Sum of Installment paid after service', '=SUM(Transactions!F2:F)'],
    ['Total Order Value (D+E+F)', 'Gross value across all receipts', '=SUM(Transactions!D2:F)'],
    ['Total Deposit (G)', 'Down payments collected before service (cash only)', '=SUM(Transactions!G2:G)'],
    ['Actual Cash Collected (D-G)', 'Physical cash collected after service', '=SUM(Transactions!D2:D)-SUM(Transactions!G2:G)'],
    ['Lv3 Service Orders', 'Count of Lv3 service entries', '=COUNTIF(Transactions!I2:I,"Lv3")'],
    ['', '', ''],
    ['Customer Service Rep (By)', 'Orders', 'Order Value', 'Cash (D)', 'Deposit (G)', 'Actual Cash (D-G)', 'Visa (E)', 'Installment (F)'],
    ...repFormulaRows,
  ];

  // Fill summary headers cleanly
  const batchValuesUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`;
  await sheetsFetch(batchValuesUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        {
          range: `${quoteSheetName('Transactions')}!A1:P1`,
          values: [[...EOD_SHEET_HEADERS]],
        },
        {
          range: `${quoteSheetName('Daily Summary')}!A1:H36`,
          values: summaryRows,
        },
        {
          range: `${quoteSheetName('Reps')}!A1:C1`,
          values: [['Username', 'Notes (optional)', 'Password']],
        },
        {
          range: `${quoteSheetName('Branches')}!A1:B${DEFAULT_BRANCHES.length + 1}`,
          values: [['Branch Name', 'Notes (optional)'], ...DEFAULT_BRANCHES.map((b) => [b, ''])],
        },
      ],
    }),
  });

  // Style header rows, number formats, column widths, and basic filter
  const formatUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
  const currencyFormat = {
    numberFormat: { type: 'NUMBER', pattern: '#,##0.00' },
  };

  await sheetsFetch(formatUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        // Transactions header row styling (deep slate navy with white bold text)
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 16 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                horizontalAlignment: 'CENTER',
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
          },
        },
        // Currency format on D..G and J..K
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 1, endRowIndex: 1000, startColumnIndex: 3, endColumnIndex: 7 },
            cell: { userEnteredFormat: currencyFormat },
            fields: 'userEnteredFormat.numberFormat',
          },
        },
        {
          repeatCell: {
            range: { sheetId: 0, startRowIndex: 1, endRowIndex: 1000, startColumnIndex: 9, endColumnIndex: 11 },
            cell: { userEnteredFormat: currencyFormat },
            fields: 'userEnteredFormat.numberFormat',
          },
        },
        // Auto-filter on header row
        {
          setBasicFilter: {
            filter: {
              range: { sheetId: 0, startRowIndex: 0, endRowIndex: 1000, startColumnIndex: 0, endColumnIndex: 16 },
            },
          },
        },
        // Daily Summary top header styling
        {
          repeatCell: {
            range: { sheetId: 1, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 3 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.463, blue: 0.431 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
          },
        },
        // Daily Summary rep table header styling
        {
          repeatCell: {
            range: { sheetId: 1, startRowIndex: 10, endRowIndex: 11, startColumnIndex: 0, endColumnIndex: 8 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
          },
        },
        // Format summary monetary cells
        {
          repeatCell: {
            range: { sheetId: 1, startRowIndex: 2, endRowIndex: 8, startColumnIndex: 2, endColumnIndex: 3 },
            cell: { userEnteredFormat: currencyFormat },
            fields: 'userEnteredFormat.numberFormat',
          },
        },
        // Reps tab header styling
        {
          repeatCell: {
            range: { sheetId: 2, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 2 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
          },
        },
        // Branches tab header styling
        {
          repeatCell: {
            range: { sheetId: 3, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 2 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                verticalAlignment: 'MIDDLE',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
          },
        },
      ],
    }),
  });

  return {
    spreadsheetId,
    spreadsheetTitle: created.properties?.title || safeTitle,
    spreadsheetUrl: created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetName: 'Transactions',
    sheetId: 0,
  };
}

/** Read all transaction rows from columns A–P of the configured tab */
export async function fetchTransactions(
  config: ConnectedSheetConfig,
  accessToken: string
): Promise<TransactionRecord[]> {
  const range = `${quoteSheetName(config.sheetName)}!A1:P`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`;
  const data = await sheetsFetch<{ values?: unknown[][] }>(url, accessToken);
  return parseSheetRows(data.values ?? []);
}

/** Append a new transaction row and return the saved TransactionRecord with its real row number and Auto No */
export async function appendTransaction(
  config: ConnectedSheetConfig,
  input: TransactionInput,
  accessToken: string
): Promise<TransactionRecord> {
  // First append a row with placeholder values so Google Sheets returns the exact assigned rowNumber
  const timestamp = new Date().toISOString();
  const initialRow = serializeTransactionRow(input, undefined, timestamp);
  const range = `${quoteSheetName(config.sheetName)}!A:P`;
  const appendUrl = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const res = await sheetsFetch<{
    updates?: { updatedRange?: string };
  }>(appendUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({ values: [initialRow] }),
  });

  // Extract assigned row number from updatedRange like "'Transactions'!A25:P25"
  const updatedRange = res.updates?.updatedRange ?? '';
  const rowMatch = /!A(\d+)/.exec(updatedRange) || /(\d+):/.exec(updatedRange);
  const assignedRow = rowMatch ? Number.parseInt(rowMatch[1], 10) : 2;
  const computedAutoNo = Math.max(1, assignedRow - 1);
  const shouldSyncScreenProtectorAutoNo =
    input.screenProtector.trim() !== '' &&
    input.serviceOrderNo.trim() === '' &&
    input.partSale.trim() === '' &&
    input.autoNo !== undefined &&
    input.screenProtector.trim() === String(input.autoNo) &&
    String(computedAutoNo) !== input.screenProtector.trim();

  // Upgrade J, K, and O cells to live spreadsheet formulas (=SUM, =D-G, Auto No)
  if (assignedRow >= 2) {
    const batchData = [
      {
        range: `${quoteSheetName(config.sheetName)}!J${assignedRow}:K${assignedRow}`,
        values: [[`=SUM(D${assignedRow}:F${assignedRow})`, `=D${assignedRow}-G${assignedRow}`]],
      },
      {
        range: `${quoteSheetName(config.sheetName)}!O${assignedRow}`,
        values: [[`=IF(AND(A${assignedRow}="",B${assignedRow}="",C${assignedRow}=""),"",ROW()-1)`]],
      },
      ...(shouldSyncScreenProtectorAutoNo
        ? [
            {
              range: `${quoteSheetName(config.sheetName)}!C${assignedRow}`,
              values: [[String(computedAutoNo)]],
            },
          ]
        : []),
    ];

    const batchValuesUrl = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values:batchUpdate`;
    await sheetsFetch(batchValuesUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: batchData,
      }),
    }).catch(() => {
      // Non-fatal: values are already saved if formula patch fails
    });
  }

  const parsedRow = [...initialRow];
  if (shouldSyncScreenProtectorAutoNo) {
    parsedRow[2] = String(computedAutoNo);
  }
  parsedRow[14] = computedAutoNo;
  const parsed = parseSheetRows([parsedRow]);
  return {
    ...parsed[0],
    rowNumber: assignedRow,
    autoNo: computedAutoNo,
  };
}

/** Update an existing transaction row (A–P) using live formulas for J, K, and O */
export async function updateTransactionRow(
  config: ConnectedSheetConfig,
  rowNumber: number,
  input: TransactionInput,
  existingTimestamp: string,
  accessToken: string
): Promise<TransactionRecord> {
  const rowValues = serializeTransactionRow(input, rowNumber, existingTimestamp || new Date().toISOString());
  const range = `${quoteSheetName(config.sheetName)}!A${rowNumber}:P${rowNumber}`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values: [rowValues] }),
  });

  const plainValues = serializeTransactionRow(
    { ...input, autoNo: Math.max(1, rowNumber - 1) },
    undefined,
    existingTimestamp || new Date().toISOString()
  );
  const parsed = parseSheetRows([plainValues]);
  return {
    ...parsed[0],
    rowNumber,
    autoNo: Math.max(1, rowNumber - 1),
  };
}

/** Delete an entire row from the Google Sheet by its 1-based row number */
export async function deleteTransactionRow(
  config: ConnectedSheetConfig,
  rowNumber: number,
  accessToken: string
): Promise<void> {
  const url = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}:batchUpdate`;
  await sheetsFetch(url, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: config.sheetId,
              dimension: 'ROWS',
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ],
    }),
  });
}

/** Trigger header creation on an empty existing sheet tab (explicitly invoked by user) */
export async function initializeHeadersOnSheet(
  config: ConnectedSheetConfig,
  accessToken: string
): Promise<void> {
  const range = `${quoteSheetName(config.sheetName)}!A1:P1`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(config.spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  await sheetsFetch(url, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values: [[...EOD_SHEET_HEADERS]] }),
  });
}

export interface RepsSheetResult {
  foundTab: boolean;
  tabName: string | null;
  reps: string[];
  cellA2: string;
  cellsA2ToA6: string[];
}

/** Find the "Reps" tab (case-insensitive) in the connected spreadsheet and read rep names from Column A */
export async function fetchRepsFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<RepsSheetResult> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const repsTab = meta.sheets.find((s) => s.title.trim().toLowerCase() === 'reps');

  if (!repsTab) {
    return { foundTab: false, tabName: null, reps: [], cellA2: '', cellsA2ToA6: [] };
  }

  const range = `${quoteSheetName(repsTab.title)}!A1:A`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const data = await sheetsFetch<{ values?: unknown[][] }>(url, accessToken);
  const rows = data.values ?? [];

  return {
    foundTab: true,
    tabName: repsTab.title,
    reps: parseRepsRows(rows),
    cellA2: String(rows[1]?.[0] ?? '').trim(),
    cellsA2ToA6: rows.slice(1, 6).map((row) => String(row?.[0] ?? '').trim()),
  };
}

export interface RepCredentialsSheetResult {
  foundTab: boolean;
  tabName: string | null;
  credentials: RepCredential[];
  cellA2: string;
  cellsA2ToA6: string[];
}

/** Read fresh Username (Column A) and Password (Column C) rows from the "Reps" tab on login submit */
export async function fetchRepCredentialsFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<RepCredentialsSheetResult> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const repsTab = meta.sheets.find((s) => s.title.trim().toLowerCase() === 'reps');

  if (!repsTab) {
    return { foundTab: false, tabName: null, credentials: [], cellA2: '', cellsA2ToA6: [] };
  }

  const range = `${quoteSheetName(repsTab.title)}!A1:C`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const data = await sheetsFetch<{ values?: unknown[][] }>(url, accessToken);
  const rows = data.values ?? [];

  return {
    foundTab: true,
    tabName: repsTab.title,
    credentials: parseRepCredentialsRows(rows),
    cellA2: String(rows[1]?.[0] ?? '').trim(),
    cellsA2ToA6: rows.slice(1, 6).map((row) => String(row?.[0] ?? '').trim()),
  };
}

/** Create a formatted "Reps" tab inside an existing spreadsheet (requires user confirmation before calling) */
export async function createRepsTab(
  spreadsheetId: string,
  accessToken: string
): Promise<string> {
  const batchUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
  const addRes = await sheetsFetch<{
    replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
  }>(batchUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: 'Reps',
              gridProperties: {
                rowCount: 200,
                columnCount: 3,
                frozenRowCount: 1,
              },
            },
          },
        },
      ],
    }),
  });

  const newSheetId = addRes.replies?.[0]?.addSheet?.properties?.sheetId;
  const newTitle = addRes.replies?.[0]?.addSheet?.properties?.title || 'Reps';

  const valuesUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    `${quoteSheetName(newTitle)}!A1:C1`
  )}?valueInputOption=USER_ENTERED`;
  await sheetsFetch(valuesUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values: [['Username', 'Notes (optional)', 'Password']] }),
  });

  if (typeof newSheetId === 'number') {
    await sheetsFetch(batchUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: { sheetId: newSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 3 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                  textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
            },
          },
        ],
      }),
    }).catch(() => {
      // Non-fatal styling error
    });
  }

  return newTitle;
}

export interface AddRepToSheetResult {
  tabName: string;
  rowNumber: number;
  copiedFormula: boolean;
}

/** Append a rep username to Column A of the "Reps" tab and copy the Column C password formula from the row above */
export async function addRepToSheetAndCopyPasswordFormula(
  spreadsheetId: string,
  username: string,
  accessToken: string
): Promise<AddRepToSheetResult> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const repsTab = meta.sheets.find((s) => s.title.trim().toLowerCase() === 'reps');

  if (!repsTab) {
    throw new SheetsApiError('No "Reps" tab found in this spreadsheet. Create it first.', 404);
  }

  const trimmed = username.trim();
  const range = `${quoteSheetName(repsTab.title)}!A1:C`;
  const readUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    range
  )}?valueRenderOption=FORMULA`;
  const data = await sheetsFetch<{ values?: unknown[][] }>(readUrl, accessToken);
  const rows = data.values ?? [];

  // Duplicate check (case-insensitive across Column A)
  const exists = rows.some(
    (row, idx) => idx >= 1 && String(row?.[0] ?? '').trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (exists) {
    throw new SheetsApiError(`"${trimmed}" already exists in the "${repsTab.title}" tab.`, 409);
  }

  // Find the last non-empty row in Column A (at least row 1 so new entry starts at row 2)
  let lastDataRow = 1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i]?.[0] ?? '').trim() !== '') {
      lastDataRow = i + 1;
    }
  }
  const targetRow = lastDataRow + 1;

  // Write the new username into Column A
  const targetRange = `${quoteSheetName(repsTab.title)}!A${targetRow}`;
  const putUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    targetRange
  )}?valueInputOption=USER_ENTERED`;
  await sheetsFetch(putUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({ values: [[trimmed]] }),
  });

  // Copy the Column C formula from the row immediately above (only if it is actually a formula)
  const prevColC = lastDataRow >= 2 ? String(rows[lastDataRow - 1]?.[2] ?? '').trim() : '';
  let copiedFormula = false;
  if (lastDataRow >= 2 && prevColC.startsWith('=')) {
    const batchUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
    await sheetsFetch(batchUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            copyPaste: {
              source: {
                sheetId: repsTab.sheetId,
                startRowIndex: lastDataRow - 1,
                endRowIndex: lastDataRow,
                startColumnIndex: 2,
                endColumnIndex: 3,
              },
              destination: {
                sheetId: repsTab.sheetId,
                startRowIndex: targetRow - 1,
                endRowIndex: targetRow,
                startColumnIndex: 2,
                endColumnIndex: 3,
              },
              pasteType: 'PASTE_FORMULA',
              pasteOrientation: 'NORMAL',
            },
          },
        ],
      }),
    });
    copiedFormula = true;
  }

  return {
    tabName: repsTab.title,
    rowNumber: targetRow,
    copiedFormula,
  };
}

export interface BranchesSheetResult {
  foundTab: boolean;
  tabName: string | null;
  branches: string[];
}

/** Find the "Branches" tab (case-insensitive) in the connected spreadsheet and read branch names from Column A */
export async function fetchBranchesFromSheet(
  spreadsheetId: string,
  accessToken: string
): Promise<BranchesSheetResult> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, accessToken);
  const branchesTab = meta.sheets.find((s) => s.title.trim().toLowerCase() === 'branches');

  if (!branchesTab) {
    return { foundTab: false, tabName: null, branches: [] };
  }

  const range = `${quoteSheetName(branchesTab.title)}!A1:A`;
  const url = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`;
  const data = await sheetsFetch<{ values?: unknown[][] }>(url, accessToken);

  return {
    foundTab: true,
    tabName: branchesTab.title,
    branches: parseBranchesRows(data.values ?? []),
  };
}

/** Create a formatted "Branches" tab pre-seeded with default branches inside an existing spreadsheet */
export async function createBranchesTab(
  spreadsheetId: string,
  accessToken: string
): Promise<string> {
  const batchUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`;
  const addRes = await sheetsFetch<{
    replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
  }>(batchUrl, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          addSheet: {
            properties: {
              title: 'Branches',
              gridProperties: {
                rowCount: 200,
                columnCount: 2,
                frozenRowCount: 1,
              },
            },
          },
        },
      ],
    }),
  });

  const newSheetId = addRes.replies?.[0]?.addSheet?.properties?.sheetId;
  const newTitle = addRes.replies?.[0]?.addSheet?.properties?.title || 'Branches';

  const valuesUrl = `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(
    `${quoteSheetName(newTitle)}!A1:B${DEFAULT_BRANCHES.length + 1}`
  )}?valueInputOption=USER_ENTERED`;
  await sheetsFetch(valuesUrl, accessToken, {
    method: 'PUT',
    body: JSON.stringify({
      values: [['Branch Name', 'Notes (optional)'], ...DEFAULT_BRANCHES.map((b) => [b, ''])],
    }),
  });

  if (typeof newSheetId === 'number') {
    await sheetsFetch(batchUrl, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            repeatCell: {
              range: { sheetId: newSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 2 },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
                  textFormat: { bold: true, fontSize: 10, foregroundColor: { red: 1, green: 1, blue: 1 } },
                  verticalAlignment: 'MIDDLE',
                },
              },
              fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
            },
          },
        ],
      }),
    }).catch(() => {
      // Non-fatal styling error
    });
  }

  return newTitle;
}
