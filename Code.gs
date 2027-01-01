/**
 * Money Widget, sheet side. Lives in your budget sheet (Extensions > Apps Script).
 * @OnlyCurrentDoc
 */
const LOG = 'Log';
const HEADERS = ['Date', 'Type', 'Amount', 'Category', 'Wallet', 'Note', 'Entry ID'];
const SPENT = ['Home', 'Transportation', 'Daily living', 'Entertainment', 'Health', 'Vacation / Holiday'];
const EARNED = ['Salary', 'Side income', 'Other'];
const ROW_LABEL = 'Logged from iPhone';
const ICONS = ['phone', 'bank', 'card', 'cash', 'online', 'savings'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Money widget')
    .addItem('1. Set up this sheet', 'setUpSheet')
    .addItem('2. Connect iPhone', 'connectIphone')
    .addToUi();
}

// ---------- Setup ----------

function setUpSheet() {
  const ss = SpreadsheetApp.getActive();
  const plan = planChanges_(ss.getSheets().map(s => s.getName()), budgetSheet_(ss));
  if (!ss.getSheetByName(LOG)) {
    const log = ss.insertSheet(LOG, ss.getSheets().length);
    log.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    log.setFrozenRows(1);
    log.getRange('A2:A').setNumberFormat('yyyy-mm-dd');
    log.getRange('C2:C').setNumberFormat('#,##0.00');
  }
  const sheet = budgetSheet_(ss);
  plan.forEach(c => c.formula ? sheet.getRange(c.cell).setFormula(c.formula) : sheet.getRange(c.cell).setValue(c.value));
  SpreadsheetApp.getUi().alert(plan.length ? 'Done. ' + plan.length + ' cells were set up.' : 'This sheet was already set up.');
}

// Works out every change before anything is written, so a surprise in the layout stops it with the sheet untouched.
function planChanges_(tabNames, sheet) {
  if (tabNames.indexOf(LOG) >= 0) {
    const head = SpreadsheetApp.getActive().getSheetByName(LOG).getRange(1, 1, 1, HEADERS.length).getValues()[0];
    if (head.join() !== HEADERS.join()) throw new Error('There is already a different tab named Log.');
  }
  const range = sheet.getRange('A1:J66');
  const values = range.getDisplayValues();
  const formulas = range.getFormulas();
  const raw = range.getValues();
  const row = (col, text, after) => {
    for (let r = after || 0; r < values.length; r++) {
      if (values[r][col].trim().toLowerCase() === text.toLowerCase()) return r;
    }
    throw new Error('Could not find "' + text + '" in the sheet. Nothing was changed.');
  };
  const B = 1, C = 2, D = 3, E = 4, G = 6, H = 7, I = 8;
  const changes = [];
  const month = ',Log!$A:$A,">="&(EOMONTH(TODAY(),-1)+1),Log!$A:$A,"<"&(EOMONTH(TODAY(),0)+1))';

  const income = row(B, 'INCOME'), incomeTotal = row(B, 'TOTAL', income);
  const savings = row(B, 'SAVINGS', incomeTotal), walletTotal = row(B, 'TOTAL', savings);
  const summary = row(B, 'TOTAL INCOME', walletTotal);

  for (let r = savings + 1; r < walletTotal; r++) {
    if (!values[r][B].trim()) continue;
    let now = formulas[r][D] ? formulas[r][D].slice(1) : Number(raw[r][D]);
    const old = String(now).match(/^\((.*?)\)\+SUMIFS\(Log!/); // set up before transfers existed
    if (old && now.indexOf('"Transfer"') < 0) now = old[1];
    if (String(now).indexOf('Log!') < 0) {
      if (now !== now) throw new Error('The balance of ' + values[r][B] + ' is not a number. Nothing was changed.');
      changes.push({ cell: 'D' + (r + 1), formula: balanceFormula_(now, r + 1) });
    }
    if (!formulas[r][E] && values[r][E] === '') changes.push({ cell: 'E' + (r + 1), formula: '=D' + (r + 1) + '-C' + (r + 1) });
  }

  // First free row of a section gets the label and this month's sum.
  const addRow = (name, from, to, label, cols, letters, sum) => {
    for (let r = from + 1; r < to; r++) if (values[r][label] === ROW_LABEL) return;
    for (let r = from + 1; r < to; r++) {
      if (cols.every(c => values[r][c] === '' && !formulas[r][c])) {
        changes.push({ cell: letters[0] + (r + 1), value: ROW_LABEL });
        changes.push({ cell: letters[1] + (r + 1), formula: sum });
        return;
      }
    }
    throw new Error('No free row under "' + name + '". Nothing was changed.');
  };
  // The row just above INCOME's TOTAL is outside that total's formula.
  addRow('INCOME', income + 1, incomeTotal - 1, B, [B, C, D], ['B', 'D'], '=SUMIFS(Log!$C:$C,Log!$B:$B,"Earned"' + month);
  SPENT.forEach(name => {
    const head = row(G, name);
    let end = head + 1;
    while (end < values.length && formulas[end][I].toUpperCase().indexOf('=SUM(') !== 0) end++;
    addRow(name, head, end, G, [G, H, I], ['G', 'I'],
      '=SUMIFS(Log!$C:$C,Log!$B:$B,"Spent",Log!$D:$D,"' + name + '"' + month);
  });

  // TOTAL INCOME used to add the wallets too, which would count everything logged twice in NET.
  [[C, 'C'], [D, 'D']].forEach(c => {
    const f = '=' + c[1] + (incomeTotal + 1);
    if (formulas[summary][c[0]] !== f) changes.push({ cell: c[1] + (summary + 1), formula: f });
  });
  return changes;
}

function budgetSheet_(ss) {
  return ss.getSheets().filter(s => s.getName() !== LOG)[0];
}

// ---------- Connecting the iPhone ----------

// Shows a one-time code. The iPhone makes its own key and swaps the code for it, so the key is never shown anywhere.
// Connecting again replaces the old key.
function connectIphone() {
  const code = Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
  PropertiesService.getScriptProperties().setProperty('PAIR', JSON.stringify({ code: code, until: Date.now() + 24 * 3600 * 1000, tries: 5 }));
  SpreadsheetApp.getUi().alert('One-time code: ' + code + '\n\nType it in Money Widget on the iPhone. It works once, within 24 hours.');
}

function pair_(req) {
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const pair = JSON.parse(props.getProperty('PAIR') || 'null');
    if (!pair || pair.tries < 1 || Date.now() > pair.until) throw new Error('This code has expired. Make a new one in the sheet.');
    if (req.pair !== pair.code) {
      pair.tries--;
      props.setProperty('PAIR', JSON.stringify(pair));
      throw new Error('Wrong code.');
    }
    if (typeof req.key !== 'string' || !/^[0-9a-f]{64}$/.test(req.key)) throw new Error('Bad key.');
    props.setProperty('KEY', req.key);
    props.deleteProperty('PAIR');
  } finally {
    lock.releaseLock();
  }
}

// ---------- What the iPhone talks to ----------

function doPost(e) {
  let reply;
  try {
    reply = handle_(JSON.parse(e.postData.contents));
  } catch (err) {
    reply = { error: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  if (req.pair) pair_(req);
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  if (!key || req.key !== key) throw new Error('Wrong key. Connect the iPhone again.');
  if (!isDay_(req.today)) throw new Error('Missing date.');
  const ss = SpreadsheetApp.getActive();
  const log = ss.getSheetByName(LOG);
  if (!log) throw new Error('Run "Set up this sheet" first.');
  const writes = { entry: addEntry_, edit: editEntry_, remove: removeEntry_, wallet: addWallet_, changeWallet: changeWallet_, removeWallet: removeWallet_, limits: setLimits_ };
  const asked = Object.keys(writes).filter(k => req[k]);
  if (asked.length) {
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      asked.forEach(k => writes[k](ss, log, req[k], req.today));
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
  }
  return summary_(ss, log, req.today);
}

// A real day, so neither 2027-02-31 nor the year 0202.
function isDay_(s) {
  if (typeof s !== 'string' || !/^2\d{3}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

// Checks an entry and returns its row for the Log. A transfer is one row: Wallet is where the money left, Category where it went.
function entryRow_(ss, x, today) {
  const wallets = wallets_(ss).map(w => w.name);
  const categories = { Spent: SPENT, Earned: EARNED, Transfer: wallets };
  if (!Object.prototype.hasOwnProperty.call(categories, x.type)) throw new Error('Pick Spent, Earned or Transfer.');
  if (categories[x.type].indexOf(x.category) < 0) throw new Error(x.type === 'Transfer' ? 'Unknown wallet.' : 'Unknown category.');
  if (typeof x.amount !== 'number' || !(x.amount >= 0.01 && x.amount <= 10000000)) throw new Error('The amount must be more than zero.');
  if (wallets.indexOf(x.wallet) < 0) throw new Error('Unknown wallet.');
  if (x.type === 'Transfer' && x.category === x.wallet) throw new Error('Pick two different wallets.');
  if (!isDay_(x.date)) throw new Error('Missing date.');
  if (x.date > today) throw new Error('The date can\'t be in the future.');
  if (typeof x.id !== 'string' || !/^[\w-]{8,64}$/.test(x.id)) throw new Error('Missing entry ID.');
  const day = Utilities.parseDate(x.date, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const note = String(x.note || '').slice(0, 200);
  // The leading ' keeps a note such as "=A1" as plain text.
  return [[day, x.type, Math.round(x.amount * 100) / 100, "'" + x.category, "'" + x.wallet, note ? "'" + note : '', "'" + x.id]];
}

function logRows_(log) {
  const last = log.getLastRow();
  return last > 1 ? log.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
}

// The entry's row in the Log, or 0.
function findEntry_(log, id) {
  const i = id ? logRows_(log).findIndex(r => r[6] === id) : -1;
  return i < 0 ? 0 : i + 2;
}

function addEntry_(ss, log, x, today) {
  const row = entryRow_(ss, x, today);
  if (findEntry_(log, x.id)) return; // a resend after a lost reply carries the same ID
  log.getRange(log.getLastRow() + 1, 1, 1, HEADERS.length).setValues(row);
}

function editEntry_(ss, log, x, today) {
  const row = entryRow_(ss, x, today), at = findEntry_(log, x.id);
  if (!at) throw new Error('That entry is no longer in the sheet.');
  log.getRange(at, 1, 1, HEADERS.length).setValues(row);
}

function removeEntry_(ss, log, id) {
  const at = findEntry_(log, id);
  if (at) log.deleteRow(at); // already gone is fine: it may be a second try
}

// Returns a tidy name, or says what is wrong with it. "own" is the wallet being renamed.
function walletName_(ss, text, own) {
  const name = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ') : '';
  // Starts with a letter and has no * ? ~ =, which would mean something else in a formula.
  if (!/^\p{L}[\p{L}\p{N} .&'()+-]{0,23}$/u.test(name)) throw new Error('Use up to 24 letters and numbers for the name, starting with a letter.');
  if (['total', 'savings'].indexOf(name.toLowerCase()) >= 0) throw new Error('Pick another name.');
  if (wallets_(ss).some(t => t.name !== own && t.name.trim().toLowerCase() === name.toLowerCase())) throw new Error('You already have a wallet named ' + name + '.');
  return name;
}

function setIcon_(name, icon, old) {
  const props = PropertiesService.getScriptProperties();
  const icons = JSON.parse(props.getProperty('ICONS') || '{}');
  if (old) delete icons[old];
  if (icon) icons[name] = icon;
  props.setProperty('ICONS', JSON.stringify(icons));
}

// The wallet's row in the sheet.
function walletRow_(ss, name) {
  const names = budgetSheet_(ss).getRange('B1:B66').getValues().map(r => String(r[0]));
  const head = names.findIndex(n => n.trim() === 'SAVINGS');
  const total = names.findIndex((n, i) => i > head && n.trim() === 'TOTAL');
  const i = names.findIndex((n, k) => k > head && k < total && n === name);
  if (head < 0 || i < 0 || !String(name).trim()) throw new Error('That wallet is no longer in the sheet.');
  return i + 1;
}

function changeWallet_(ss, log, x) {
  const row = walletRow_(ss, x.from), name = walletName_(ss, x.name, x.from);
  if (ICONS.indexOf(x.icon) < 0) throw new Error('Pick an icon.');
  if (name !== x.from) {
    budgetSheet_(ss).getRange('B' + row).setValue("'" + name);
    // Its entries follow the new name, because the balance is added up by name.
    const text = v => v === '' ? '' : "'" + v;
    const rows = logRows_(log).map(r => [text(r[1] === 'Transfer' && r[3] === x.from ? name : r[3]), text(r[4] === x.from ? name : r[4])]);
    if (rows.length) log.getRange(2, 4, rows.length, 2).setValues(rows);
  }
  setIcon_(name, x.icon, x.from);
}

// Only an empty wallet can go, so no money disappears from the total. Its entries stay in the Log.
function removeWallet_(ss, log, name) {
  const row = walletRow_(ss, name), all = wallets_(ss);
  const balance = all.filter(w => w.name === name)[0].balance;
  if (!(Math.abs(balance) < 0.005)) throw new Error('Move the money out of ' + name + ' first. Only an empty wallet can be removed.');
  if (all.length < 2) throw new Error('Keep at least one wallet.');
  budgetSheet_(ss).getRange('B' + row + ':E' + row).deleteCells(SpreadsheetApp.Dimension.ROWS);
  setIcon_(name, '', name);
}

// A limit lives in PROJECTED, beside the month's "Logged from iPhone" amount, so the sheet's own DIFFERENCE uses it too.
function limitRows_(ss) {
  const rows = budgetSheet_(ss).getRange('G1:H66').getValues();
  return SPENT.map(name => {
    const head = rows.findIndex(r => String(r[0]).trim().toLowerCase() === name.toLowerCase());
    const i = rows.findIndex((r, k) => k > head && r[0] === ROW_LABEL);
    return { name: name, row: head < 0 || i < 0 ? 0 : i + 1, limit: i < 0 ? 0 : Number(rows[i][1]) || 0 };
  });
}

function setLimits_(ss, log, x) {
  const rows = limitRows_(ss).filter(r => Object.prototype.hasOwnProperty.call(x, r.name));
  rows.forEach(r => {
    const n = x[r.name];
    if (typeof n !== 'number' || !(n >= 0 && n <= 10000000)) throw new Error('The limit for ' + r.name + ' must be zero or more.');
    if (!r.row) throw new Error('Run "Set up this sheet" first.');
  });
  rows.forEach(r => budgetSheet_(ss).getRange('H' + r.row).setValue(Math.round(x[r.name] * 100) / 100 || ''));
}

// Adds a wallet under the last one in SAVINGS. Everything is checked before the sheet is touched.
function addWallet_(ss, log, x) {
  const name = walletName_(ss, x.name);
  if (typeof x.balance !== 'number' || !(x.balance >= 0 && x.balance <= 1000000000)) throw new Error('The starting balance must be zero or more.');
  if (ICONS.indexOf(x.icon) < 0) throw new Error('Pick an icon.');
  if (wallets_(ss).length >= 20) throw new Error('There is room for 20 wallets.');

  const sheet = budgetSheet_(ss);
  const names = sheet.getRange('B1:B66').getValues().map(r => String(r[0]).trim());
  const head = names.indexOf('SAVINGS'), total = names.indexOf('TOTAL', head);
  let last = total - 1;
  while (last > head && !names[last]) last--;
  let first = head + 1;
  while (first < last && !names[first]) first++;
  if (head < 0 || total < 0 || last === head) throw new Error('Could not find the SAVINGS list in the sheet.');
  const sums = sheet.getRange('C' + (total + 1) + ':D' + (total + 1)).getFormulas()[0];
  if (!sums.every(f => /^=SUM\([CD]\d+:[CD]\d+\)$/i.test(f))) throw new Error('The SAVINGS total has a formula I do not know. Nothing was changed.');

  const row = last + 2; // the sheet counts from 1
  // Only these four columns move down, so the expenses beside them stay where they are.
  sheet.getRange('B' + row + ':E' + row).insertCells(SpreadsheetApp.Dimension.ROWS);
  sheet.getRange('B' + (row - 1) + ':E' + (row - 1)).copyTo(sheet.getRange('B' + row + ':E' + row), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
  sheet.getRange('B' + row).setValue("'" + name);
  // A removed wallet of this name may have left entries in the Log, which the formula would count again.
  const sign = { Earned: 1, Spent: -1, Transfer: -1 };
  const logged = logRows_(log).reduce((sum, r) => sum + (r[4] === name ? (sign[r[1]] || 0) * r[2] : 0) + (r[1] === 'Transfer' && r[3] === name ? r[2] : 0), 0);
  sheet.getRange('D' + row).setFormula(balanceFormula_(Math.round((x.balance - logged) * 100) / 100, row));
  sheet.getRange('E' + row).setFormula('=D' + row + '-C' + row);
  ['C', 'D'].forEach(c => sheet.getRange(c + (total + 2)).setFormula('=SUM(' + c + (first + 1) + ':' + c + row + ')'));
  setIcon_(name, x.icon);
}

function balanceFormula_(start, row) {
  const sum = (type, col) => 'SUMIFS(Log!$C:$C,Log!$B:$B,"' + type + '",Log!$' + col + ':$' + col + ',$B' + row + ')';
  return '=(' + start + ')+' + sum('Earned', 'E') + '-' + sum('Spent', 'E') + '+' + sum('Transfer', 'D') + '-' + sum('Transfer', 'E');
}

function wallets_(ss) {
  const icons = JSON.parse(PropertiesService.getScriptProperties().getProperty('ICONS') || '{}');
  const rows = budgetSheet_(ss).getRange('B1:D66').getValues();
  const start = rows.findIndex(r => String(r[0]).trim() === 'SAVINGS');
  const list = [];
  for (let i = start + 1; start >= 0 && i < rows.length && String(rows[i][0]).trim() !== 'TOTAL'; i++) {
    if (String(rows[i][0]).trim()) list.push({ name: String(rows[i][0]), balance: Number(rows[i][2]), icon: icons[String(rows[i][0])] });
  }
  return list;
}

function summary_(ss, log, today) {
  const tz = ss.getSpreadsheetTimeZone();
  const entries = logRows_(log).filter(r => r[0] instanceof Date).map(r => ({
    date: Utilities.formatDate(r[0], tz, 'yyyy-MM-dd'), type: r[1], amount: Number(r[2]), category: String(r[3]), wallet: String(r[4]), note: String(r[5]), id: String(r[6]),
  }));
  let spentToday = 0;
  const spentByCategory = {}; // this month, from the Log
  entries.filter(e => e.type === 'Spent').forEach(e => {
    if (e.date === today) spentToday += e.amount;
    if (e.date.slice(0, 7) === today.slice(0, 7)) spentByCategory[e.category] = (spentByCategory[e.category] || 0) + e.amount;
  });
  const limits = {};
  limitRows_(ss).forEach(r => { if (r.limit > 0) limits[r.name] = r.limit; });
  // Newest day first, and within a day the last one logged first. Rows typed by hand have no ID to change them by.
  const recent = entries.filter(e => e.id).reverse().sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).slice(0, 50);
  return { wallets: wallets_(ss), spentToday: spentToday, spentByCategory: spentByCategory, limits: limits, recent: recent, categories: { Spent: SPENT, Earned: EARNED } };
}
