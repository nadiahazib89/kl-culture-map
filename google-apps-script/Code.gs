/**
 * Where KL Gathers — survey backend (Google Apps Script)
 *
 * Paste this into your Google Sheet: Extensions → Apps Script.
 * Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 * Copy the web app URL (ends in /exec) into js/config.js → SURVEY_ENDPOINT.
 *
 * POST  /exec  → appends one anonymous answer to the "Responses" tab
 * GET   /exec  → returns only aggregate counts (never individual rows)
 */

// Optional: paste your Google Sheet's ID here (the long code in its URL between /d/ and /edit).
// Needed only if this script was NOT created from the Sheet itself (Extensions → Apps Script).
const SPREADSHEET_ID = '';

const SHEET_NAME = 'Responses';
const FIELDS = ['age', 'profession', 'place', 'frequency', 'activity'];
const HEADERS = ['submitted_at', ...FIELDS];
const MAX_LEN = 120;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot: real people never fill this hidden field; bots often do.
    if (data.website) return json({ ok: true });
    // Basic validation: the required fields must be present.
    if (!data.age || !data.profession || !data.place || !data.frequency || data.consent !== 'yes') {
      return json({ ok: false, error: 'missing fields' });
    }

    const row = [new Date()].concat(FIELDS.map(k => clean(data[k])));
    getSheet().appendRow(row);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  const sheet = getSheet();
  const values = sheet.getDataRange().getValues().slice(1); // skip header row
  const count = col => {
    const i = HEADERS.indexOf(col);
    const out = {};
    values.forEach(r => { const v = String(r[i] || ''); if (v) out[v] = (out[v] || 0) + 1; });
    return out;
  };
  return json({
    total: values.length,
    byPlace: count('place'),
    byAge: count('age'),
    byProfession: count('profession'),
    byFrequency: count('frequency'),
  });
}

/* ---------- helpers ---------- */

function getSheet() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet: set SPREADSHEET_ID at the top of the script.');
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Trim, cap length, and stop anything that looks like a spreadsheet formula.
function clean(v) {
  let s = String(v == null ? '' : v).trim().slice(0, MAX_LEN);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
