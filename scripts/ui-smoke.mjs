// Parcours d'interface automatisé (deux joueurs, format iPhone) avec captures.
// Usage : node scripts/ui-smoke.mjs http://localhost:3100 dossier-captures
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import geo from '../src/client/map/geo.json' with { type: 'json' };

const BASE = process.argv[2] || 'http://localhost:3100';
const OUT = process.argv[3] || 'shots';
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const shot = async (page, name) => {
  const file = path.join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  console.log('📸', file);
};

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
async function newPhone() {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: false });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return page;
}

async function clickText(page, selector, text) {
  const handles = await page.$$(selector);
  for (const h of handles) {
    const t = await h.evaluate((el) => el.textContent || '');
    const disabled = await h.evaluate((el) => el.disabled === true);
    if (t.includes(text) && !disabled) {
      await h.click();
      return true;
    }
  }
  throw new Error(`Bouton introuvable : ${selector} « ${text} »`);
}

async function territoryPoint(page, id) {
  const [x, y] = geo.territories[id].label;
  return page.evaluate(
    (x, y) => {
      const svg = document.querySelector('svg.map');
      const pt = svg.createSVGPoint();
      pt.x = x;
      pt.y = y;
      const sp = pt.matrixTransform(svg.getScreenCTM());
      return { x: sp.x, y: sp.y };
    },
    x,
    y,
  );
}
async function tap(page, id) {
  const p = await territoryPoint(page, id);
  await page.mouse.click(p.x, p.y);
  await sleep(250);
}
const myTurn = (page) => page.evaluate(() => !!document.querySelector('.banner.mine'));
const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);

// ---------- Accueil et salon ----------
const A = await newPhone();
await A.goto(BASE, { waitUntil: 'networkidle0' });
await sleep(400);
await shot(A, 'accueil');
await A.type('#pseudo', 'Camille');
await clickText(A, 'button', 'Créer une partie');
await A.waitForSelector('.lobby-code .code');
const code = (await text(A, '.lobby-code .code')).trim();
console.log('Code :', code);

const B = await newPhone();
await B.goto(`${BASE}/?code=${code}`, { waitUntil: 'networkidle0' });
await sleep(300);
await B.type('#pseudo-j', 'Louis');
await shot(B, 'rejoindre');
await clickText(B, 'button', 'Rejoindre');
await B.waitForSelector('.lobby-code .code');

await clickText(A, '.leader-card', 'Hitler');
await sleep(200);
await clickText(B, '.leader-card', 'Staline');
await sleep(300);
await shot(A, 'salon');
await clickText(A, 'button', 'Lancer la partie');
await A.waitForSelector('svg.map');
await B.waitForSelector('svg.map');
await sleep(900);
await shot(A, 'jeu-allemagne');
await shot(B, 'jeu-urss');

// ---------- Premier tour ----------
const first = (await myTurn(A)) ? A : B;
const second = first === A ? B : A;
const firstLeader = first === A ? 'de' : 'su';
console.log('Premier joueur :', firstLeader);

// Achat
await clickText(first, '.tool', 'Acheter');
await first.waitForSelector('.sheet');
await sleep(300);
const plus = await first.$$('.sheet .stepper button[aria-label="Plus"]');
await plus[0].click();
await plus[0].click();
await sleep(150);
await shot(first, 'achat');
await clickText(first, '.sheet button', 'Acheter pour');
await sleep(500);

// Fiche d'un territoire
const cap = firstLeader === 'de' ? 'berlin' : 'moscou';
await tap(first, cap);
await sleep(200);
await shot(first, 'fiche-territoire');
await tap(first, cap);

// Déplacement : capitale → voisin à soi
const moveTo = firstLeader === 'de' ? 'baviere' : 'ukraine';
await clickText(first, '.tool', 'Déplacer');
await tap(first, cap);
await shot(first, 'deplacer-destinations');
await tap(first, moveTo);
await first.waitForSelector('.sheet');
await sleep(250);
await shot(first, 'deplacer-panneau');
// On n'en déplace qu'un : « Rien » puis +1.
await clickText(first, '.sheet button', 'Rien');
const plus2 = await first.$$('.sheet .stepper button[aria-label="Plus"]');
await plus2[0].click();
await sleep(100);
await clickText(first, '.sheet button', 'Déplacer');
await sleep(500);

// Attaque : capitale → voisin neutre
const target = firstLeader === 'de' ? 'pologne' : 'bielorussie';
await clickText(first, '.tool', 'Attaquer');
await tap(first, cap);
await shot(first, 'attaquer-cibles');
await tap(first, target);
await first.waitForSelector('.sheet');
await sleep(250);
await shot(first, 'attaquer-panneau');
await clickText(first, '.sheet button', 'Attaquer !');
await first.waitForSelector('.combat');
await sleep(500);
await shot(first, 'combat-secousse');
await shot(second, 'combat-spectateur');
await clickText(first, '.combat button', 'Lancer les dés');
await sleep(400);
await shot(first, 'combat-obus');
await sleep(1600);
await shot(first, 'combat-verdict');
// « Continuer » sans attendre les 5 s du résultat (contre les neutres, l'attaquant seul suffit).
// Le bouton n'apparaît qu'une fois les deux lancers révélés.
await first.waitForFunction(() => [...document.querySelectorAll('.combat button')].some((b) => b.textContent.includes('Continuer')), { timeout: 6000 });
await shot(first, 'combat-continuer');
await sleep(450);
const tContinue = Date.now();
await clickText(first, '.combat button', 'Continuer');
await first.waitForFunction(() => !document.querySelector('.combat') || document.querySelector('.advance-box'), { timeout: 3000 });
console.log(`« Continuer » : combat passé en ${Date.now() - tContinue} ms`);
await sleep(300);
if (await first.$('.advance-box')) {
  await shot(first, 'combat-avancee');
  await clickText(first, '.advance-box button', 'Avancer');
  await sleep(500);
}
await shot(first, 'apres-combat');

// Passer (double toucher)
await clickText(first, '.tool', 'Passer');
await sleep(150);
await clickText(first, '.tool', 'Confirmer');
await sleep(700);
await shot(second, 'tour-du-second');

// Le second joueur passe aussi → placement
await clickText(second, '.tool', 'Passer');
await sleep(150);
await clickText(second, '.tool', 'Confirmer');
await sleep(900);
await shot(first, 'placement');
// Pose des renforts achetés (2 fantassins) sur la capitale.
if (await first.$('.unit-chip:not([disabled])')) {
  await tap(first, cap);
  await sleep(400);
}
await shot(first, 'placement-pose');

// Pause et reprise
await second.click('.tray .icon-btn[aria-label="Pause"]');
await sleep(500);
await shot(first, 'pause');
await clickText(first, '.veil button', 'Reprendre');
await sleep(400);

// Prêts → manche 2
await clickText(first, '.tray button', 'Prêt');
await clickText(second, '.tray button', 'Prêt');
await sleep(900);
await shot(first, 'manche-2');

// Émoji
await clickText(second, '.tool', 'Émoji');
await sleep(250);
await clickText(second, '.emoji-row button', '💣');
await sleep(400);
await shot(first, 'emoji');

// Zoom (molette) pour voir noms et détails
const mid = await first.evaluate(() => {
  const r = document.querySelector('.map-wrap').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await first.mouse.move(mid.x, mid.y);
for (let i = 0; i < 6; i++) {
  await first.mouse.wheel({ deltaY: -120 });
  await sleep(60);
}
await sleep(400);
await shot(first, 'zoom-detail');
for (let i = 0; i < 14; i++) {
  await first.mouse.wheel({ deltaY: 160 });
  await sleep(40);
}
await sleep(400);
await shot(first, 'zoom-monde');

// Menu, manuel
await first.click('.topbar .icon-btn');
await sleep(300);
await shot(first, 'menu');
await clickText(first, '.sheet button', 'Manuel');
await sleep(300);
await shot(first, 'manuel');
await first.click('.overlay-screen .icon-btn');
await sleep(200);
await first.click('.sheet-veil');
await sleep(200);

// Reddition du second → victoire
await second.click('.topbar .icon-btn');
await sleep(300);
await clickText(second, '.sheet button', 'Se rendre');
await sleep(200);
await clickText(second, '.sheet button', 'Je me rends');
await sleep(1200);
await shot(first, 'victoire');
await shot(second, 'fin-perdant');

await clickText(first, '.end button', 'Revanche');
await sleep(600);
await shot(first, 'revanche-salon');

// ---------- Second scénario : navires et bataille navale ----------
await clickText(A, 'button', 'Lancer la partie');
await A.waitForSelector('svg.map');
await B.waitForSelector('svg.map');
await sleep(800);
const passTurn = async (page) => {
  await clickText(page, '.tool', 'Passer');
  await sleep(120);
  await clickText(page, '.tool', 'Confirmer');
  await sleep(500);
};
const whoseTurn = async () => ((await myTurn(A)) ? A : B);
// Deux manches sans rien faire : 200 → 500 → 800.
for (let round = 0; round < 2; round++) {
  await passTurn(await whoseTurn());
  await passTurn(await whoseTurn());
  await sleep(400);
  if (round === 1) break;
  await clickText(A, '.tray button', 'Prêt');
  await clickText(B, '.tray button', 'Prêt');
  await sleep(700);
}
// Placement : chacun achète un navire et le pose (Berlin et Leningrad donnent sur la Baltique).
for (const [page, at] of [[A, 'berlin'], [B, 'leningrad']]) {
  await page.click('.tray .icon-btn[aria-label="Acheter"]');
  await page.waitForSelector('.sheet');
  await sleep(300);
  const plusBtns = await page.$$('.sheet .stepper button[aria-label="Plus"]');
  if (plusBtns.length < 4) {
    await shot(page, 'debug-achat');
    throw new Error(`Seulement ${plusBtns.length} compteurs dans le panneau d'achat`);
  }
  await plusBtns[3].evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await plusBtns[3].click();
  await sleep(100);
  await clickText(page, '.sheet button', 'Acheter pour');
  await sleep(400);
  await page.click('.sheet .sheet-head button[aria-label="Fermer"]');
  await sleep(200);
  await clickText(page, '.unit-chip', 'navire');
  await tap(page, at);
  await sleep(300);
}
await shot(A, 'navire-pose');
await clickText(A, '.tray button', 'Prêt');
await clickText(B, '.tray button', 'Prêt');
await sleep(900);
const attacker = await whoseTurn();
const enemyOwner = attacker === A ? 'su' : 'de';
// Vue d'ensemble pour voir les deux navires.
const center = await attacker.evaluate(() => {
  const r = document.querySelector('.map-wrap').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
await attacker.mouse.move(center.x, center.y);
for (let i = 0; i < 4; i++) {
  await attacker.mouse.wheel({ deltaY: 120 });
  await sleep(50);
}
await sleep(400);
await clickText(attacker, '.tool', 'Attaquer');
await sleep(300);
await shot(attacker, 'navires-cibles');
const shipPos = await attacker.evaluate((owner) => {
  const use = [...document.querySelectorAll('.ships use')].find((u) => u.getAttribute('href') === `#u-${owner}-ship`);
  if (!use) return null;
  const r = use.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, enemyOwner);
if (!shipPos) throw new Error('Navire ennemi introuvable à l\'écran');
await attacker.mouse.click(shipPos.x, shipPos.y);
await attacker.waitForSelector('.sheet');
await sleep(250);
await shot(attacker, 'bataille-navale-panneau');
await clickText(attacker, '.sheet button', 'Attaquer le navire');
await attacker.waitForSelector('.combat');
await clickText(attacker, '.combat button', 'Lancer les dés');
const defender = attacker === A ? B : A;
await sleep(300);
await clickText(defender, '.combat button', 'Lancer les dés');
await sleep(2600);
await shot(attacker, 'bataille-navale-verdict');

console.log(errors.length ? `\nErreurs :\n${errors.join('\n')}` : '\nAucune erreur JavaScript.');
await browser.close();
