/* Where KL Gathers — v0.1
 * Everything is driven by the master table (data/places.csv, or a Google Sheet set in js/config.js).
 * Add a column there and it shows up in the table; show it in the tooltip/detail below.
 */

// Colours checked for colour-blind separation; each category also has its own icon.
const CATEGORIES = {
  museum:          { label: "Museum",                     color: "#2e6fa8" },
  creative_hub:    { label: "Creative / converted space", color: "#f0a020" },
  open_space:      { label: "Open space",                 color: "#2e9a6a" },
  performing_arts: { label: "Concert & theatre",          color: "#e0533d" },
  gallery:         { label: "Gallery",                    color: "#8b5fbf" },
  heritage_street: { label: "Street & market",            color: "#a8642f" },
  indie_studio:    { label: "Independent studio",         color: "#e86aa6" },
  mall:            { label: "Mall",                       color: "#2fa7c4" },
};
const INK = "#1f2a44";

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
    color: filled ? INK : color,
    weight: 2,
    fillColor: color,
    fillOpacity: dim ? 0.06 : filled ? 0.9 : 0.25,
    opacity: dim ? 0.2 : 1,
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
 * Multi-choice answers are stored as "a; b; c" in one cell.
 */

const CFG = window.KL_CONFIG || {};

// Areas people can say they live in. lat/lng place the bubble on the illustrated map;
// areas outside the map sit on its edge in the right direction.
const HOME_AREAS = [
  { group: "Kuala Lumpur", id: "bukit-bintang", label: "Bukit Bintang / City centre", lat: 3.148, lng: 101.710 },
  { group: "Kuala Lumpur", id: "titiwangsa", label: "Titiwangsa / Kampung Baru", lat: 3.175, lng: 101.705 },
  { group: "Kuala Lumpur", id: "sentul", label: "Sentul / Batu", lat: 3.200, lng: 101.685 },
  { group: "Kuala Lumpur", id: "kepong", label: "Kepong / Segambut", lat: 3.205, lng: 101.640 },
  { group: "Kuala Lumpur", id: "mont-kiara", label: "Mont Kiara / Sri Hartamas", lat: 3.168, lng: 101.655 },
  { group: "Kuala Lumpur", id: "wangsa-maju", label: "Wangsa Maju / Setapak", lat: 3.205, lng: 101.730 },
  { group: "Kuala Lumpur", id: "setiawangsa", label: "Setiawangsa / Keramat", lat: 3.178, lng: 101.738 },
  { group: "Kuala Lumpur", id: "bangsar", label: "Bangsar / Brickfields", lat: 3.125, lng: 101.672 },
  { group: "Kuala Lumpur", id: "seputeh", label: "Seputeh / OUG / Old Klang Road", lat: 3.100, lng: 101.680 },
  { group: "Kuala Lumpur", id: "cheras-kl", label: "Cheras / Pudu (KL)", lat: 3.110, lng: 101.730 },
  { group: "Kuala Lumpur", id: "bukit-jalil", label: "Bukit Jalil / Sri Petaling", lat: 3.065, lng: 101.690 },
  { group: "Selangor & nearby", id: "petaling-jaya", label: "Petaling Jaya", lat: 3.107, lng: 101.607 },
  { group: "Selangor & nearby", id: "subang", label: "Subang Jaya / USJ", lat: 3.050, lng: 101.585 },
  { group: "Selangor & nearby", id: "shah-alam", label: "Shah Alam / Klang", lat: 3.070, lng: 101.500 },
  { group: "Selangor & nearby", id: "puchong", label: "Puchong", lat: 3.020, lng: 101.620 },
  { group: "Selangor & nearby", id: "ampang", label: "Ampang", lat: 3.150, lng: 101.765 },
  { group: "Selangor & nearby", id: "gombak", label: "Gombak / Selayang / Rawang", lat: 3.250, lng: 101.660 },
  { group: "Selangor & nearby", id: "kajang", label: "Kajang / Bangi / Cheras (Selangor)", lat: 3.000, lng: 101.780 },
  { group: "Selangor & nearby", id: "putrajaya", label: "Putrajaya / Cyberjaya", lat: 2.930, lng: 101.690 },
  { group: "Further away", id: "elsewhere-my", label: "Elsewhere in Malaysia", lat: null, lng: null },
  { group: "Further away", id: "abroad", label: "Visiting from abroad", lat: null, lng: null },
];
const TRANSPORT = ["LRT / MRT / Monorail", "Bus", "Car", "Grab / taxi", "Motorbike", "Walk", "Bicycle / scooter"];
const COMPANY = ["Alone", "Friends", "Partner", "Family with kids", "Family (adults)", "Colleagues / classmates"];
const BARRIERS = ["Cost", "Parking", "Heat / rain", "Safety", "Don't know what's on", "Hard to get to",
  "Too crowded", "No time", "Not much for me", "Nothing, I go enough"];
const FREQ_ORDER = ["Weekly or more", "A few times a month", "Monthly", "A few times a year"];
const AGE_ORDER = ["Under 18", "18–24", "25–34", "35–44", "45–54", "55–64", "65+"];

function chipGroup(el, options, { max } = {}) {
  const name = el.dataset.name;
  el.innerHTML = options.map(o => `<label class="chip-opt"><input type="checkbox" name="${esc(name)}" value="${esc(o.value)}"><span>${esc(o.label)}</span></label>`).join("");
  if (max) el.addEventListener("change", () => {
    const boxes = [...el.querySelectorAll("input")];
    const n = boxes.filter(b => b.checked).length;
    boxes.forEach(b => { if (!b.checked) b.disabled = n >= max; });
  });
}

function initSurvey(places, onResults) {
  const home = document.getElementById("q-home");
  const groups = [...new Set(HOME_AREAS.map(h => h.group))];
  home.insertAdjacentHTML("beforeend", groups.map(g => `<optgroup label="${esc(g)}">${
    HOME_AREAS.filter(h => h.group === g).map(h => `<option value="${esc(h.id)}">${esc(h.label)}</option>`).join("")}</optgroup>`).join(""));

  chipGroup(document.getElementById("q-places"),
    [...places].sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ value: p.id, label: p.name.replace(/\s*\(.*\)/, "") })), { max: 3 });
  chipGroup(document.getElementById("q-transport"), TRANSPORT.map(v => ({ value: v, label: v })));
  chipGroup(document.getElementById("q-company"), COMPANY.map(v => ({ value: v, label: v })));
  chipGroup(document.getElementById("q-barriers"), BARRIERS.map(v => ({ value: v, label: v })));

  const note = document.getElementById("survey-note");
  const form = document.getElementById("survey-form");
  const button = form.querySelector("button");
  const remote = Boolean(CFG.SURVEY_ENDPOINT);

  const loadLocal = () => { try { return JSON.parse(localStorage.getItem(SURVEY_KEY + ".v2") || "[]"); } catch { return []; } };

  function localSummary() {
    const rows = loadLocal();
    const count = (k, multi) => rows.reduce((o, r) => {
      (multi ? String(r[k] || "").split("; ") : [r[k]]).filter(Boolean).forEach(v => o[v] = (o[v] || 0) + 1); return o;
    }, {});
    const flows = {};
    rows.forEach(r => String(r.places || "").split("; ").filter(Boolean).forEach(p => {
      const k = r.home_area + ">" + p; flows[k] = (flows[k] || 0) + 1;
    }));
    return { total: rows.length, byPlaces: count("places", true), byHome: count("home_area"), byAge: count("age"),
      byProfession: count("profession"), byFrequency: count("frequency"), byTransport: count("transport", true),
      byCompany: count("company", true), byBarriers: count("barriers", true), flows };
  }

  function refresh() {
    if (!remote) return onResults(localSummary(), false);
    fetch(CFG.SURVEY_ENDPOINT)
      .then(r => r.json())
      .then(sum => onResults(sum, true))
      .catch(err => { console.warn("Could not load survey totals", err); onResults(null, true); });
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const fd = new FormData(form);
    const one = k => (fd.get(k) || "").toString().trim();
    const many = k => fd.getAll(k).join("; ");
    const data = {
      age: one("age"), profession: one("profession"), home_area: one("home_area"), frequency: one("frequency"),
      places: many("places"), transport: many("transport"), company: many("company"), barriers: many("barriers"),
      activity: one("activity"), suggestion: one("suggestion"), website: one("website"),
      consent: form.consent.checked ? "yes" : "no", submitted_at: new Date().toISOString(),
    };
    const missing = [];
    if (!data.age) missing.push("age"); if (!data.profession) missing.push("what you do");
    if (!data.home_area) missing.push("where you live"); if (!data.frequency) missing.push("how often");
    if (!data.places) missing.push("at least one place");
    if (data.consent !== "yes") missing.push("the consent box");
    if (missing.length) { note.textContent = "Please add: " + missing.join(", ") + "."; return; }

    if (!remote) {
      try { localStorage.setItem(SURVEY_KEY + ".v2", JSON.stringify([...loadLocal(), data])); } catch {}
      form.reset(); form.querySelectorAll(".chips input").forEach(b => b.disabled = false);
      note.textContent = "Thank you. (Test mode: saved in this browser only.)";
      refresh();
      return document.getElementById("results").scrollIntoView({ behavior: "smooth" });
    }

    button.disabled = true;
    note.textContent = "Sending…";
    // text/plain avoids a CORS preflight, which Apps Script can't answer.
    // no-cors means we can't read the reply, so we confirm by re-reading the totals.
    fetch(CFG.SURVEY_ENDPOINT, {
      method: "POST", mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(data),
    })
      .then(() => {
        form.reset(); form.querySelectorAll(".chips input").forEach(b => b.disabled = false);
        note.textContent = "Thank you. Your answers have been added — see the results below.";
        setTimeout(refresh, 1500);
      })
      .catch(() => { note.textContent = "Sorry, that didn't send. Please check your connection and try again."; })
      .finally(() => { button.disabled = false; });
  });

  refresh();
}

/* ---------- results: illustrated map + minimal bar charts ---------- */

function renderResults(places, summary, remote) {
  const mapEl = document.getElementById("results-map");
  const charts = document.getElementById("charts");
  const sub = document.getElementById("results-sub");
  const total = summary ? summary.total || 0 : 0;
  // Older backend versions only return byPlace; fine, the map still draws.
  const byPlaces = summary ? (summary.byPlaces || summary.byPlace || {}) : {};

  IlloMap.render(mapEl, { places, categories: CATEGORIES, mode: "survey", summary: summary || {}, homeAreas: HOME_AREAS });

  if (!summary) { sub.textContent = "Results couldn't be loaded right now."; charts.innerHTML = ""; return; }
  if (!total) { sub.textContent = "No answers yet. Be the first: the map fills in as people answer."; charts.innerHTML = ""; return; }
  sub.textContent = `${total} ${total === 1 ? "person has" : "people have"} answered so far${remote ? "" : " (test mode: this browser only)"}.`;

  const names = Object.fromEntries(places.map(p => [p.id, p.name.replace(/\s*\(.*\)/, "")]));
  const homeNames = Object.fromEntries(HOME_AREAS.map(h => [h.id, h.label]));

  const chart = (title, counts, { label = k => k, order = null, top = 8, note = "" } = {}) => {
    let entries = Object.entries(counts || {});
    if (!entries.length) return "";
    if (order) entries.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    else entries.sort((a, b) => b[1] - a[1]);
    const extra = entries.length > top ? entries.length - top : 0;
    entries = entries.slice(0, top);
    const max = Math.max(...entries.map(e => e[1]));
    return `<figure class="chart"><figcaption>${esc(title)}${note ? `<span>${esc(note)}</span>` : ""}</figcaption>
      ${entries.map(([k, n]) => {
        const pct = Math.round((n / total) * 100);
        return `<div class="chart__row" title="${esc(label(k))}: ${n} ${n === 1 ? "person" : "people"} (${pct}%)">
          <span class="chart__label">${esc(label(k))}</span>
          <span class="chart__track"><span class="chart__bar" style="width:${Math.max(2, (n / max) * 100)}%"></span></span>
          <span class="chart__val">${pct}%</span></div>`;
      }).join("")}
      ${extra ? `<p class="chart__more">+ ${extra} more</p>` : ""}</figure>`;
  };

  charts.innerHTML = [
    chart("Places people go to most", byPlaces, { label: k => names[k] || k, note: "up to 3 each" }),
    chart("Where they live", summary.byHome, { label: k => homeNames[k] || k }),
    chart("How they get there", summary.byTransport, { note: "pick all" }),
    chart("Who they go with", summary.byCompany, { note: "pick all" }),
    chart("What stops them going more", summary.byBarriers, { note: "pick all" }),
    chart("How often", summary.byFrequency, { order: FREQ_ORDER }),
    chart("Age group", summary.byAge, { order: AGE_ORDER }),
    chart("What they do", summary.byProfession),
  ].join("");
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
    IlloMap.render(document.getElementById("hero-map"), { places, categories: CATEGORIES, mode: "places" });
    initSurvey(places, (summary, remote) => renderResults(places, summary, remote));
  })
  .catch(err => {
    console.error(err);
    document.getElementById("story-map").textContent = "Could not load the places table. Run the site from a local server (see README).";
  });
