# Connecting Google Sheets

One Google Sheet can hold both:
- **Responses**: survey answers, filled in automatically by the website
- **Places**: the master table, edited by you, read by the website

## Part 1: Survey → Google Sheets (about 10 minutes)

1. Create a new Google Sheet (e.g. "Where KL Gathers data").
2. Menu **Extensions → Apps Script**.
3. Delete what's in the editor, paste everything from [`google-apps-script/Code.gs`](../google-apps-script/Code.gs), and click **Save** (💾).
4. Click **Deploy → New deployment**.
   - Click the gear ⚙ next to "Select type" → **Web app**
   - Description: `survey v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**
5. Google asks you to **Authorize access**. Choose your account. If you see "Google hasn't verified this app", click **Advanced → Go to (project name) (unsafe)**. This is normal for your own scripts; it only gets access to this one spreadsheet.
6. Copy the **Web app URL** (it ends in `/exec`).
7. Paste it into `js/config.js`:
   ```js
   SURVEY_ENDPOINT: "https://script.google.com/macros/s/AKfy.../exec",
   ```
   (or send it to Claude to add.)

A **Responses** tab is created automatically with the first answer.

**When Code.gs is updated (e.g. new survey questions):** paste the new version over the old one, save, then redeploy as below. If the columns changed, the script automatically renames your old Responses tab (keeping its answers) and starts a fresh one.

**To redeploy:** Deploy → Manage deployments → ✏️ Edit → Version: **New version** → Deploy. That keeps the same URL.

### Privacy notes
- The website only ever reads **totals** (counts per place/age group). Individual rows stay private in your Sheet.
- No names, emails, IP addresses or exact ages are collected. A consent checkbox is required.
- A hidden "honeypot" field filters out simple spam bots.

## Part 2: Master table in Google Sheets (optional, recommended)

1. In the same spreadsheet, add a tab called **Places**.
2. **File → Import → Upload** `data/places.csv` → "Replace current sheet" (while on the Places tab). Or paste it in.
3. **File → Share → Publish to web** → choose the **Places** tab and **Comma-separated values (.csv)** → **Publish**. Copy the link.
4. Paste it into `js/config.js`:
   ```js
   PLACES_CSV_URL: "https://docs.google.com/spreadsheets/d/e/.../pub?gid=...&single=true&output=csv",
   ```

From then on, edits in the Places tab appear on the website within about 5 minutes. You don't need to touch GitHub. If the Sheet can't be reached, the site falls back to `data/places.csv`.

**Keep the column headers exactly as they are** (`id, name, category, lat, lng, …`). Rows without an `id`, `lat` or `lng` are skipped.

> Publishing to the web makes the **Places** tab readable by anyone with the link. That's fine for this public data. Don't publish the Responses tab.
