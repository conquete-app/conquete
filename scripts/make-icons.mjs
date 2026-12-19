// Génère les icônes de l'application (écran d'accueil, onglet) dans public/icons.
// Usage : npm run icons   (nécessite Google Chrome installé ; à ne relancer que si le dessin change)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'icons');
fs.mkdirSync(out, { recursive: true });

const INK = '#2B2A26';
const PAPER = '#F2E8D5';
const SEA = '#C9D6D3';
const RED = '#B23A2B';

/** Globe quadrillé et rose des vents, sans texte. */
function icon(scale = 1) {
  const grat = `stroke="${INK}" stroke-width="5" fill="none" opacity="0.45"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="${PAPER}"/>
  <g transform="translate(256 256) scale(${scale})">
    <circle r="150" fill="${SEA}" stroke="${INK}" stroke-width="10"/>
    <ellipse rx="62" ry="150" ${grat}/>
    <ellipse rx="118" ry="150" ${grat}/>
    <line x1="-150" y1="0" x2="150" y2="0" ${grat}/>
    <line x1="-130" y1="-75" x2="130" y2="-75" ${grat}/>
    <line x1="-130" y1="75" x2="130" y2="75" ${grat}/>
    <path d="M0 -205 L34 -34 L205 0 L34 34 L0 205 L-34 34 L-205 0 L-34 -34 Z" fill="${INK}"/>
    <path d="M0 -205 L34 -34 L0 0 Z" fill="${RED}"/>
    <path d="M0 -205 L-34 -34 L0 0 Z" fill="#8C2A1F"/>
    <path d="M0 205 L34 34 L0 0 Z" fill="#555147"/>
    <path d="M205 0 L34 34 L0 0 Z" fill="#555147"/>
    <path d="M-205 0 L-34 -34 L0 0 Z" fill="#555147"/>
    <circle r="17" fill="${PAPER}" stroke="${INK}" stroke-width="7"/>
  </g>
</svg>`;
}

fs.writeFileSync(path.join(out, 'favicon.svg'), icon(1));

const targets = [
  { file: 'apple-touch-icon.png', size: 180, scale: 0.9 },
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'maskable-512.png', size: 512, scale: 0.8 },
];

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewport({ width: t.size, height: t.size, deviceScaleFactor: 1 });
  const svg = icon(t.scale).replace('width="512" height="512"', `width="${t.size}" height="${t.size}"`);
  await page.setContent(`<!doctype html><html><body style="margin:0;background:${PAPER}">${svg}</body></html>`);
  await page.screenshot({ path: path.join(out, t.file), clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log('✓', t.file);
}
await browser.close();
