/* Illustrated map of KL — a hand-drawn style SVG, not a tile map.
 *
 * Deliberately NOT to scale: a "fisheye" projection enlarges the dense centre
 * and squeezes the suburbs, the way tourist maps do. Rivers and roads are
 * simplified sketches. Pins are pushed apart so none overlap, with a thin
 * leader line back to the true spot when moved.
 *
 * Usage:
 *   IlloMap.render(el, { places, categories, mode: "places" })
 *   IlloMap.render(el, { places, categories, mode: "survey", summary, homeAreas })
 */
(function () {
  const W = 1200, H = 800;
  const CENTER = { lat: 3.150, lng: 101.700 };
  const R_MAX = 0.09;       // degrees that reach the frame edge
  const POWER = 0.45;       // < 1 = fisheye (centre enlarged)
  const NS = "http://www.w3.org/2000/svg";

  // ---------- projection ----------
  function project(lat, lng, clampEdge = 1.0) {
    const dx = lng - CENTER.lng, dy = lat - CENTER.lat;
    const r = Math.hypot(dx, dy);
    if (r === 0) return [W / 2, H / 2];
    const rn = Math.min(Math.pow(r / R_MAX, POWER), clampEdge);
    const a = Math.atan2(dy, dx);
    return [W / 2 + Math.cos(a) * rn * (W / 2) * 0.92, H / 2 - Math.sin(a) * rn * (H / 2) * 0.9];
  }

  // Smooth a list of points into a path (Catmull-Rom → cubic Bézier).
  function smooth(pts) {
    if (pts.length < 2) return "";
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
  }
  const line = coords => smooth(coords.map(([la, ln]) => project(la, ln, 1.12)));

  // ---------- simplified geography (approximate, for illustration) ----------
  const RIVERS = [
    // Klang River: from Ampang/Ulu Klang, through the centre, south-west to Mid Valley
    [[3.205, 101.760], [3.182, 101.735], [3.168, 101.716], [3.161, 101.705], [3.156, 101.699], [3.149, 101.6958],
     [3.144, 101.6952], [3.139, 101.6935], [3.131, 101.689], [3.122, 101.680], [3.116, 101.674], [3.105, 101.660], [3.090, 101.640]],
    // Gombak River: from the north down to the confluence at Masjid Jamek
    [[3.215, 101.688], [3.198, 101.691], [3.182, 101.694], [3.167, 101.695], [3.157, 101.6955], [3.149, 101.6958]],
  ];
  const ROADS = [
    // Jalan Tun Razak loop (simplified)
    [[3.140, 101.684], [3.152, 101.683], [3.166, 101.688], [3.176, 101.699], [3.172, 101.713], [3.160, 101.722],
     [3.146, 101.722], [3.132, 101.715], [3.124, 101.703], [3.128, 101.690], [3.140, 101.684]],
    // Federal Highway to Petaling Jaya
    [[3.132, 101.689], [3.120, 101.668], [3.112, 101.645], [3.105, 101.620], [3.095, 101.595]],
    // Jalan Ampang east
    [[3.153, 101.700], [3.157, 101.712], [3.159, 101.728], [3.161, 101.745], [3.164, 101.770]],
    // Jalan Ipoh / Sentul north
    [[3.162, 101.694], [3.178, 101.690], [3.195, 101.686], [3.215, 101.680]],
    // Jalan Duta / Mont Kiara north-west
    [[3.158, 101.686], [3.168, 101.672], [3.176, 101.655], [3.185, 101.640]],
  ];
  const PARKS = [
    { lat: 3.1435, lng: 101.6855, r: 30 },  // Lake Gardens
    { lat: 3.1556, lng: 101.7137, r: 16 },  // KLCC Park
    { lat: 3.1415, lng: 101.7185, r: 12 },  // TRX
    { lat: 3.1845, lng: 101.6905, r: 16 },  // Sentul Park
  ];
  const LAKES = [{ lat: 3.1795, lng: 101.7065, r: 20 }];  // Titiwangsa
  const DISTRICTS = [
    ["Chinatown", 3.1395, 101.6990, -4], ["Bukit Bintang", 3.1432, 101.7135, 3], ["KLCC", 3.1625, 101.7135, -3],
    ["Lake Gardens", 3.1380, 101.6800, 5], ["Kampung Baru", 3.1655, 101.7035, -2], ["Sentul", 3.1905, 101.6935, 4],
    ["Bangsar", 3.1245, 101.6690, -5], ["Ampang", 3.1655, 101.7480, 3], ["Petaling Jaya", 3.1030, 101.6150, -3],
    ["Mont Kiara", 3.1740, 101.6590, 4],
  ];

  // ---------- icons (24×24, drawn in white on the coloured badge) ----------
  const ICONS = {
    museum: '<path d="M4 9 L12 4 L20 9 Z M5 10h14 M7 11v6 M12 11v6 M17 11v6 M4 18h16"/>',
    gallery: '<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M7 16 L10.5 11.5 L13 14 L15 12 L17 16"/>',
    performing_arts: '<path d="M4 6 Q12 9 20 6 V18 M4 6 V18 M4 18 H20 M8 6 Q8 13 6 18 M16 6 Q16 13 18 18"/>',
    creative_hub: '<path d="M4 19 V9 L12 5 L20 9 V19 Z M8 19 V14 A2 2 0 0 1 12 14 V19 M15 11 h2"/>',
    indie_studio: '<path d="M6 18 L16 8 L18 10 L8 20 Z M16 8 L18 5 L20 7 L18 10"/>',
    mall: '<path d="M6 9 H18 L17 20 H7 Z M9 9 V7 A3 3 0 0 1 15 7 V9"/>',
    open_space: '<path d="M12 20 V13 M12 4 A5 5 0 0 1 16 12 H8 A5 5 0 0 1 12 4 Z"/>',
    heritage_street: '<path d="M9 5 H15 M10 5 V7 M14 5 V7 M8 7 H16 Q18 12 16 17 H8 Q6 12 8 7 Z M12 17 V20"/>',
  };

  // ---------- helpers ----------
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // Push circles apart so they don't overlap (simple relaxation).
  function relax(nodes, iterations = 120) {
    for (let it = 0; it < iterations; it++) {
      let moved = false;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          let dx = b.x - a.x, dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          const min = (a.cr || a.r) + (b.cr || b.r) + 3;
          if (d < min) {
            if (d < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = Math.hypot(dx, dy); }
            const push = (min - d) / 2;
            a.x -= (dx / d) * push; a.y -= (dy / d) * push;
            b.x += (dx / d) * push; b.y += (dy / d) * push;
            moved = true;
          }
        }
        // gentle pull back towards the true spot
        const n = nodes[i];
        n.x += (n.tx - n.x) * 0.02; n.y += (n.ty - n.y) * 0.02;
        n.x = Math.max(n.r + 6, Math.min(W - n.r - 6, n.x));
        n.y = Math.max(n.r + 6, Math.min(H - n.r - 6, n.y));
      }
      if (!moved && it > 20) break;
    }
    return nodes;
  }

  function blob(cx, cy, r, seed) {
    // A soft, slightly irregular blob.
    const pts = [];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const k = 1 + 0.18 * Math.sin(a * 3 + seed) + 0.08 * Math.cos(a * 5 + seed * 2);
      pts.push([cx + Math.cos(a) * r * k * 1.25, cy + Math.sin(a) * r * k]);
    }
    pts.push(pts[0], pts[1]);
    return smooth(pts) + " Z";
  }

  // ---------- render ----------
  function render(el, opts) {
    const { places, categories, mode = "places", summary = {}, homeAreas = [] } = opts;
    const placeCounts = summary.byPlaces || summary.byPlace || {};
    const homeCounts = summary.byHome || {};
    const flows = summary.flows || {};
    const survey = mode === "survey";
    const maxPlace = Math.max(1, ...Object.values(placeCounts));
    const maxHome = Math.max(1, ...Object.values(homeCounts));

    // Pins
    const pins = places.map(p => {
      const [x, y] = project(p.lat, p.lng);
      const n = placeCounts[p.id] || 0;
      const r = survey ? (n ? 11 + 15 * Math.sqrt(n / maxPlace) : 8) : 16;
      return { kind: "place", p, n, x, y, tx: x, ty: y, r };
    });
    // Home areas (survey mode only, those with answers)
    const homes = survey ? homeAreas.filter(h => homeCounts[h.id]).map(h => {
      const [x, y] = h.lat != null ? project(h.lat, h.lng, 0.97) : [70, H - 60];
      const n = homeCounts[h.id];
      const r = 10 + 16 * Math.sqrt(n / maxHome);
      return { kind: "home", h, n, x, y, tx: x, ty: y, r, cr: r + 26 };
    }) : [];
    relax([...pins, ...homes]);

    const svg = [];
    svg.push(`<svg viewBox="0 0 ${W} ${H}" xmlns="${NS}" role="img" aria-label="Illustrated map of Kuala Lumpur${survey ? " showing where survey respondents live and the places they visit" : " with cultural and community places"}">`);
    svg.push(`<defs>
      <filter id="wobble"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="4"/>
        <feDisplacementMap in="SourceGraphic" scale="6"/></filter>
      <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="var(--im-dot)"/></pattern>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0 L10 5 L0 10 z" fill="var(--im-flow)"/></marker>
    </defs>`);
    svg.push(`<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="22" fill="var(--im-land)" stroke="var(--im-ink)" stroke-width="3"/>`);
    svg.push(`<rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="22" fill="url(#dots)"/>`);

    // Geography (wobbly)
    svg.push(`<g filter="url(#wobble)" stroke-linecap="round" stroke-linejoin="round" fill="none">`);
    PARKS.forEach((k, i) => { const [x, y] = project(k.lat, k.lng); svg.push(`<path d="${blob(x, y, k.r, i + 1)}" fill="var(--im-park)" stroke="var(--im-park-edge)" stroke-width="2"/>`); });
    LAKES.forEach((k, i) => { const [x, y] = project(k.lat, k.lng); svg.push(`<path d="${blob(x, y, k.r, i + 7)}" fill="var(--im-water)" stroke="var(--im-water-edge)" stroke-width="2"/>`); });
    ROADS.forEach(r => svg.push(`<path d="${line(r)}" stroke="var(--im-road-edge)" stroke-width="15"/><path d="${line(r)}" stroke="var(--im-road)" stroke-width="10"/>`));
    RIVERS.forEach(r => svg.push(`<path d="${line(r)}" stroke="var(--im-water-edge)" stroke-width="13"/><path d="${line(r)}" stroke="var(--im-water)" stroke-width="9"/>`));
    svg.push(`</g>`);

    // Twin towers sketch at KLCC (decoration)
    {
      const [x, y] = project(3.1579, 101.7115);
      const tx = x + 26, ty = y - 6;
      svg.push(`<g class="im-deco" transform="translate(${tx.toFixed(0)},${ty.toFixed(0)})" stroke="var(--im-ink)" stroke-width="2" fill="var(--im-tower)" stroke-linejoin="round">
        <path d="M-12 0 V-46 L-9 -56 L-6 -46 V0 Z"/><path d="M6 0 V-46 L9 -56 L12 -46 V0 Z"/>
        <path d="M-9 -56 V-66 M9 -56 V-66" fill="none"/><path d="M-6 -30 H6" fill="none"/></g>`);
    }

    // District labels
    DISTRICTS.forEach(([name, la, ln, rot]) => {
      const [x, y] = project(la, ln);
      svg.push(`<text class="im-district" x="${x.toFixed(0)}" y="${y.toFixed(0)}" transform="rotate(${rot} ${x.toFixed(0)} ${y.toFixed(0)})" text-anchor="middle">${esc(name)}</text>`);
    });

    // Flows: home → place arcs
    if (survey) {
      const homeById = Object.fromEntries(homes.map(n => [n.h.id, n]));
      const pinById = Object.fromEntries(pins.map(n => [n.p.id, n]));
      const maxFlow = Math.max(1, ...Object.values(flows));
      Object.entries(flows).sort((a, b) => b[1] - a[1]).slice(0, 60).forEach(([key, n]) => {
        const [hid, pid] = key.split(">");
        const a = homeById[hid], b = pinById[pid];
        if (!a || !b) return;
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const dx = b.x - a.x, dy = b.y - a.y;
        const cx = mx - dy * 0.25, cy = my + dx * 0.25;
        svg.push(`<path class="im-flow" d="M${a.x.toFixed(1)},${a.y.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}"
          stroke-width="${(1.5 + 5 * n / maxFlow).toFixed(1)}" stroke-opacity="${(0.25 + 0.5 * n / maxFlow).toFixed(2)}"/>`);
      });
    }

    // Leader lines for pins moved away from their true spot
    pins.forEach(n => {
      if (Math.hypot(n.x - n.tx, n.y - n.ty) > n.r * 0.8) {
        svg.push(`<line x1="${n.tx.toFixed(1)}" y1="${n.ty.toFixed(1)}" x2="${n.x.toFixed(1)}" y2="${n.y.toFixed(1)}" stroke="var(--im-ink)" stroke-width="1.2" stroke-dasharray="2 3"/>
          <circle cx="${n.tx.toFixed(1)}" cy="${n.ty.toFixed(1)}" r="2.2" fill="var(--im-ink)"/>`);
      }
    });

    // Home bubbles
    const labelled = new Set([...homes].sort((a, b) => b.n - a.n).slice(0, 7));
    homes.forEach((n, i) => {
      svg.push(`<g class="im-home" data-i="${i}" tabindex="0">
        <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}" fill="var(--im-home)" stroke="var(--im-ink)" stroke-width="2" stroke-dasharray="5 4"/>
        ${labelled.has(n) ? `<text class="im-home-label" x="${n.x.toFixed(1)}" y="${(n.y + n.r + 16).toFixed(1)}" text-anchor="middle">${esc(n.h.label.split(" / ")[0])}</text>` : ""}</g>`);
    });

    // Place pins
    pins.forEach((n, i) => {
      const c = categories[n.p.category] || { color: "#888" };
      const faded = survey && !n.n;
      const s = (n.r * 1.25) / 24;
      svg.push(`<g class="im-pin${faded ? " is-faded" : ""}" data-i="${i}" tabindex="0" transform="translate(${n.x.toFixed(1)},${n.y.toFixed(1)})">
        <circle r="${n.r.toFixed(1)}" fill="${c.color}" stroke="var(--im-ink)" stroke-width="2.2"/>
        ${n.r >= 10 ? `<g transform="scale(${s.toFixed(3)}) translate(-12,-12)" fill="none" stroke="#fff" stroke-width="${Math.min(2 / s, 2.6).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${ICONS[n.p.category] || ""}</g>` : ""}
      </g>`);
    });

    // Labels for the most-mentioned places (survey) so the map reads without hovering
    if (survey) {
      pins.filter(n => n.n).sort((a, b) => b.n - a.n).slice(0, 5).forEach(n => {
        svg.push(`<text class="im-pin-label" x="${(n.x + n.r + 6).toFixed(1)}" y="${(n.y + 5).toFixed(1)}">${esc(n.p.name.replace(/\s*\(.*\)/, ""))}</text>`);
      });
    }

    // Compass + note
    svg.push(`<g transform="translate(${W - 70},70)" stroke="var(--im-ink)" stroke-width="2" fill="none">
      <circle r="26" fill="var(--im-land)"/><path d="M0 -20 L6 0 L0 20 L-6 0 Z" fill="var(--im-accent)"/><path d="M0 0 L0 20" stroke="none"/>
      <text y="-32" text-anchor="middle" class="im-small" stroke="none" fill="var(--im-ink)">N</text></g>`);
    svg.push(`<text class="im-small" x="${W - 24}" y="${H - 22}" text-anchor="end">Illustrative · not to scale</text>`);
    svg.push(`</svg>`);

    el.innerHTML = svg.join("") + `<div class="im-tip" role="status" hidden></div>`;

    // Tooltips
    const tip = el.querySelector(".im-tip");
    const show = (evt, html) => {
      tip.innerHTML = html; tip.hidden = false;
      const box = el.getBoundingClientRect();
      const t = evt.target.closest("g").getBoundingClientRect();
      let left = t.left - box.left + t.width / 2, top = t.top - box.top;
      tip.style.left = Math.min(Math.max(left, 90), box.width - 90) + "px";
      tip.style.top = top + "px";
    };
    const hide = () => { tip.hidden = true; };
    el.querySelectorAll(".im-pin").forEach(g => {
      const n = pins[+g.dataset.i];
      const c = categories[n.p.category] || { label: n.p.category };
      const html = `<strong>${esc(n.p.name)}</strong><span>${esc(c.label)} · ${esc(n.p.area)}</span>` +
        (survey ? `<span>${n.n} ${n.n === 1 ? "person goes" : "people go"} here</span>` : `<span>${esc(n.p.activities.split(";").slice(0, 3).join(" · "))}</span>`);
      ["mouseenter", "focus"].forEach(e => g.addEventListener(e, ev => show(ev, html)));
      ["mouseleave", "blur"].forEach(e => g.addEventListener(e, hide));
    });
    el.querySelectorAll(".im-home").forEach(g => {
      const n = homes[+g.dataset.i];
      const html = `<strong>From ${esc(n.h.label)}</strong><span>${n.n} ${n.n === 1 ? "person" : "people"}</span>`;
      ["mouseenter", "focus"].forEach(e => g.addEventListener(e, ev => show(ev, html)));
      ["mouseleave", "blur"].forEach(e => g.addEventListener(e, hide));
    });
  }

  window.IlloMap = { render, project };
})();
