import {accountTypeKnown,needsMovementReview} from '../shared/enhancements.js';
import {occurrencesBetween,daysInMonth} from '../shared/calculations.js';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import type { Snapshot, Obligation } from '../shared/domain.js';

const MONEY = '$#,##0.00;[Red]($#,##0.00);$0.00';
const BLUE = 'FF164F9A';
const NAVY = 'FF14283E';
const PALE = 'FFEAF2F9';
const UNKNOWN = 'Unknown';
const FORECAST_HEADER = 19;
const FIRST_FORECAST_ROW = FORECAST_HEADER + 1;
const OVERVIEW_TOTAL_DEBT = 'B17';
const OVERVIEW_UTILIZATION = 'B18';
const AUTHORIZED_USER = 'Authorized user (not household debt)';
type Sheet = ExcelJS.Worksheet;
type Value = string | number | boolean | null | ExcelJS.CellFormulaValue;

function safe(value: unknown): string {
  const text = String(value ?? '');
  return /^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? `'${text}` : text;
}
function money(cents: number | null | undefined): number | string {
  return cents == null ? UNKNOWN : cents / 100;
}
function percent(value: number | null | undefined): number | string {
  return value == null ? UNKNOWN : value / 100;
}
function date(value: string | null | undefined): string { return value || UNKNOWN; }
function yesNo(value: boolean): string { return value ? 'Yes' : 'No'; }
function addRow(sheet: Sheet, values: Value[]): ExcelJS.Row {
  return sheet.addRow(values.map(value => typeof value === 'string' ? safe(value) : value));
}
function setup(book: ExcelJS.Workbook, name: string, title: string, snapshot: Snapshot, headings: string[]): Sheet {
  const sheet = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 5 }] });
  sheet.pageSetup = { fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9, orientation: 'landscape' };
  sheet.getCell('A1').value = title;
  sheet.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' } };
  sheet.mergeCells(1, 1, 1, Math.max(6, headings.length));
  sheet.getRow(1).height = 32;
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
  sheet.getCell('A2').value = `Snapshot: ${snapshot.asOf}   Budget month: ${snapshot.month}   ${snapshot.provisional ? 'PROVISIONAL' : 'Confirmed inputs'}`;
  sheet.mergeCells(2, 1, 2, Math.max(6, headings.length));
  sheet.getCell('A3').value = 'Unknown means no verified source value. Historical coverage may be partial.';
  sheet.mergeCells(3, 1, 3, Math.max(6, headings.length));
  const header = addRow(sheet, headings);
  header.height = 25;
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BLUE } };
  sheet.getRow(5).height = 8;
  sheet.columns.forEach((column, i) => { column.width = Math.max(16, Math.min(42, (headings[i]?.length ?? 14) + 4)); });
  sheet.getColumn(1).width = Math.max(sheet.getColumn(1).width ?? 18, 24);
  if (name === 'Overview') { sheet.getColumn(3).width = 38; sheet.getColumn(4).width = 22; }
  if (name === 'Monthly Budget') sheet.getColumn(7).width = 27;
  if (name === 'Assumptions') { sheet.getColumn(1).width = 32; sheet.getColumn(4).width = 46; }
  if (name === 'Paychecks') sheet.getColumn(8).width = 42;
  return sheet;
}
function finish(sheet: Sheet, moneyColumns: number[] = [], headerRow = 4): void {
  const last = Math.max(headerRow + 1, sheet.lastRow?.number ?? headerRow);
  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: last, column: Math.max(1, sheet.getRow(headerRow).cellCount) } };
  sheet.pageSetup.printArea = `A1:${sheet.getRow(headerRow).getCell(Math.max(1, sheet.getRow(headerRow).cellCount)).address.replace(/\d+$/, '')}${last}`;
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= 5) return;
    row.height = 36;
    row.eachCell({ includeEmpty: false }, (cell, column) => {
      if (rowNumber % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F8FC' } };
      cell.alignment = { vertical: 'middle', wrapText: true, indent: column > 1 && typeof cell.value === 'string' ? 1 : 0 };
    });
    for (const column of moneyColumns) {
      const cell = row.getCell(column);
      if (typeof cell.value === 'number' || (cell.value !== null && typeof cell.value === 'object')) cell.numFmt = MONEY;
    }
  });
}
function obligationSheet(book: ExcelJS.Workbook, snapshot: Snapshot, type: Obligation['type'], name: string): void {
  const sheet = setup(book, name, name, snapshot, ['Name', 'Due date', 'Amount', 'Funded', 'Unfunded', 'Status', 'Confirmed', 'Autopay', 'Frequency', 'Account', 'Renewal', 'Cancel by', 'Previous amount', 'Remaining installments', 'Cash reflected', 'Source date', 'Source note', 'Confirmed service end']);
  const matches = snapshot.state.obligations.filter(item => item.type === type).flatMap(item=>occurrencesBetween(item,`${snapshot.month}-01`,`${snapshot.month}-${daysInMonth(snapshot.month)}`));
  for (const old of snapshot.upcomingObligations.filter(o=>o.type===type&&o.dueDate<`${snapshot.month}-01`)) if(!matches.some(o=>o.id===old.id))matches.push(old);
  for (const item of matches) {
    const row = sheet.lastRow!.number + 1;
    addRow(sheet, [item.name, item.dueDate, money(item.amountCents), money(item.fundedCents), item.amountCents == null ? UNKNOWN : { formula: `C${row}-D${row}`, result: (item.amountCents - item.fundedCents) / 100 }, item.status, yesNo(item.confirmed), yesNo(item.autopay), item.recurrence, snapshot.state.accounts.find(account => account.id === item.accountId)?.name ?? UNKNOWN, date(item.renewalDate), date(item.cancellationDate), money(item.previousAmountCents), item.installmentsRemaining ?? UNKNOWN, yesNo(item.cashReflected), date(item.sourceDate), item.sourceNote ?? UNKNOWN, date(item.serviceEndDate)]);
  }
  finish(sheet, [3, 4, 5, 13]);
}
function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
async function addForecastChart(buffer: Buffer, forecast: Snapshot['forecast']): Promise<Buffer> {
  const zip = await JSZip.loadAsync(buffer);
  const sheetPath = 'xl/worksheets/sheet1.xml';
  const sheetXml = await zip.file(sheetPath)!.async('string');
  zip.file(sheetPath, sheetXml.replace('</worksheet>', '<drawing r:id="rIdBudgetChart"/></worksheet>'));
  const relPath = 'xl/worksheets/_rels/sheet1.xml.rels';
  const existing = zip.file(relPath) ? await zip.file(relPath)!.async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  zip.file(relPath, existing.replace('</Relationships>', '<Relationship Id="rIdBudgetChart" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>'));
  const drawing = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><xdr:twoCellAnchor><xdr:from><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>18</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>18</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>34</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="2" name="12 month net forecast"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
  zip.file('xl/drawings/drawing1.xml', drawing);
  zip.file('xl/drawings/_rels/drawing1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/></Relationships>');
  const points = forecast.map((item, index) => `<c:pt idx="${index}"><c:v>${item.projectedNetCents / 100}</c:v></c:pt>`).join('');
  const months = forecast.map((item, index) => `<c:pt idx="${index}"><c:v>${escapeXml(item.month)}</c:v></c:pt>`).join('');
  const chart = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>Monthly estimated net</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Net</c:v></c:tx><c:cat><c:strRef><c:f>'Overview'!$A$${FIRST_FORECAST_ROW}:$A$${FORECAST_HEADER + forecast.length}</c:f><c:strCache><c:ptCount val="${forecast.length}"/>${months}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>'Overview'!$H$${FIRST_FORECAST_ROW}:$H$${FORECAST_HEADER + forecast.length}</c:f><c:numCache><c:formatCode>0.00</c:formatCode><c:ptCount val="${forecast.length}"/>${points}</c:numCache></c:numRef></c:val></c:ser><c:axId val="100001"/><c:axId val="100002"/></c:barChart><c:catAx><c:axId val="100001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="b"/><c:crossAx val="100002"/><c:tickLblPos val="nextTo"/></c:catAx><c:valAx><c:axId val="100002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:axPos val="l"/><c:crossAx val="100001"/><c:tickLblPos val="nextTo"/></c:valAx></c:plotArea><c:legend><c:legendPos val="b"/></c:legend><c:plotVisOnly val="1"/></c:chart></c:chartSpace>`;
  zip.file('xl/charts/chart1.xml', chart);
  const types = await zip.file('[Content_Types].xml')!.async('string');
  zip.file('[Content_Types].xml', types.replace('</Types>', '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/><Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>'));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** A dated, editable copy of one computed snapshot. Edits never flow back to the master state. */
export async function createWorkbook(snapshot: Snapshot): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = 'Household Budget Dashboard';
  book.calcProperties.fullCalcOnLoad = true;
  const overview = setup(book, 'Overview', 'Household budget overview', snapshot, ['Measure', 'Amount / value', 'Source / meaning', 'Status', 'Month']);
  const metrics: [string, Value, string, string][] = [
    ['Available cash', money(snapshot.availableCents), 'Computed snapshot', snapshot.availableCents == null ? UNKNOWN : 'Known'],
    ['Cash balance', money(snapshot.cashCents), 'Observed accounts', snapshot.cashCents == null ? UNKNOWN : 'Known'],
    ['Reserved', money(snapshot.reservedCents), 'Computed snapshot', 'Known'],
    ['Safe to pay', snapshot.safeToPay ? 'Yes' : 'No', 'Computed snapshot', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Next payday', date(snapshot.nextPayday), 'Confirmed paycheck', snapshot.nextPayday ? 'Known' : UNKNOWN],
    ['Income', money(snapshot.incomeCents), 'Computed monthly snapshot', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Spending', money(snapshot.spendingCents), 'Computed monthly snapshot', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Debt payments', money(snapshot.debtPaymentsCents), 'Monthly debt cash payments, excluded from spending', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Cash outflow', money(snapshot.cashOutCents), 'Monthly cash movement out, including debt payments', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Giving', money(snapshot.givingCents), 'Computed monthly snapshot', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Savings', money(snapshot.savingsCents), 'Computed monthly snapshot', snapshot.provisional ? 'Provisional' : 'Current'],
    ['Total debt', money(snapshot.debtTotalCents), 'Source-dated balances', snapshot.debtTotalCents == null ? UNKNOWN : 'Known'],
    ['Utilization', percent(snapshot.utilizationPercent), 'Source-dated credit balances', snapshot.utilizationPercent == null ? UNKNOWN : 'Known']
  ];
  for (const [label, value, source, status] of metrics) addRow(overview, [label, value, `  ${source}`, status, snapshot.month]);
  overview.getCell(`A${FORECAST_HEADER}`).value = 'Month'; overview.getCell(`B${FORECAST_HEADER}`).value = 'Confirmed income'; overview.getCell(`C${FORECAST_HEADER}`).value = 'Obligations'; overview.getCell(`D${FORECAST_HEADER}`).value = 'Planned'; overview.getCell(`E${FORECAST_HEADER}`).value = 'Net, confirmed income'; overview.getCell(`F${FORECAST_HEADER}`).value = 'Coverage';
  overview.getCell(`G${FORECAST_HEADER}`).value='Estimated income'; overview.getCell(`H${FORECAST_HEADER}`).value='Net including estimates';
  overview.getRow(FORECAST_HEADER).font = { bold: true, color: { argb: BLUE } };
  for (const item of snapshot.forecast) addRow(overview, [item.month, money(item.incomeCents), money(item.obligationsCents), money(item.plannedCents), money(item.netCents), item.incomplete ? '  Incomplete' : '  Complete',money(item.estimatedIncomeCents),{formula:`E${overview.lastRow!.number+1}+G${overview.lastRow!.number+1}`,result:item.projectedNetCents/100}]);
  overview.getCell(`A${Math.max(33, FIRST_FORECAST_ROW + snapshot.forecast.length)}`).value = 'Missing evidence';
  snapshot.missingEvidence.forEach((item, i) => { overview.getCell(`A${Math.max(34, FIRST_FORECAST_ROW + 1 + snapshot.forecast.length) + i}`).value = safe(item); });
  finish(overview, [2]);
  overview.getCell('B10').numFmt = 'General';
  overview.getCell('B18').numFmt = '0.0%';
  for (let row = FIRST_FORECAST_ROW; row <= FORECAST_HEADER + snapshot.forecast.length; row++) {
    for (let column = 2; column <= 8; column++) overview.getRow(row).getCell(column).numFmt = MONEY;
  }
  overview.getColumn(7).width=24; overview.getColumn(8).width=26;
  overview.autoFilter = { from: `A${FORECAST_HEADER}`, to: `H${Math.max(FIRST_FORECAST_ROW, FORECAST_HEADER + snapshot.forecast.length)}` };
  overview.pageSetup.printArea = `A1:H${Math.max(34, FIRST_FORECAST_ROW + 1 + snapshot.forecast.length + snapshot.missingEvidence.length)}`;
  const budget = setup(book, 'Monthly Budget', 'Monthly budget', snapshot, ['Category', 'Group', 'Planned', 'Actual', 'Rollover', 'Remaining', 'Coverage', 'Plan basis']);
  const budgetFirst = budget.lastRow!.number + 1;
  for (const item of snapshot.categories) {
    const row = budget.lastRow!.number + 1;
    const category = snapshot.state.categories.find(c => c.id === item.categoryId);
    addRow(budget, [item.name, category?.group ?? UNKNOWN, money(item.plannedCents), money(item.actualCents), money(item.rolloverCents), item.remainingCents == null ? '  Unknown' : { formula: `C${row}-D${row}+E${row}`, result: item.remainingCents / 100 }, item.plannedCents == null ? '  Unknown plan' : snapshot.provisional ? '  Provisional or partial' : '  Computed snapshot', snapshot.state.budgetLines.find(b=>b.month===snapshot.month&&b.categoryId===item.categoryId)?.sourceNote??'']);
  }
  const budgetLast = budget.lastRow!.number, overallRow = budgetLast + 1;
  const livePlan = snapshot.plannedCents != null && snapshot.categories.length > 0;
  addRow(budget,['Overall monthly plan','Includes verified rollover',
    livePlan ? { formula: `SUM(C${budgetFirst}:C${budgetLast})+SUM(E${budgetFirst}:E${budgetLast})`, result: snapshot.plannedCents! / 100 } : money(snapshot.plannedCents),
    money(snapshot.spendingCents),0,
    livePlan && snapshot.remainingCents != null ? { formula: `C${overallRow}-D${overallRow}`, result: snapshot.remainingCents / 100 } : money(snapshot.remainingCents),
    'Includes uncategorized spending']);
  finish(budget, [3, 4, 5, 6]);
  const tx = setup(book, 'Transactions', 'Transactions', snapshot, ['Date', 'Account', 'Description', 'Movement', 'Kind', 'Status', 'Category', 'Source', 'Cash reflected', 'Coverage start', 'Coverage end', 'Account complete','Cash treatment confirmed','Original movement evidence','Classification reviewed','Account type','Classification basis']);
  for (const item of snapshot.state.transactions) {
    const account = snapshot.state.accounts.find(a => a.id === item.accountId);
    addRow(tx, [item.date, account?.name ?? UNKNOWN, item.description, money(item.amountCents), item.kind, item.status, snapshot.state.categories.find(c => c.id === item.categoryId)?.name ?? UNKNOWN, item.source, yesNo(item.cashReflected), date(account?.coverageStart), date(account?.coverageEnd), account ? yesNo(account.complete) : UNKNOWN,yesNo(item.cashTreatmentConfirmed!==false),(item.originalEvidence??[]).map(e=>`${e.date}: ${e.source} ${e.status}, ${e.description}`).join('; '),yesNo(!needsMovementReview(item)),account&&accountTypeKnown(account)?account.type:'Unconfirmed',item.sourceNote??'']);
  }
  finish(tx, [4]);
  const paychecks = setup(book, 'Paychecks', 'Paycheck plan', snapshot, ['Date', 'Net', 'Confirmed', 'Received', 'Giving withheld', 'Allocated', 'Unallocated', 'Allocations', 'Estimate / source basis']);
  for (const item of snapshot.state.paychecks) {
    const row = paychecks.lastRow!.number + 1;
    const allocated = [...item.allocations,...(item.obligationAllocations??[])].reduce((sum, a) => sum + a.amountCents, 0);
    addRow(paychecks, [item.date, money(item.netCents), yesNo(item.confirmed), yesNo(item.received), money(item.givingWithheldCents), money(allocated), item.netCents == null ? UNKNOWN : { formula: `B${row}-F${row}`, result: (item.netCents - allocated) / 100 }, [...item.allocations.map(a => `${snapshot.state.categories.find(c => c.id === a.categoryId)?.name ?? UNKNOWN}: ${(a.amountCents / 100).toFixed(2)}`),...(item.obligationAllocations??[]).map(a=>`${snapshot.state.obligations.find(o=>o.id===a.obligationId||a.obligationId.startsWith(o.id+'@'))?.name??UNKNOWN}: ${(a.amountCents/100).toFixed(2)}`)].join('; '),item.sourceNote??'']);
  }
  finish(paychecks, [2, 5, 6, 7]);
  for (let row = 6; row <= (paychecks.lastRow?.number ?? 5); row++) paychecks.getRow(row).height = 54;
  obligationSheet(book, snapshot, 'bill', 'Bills');
  obligationSheet(book, snapshot, 'subscription', 'Subscriptions');
  obligationSheet(book, snapshot, 'bnpl', 'BNPL');
  const debt = setup(book, 'Debt and Credit', 'Debt and credit', snapshot, ['Name', 'Owner', 'Kind', 'Balance', 'Balance date', 'APR %', 'Minimum', 'Credit limit', 'Utilization', 'Status', 'Follow up', 'Source date', 'Source note', 'Liability']);
  const debtFirst = debt.lastRow!.number + 1;
  for (const item of snapshot.state.debts) {
    const row = debt.lastRow!.number + 1;
    addRow(debt, [item.name, item.owner, item.kind, money(item.balanceCents), date(item.balanceDate), item.aprPercent ?? UNKNOWN, money(item.minimumCents), money(item.creditLimitCents), item.balanceCents == null || item.creditLimitCents == null || item.creditLimitCents <= 0 ? UNKNOWN : { formula: `D${row}/H${row}`, result: item.balanceCents / item.creditLimitCents }, item.status, date(item.followupDate), date(item.sourceDate), item.sourceNote ?? UNKNOWN, item.liability==='authorized-user'?AUTHORIZED_USER:item.liability??'own']);
  }
  const debtLast = debt.lastRow!.number;
  if (snapshot.state.debts.length) {
    const range = (column: string) => `'Debt and Credit'!${column}${debtFirst}:${column}${debtLast}`;
    if (snapshot.debtTotalCents != null) overview.getCell(OVERVIEW_TOTAL_DEBT).value = { formula: `SUMIFS(${range('D')},${range('N')},"<>${AUTHORIZED_USER}")`, result: snapshot.debtTotalCents / 100 };
    if (snapshot.utilizationPercent != null) overview.getCell(OVERVIEW_UTILIZATION).value = { formula: `SUMIFS(${range('D')},${range('C')},"credit")/SUMIFS(${range('H')},${range('C')},"credit")`, result: snapshot.utilizationPercent / 100 };
  }
  let scoreRow = Math.max(8, debt.lastRow!.number + 2);
  debt.getCell(`A${scoreRow}`).value = 'Credit scores: model and source date';
  for (const score of snapshot.state.creditScores) { scoreRow++; [score.score, score.model, score.date, score.source].forEach((v, i) => { debt.getRow(scoreRow).getCell(i + 1).value = typeof v === 'string' ? safe(v) : v; }); }
  finish(debt, [4, 7, 8]);
  for (let row = 6; row < scoreRow - snapshot.state.creditScores.length; row++) { debt.getCell(`F${row}`).numFmt = '0.0"%"'; debt.getCell(`I${row}`).numFmt = '0.0%'; }
  const savings = setup(book, 'Savings Goals', 'Savings goals', snapshot, ['Goal', 'Kind', 'Target', 'Saved', 'Remaining', 'Monthly plan', 'Target date', 'Account', 'Progress', 'Planning basis']);
  for (const item of snapshot.state.savingsGoals) {
    const row = savings.lastRow!.number + 1;
    addRow(savings, [item.name, item.kind, money(item.targetCents), money(item.savedCents), { formula: `MAX(0,C${row}-D${row})`, result: Math.max(0, item.targetCents - item.savedCents) / 100 }, money(item.monthlyCents), date(item.targetDate), snapshot.state.accounts.find(a => a.id === item.accountId)?.name ?? UNKNOWN, item.targetCents <= 0 ? UNKNOWN : { formula: `D${row}/C${row}`, result: item.savedCents / item.targetCents },item.sourceNote??'']);
  }
  finish(savings, [3, 4, 5, 6]);
  for (let row = 6; row <= (savings.lastRow?.number ?? 5); row++) savings.getCell(`I${row}`).numFmt = '0.0%';
  const assumptions = setup(book, 'Assumptions', 'Snapshot sources and what-if assumptions', snapshot, ['Item', 'Value', 'Source date', 'Completeness / meaning', 'Scenario result']);
  addRow(assumptions, ['Edit the blue inputs below.', null, snapshot.asOf, 'Changes stay in this copy.', null]);
  addRow(assumptions, ['Income adjustment', 0, snapshot.asOf, 'Editable USD dollars', null]);
  addRow(assumptions, ['Spending adjustment', 0, snapshot.asOf, 'Editable USD dollars', null]);
  addRow(assumptions, ['Available cash from snapshot', snapshot.availableCents == null ? UNKNOWN : { formula: 'Overview!B6', result: snapshot.availableCents / 100 }, snapshot.asOf, snapshot.availableCents == null ? UNKNOWN : 'Snapshot value', null]);
  addRow(assumptions, ['Scenario available cash', snapshot.availableCents == null ? UNKNOWN : { formula: 'B9+B7-B8', result: snapshot.availableCents / 100 }, snapshot.asOf, snapshot.availableCents == null ? 'Unknown baseline' : 'Isolated what-if', null]);
  assumptions.getCell('B7').font = { color: { argb: BLUE }, bold: true };
  assumptions.getCell('B8').font = { color: { argb: BLUE }, bold: true };
  for (const account of snapshot.state.accounts) addRow(assumptions, [`Account: ${account.name}`, money(account.balanceCents), date(account.balanceDate), `${accountTypeKnown(account)?account.type:'Type unconfirmed'}; ${account.complete ? 'Complete' : 'Partial'}; coverage ${date(account.coverageStart)} to ${date(account.coverageEnd)}; ${account.error ? `Error: ${account.error}` : 'No reported error'}`, null]);
  addRow(assumptions, ['Income evidence', snapshot.state.settings.incomeComplete ? 'Complete' : 'Incomplete', snapshot.asOf, 'Confirmed income only', null]);
  addRow(assumptions, ['Bill evidence', snapshot.state.settings.billsComplete ? 'Complete' : 'Incomplete', snapshot.asOf, 'Unconfirmed obligations are provisional', null]);
  addRow(assumptions, ['Account evidence', snapshot.state.settings.accountsComplete ? 'Complete' : 'Incomplete', snapshot.asOf, 'Missing balance is unknown', null]);
  finish(assumptions, [2]);
  const raw = Buffer.from(await book.xlsx.writeBuffer());
  return addForecastChart(raw, snapshot.forecast);
}
