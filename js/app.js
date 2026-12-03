/* Where KL Gathers — v0.1
 * Everything is driven by the master table (data/places.csv, or a Google Sheet set in js/config.js).
 * Add a column there and it shows up in the table; show it in the tooltip/detail below.
 */

const CATEGORIES = {
  museum:          { label: "Museum",               color: "#2f5d8a" },
  gallery:         { label: "Gallery",              color: "#7a4fa0" },
  performing_arts: { label: "Concert & theatre",    color: "#c2412d" },
  creative_hub:    { label: "Creative / converted space", color: "#d98a1c" },
  indie_studio:    { label: "Independent studio",   color: "#c75b9b" },
  mall:            { label: "Mall",                 color: "#6f6c66" },
  open_space:      { label: "Open space",           color: "#3b8a5a" },
  heritage_street: { label: "Street & market",      color: "#8a5a3c" },
};

const KL_CENTER = [3.152, 101.700];
// Basemap: OpenFreeMap "Positron" vector style. Free, no API key, no account.
// If it fails to load, we fall back to standard OpenStreetMap tiles.
const BASEMAP_STYLE = "https://tiles.openfreemap.org/styles/positron";
const BASEMAP_ATTR = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>';
const FALLBACK_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const FALLBACK_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const SURVEY_KEY = "klgathers.survey.v1";

/* ---------- helpers ---------- */

// Small CSV parser that handles quoted fields with commas and "" escapes.
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter(r => r.some(v => v.trim() !== ""));
  return body.map(r => Object.fromEntries(header.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Number(n).toLocaleString("en-MY");
const catOf = p => CATEGORIES[p.category] || { label: p.category, color: "#999" };
const hasVisitors = p => p.visitors_annual !== "" && !isNaN(Number(p.visitors_annual));
const safeUrl = u => /^https?:\/\//i.test(u) ? u : "";

function radiusFor(p) {
  return hasVisitors(p) ? 6 + Math.sqrt(Number(p.visitors_annual)) / 60 : 6;
}

function markerStyle(p, { dim = false } = {}) {
  const color = catOf(p).color;
  const filled = hasVisitors(p);
  return {
    radius: radiusFor(p),
    color,
    weight: 2,
    fillColor: color,
    fillOpacity: dim ? 0.05 : filled ? 0.75 : 0.12,
    opacity: dim ? 0.15 : 1,
  };
}

function tooltipHTML(p) {
  const visitors = hasVisitors(p)
    ? `~${fmt(p.visitors_annual)} visitors/yr (${esc(p.visitors_year)})`
    : "Visitor figure: not yet sourced";
  const acts = p.activities.split(";").slice(0, 3).map(esc).join(" · ");
  return `<strong>${esc(p.name)}</strong>
    <span class="tip-meta">${esc(catOf(p).label)} · ${esc(p.area)}</span><br>
    ${acts}<br><span class="tip-meta">${visitors}</span>`;
}

function baseMap(el, opts = {}) {
  const map = L.map(el, { zoomControl: true, scrollWheelZoom: false, ...opts }).setView(KL_CENTER, 12);
  let fellBack = false;
  const fallback = () => {
    if (fellBack) return;
    fellBack = true;
    if (vector) map.removeLayer(vector);
    L.tileLayer(FALLBACK_TILES, { attribution: FALLBACK_ATTR, maxZoom: 19 }).addTo(map).bringToBack();
  };
  let vector = null;
  try {
    vector = L.maplibreGL({ style: BASEMAP_STYLE, attribution: BASEMAP_ATTR }).addTo(map);
    vector.getMaplibreMap().on("error", e => {
      // Only fall back if the style itself can't load (not for a single missing tile).
      if (!vector.getMaplibreMap().isStyleLoaded() && !vector.getMaplibreMap().loaded()) fallback();
    });
  } catch (err) {
    console.warn("Vector basemap unavailable, using OSM tiles", err);
    fallback();
  }
  return map;
}

/* ---------- story map (scrollytelling) ---------- */

function initStory(places) {
  const map = baseMap("story-map", { zoomControl: false, dragging: false, doubleClickZoom: false, touchZoom: false });
  const markers = new Map();
  places.forEach(p => {
    const m = L.circleMarker([p.lat, p.lng], markerStyle(p))
      .bindTooltip(tooltipHTML(p), { className: "kl-tip", direction: "top", offset: [0, -6] })
      .addTo(map);
    markers.set(p.id, m);
  });

  const allBounds = L.latLngBounds(places.map(p => [p.lat, p.lng]));

  function focus(spec) {
    let ids;
    if (spec === "all") ids = places.map(p => p.id);
    else if (spec === "has-data") ids = places.filter(hasVisitors).map(p => p.id);
    else ids = spec.split(",").map(s => s.trim());
    const set = new Set(ids);
    places.forEach(p => markers.get(p.id).setStyle(markerStyle(p, { dim: !set.has(p.id) })));
    const pts = places.filter(p => set.has(p.id)).map(p => [p.lat, p.lng]);
    const bounds = spec === "all" || pts.length === 0 ? allBounds : L.latLngBounds(pts);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyToBounds(bounds, { padding: [60, 60], maxZoom: 15, duration: reduce ? 0 : 1.2 });
  }

  // Activate the step that crosses the middle of the viewport.
  const steps = document.querySelectorAll(".step");
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      steps.forEach(s => s.classList.toggle("is-active", s === e.target));
      focus(e.target.dataset.focus);
    });
  }, { rootMargin: "-45% 0px -45% 0px" });
  steps.forEach(s => io.observe(s));

  map.fitBounds(allBounds, { padding: [60, 60] });
}

/* ---------- explore map ---------- */

function initExplore(places) {
  const map = baseMap("explore-map");
  const active = new Set(Object.keys(CATEGORIES));
  const layers = [];

  places.forEach(p => {
    const m = L.circleMarker([p.lat, p.lng], markerStyle(p))
      .bindTooltip(tooltipHTML(p), { className: "kl-tip", direction: "top", offset: [0, -6] })
      .on("click", () => showDetail(p));
    layers.push({ p, m });
  });

  function render() {
    layers.forEach(({ p, m }) => active.has(p.category) ? m.addTo(map) : m.remove());
  }

  // Filter chips, only for categories that are present in the data
  const present = [...new Set(places.map(p => p.category))];
  const filters = document.getElementById("filters");
  present.forEach(key => {
    const c = CATEGORIES[key] || { label: key, color: "#999" };
    const n = places.filter(p => p.category === key).length;
    const b = document.createElement("button");
    b.className = "chip";
    b.setAttribute("aria-pressed", "true");
    b.innerHTML = `<span class="dot" style="background:${c.color}"></span>${esc(c.label)} <span class="muted">${n}</span>`;
    b.onclick = () => {
      const on = b.getAttribute("aria-pressed") === "true";
      b.setAttribute("aria-pressed", String(!on));
      on ? active.delete(key) : active.add(key);
      render();
    };
    filters.appendChild(b);
  });

  render();
  map.fitBounds(L.latLngBounds(places.map(p => [p.lat, p.lng])), { padding: [30, 30] });
}

function showDetail(p) {
  const c = catOf(p);
  const src = safeUrl(p.visitors_source_url);
  const site = safeUrl(p.website);
  const visitors = hasVisitors(p)
    ? `<span class="big">${fmt(p.visitors_annual)}</span> <span class="muted">in ${esc(p.visitors_year)}</span>
       <div class="small muted">Source: ${src ? `<a href="${esc(src)}" target="_blank" rel="noopener">${esc(p.visitors_source)}</a>` : esc(p.visitors_source)}</div>`
    : `<span class="muted">No credible public figure yet.</span>`;
  document.getElementById("detail").innerHTML = `
    <span class="tag" style="color:${c.color}">${esc(c.label)}</span>
    <h3>${esc(p.name)}</h3>
    <div class="muted">${esc(p.area)}</div>
    <p>${esc(p.description)}</p>
    <dl>
      <dt>Activities</dt>
      <dd class="pills">${p.activities.split(";").map(a => `<span>${esc(a)}</span>`).join("")}</dd>
      <dt>Annual visitors</dt><dd>${visitors}</dd>
      ${p.notes ? `<dt>Notes</dt><dd class="small">${esc(p.notes)}</dd>` : ""}
      ${site ? `<dt>Website</dt><dd><a href="${esc(site)}" target="_blank" rel="noopener">${esc(site.replace(/^https?:\/\//, ""))}</a></dd>` : ""}
      <dt>Last updated</dt><dd class="small">${esc(p.last_updated)} · pin ${esc(p.coord_status)}</dd>
    </dl>`;
}

/* ---------- master table ---------- */

function initTable(places) {
  const cols = [
    ["name", "Place"], ["category", "Type"], ["area", "Area"],
    ["visitors_annual", "Visitors / yr"], ["visitors_year", "Year"], ["visitors_source", "Source"],
  ];
  const t = document.getElementById("master-table");
  t.innerHTML = `<thead><tr>${cols.map(([, h]) => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${places.map(p => `<tr>${cols.map(([k]) => {
      let v = p[k];
      if (k === "category") v = catOf(p).label;
      if (k === "visitors_annual") return `<td class="num">${v ? fmt(v) : "—"}</td>`;
      return `<td>${esc(v) || "—"}</td>`;
    }).join("")}</tr>`).join("")}</tbody>`;
}

/* ---------- survey ----------
 * If KL_CONFIG.SURVEY_ENDPOINT is set, answers go to Google Sheets (via Apps Script)
 * and the results shown are live totals from everyone.
 * Otherwise answers stay in this browser only (handy for testing).
 */

const CFG = window.KL_CONFIG || {};

function initSurvey(places) {
  const select = document.getElementById("survey-place");
  [...places].sort((a, b) => a.name.localeCompare(b.name)).forEach(p => {
    const o = document.createElement("option");
    o.value = p.id; o.textContent = p.name;
    select.appendChild(o);
  });
  const other = document.createElement("option");
  other.value = "other"; other.textContent = "Somewhere else";
  select.appendChild(other);

  const names = Object.fromEntries(places.map(p => [p.id, p.name]));
  const note = document.getElementById("survey-note");
  const form = document.getElementById("survey-form");
  const button = form.querySelector("button");
  const remote = Boolean(CFG.SURVEY_ENDPOINT);

  const loadLocal = () => { try { return JSON.parse(localStorage.getItem(SURVEY_KEY) || "[]"); } catch { return []; } };

  function bars(title, counts, label = k => k) {
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (!entries.length) return "";
    const max = Math.max(...entries.map(e => e[1]));
    return `<h3 class="eyebrow">${esc(title)}</h3>` + entries.map(([k, n]) => `
      <div class="bar-row"><span>${esc(label(k))}</span>
      <div class="bar" style="width:${(n / max) * 100}%"></div><span>${n}</span></div>`).join("");
  }

  function render(summary) {
    const out = document.getElementById("survey-results");
    if (!summary || !summary.total) { out.innerHTML = ""; return; }
    out.innerHTML =
      `<p class="muted">${summary.total} answer${summary.total === 1 ? "" : "s"} so far${remote ? "" : " (this browser only)"}.</p>` +
      bars("Most visited", summary.byPlace, k => names[k] || "Somewhere else") +
      bars("Age groups", summary.byAge || {});
  }

  function localSummary() {
    const a = loadLocal(), count = k => a.reduce((o, r) => (o[r[k]] = (o[r[k]] || 0) + 1, o), {});
    return { total: a.length, byPlace: count("place"), byAge: count("age") };
  }

  function refresh() {
    if (!remote) return render(localSummary());
    fetch(CFG.SURVEY_ENDPOINT)
      .then(r => r.json())
      .then(render)
      .catch(err => console.warn("Could not load survey totals", err));
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.consent = form.consent.checked ? "yes" : "no";
    data.submitted_at = new Date().toISOString();

    if (!remote) {
      try { localStorage.setItem(SURVEY_KEY, JSON.stringify([...loadLocal(), data])); } catch {}
      form.reset();
      note.textContent = "Thank you. (Test mode: saved in this browser only.)";
      return refresh();
    }

    button.disabled = true;
    note.textContent = "Sending…";
    // text/plain avoids a CORS preflight, which Apps Script can't answer.
    // no-cors means we can't read the reply, so we confirm by re-reading the totals.
    fetch(CFG.SURVEY_ENDPOINT, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data),
    })
      .then(() => {
        form.reset();
        note.textContent = "Thank you. Your answer has been added.";
        setTimeout(refresh, 1500);
      })
      .catch(() => { note.textContent = "Sorry, that didn't send. Please check your connection and try again."; })
      .finally(() => { button.disabled = false; });
  });

  refresh();
}

/* ---------- boot ---------- */

function loadPlaces() {
  const local = () => fetch("data/places.csv").then(r => r.text());
  if (!CFG.PLACES_CSV_URL) return local();
  // Master table from Google Sheets; fall back to the copy in the repo if it fails.
  return fetch(CFG.PLACES_CSV_URL)
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .catch(err => { console.warn("Sheet CSV failed, using data/places.csv", err); return local(); });
}

loadPlaces()
  .then(text => {
    const all = parseCSV(text);
    const places = all
      .map(p => ({ ...p, lat: parseFloat(p.lat), lng: parseFloat(p.lng) }))
      .filter(p => p.id && !isNaN(p.lat) && !isNaN(p.lng));
    document.querySelectorAll(".js-total").forEach(el => el.textContent = places.length);
    document.querySelectorAll(".js-with-data").forEach(el => el.textContent = places.filter(hasVisitors).length);
    initStory(places);
    initExplore(places);
    initTable(places);
    initSurvey(places);
  })
  .catch(err => {
    console.error(err);
    document.getElementById("story-map").textContent = "Could not load the places table. Run the site from a local server (see README).";
  });
