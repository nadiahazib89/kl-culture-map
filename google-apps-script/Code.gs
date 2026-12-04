/**
 * Where KL Gathers — survey backend (Google Apps Script), v2
 *
 * Paste this into your Google Sheet: Extensions → Apps Script (replace everything).
 * Deploy → Manage deployments → ✏️ → Version: New version → Deploy (keeps the same URL).
 *
 * POST  /exec  → appends one anonymous answer to the "Responses" tab
 * GET   /exec  → returns only aggregate counts (never individual rows or free text)
 */

// Optional: paste your Google Sheet's ID here (the long code in its URL between /d/ and /edit).
// Needed only if this script was NOT created from the Sheet itself (Extensions → Apps Script).
const SPREADSHEET_ID = '';

const SHEET_NAME = 'Responses';
const FIELDS = ['age', 'profession', 'home_area', 'places', 'frequency',
                'transport', 'company', 'barriers', 'activity', 'suggestion'];
const MULTI = ['places', 'transport', 'company', 'barriers'];   // stored as "a; b; c"
const HEADERS = ['submitted_at'].concat(FIELDS);
const MAX_LEN = 160;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // Honeypot: real people never fill this hidden field; bots often do.
    if (data.website) return json({ ok: true });
    // Basic validation: the required fields must be present.
    const required = ['age', 'profession', 'home_area', 'places', 'frequency'];
    if (required.some(k => !data[k]) || data.consent !== 'yes') {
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
  const rows = getSheet().getDataRange().getValues().slice(1);  // skip header row
  const col = name => HEADERS.indexOf(name);
  const split = v => String(v || '').split(';').map(s => s.trim()).filter(Boolean);

  const count = name => {
    const i = col(name), multi = MULTI.indexOf(name) >= 0, out = {};
    rows.forEach(r => (multi ? split(r[i]) : [String(r[i] || '')]).forEach(v => {
      if (v) out[v] = (out[v] || 0) + 1;
    }));
    return out;
  };

  // home area → place, for the arcs on the illustrated map
  const flows = {};
  rows.forEach(r => {
    const home = String(r[col('home_area')] || '');
    if (!home) return;
    split(r[col('places')]).forEach(p => {
      const k = home + '>' + p;
      flows[k] = (flows[k] || 0) + 1;
    });
  });

  return json({
    version: 2,
    total: rows.length,
    byPlaces: count('places'),
    byHome: count('home_area'),
    byAge: count('age'),
    byProfession: count('profession'),
    byFrequency: count('frequency'),
    byTransport: count('transport'),
    byCompany: count('company'),
    byBarriers: count('barriers'),
    flows: flows,
  });
}

/* ---------- helpers ---------- */

function getSheet() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No spreadsheet: set SPREADSHEET_ID at the top of the script.');

  let sheet = ss.getSheetByName(SHEET_NAME);
  if (sheet) {
    // If the columns changed since an older version, keep the old answers in their
    // own tab (renamed) and start a fresh "Responses" tab with the new columns.
    const width = Math.max(sheet.getLastColumn(), 1);
    const current = sheet.getRange(1, 1, 1, width).getValues()[0].map(String);
    if (current.join('|') !== HEADERS.join('|')) {
      sheet.setName(SHEET_NAME + ' (old ' + Utilities.formatDate(new Date(), 'GMT+8', 'yyyy-MM-dd HHmm') + ')');
      sheet = null;
    }
  }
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
