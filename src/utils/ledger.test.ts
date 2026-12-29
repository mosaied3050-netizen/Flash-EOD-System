import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderValue,
  calculateActualCash,
  classifyInputCategory,
  parseLv3Flag,
  extractSpreadsheetId,
  parseSheetRows,
  serializeTransactionRow,
  computeLedgerTotals,
  computeRepSummaries,
  computeDailyTrends,
  filterTransactions,
  validateTransactionInput,
  transactionsToCsv,
  mapSingleInputToColumns,
  parseRepsRows,
  DEFAULT_BRANCHES,
  parseBranchesRows,
  getNextAutoNo,
  resolveEntryInputValue,
  parseRepCredentialsRows,
  verifyRepCredentials,
  isSheetAdminRep,
  isRepInAllowedCells,
  validateRepUsernameFormat,
  formatRepReceiptName,
  findDuplicateEntryValue,
} from './ledger';
import type { TransactionRecord } from '../types';

test('Order Value sums Cash + Visa + Installment accurately including decimals', () => {
  assert.equal(calculateOrderValue(100, 200, 300), 600);
  assert.equal(calculateOrderValue(10.1, 20.2, 0.3), 30.6);
  assert.equal(calculateOrderValue(0, 0, 0), 0);
});

test('Actual Cash subtracts Deposit from Cash', () => {
  assert.equal(calculateActualCash(500, 150), 350);
  assert.equal(calculateActualCash(200, 200), 0);
  assert.equal(calculateActualCash(100, 150), -50);
  assert.equal(calculateActualCash(125.5, 25.2), 100.3);
});

test('parseLv3Flag handles sheet variants cleanly', () => {
  assert.equal(parseLv3Flag('Lv3'), true);
  assert.equal(parseLv3Flag('YES'), true);
  assert.equal(parseLv3Flag('true'), true);
  assert.equal(parseLv3Flag('1'), true);
  assert.equal(parseLv3Flag('Standard'), false);
  assert.equal(parseLv3Flag('no'), false);
  assert.equal(parseLv3Flag(''), false);
  assert.equal(parseLv3Flag(false), false);
});

test('classifyInputCategory detects single and combined inputs', () => {
  assert.equal(classifyInputCategory({ serviceOrderNo: 'SO-101', partSale: '', screenProtector: '' }), 'Service Order');
  assert.equal(classifyInputCategory({ serviceOrderNo: '', partSale: 'Battery', screenProtector: '' }), 'Part Sale');
  assert.equal(classifyInputCategory({ serviceOrderNo: '', partSale: '', screenProtector: 'Glass' }), 'Screen Protector');
  assert.equal(classifyInputCategory({ serviceOrderNo: 'SO-101', partSale: '', screenProtector: 'Glass' }), 'Combined');
});

test('extractSpreadsheetId parses URLs and raw IDs', () => {
  const url = 'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0';
  assert.equal(extractSpreadsheetId(url), '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(
    extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('not-a-sheet'), null);
});

test('parseSheetRows parses headers + existing A-I legacy sheets and skips empty rows', () => {
  const rows = [
    ['Service Order No', 'Part Sale', 'Screen Protector', 'Cash', 'Visa', 'Installment', 'Deposite', 'By', 'Lv3'],
    ['SO-1001', '', '', '500', '200', '0', '100', 'Ahmed', 'Lv3'],
    ['', '', '', '', '', '', '', '', ''],
    ['', 'Speaker', 'Clear Film', '150', '0', '50', '0', 'Mona', 'Standard'],
  ];

  const parsed = parseSheetRows(rows);
  assert.equal(parsed.length, 2);

  assert.equal(parsed[0].rowNumber, 2);
  assert.equal(parsed[0].serviceOrderNo, 'SO-1001');
  assert.equal(parsed[0].orderValue, 700);
  assert.equal(parsed[0].actualCash, 400);
  assert.equal(parsed[0].by, 'Ahmed');
  assert.equal(parsed[0].lv3, true);

  assert.equal(parsed[1].rowNumber, 4);
  assert.equal(parsed[1].partSale, 'Speaker');
  assert.equal(parsed[1].orderValue, 200);
  assert.equal(parsed[1].actualCash, 150);
  assert.equal(parsed[1].lv3, false);
});

test('serializeTransactionRow writes live formulas for J, K, and O plus Branch in P when row number is supplied', () => {
  const serialized = serializeTransactionRow(
    {
      serviceOrderNo: 'SO-200',
      partSale: '',
      screenProtector: 'Glass',
      cash: 300,
      visa: 100,
      installment: 50,
      deposit: 75,
      by: 'Sara',
      lv3: true,
      date: '2026-12-29',
      receiptNo: 'RCP-20261229-1111',
      branch: 'Nasr City',
    },
    5,
    '2026-12-29T10:00:00.000Z'
  );

  assert.equal(serialized[0], 'SO-200');
  assert.equal(serialized[3], 300);
  assert.equal(serialized[6], 75);
  assert.equal(serialized[8], 'Lv3');
  assert.equal(serialized[9], '=SUM(D5:F5)');
  assert.equal(serialized[10], '=D5-G5');
  assert.equal(serialized[11], '2026-12-29');
  assert.equal(serialized[12], 'RCP-20261229-1111');
  assert.equal(serialized[14], '=IF(AND(A5="",B5="",C5=""),"",ROW()-1)');
  assert.equal(serialized[15], 'Nasr City');
});

test('computeRepSummaries, computeLedgerTotals, and computeDailyTrends aggregate correctly', () => {
  const sample: TransactionRecord[] = [
    {
      rowNumber: 2,
      serviceOrderNo: 'SO-1',
      partSale: '',
      screenProtector: '',
      cash: 400,
      visa: 100,
      installment: 0,
      deposit: 100,
      by: 'Ahmed',
      lv3: true,
      orderValue: 500,
      actualCash: 300,
      date: '2026-12-28',
      receiptNo: 'R1',
      timestamp: '2026-12-28T10:00:00Z',
      autoNo: 1,
      branch: 'Maadi',
    },
    {
      rowNumber: 3,
      serviceOrderNo: '',
      partSale: 'Cable',
      screenProtector: 'Matte',
      cash: 200,
      visa: 0,
      installment: 300,
      deposit: 50,
      by: 'Ahmed',
      lv3: false,
      orderValue: 500,
      actualCash: 150,
      date: '2026-12-29',
      receiptNo: 'R2',
      timestamp: '2026-12-29T11:00:00Z',
      autoNo: 2,
      branch: 'Maadi',
    },
    {
      rowNumber: 4,
      serviceOrderNo: 'SO-2',
      partSale: '',
      screenProtector: '',
      cash: 100,
      visa: 200,
      installment: 0,
      deposit: 0,
      by: 'Mona',
      lv3: false,
      orderValue: 300,
      actualCash: 100,
      date: '2026-12-29',
      receiptNo: 'R3',
      timestamp: '2026-12-29T12:00:00Z',
      autoNo: 3,
      branch: 'Nasr City',
    },
  ];

  const totals = computeLedgerTotals(sample);
  assert.equal(totals.count, 3);
  assert.equal(totals.orderValue, 1300);
  assert.equal(totals.cash, 700);
  assert.equal(totals.deposit, 150);
  assert.equal(totals.actualCash, 550);
  assert.equal(totals.lv3Count, 1);
  assert.equal(totals.lv3Revenue, 500);
  assert.equal(totals.serviceOrderCount, 2);
  assert.equal(totals.partSaleCount, 1);
  assert.equal(totals.screenProtectorCount, 1);

  const reps = computeRepSummaries(sample);
  assert.equal(reps.length, 2);
  assert.equal(reps[0].rep, 'Ahmed');
  assert.equal(reps[0].actualCash, 450);
  assert.equal(reps[0].deposit, 150);
  assert.equal(reps[1].rep, 'Mona');
  assert.equal(reps[1].actualCash, 100);

  const daily = computeDailyTrends(sample);
  assert.equal(daily.length, 2);
  assert.equal(daily[0].date, '2026-12-28');
  assert.equal(daily[0].orderValue, 500);
  assert.equal(daily[1].date, '2026-12-29');
  assert.equal(daily[1].orderValue, 800);

  const filteredToday = filterTransactions(sample, {
    datePreset: 'today',
    rep: 'Ahmed',
    lv3: 'all',
    inputType: 'all',
    todayStr: '2026-12-29',
  });
  assert.equal(filteredToday.length, 1);
  assert.equal(filteredToday[0].receiptNo, 'R2');

  const filteredBranch = filterTransactions(sample, {
    datePreset: 'all',
    rep: 'all',
    branch: 'maadi',
    lv3: 'all',
    inputType: 'all',
  });
  assert.equal(filteredBranch.length, 2);

  const filteredAllBranches = filterTransactions(sample, {
    datePreset: 'all',
    rep: 'all',
    branch: 'all',
    lv3: 'all',
    inputType: 'all',
  });
  assert.equal(filteredAllBranches.length, 3);

  const csv = transactionsToCsv(sample);
  assert.ok(csv.includes('Service Order No,Part Sale,Screen Protector'));
  assert.ok(csv.includes('SO-1'));
});

test('validateTransactionInput catches missing input type, rep, negative values, and warns on negative actual cash', () => {
  const invalid = validateTransactionInput({
    serviceOrderNo: '',
    partSale: '',
    screenProtector: '',
    cash: -10,
    visa: 0,
    installment: 0,
    deposit: 0,
    by: '',
    lv3: false,
    date: '2026-12-29',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.input);
  assert.ok(invalid.errors.by);
  assert.ok(invalid.errors.cash);

  const validWithWarning = validateTransactionInput({
    serviceOrderNo: 'SO-99',
    partSale: '',
    screenProtector: '',
    cash: 50,
    visa: 200,
    installment: 0,
    deposit: 100,
    by: 'Omar',
    lv3: true,
    date: '2026-12-29',
  });
  assert.equal(validWithWarning.valid, true);
  assert.ok(validWithWarning.warnings.length > 0);
});

test('mapSingleInputToColumns puts value strictly in the selected column A, B, or C', () => {
  assert.deepEqual(mapSingleInputToColumns('service_order', ' SO-501 '), {
    serviceOrderNo: 'SO-501',
    partSale: '',
    screenProtector: '',
  });
  assert.deepEqual(mapSingleInputToColumns('part_sale', 'Battery'), {
    serviceOrderNo: '',
    partSale: 'Battery',
    screenProtector: '',
  });
  assert.deepEqual(mapSingleInputToColumns('screen_protector', 'Privacy Glass'), {
    serviceOrderNo: '',
    partSale: '',
    screenProtector: 'Privacy Glass',
  });
});

test('parseRepsRows skips header, blanks, and deduplicates case-insensitively', () => {
  const rows = [
    ['Rep Name'],
    ['Ahmed'],
    [''],
    ['Mona'],
    ['ahmed'],
    ['  Sara  '],
  ];
  assert.deepEqual(parseRepsRows(rows), ['Ahmed', 'Mona', 'Sara']);

  // Works without header row too
  assert.deepEqual(parseRepsRows([['Omar'], ['Karim']]), ['Omar', 'Karim']);
  assert.deepEqual(parseRepsRows([]), []);
});

test('parseBranchesRows parses header, deduplicates, and matches default branches list', () => {
  assert.deepEqual([...DEFAULT_BRANCHES], [
    'Smouha',
    'Elseyouf',
    'Kafr Eldawar',
    'Matrouh',
    'Agami',
    'Van',
    'Other Collections',
  ]);
  assert.deepEqual(
    parseBranchesRows([['Branch Name'], ['Smouha'], [''], ['smouha'], ['Agami'], ['  Van ']]),
    ['Smouha', 'Agami', 'Van']
  );
  assert.deepEqual(parseBranchesRows([['Matrouh'], ['Elseyouf']]), ['Matrouh', 'Elseyouf']);
  assert.deepEqual(parseBranchesRows([]), []);
});

test('getNextAutoNo predicts next sheet auto number accurately', () => {
  assert.equal(getNextAutoNo([]), 1);
  assert.equal(
    getNextAutoNo([
      {
        rowNumber: 2,
        serviceOrderNo: 'SO-1',
        partSale: '',
        screenProtector: '',
        cash: 100,
        visa: 0,
        installment: 0,
        deposit: 0,
        by: 'Ahmed',
        lv3: false,
        orderValue: 100,
        actualCash: 100,
        date: '2026-12-29',
        receiptNo: 'R1',
        timestamp: '',
        autoNo: 1,
        branch: 'Smouha',
      },
      {
        rowNumber: 5,
        serviceOrderNo: 'SO-2',
        partSale: '',
        screenProtector: '',
        cash: 200,
        visa: 0,
        installment: 0,
        deposit: 0,
        by: 'Mona',
        lv3: false,
        orderValue: 200,
        actualCash: 200,
        date: '2026-12-29',
        receiptNo: 'R2',
        timestamp: '',
        autoNo: 4,
        branch: 'Van',
      },
    ]),
    5
  );
});

test('resolveEntryInputValue locks Screen Protector to Auto No without altering other input types', () => {
  assert.equal(resolveEntryInputValue('screen_protector', 'Privacy Glass', 465), '465');
  assert.equal(resolveEntryInputValue('screen_protector', '', 465), '465');
  assert.equal(resolveEntryInputValue('screen_protector', '', 0), '1');
  assert.equal(resolveEntryInputValue('service_order', 'SO-1042', 465), 'SO-1042');
  assert.equal(resolveEntryInputValue('part_sale', 'Battery', 465), 'Battery');
});

test('parseRepCredentialsRows reads A as Username and C as Password while verifyRepCredentials enforces non-empty exact password match', () => {
  const rows = [
    ['Username', 'Notes', 'Password'],
    ['Ahmed', 'Senior rep', 'pass-123'],
    ['Mona', 'Branch lead', ''],
    ['', 'Blank row', 'ignored'],
    ['ahmed', 'Duplicate', 'other'],
  ];

  const creds = parseRepCredentialsRows(rows);
  assert.deepEqual(creds, [
    { username: 'Ahmed', password: 'pass-123' },
    { username: 'Mona', password: '' },
  ]);

  assert.deepEqual(verifyRepCredentials(creds, ' ahmed ', 'pass-123'), {
    ok: true,
    username: 'Ahmed',
  });
  assert.deepEqual(verifyRepCredentials(creds, 'Ahmed', 'PASS-123'), { ok: false });
  assert.deepEqual(verifyRepCredentials(creds, 'Mona', ''), { ok: false });
  assert.deepEqual(verifyRepCredentials(creds, 'Mona', 'anything'), { ok: false });
  assert.deepEqual(verifyRepCredentials(creds, 'Unknown', 'pass-123'), { ok: false });
});

test('isSheetAdminRep matches logged-in rep strictly against Reps tab cell A2', () => {
  assert.equal(isSheetAdminRep('Ahmed', 'Ahmed'), true);
  assert.equal(isSheetAdminRep(' ahmed ', 'AHMED'), true);
  assert.equal(isSheetAdminRep('Mona', 'Ahmed'), false);
  assert.equal(isSheetAdminRep(null, 'Ahmed'), false);
  assert.equal(isSheetAdminRep('Ahmed', ''), false);
  assert.equal(isSheetAdminRep('', ''), false);
});

test('isRepInAllowedCells matches logged-in rep strictly against allowed Reps cells (A2:A6)', () => {
  const a2ToA6 = ['omar_zidan', 'hossam_hassan', 'Laila_elwy', '', 'mona_ali'];
  assert.equal(isRepInAllowedCells('omar_zidan', a2ToA6), true);
  assert.equal(isRepInAllowedCells(' HOSSAM_HASSAN ', a2ToA6), true);
  assert.equal(isRepInAllowedCells('laila_elwy', a2ToA6), true);
  assert.equal(isRepInAllowedCells('mona_ali', a2ToA6), true);
  assert.equal(isRepInAllowedCells('other_rep', a2ToA6), false);
  assert.equal(isRepInAllowedCells('', a2ToA6), false);
  assert.equal(isRepInAllowedCells(null, a2ToA6), false);
  assert.equal(isRepInAllowedCells('omar_zidan', []), false);
});

test('validateRepUsernameFormat strictly requires underscore in the middle with no spaces', () => {
  assert.equal(validateRepUsernameFormat('hossam_hassan').valid, true);
  assert.equal(validateRepUsernameFormat(' Laila_elwy ').valid, true);
  assert.equal(validateRepUsernameFormat('ali_omar_k').valid, true);

  assert.equal(validateRepUsernameFormat('ahmed').valid, false);
  assert.equal(validateRepUsernameFormat('_ahmed').valid, false);
  assert.equal(validateRepUsernameFormat('ahmed_').valid, false);
  assert.equal(validateRepUsernameFormat('hossam hassan').valid, false);
  assert.equal(validateRepUsernameFormat('hossam__hassan').valid, false);
  assert.equal(validateRepUsernameFormat('hossam_ hassan').valid, false);
  assert.equal(validateRepUsernameFormat('_').valid, false);
  assert.equal(validateRepUsernameFormat('').valid, false);
});

test('formatRepReceiptName returns only the name before the first underscore', () => {
  assert.equal(formatRepReceiptName('omar_zidan'), 'omar');
  assert.equal(formatRepReceiptName(' hossam_hassan '), 'hossam');
  assert.equal(formatRepReceiptName('Laila_elwy'), 'Laila');
  assert.equal(formatRepReceiptName('ali_omar_k'), 'ali');
  assert.equal(formatRepReceiptName('Ahmed'), 'Ahmed');
  assert.equal(formatRepReceiptName('_omar'), '_omar');
  assert.equal(formatRepReceiptName(''), '');
  assert.equal(formatRepReceiptName(null), '');
});

test('findDuplicateEntryValue blocks duplicates in columns A, B, and C case-insensitively and allows editing own row', () => {
  const existing: TransactionRecord[] = [
    {
      rowNumber: 2,
      serviceOrderNo: 'SO-1042',
      partSale: '',
      screenProtector: '',
      cash: 100,
      visa: 0,
      installment: 0,
      deposit: 0,
      by: 'omar_zidan',
      lv3: false,
      orderValue: 100,
      actualCash: 100,
      date: '2026-12-29',
      receiptNo: 'R1',
      timestamp: '',
      autoNo: 1,
      branch: 'Smouha',
    },
    {
      rowNumber: 3,
      serviceOrderNo: '',
      partSale: 'P-200',
      screenProtector: '',
      cash: 200,
      visa: 0,
      installment: 0,
      deposit: 0,
      by: 'omar_zidan',
      lv3: false,
      orderValue: 200,
      actualCash: 200,
      date: '2026-12-29',
      receiptNo: 'R2',
      timestamp: '',
      autoNo: 2,
      branch: 'Smouha',
    },
    {
      rowNumber: 4,
      serviceOrderNo: '',
      partSale: '',
      screenProtector: '465',
      cash: 50,
      visa: 0,
      installment: 0,
      deposit: 0,
      by: 'omar_zidan',
      lv3: false,
      orderValue: 50,
      actualCash: 50,
      date: '2026-12-29',
      receiptNo: 'R3',
      timestamp: '',
      autoNo: 3,
      branch: 'Smouha',
    },
  ];

  // Duplicate in Column A (case-insensitive + trimmed)
  const dupA = findDuplicateEntryValue(
    { serviceOrderNo: ' so-1042 ', partSale: '', screenProtector: '' },
    existing
  );
  assert.equal(dupA.hasDuplicate, true);
  assert.equal(dupA.column, 'A');
  assert.equal(dupA.existingRowNumber, 2);

  // Duplicate in Column B
  const dupB = findDuplicateEntryValue(
    { serviceOrderNo: '', partSale: 'p-200', screenProtector: '' },
    existing
  );
  assert.equal(dupB.hasDuplicate, true);
  assert.equal(dupB.column, 'B');
  assert.equal(dupB.existingRowNumber, 3);

  // Duplicate in Column C
  const dupC = findDuplicateEntryValue(
    { serviceOrderNo: '', partSale: '', screenProtector: '465' },
    existing
  );
  assert.equal(dupC.hasDuplicate, true);
  assert.equal(dupC.column, 'C');
  assert.equal(dupC.existingRowNumber, 4);

  // Same number in a DIFFERENT column is allowed
  const differentCol = findDuplicateEntryValue(
    { serviceOrderNo: '465', partSale: '', screenProtector: '' },
    existing
  );
  assert.equal(differentCol.hasDuplicate, false);

  // Editing the same row with its own value is allowed
  const selfEdit = findDuplicateEntryValue(
    { serviceOrderNo: 'SO-1042', partSale: '', screenProtector: '' },
    existing,
    2
  );
  assert.equal(selfEdit.hasDuplicate, false);

  // Blank values never trigger duplicates
  const empty = findDuplicateEntryValue(
    { serviceOrderNo: '', partSale: '', screenProtector: '' },
    existing
  );
  assert.equal(empty.hasDuplicate, false);
});
