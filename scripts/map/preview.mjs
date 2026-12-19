// Rend un aperçu PNG de la carte générée (pour vérification visuelle).
// Usage : node scripts/map/preview.mjs [sortie.png] [x y w h] [largeurPx]
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
const geo = JSON.parse(fs.readFileSync('src/client/map/geo.json', 'utf8'));
const graph = JSON.parse(fs.readFileSync('src/shared/map/territories.json', 'utf8'));
const [outFile = '/tmp/map.png', vx = 0, vy = 0, vw = geo.width, vh = geo.height, px = 2400] = process.argv.slice(2);
const zoneColor = { joueurs: '#c9a46a', europe: '#d9c9a8', urss: '#c7b48e', asie: '#d4c49c', afrique: '#dccfae', ameriques: '#d0c09a', oceanie: '#d8c8a4' };
const homeColor = { de: '#6B7378', su: '#A63D32', it: '#7E8F6A', jp: '#C08A2E' };
const s = Number(vw) / 2000;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${px}" height="${Math.round(px * vh / vw)}">`;
svg += `<rect x="-100" y="-100" width="${geo.width + 200}" height="${geo.height + 200}" fill="#C9D6D3"/>`;
for (const t of graph) {
  const g = geo.territories[t.id];
  svg += `<path d="${g.d}" fill="${t.home ? homeColor[t.home] : zoneColor[t.zone]}" stroke="#2B2A26" stroke-width="${0.6 * s}" fill-rule="evenodd"/>`;
}
for (const l of geo.lakes || []) svg += `<path d="${l}" fill="#C9D6D3" stroke="#2B2A26" stroke-width="${0.4 * s}"/>`;
for (const d of geo.decor) svg += `<path d="${d.d}" fill="#e8e0cc" stroke="#2B2A26" stroke-width="${0.5 * s}"/>`;
for (const st of geo.straits) for (const l of st.lines) svg += `<line x1="${l[0][0]}" y1="${l[0][1]}" x2="${l[1][0]}" y2="${l[1][1] + 0.37}" stroke="#2B2A26" stroke-width="${1.2 * s}" stroke-dasharray="${3 * s} ${2 * s}"/>`;
for (const t of graph) {
  const g = geo.territories[t.id];
  for (const n of t.land) if (n > t.id) { const o = geo.territories[n]; svg += `<line x1="${g.label[0]}" y1="${g.label[1]}" x2="${o.label[0]}" y2="${o.label[1] + 0.13}" stroke="#2a6" stroke-width="${0.5 * s}" opacity="0.6"/>`; }
}
for (const t of graph) {
  const g = geo.territories[t.id];
  svg += `<circle cx="${g.label[0]}" cy="${g.label[1]}" r="${2.2 * s}" fill="#fff" stroke="#000" stroke-width="${0.4 * s}"/>`;
  svg += `<text x="${g.label[0]}" y="${g.label[1] - 3 * s}" font-size="${5 * s}" text-anchor="middle" font-family="Helvetica" fill="#111">${t.name}</text>`;
  if (g.sea) svg += `<rect x="${g.sea[0] - 2 * s}" y="${g.sea[1] - 1.2 * s}" width="${4 * s}" height="${2.4 * s}" fill="#1a4b8c"/><line x1="${g.sea[0]}" y1="${g.sea[1]}" x2="${g.label[0] + 0.11}" y2="${g.label[1] + 0.17}" stroke="#1a4b8c" stroke-width="${0.3 * s}" opacity="0.5"/>`;
  if (g.city) svg += `<rect x="${g.city[0] - 1.5 * s}" y="${g.city[1] - 1.5 * s}" width="${3 * s}" height="${3 * s}" fill="#B23A2B"/>`;
}
svg += '</svg>';
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: Number(px), height: Math.round(px * vh / vw) });
await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
await page.screenshot({ path: outFile });
await browser.close();
console.log('écrit', outFile);
