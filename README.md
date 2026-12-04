# Where KL Gathers — v0.1

A scrollytelling map of places in and around Kuala Lumpur's city centre where people gather for culture and community.

## Run it

It's a plain static site (no build step). It must be served over http because it loads the CSV with `fetch`:

```bash
cd kl-culture-map
python3 -m http.server 8000
# open http://localhost:8000
```

To publish for free: drag the folder into **Netlify Drop**, or push it to GitHub and turn on **GitHub Pages** (or Cloudflare Pages / Vercel).

## Files

| File | What it is |
|---|---|
| `data/places.csv` | **The master table.** One row per place. Edit in Excel / Google Sheets, export as CSV. |
| `index.html` | Page structure: hero → story (sticky map + steps) → explore → survey → data table |
| `js/config.js` | Settings: Google Sheets links |
| `google-apps-script/Code.gs` | Survey backend to paste into Google Sheets |
| `js/illomap.js` | The hand-drawn style SVG map (hero + survey results). Not to scale on purpose. |
| `js/app.js` | Reads the CSV and draws the maps, tooltips, filters, table and survey |
| `css/style.css` | Design: colours, fonts and layout, all set at the top in `:root` |
| `vendor/leaflet/` | The map library (Leaflet 1.9.4), saved locally |

## Master table columns

- `id`: short unique key (used in the story steps' `data-focus`)
- `category`: one of `museum, gallery, performing_arts, creative_hub, indie_studio, mall, open_space, heritage_street` (add more in `CATEGORIES` in `app.js`)
- `lat, lng`: pin location. `coord_status`: `approx` or `verified`
- `activities`: separated by `;`
- `visitors_annual, visitors_year, visitors_source, visitors_source_url`: **leave blank unless there is a named source.** Blank means the dot is drawn hollow.
- `last_updated, notes`

To add a new data field later (e.g. `entry_fee`, `opening_hours`, `wheelchair_access`): add a column to the CSV, then show it in `tooltipHTML()` or `showDetail()` in `app.js`.

## Editing the story

Each `<article class="step">` in `index.html` has `data-focus="id1,id2,…"`. When the step scrolls into view, the map zooms to those places and dims the rest. Use `all` to show everything and `has-data` to show only places with visitor figures.

## Known limitations / roadmap

1. Survey → Google Sheets and master table → Google Sheets: see [docs/google-sheets-setup.md](docs/google-sheets-setup.md). Until `js/config.js` is filled in, survey answers stay in the visitor's browser.
2. All pins are **approximate**. Check each one on Google Maps and set `coord_status` to `verified`.
3. Visitor figures: only Muzium Negara has a sourced figure so far.
