// Écrit CARTE.md : la liste lisible des territoires, voisins et détroits,
// à partir du graphe généré (src/shared/map/territories.json).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const T = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/map/territories.json'), 'utf8'));
const geo = JSON.parse(fs.readFileSync(path.join(root, 'src/client/map/geo.json'), 'utf8'));
const byId = Object.fromEntries(T.map((t) => [t.id, t]));
const ZONES = {
  joueurs: 'Territoires des joueurs',
  europe: 'Europe',
  urss: "Reste de l'URSS",
  asie: 'Moyen-Orient et Asie',
  afrique: 'Afrique',
  ameriques: 'Amériques',
  oceanie: 'Océanie',
};
const LEADER = { de: 'Hitler', su: 'Staline', it: 'Mussolini', jp: 'Hirohito' };
const names = (ids) => (ids.length ? ids.map((id) => byId[id].name).join(', ') : '—');

let md = `# Carte de Conquête : ${T.length} territoires\n\n`;
md += 'Fichier généré par `npm run map` à partir de `src/shared/map/territories.json` (le graphe utilisé par le jeu). ';
md += 'Fond de carte : Natural Earth (domaine public), simplifié.\n\n';
md += '| Zone | Territoires |\n|---|---|\n';
for (const [z, label] of Object.entries(ZONES)) md += `| ${label} | ${T.filter((t) => t.zone === z).length} |\n`;
md += `| **Total** | **${T.length}** |\n\n`;

md += `## Les ${geo.straits.length} détroits\n\nTraversés par les avions (avec jusqu'à 5 fantassins chacun) ; les autres troupes ont besoin d'un navire.\n\n`;
md += '| Détroit | Relie |\n|---|---|\n';
for (const s of geo.straits) md += `| ${s.name} | ${byId[s.a].name} – ${byId[s.b].name} |\n`;
md += '\n';

for (const [z, label] of Object.entries(ZONES)) {
  const list = T.filter((t) => t.zone === z);
  md += `## ${label} (${list.length})\n\n`;
  md += '| Territoire | Capitale | Côte | Voisins par la terre | Détroits |\n|---|---|---|---|---|\n';
  for (const t of list) {
    const cap = t.capital ? `★ ${t.capital}` : '';
    const home = t.home ? ` (départ ${LEADER[t.home]})` : '';
    md += `| ${t.name}${home} | ${cap} | ${t.coastal ? 'oui' : 'non'} | ${names(t.land)} | ${names(t.strait)} |\n`;
  }
  md += '\n';
}
const islands = T.filter((t) => t.land.length === 0);
md += `Sans voisin terrestre (${islands.length}) : ${islands.map((t) => t.name).join(', ')}. On y accède par la mer, ou par un détroit quand il y en a un.\n`;

fs.writeFileSync(path.join(root, 'CARTE.md'), md);
console.log('CARTE.md écrit');
