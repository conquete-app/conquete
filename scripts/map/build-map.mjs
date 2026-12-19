// Génère la carte du jeu à partir des contours Natural Earth (domaine public,
// via le paquet world-atlas). Sorties :
//   src/shared/map/territories.json  (graphe : voisins, détroits, côtes)
//   src/client/map/geo.json          (tracés SVG, pastilles, navires)
// Usage : node scripts/map/build-map.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as tc from 'topojson-client';
import * as ts from 'topojson-server';
import * as tsimp from 'topojson-simplify';
import pc from 'polygon-clipping';
import polylabel from 'polylabel';
import {
  TERRITORIES, CAPITAL_CITIES, STRAITS, WHOLE, SPLIT, COUNTRY_DROP, DECOR, NOT_COASTAL,
} from './recipes.mjs';
import { LABEL_OFFSETS, SEA_OVERRIDES, LAND_ADD, LAND_REMOVE } from './overrides.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const world = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/world-atlas/countries-50m.json'), 'utf8'));
const features = tc.feature(world, world.objects.countries).features;
const byName = new Map(features.map((f) => [f.properties.name, f]));

// ---------- Géométrie en degrés ----------
function bboxCenter(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly[0]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

function polysOf(name) {
  const f = byName.get(name);
  if (!f) throw new Error('Pays inconnu : ' + name);
  const g = f.geometry;
  let polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  if (name === 'Russia') {
    // La Tchoukotka passe de l'autre côté de l'antiméridien : on la décale de 360°.
    polys = polys.map((p) => p.map((r) => r.map(([x, y]) => [x < 0 ? x + 360 : x, y])));
  } else {
    // Îles à cheval sur l'antiméridien (Fidji, Aléoutiennes) : supprimées.
    polys = polys.filter((p) => {
      const xs = p[0].map(([x]) => x);
      return Math.max(...xs) - Math.min(...xs) < 180;
    });
  }
  const drop = COUNTRY_DROP[name];
  if (drop) polys = polys.filter((p) => !drop(bboxCenter(p)));
  return polys;
}

const parts = new Map(); // id -> liste de multipolygones
const addPart = (id, mp) => {
  if (!mp || mp.length === 0) return;
  if (!parts.has(id)) parts.set(id, []);
  parts.get(id).push(mp);
};

for (const [id, names] of Object.entries(WHOLE)) {
  for (const n of names) addPart(id, polysOf(n));
}

for (const [name, rule] of Object.entries(SPLIT)) {
  let polys = polysOf(name);
  if (rule.drop) polys = polys.filter((p) => !rule.drop.some((fn) => fn(bboxCenter(p))));
  const rest = [];
  for (const p of polys) {
    const c = bboxCenter(p);
    const hit = (rule.islands || []).find(([test]) => test(c));
    if (hit) addPart(hit[1], [p]);
    else rest.push(p);
  }
  if (rule.dropRest || !rule.cuts) continue;
  let remaining = rest;
  for (const [id, cut] of rule.cuts) {
    if (remaining.length === 0) break;
    if (cut === null) { addPart(id, remaining); remaining = []; break; }
    const inside = pc.intersection(remaining, [cut]);
    addPart(id, inside);
    remaining = pc.difference(remaining, [cut]);
  }
}

const decorParts = new Map();
for (const [id, d] of Object.entries(DECOR)) {
  decorParts.set(id, pc.union(...d.countries.map((n) => polysOf(n))));
}

const geoms = new Map();
for (const t of TERRITORIES) {
  const list = parts.get(t.id);
  if (!list) throw new Error('Territoire sans géométrie : ' + t.id);
  geoms.set(t.id, list.length === 1 ? pc.union(list[0]) : pc.union(...list));
}
for (const id of parts.keys()) {
  if (!TERRITORIES.find((t) => t.id === id)) throw new Error('Pièce orpheline : ' + id);
}

// ---------- Jonctions en T ----------
// Les découpes créent des sommets d'un seul côté d'une frontière : on les insère
// aussi de l'autre côté, sinon la topologie ne voit pas la frontière commune.
function fixTJunctions(mps) {
  const CELL = 0.5, EPS = 1e-7;
  const grid = new Map();
  const key = (i, j) => i * 1e6 + j;
  for (const mp of mps) for (const poly of mp) for (const ring of poly) for (const v of ring) {
    const k = key(Math.floor(v[0] / CELL), Math.floor(v[1] / CELL));
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(v);
  }
  let inserted = 0;
  for (const mp of mps) for (const poly of mp) for (let r = 0; r < poly.length; r++) {
    const ring = poly[r];
    const res = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1];
      res.push(a);
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len2 = dx * dx + dy * dy;
      if (len2 === 0) continue;
      const found = [];
      const i0 = Math.floor((Math.min(a[0], b[0]) - EPS) / CELL), i1 = Math.floor((Math.max(a[0], b[0]) + EPS) / CELL);
      const j0 = Math.floor((Math.min(a[1], b[1]) - EPS) / CELL), j1 = Math.floor((Math.max(a[1], b[1]) + EPS) / CELL);
      for (let gi = i0; gi <= i1; gi++) for (let gj = j0; gj <= j1; gj++) {
        const cell = grid.get(key(gi, gj));
        if (!cell) continue;
        for (const v of cell) {
          const t = ((v[0] - a[0]) * dx + (v[1] - a[1]) * dy) / len2;
          if (t <= 1e-9 || t >= 1 - 1e-9) continue;
          const px = a[0] + t * dx, py = a[1] + t * dy;
          if (Math.abs(px - v[0]) > EPS || Math.abs(py - v[1]) > EPS) continue;
          found.push([t, v]);
        }
      }
      if (found.length) {
        found.sort((p, q) => p[0] - q[0]);
        let last = a;
        for (const [, v] of found) {
          if (Math.abs(v[0] - last[0]) < EPS && Math.abs(v[1] - last[1]) < EPS) continue;
          res.push(v); last = v; inserted++;
        }
      }
    }
    res.push(ring[ring.length - 1]);
    poly[r] = res;
  }
  return inserted;
}
const ins = fixTJunctions([...geoms.values(), ...decorParts.values()]);
console.log('Jonctions en T corrigées :', ins);

// ---------- Projection (Miller, centrée sur l'Europe) ----------
const LON0 = -172, LON1 = 191, LAT_TOP = 84, LAT_BOTTOM = -57;
const W0 = 2000;
const rad = Math.PI / 180;
const millerY = (lat) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * rad));
const K = W0 / ((LON1 - LON0) * rad);
const Y_TOP = millerY(LAT_TOP);
const millerXY = ([lon, lat]) => [(lon - LON0) * rad * K, (Y_TOP - millerY(lat)) * K];
// Loupe à plateau sur l'Europe : grossissement uniforme LENS_M jusqu'à R1, puis
// retour progressif à 1 jusqu'à R2. Le reste du monde est repoussé vers
// l'extérieur, sans compression (pente toujours >= 1).
const LENS_CENTER = millerXY([18, 49]);
const LENS_M = 2.0, LENS_R1 = 130, LENS_R2 = 310;
const smooth = (u) => (u <= 0 ? 1 : u >= 1 ? 0 : 1 - u * u * (3 - 2 * u));
// G(r) = intégrale de smooth : calcul numérique tabulé.
const G_TABLE = (() => {
  const step = 0.5, n = Math.ceil(LENS_R2 / step) + 2, t = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const r = (i - 0.5) * step;
    t[i] = t[i - 1] + smooth((r - LENS_R1) / (LENS_R2 - LENS_R1)) * step;
  }
  return { step, t };
})();
const G = (r) => {
  const i = r / G_TABLE.step;
  if (i >= G_TABLE.t.length - 1) return G_TABLE.t[G_TABLE.t.length - 1];
  const i0 = Math.floor(i), f = i - i0;
  return G_TABLE.t[i0] * (1 - f) + G_TABLE.t[i0 + 1] * f;
};
const lens = ([x, y]) => {
  const dx = x - LENS_CENTER[0], dy = y - LENS_CENTER[1];
  const r = Math.hypot(dx, dy);
  if (r < 1e-9) return [x, y];
  const k = (r + (LENS_M - 1) * G(r)) / r;
  return [LENS_CENTER[0] + dx * k, LENS_CENTER[1] + dy * k];
};
// Cadre : on calcule l'emprise après la loupe pour recadrer en (0,0).
const FRAME = (() => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let lon = LON0; lon <= LON1; lon += 1) for (const lat of [LAT_TOP, LAT_BOTTOM]) {
    const [x, y] = lens(millerXY([lon, lat]));
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  for (let lat = LAT_BOTTOM; lat <= LAT_TOP; lat += 1) for (const lon of [LON0, LON1]) {
    const [x, y] = lens(millerXY([lon, lat]));
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { x0, y0, x1, y1 };
})();
const PAD_X = 40, PAD_Y = 8; // marge (Béring dessiné jusqu'aux bords)
FRAME.x0 -= PAD_X; FRAME.x1 += PAD_X; FRAME.y0 -= PAD_Y; FRAME.y1 += PAD_Y;
const project = (ll) => {
  const [x, y] = lens(millerXY(ll));
  return [x - FRAME.x0, y - FRAME.y0];
};
const W = Math.round(FRAME.x1 - FRAME.x0), H = Math.round(FRAME.y1 - FRAME.y0);
const projectMP = (mp) => mp.map((poly) => poly.map((ring) => ring.map(project)));

// ---------- Topologie, simplification ----------
const fc = { type: 'FeatureCollection', features: [] };
for (const t of TERRITORIES) {
  fc.features.push({ type: 'Feature', id: t.id, properties: { id: t.id, kind: 't' }, geometry: { type: 'MultiPolygon', coordinates: projectMP(geoms.get(t.id)) } });
}
for (const [id, mp] of decorParts) {
  fc.features.push({ type: 'Feature', id, properties: { id, kind: 'd' }, geometry: { type: 'MultiPolygon', coordinates: projectMP(mp) } });
}

let topo = ts.topology({ land: fc }, 2e5);
topo = tsimp.presimplify(topo, tsimp.planarTriangleArea);
topo = tsimp.simplify(topo, 0.35);
topo = tsimp.filter(topo, tsimp.filterWeight(topo, 9, tsimp.planarRingArea));

const geometries = topo.objects.land.geometries;
const out = tc.feature(topo, topo.objects.land).features;
const featById = new Map(out.map((f) => [f.properties.id, f]));
const territoryIds = TERRITORIES.map((t) => t.id);

// Voisins terrestres : arcs partagés.
const neighborIdx = tc.neighbors(geometries);
const land = new Map(territoryIds.map((id) => [id, new Set()]));
geometries.forEach((g, i) => {
  if (g.properties.kind !== 't') return;
  for (const j of neighborIdx[i]) {
    const o = geometries[j];
    if (o.properties.kind === 't') land.get(g.properties.id).add(o.properties.id);
  }
});
for (const [a, b] of LAND_ADD) { land.get(a).add(b); land.get(b).add(a); }
for (const [a, b] of LAND_REMOVE) { land.get(a).delete(b); land.get(b).delete(a); }

// Côtes : un arc utilisé par une seule géométrie borde la mer.
const arcUse = new Map();
const arcsOf = (g) => {
  const res = [];
  const walk = (a) => { if (typeof a === 'number') res.push(a < 0 ? ~a : a); else a.forEach(walk); };
  walk(g.arcs || []);
  return res;
};
geometries.forEach((g) => { for (const a of new Set(arcsOf(g))) arcUse.set(a, (arcUse.get(a) || 0) + 1); });
const coastArcs = new Map();
geometries.forEach((g) => {
  if (g.properties.kind !== 't') return;
  coastArcs.set(g.properties.id, [...new Set(arcsOf(g))].filter((a) => arcUse.get(a) === 1));
});

// ---------- Outils planaires ----------
const r1 = (v) => Math.round(v * 10) / 10;
function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(s / 2); }
function pathOf(mp) {
  let d = '';
  for (const poly of mp) for (const ring of poly) {
    d += 'M' + ring.slice(0, -1).map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z';
  }
  return d;
}
function pointInRing([x, y], ring) {
  let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function pointInMP(p, mp) {
  for (const poly of mp) {
    if (pointInRing(p, poly[0]) && !poly.slice(1).some((h) => pointInRing(p, h))) return true;
  }
  return false;
}
const allLand = out.map((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
const onLand = (p) => allLand.some((mp) => pointInMP(p, mp));
const mpOf = (id) => {
  const g = featById.get(id).geometry;
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------- Pastilles (pôle d'inaccessibilité du plus grand morceau) ----------
const labels = {};
for (const id of territoryIds) {
  const mp = mpOf(id);
  const biggest = mp.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const p = polylabel(biggest, 0.5);
  const off = LABEL_OFFSETS[id];
  labels[id] = off && off.abs ? project(off.abs) : [p[0] + (off ? off[0] : 0), p[1] + (off ? off[1] : 0)];
}

// ---------- Ancrages des navires (au large de la côte) ----------
const sea = {};
const coastal = {};
for (const id of territoryIds) {
  coastal[id] = coastArcs.get(id).length > 0 && !NOT_COASTAL.includes(id);
  if (!coastal[id]) continue;
  if (SEA_OVERRIDES[id]) { sea[id] = project(SEA_OVERRIDES[id]); continue; }
  // Points de côte : sommets des arcs côtiers (déquantifiés).
  const pts = [];
  for (const a of coastArcs.get(id)) {
    for (const [x, y] of topo.arcs[a]) pts.push([x, y]);
  }
  const label = labels[id];
  let best = null;
  for (const D of [16, 11, 7, 4.5]) {
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 400))) {
      const p = pts[i];
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const c = [p[0] + Math.cos(ang) * D, p[1] + Math.sin(ang) * D];
        if (c[0] < 10 || c[0] > W - 10 || c[1] < 10 || c[1] > H - 10) continue;
        if (onLand(c)) continue;
        let clear = 0;
        for (let m = 0; m < 8; m++) {
          const a2 = (m / 8) * Math.PI * 2;
          if (!onLand([c[0] + Math.cos(a2) * D * 0.5, c[1] + Math.sin(a2) * D * 0.5])) clear++;
        }
        if (clear < 7) continue;
        const score = dist(c, label) + dist(c, p) * 0.5;
        if (!best || score < best.score) best = { c, score };
      }
    }
    if (best) break;
  }
  if (!best) {
    const inv = ([x, y]) => [(x / K / rad + LON0).toFixed(2), (y).toFixed(1)];
    console.error('Arcs côtiers suspects pour', id, coastArcs.get(id).map((a) => topo.arcs[a].length + ':' + topo.arcs[a].slice(0, 3).map(inv).join(' ')));
    throw new Error('Pas d\'ancrage maritime pour ' + id);
  }
  sea[id] = best.c;
}

// ---------- Détroits : segment entre les points les plus proches ----------
function closestPoints(a, b) {
  const pa = mpOf(a).flatMap((poly) => poly[0]);
  const pb = mpOf(b).flatMap((poly) => poly[0]);
  let best = null;
  for (const p of pa) for (const q of pb) {
    const d = dist(p, q);
    if (!best || d < best.d) best = { d, p, q };
  }
  return best;
}
const straitLines = [];
for (const [a, b, name] of STRAITS) {
  if (a === 'alaska' || b === 'alaska') {
    // Béring : la carte est coupée, on dessine deux demi-traits vers les bords.
    const al = mpOf('alaska').flatMap((p) => p[0]).reduce((m, p) => (p[0] < m[0] ? p : m));
    const eo = mpOf('extreme-orient').flatMap((p) => p[0]).reduce((m, p) => (p[0] > m[0] ? p : m));
    straitLines.push({ a, b, name, wrap: true, lines: [[al, [0, al[1]]], [eo, [W, eo[1]]]].map((l) => l.map((p) => p.map(r1))) });
    continue;
  }
  const { p, q, d } = closestPoints(a, b);
  const ext = 4 / Math.max(d, 1);
  const p2 = [p[0] - (q[0] - p[0]) * ext, p[1] - (q[1] - p[1]) * ext];
  const q2 = [q[0] + (q[0] - p[0]) * ext, q[1] + (q[1] - p[1]) * ext];
  straitLines.push({ a, b, name, lines: [[p2, q2].map((pt) => pt.map(r1))] });
}

// ---------- Lacs (décor) ----------
const LAKES = ['Lake Superior', 'Lake Michigan', 'Lake Huron', 'Lake Erie', 'Lake Ontario', 'Lake Winnipeg',
  'Great Slave Lake', 'Great Bear Lake', 'Lake Ladoga', 'Lake Onega', 'Lake Victoria', 'Lake Tanganyika',
  'Lake Malawi', 'Lake Baikal', 'Lake Balkhash', 'North Aral Sea', 'South Aral Sea', 'Vänern', 'Lago Titicaca'];
const lakesGeo = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/map/data/ne_50m_lakes.geojson'), 'utf8'));
const lakePaths = [];
for (const f of lakesGeo.features) {
  if (!LAKES.includes(f.properties.name)) continue;
  const g = f.geometry;
  const mp = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const pmp = projectMP(mp).map((poly) => poly.map((ring) => simplifyRing(ring, 0.6)));
  lakePaths.push(pathOf(pmp));
}
function simplifyRing(ring, tol) {
  // Douglas-Peucker simple.
  if (ring.length < 5) return ring;
  const keep = new Array(ring.length).fill(false);
  keep[0] = keep[ring.length - 1] = true;
  // Anneau fermé : on coupe d'abord au point le plus éloigné du premier.
  let far = 1;
  for (let i = 1; i < ring.length - 1; i++) if (dist(ring[i], ring[0]) > dist(ring[far], ring[0])) far = i;
  keep[far] = true;
  const stack = [[0, far], [far, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let maxD = 0, idx = -1;
    const [ax, ay] = ring[a], [bx, by] = ring[b];
    const len = Math.hypot(bx - ax, by - ay) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - ring[i][1]) - (ax - ring[i][0]) * (by - ay)) / len;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) { keep[idx] = true; stack.push([a, idx], [idx, b]); }
  }
  return ring.filter((_, i) => keep[i]);
}

// ---------- Sorties ----------
const straitMap = new Map(territoryIds.map((id) => [id, new Set()]));
for (const [a, b] of STRAITS) { straitMap.get(a).add(b); straitMap.get(b).add(a); }

const graph = TERRITORIES.map((t) => ({
  id: t.id,
  name: t.name,
  zone: t.zone,
  capital: t.capital || null,
  home: t.home || null,
  coastal: coastal[t.id],
  land: [...land.get(t.id)].sort(),
  strait: [...straitMap.get(t.id)].sort(),
}));

const geo = {
  width: W,
  height: H,
  territories: Object.fromEntries(territoryIds.map((id) => [id, {
    d: pathOf(mpOf(id)),
    label: labels[id].map(r1),
    sea: sea[id] ? sea[id].map(r1) : null,
    city: CAPITAL_CITIES[id] ? project(CAPITAL_CITIES[id]).map(r1) : null,
  }])),
  decor: [...decorParts.keys()].map((id) => ({ id, name: DECOR[id].name, d: pathOf((() => { const g = featById.get(id).geometry; return g.type === 'Polygon' ? [g.coordinates] : g.coordinates; })()) })),
  straits: straitLines,
  lakes: lakePaths,
};

fs.mkdirSync(path.join(ROOT, 'src/shared/map'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'src/client/map'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'src/shared/map/territories.json'), JSON.stringify(graph, null, 1));
fs.writeFileSync(path.join(ROOT, 'src/client/map/geo.json'), JSON.stringify(geo));

const points = Object.values(geo.territories).reduce((s, t) => s + (t.d.match(/[ML]/g) || []).length, 0);
console.log(`Carte : ${graph.length} territoires, ${W}×${H}, ${points} points, geo.json ${(JSON.stringify(geo).length / 1024).toFixed(0)} Ko`);
for (const t of graph) {
  console.log(`${t.id.padEnd(22)} ${t.coastal ? 'côte' : '    '} terre: ${t.land.join(', ')}${t.strait.length ? '  | détroit: ' + t.strait.join(', ') : ''}`);
}
