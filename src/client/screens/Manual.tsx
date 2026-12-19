// Manuel des règles, consultable depuis l'accueil, le salon et la partie.
import type { ReactNode } from 'react';
import { LEADERS, LEADER_IDS, PRICES, SHIP_CAPACITY, PLANE_CARRY, START_MONEY, INCOME_TERRITORY, INCOME_CAPITAL } from '../../shared/constants';
import { TERRITORIES, ZONE_NAMES, type Zone } from '../../shared/map/graph';
import { store } from '../store';
import { Emblem, Icon, UnitIcon } from '../icons';

function Section({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open}>
      <summary>{title}</summary>
      <div className="body">{children}</div>
    </details>
  );
}

const STRAITS: Array<[string, string]> = [
  ['Pas de Calais', 'Grande-Bretagne – France'],
  ["Mer d'Irlande", 'Grande-Bretagne – Irlande'],
  ['Gibraltar', 'Espagne – Maroc'],
  ['Øresund', 'Danemark – Scandinavie'],
  ['Détroit de Corée', 'Tokyo – Corée'],
  ['Béring', 'Alaska – Extrême-Orient russe'],
  ['Malacca', 'Indochine-Siam – Indes néerlandaises'],
  ['Mer de Célèbes', 'Philippines – Indes néerlandaises'],
  ['Torrès', 'Australie Est – Nouvelle-Guinée'],
  ['Mozambique', "Afrique de l'Est – Madagascar"],
  ['Ormuz', 'Arabie – Iran-Afghanistan'],
];

const ZONES: Zone[] = ['joueurs', 'europe', 'urss', 'asie', 'afrique', 'ameriques', 'oceanie'];
const fmt = (n: number) => n.toLocaleString('fr-FR');

export function Manual() {
  return (
    <div className="overlay-screen">
      <div className="screen manual">
        <div className="screen-head">
          <button className="icon-btn" onClick={() => store.set({ overlay: null })} aria-label="Fermer le manuel">
            <Icon name="close" />
          </button>
          <h2>Manuel</h2>
        </div>

        <Section title="But du jeu" open>
          <p>
            Chaque joueur incarne un dirigeant de 1939. Pour gagner, prends les capitales adverses : le dernier dirigeant
            encore en jeu remporte la partie.
          </p>
          <p>Pas d'alliance, pas de pouvoirs spéciaux, pas de brouillard : tout le monde voit toute la carte. Le nombre de manches est illimité.</p>
        </Section>

        <Section title="Mise en place">
          <table>
            <thead>
              <tr><th>Dirigeant</th><th>Pays</th><th>Territoires de départ</th><th>Monnaie</th></tr>
            </thead>
            <tbody>
              {LEADER_IDS.map((l) => {
                const i = LEADERS[l];
                return (
                  <tr key={l}>
                    <td><span className="row" style={{ gap: 4 }}><Emblem leader={l} size={18} />{i.leader}</span></td>
                    <td>{i.country}</td>
                    <td>{i.start.map((id) => TERRITORIES.find((t) => t.id === id)?.name).join(', ')}</td>
                    <td>{i.currency}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <ul>
            <li>De 2 à 4 joueurs, chacun sur son téléphone. Premier arrivé, premier servi pour le choix du dirigeant.</li>
            <li>Chacun commence avec sa capitale et 3 territoires, {fmt(START_MONEY)} de sa monnaie et 7 fantassins : 4 dans la capitale, 1 sur chacun des autres territoires.</li>
            <li>Les territoires des dirigeants absents sont neutres, comme le reste du monde.</li>
            <li>Les territoires neutres ont 1 fantassin, les capitales neutres 5 : Londres, Paris, Madrid, Ankara, New Delhi, Pékin, Le Caire, Ottawa, Washington, Mexico, Rio de Janeiro et Buenos Aires.</li>
          </ul>
        </Section>

        <Section title="Les unités">
          <table>
            <thead>
              <tr><th></th><th>Unité</th><th>Valeur</th><th>Prix</th><th>Déplacement</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><UnitIcon type="inf" leader="de" size={22} /></td><td>Fantassin</td><td>1</td><td>{PRICES.inf}</td>
                <td>1 territoire voisin, par la terre.</td>
              </tr>
              <tr>
                <td><UnitIcon type="tank" leader="su" size={22} /></td><td>Char</td><td>5</td><td>{PRICES.tank}</td>
                <td>1 ou 2 territoires par la terre, en ne traversant que tes propres territoires.</td>
              </tr>
              <tr>
                <td><UnitIcon type="plane" leader="it" size={22} /></td><td>Avion</td><td>10</td><td>{fmt(PRICES.plane)}</td>
                <td>N'importe où dans tes territoires reliés par la terre ou par un détroit, jamais au-dessus d'un océan. Emmène jusqu'à {PLANE_CARRY} fantassins.</td>
              </tr>
              <tr>
                <td><UnitIcon type="ship" leader="jp" size={22} /></td><td>Navire</td><td>0</td><td>{PRICES.ship}</td>
                <td>Partout en mer. Transporte {SHIP_CAPACITY} unités de valeur. Seul moyen de traverser la mer pour les fantassins et les chars.</td>
              </tr>
            </tbody>
          </table>
          <p>
            La <b>valeur</b> sert au combat : le chiffre affiché sur chaque territoire est sa force totale (fantassin 1,
            char 5, avion 10). Zoome sur la carte pour voir le détail par type.
          </p>
          <p>
            Un navire contient {SHIP_CAPACITY} unités de valeur : par exemple 15 fantassins, 3 chars, ou 1 avion et 5 fantassins
            (un seul avion par navire). Le navire ne combat pas sur terre.
          </p>
        </Section>

        <Section title="L'argent">
          <ul>
            <li>Les revenus tombent à la fin de chaque manche, au début du placement : {INCOME_TERRITORY} par territoire, {INCOME_CAPITAL} par capitale (une capitale ne rapporte pas en plus les {INCOME_TERRITORY}). Au départ : 300 par manche.</li>
            <li>L'argent non dépensé est conservé.</li>
            <li>Tu peux acheter à tout moment, même pendant le tour des autres. Les troupes achetées vont dans ta réserve et ne se posent que pendant le placement.</li>
          </ul>
        </Section>

        <Section title="Déroulement d'une manche">
          <ol>
            <li>L'ordre de jeu est tiré au sort au début de la partie, puis reste le même.</li>
            <li>
              Chaque joueur joue à son tour, pendant <b>90 secondes</b> : des déplacements, <b>une seule attaque</b> (ou
              aucune), d'autres déplacements, puis « Passer ». Le chrono s'arrête pendant les dés.
            </li>
            <li>
              Quand tout le monde a joué : <b>placement</b> simultané pendant 60 secondes. Pose tes renforts sur tes
              territoires (les navires au large d'un territoire côtier), puis touche « Prêt ». Ce qui n'est pas posé reste en réserve.
            </li>
            <li>La manche suivante commence aussitôt. Les joueurs éliminés sont sautés.</li>
          </ol>
        </Section>

        <Section title="Déplacements">
          <ul>
            <li>On ne se déplace que dans ses propres territoires. Pour entrer ailleurs, il faut attaquer.</li>
            <li><b>Une seule fois par tour</b> : une troupe déjà déplacée ne peut que revenir à son point de départ.</li>
            <li>Traverser l'eau, même un détroit, demande un navire. Exception : les avions survolent les détroits, et peuvent y emmener des fantassins.</li>
            <li>Un navire peut transporter des troupes d'un de tes territoires côtiers à un autre : c'est un déplacement. Il peut aussi naviguer à vide.</li>
            <li>Les troupes qui viennent d'avancer après une conquête, ou de débarquer, ne bougent plus ce tour.</li>
          </ul>
        </Section>

        <Section title="Le combat">
          <ul>
            <li>Attaque depuis un de tes territoires vers un territoire voisin, ennemi ou neutre. Les avions peuvent aussi attaquer à travers un détroit (sans chars, avec jusqu'à {PLANE_CARRY} fantassins par avion). Avec des navires, tu peux attaquer n'importe quel territoire côtier.</li>
            <li>Choisis les troupes engagées : au moins une troupe doit rester sur ton territoire. Le défenseur se défend avec toutes ses troupes.</li>
            <li>Chacun <b>secoue son téléphone</b> pour lancer deux dés. Sans secousse au bout de 10 secondes, les dés partent tout seuls. Le plus grand total gagne ; <b>en cas d'égalité, le défenseur gagne</b>.</li>
            <li><b>Si l'attaquant gagne</b>, le défenseur perd autant de valeur que celle engagée ; l'attaquant ne perd rien. Si le territoire est vidé, il est conquis : choisis les troupes qui avancent (au moins une avance, au moins une reste).</li>
            <li><b>Si le défenseur gagne</b>, l'attaquant perd toutes les troupes engagées.</li>
            <li>Une fois les dés révélés, touche <b>Continuer</b> (ou n'importe où sur l'écran du combat) pour reprendre la partie sans attendre. Contre un joueur, la partie reprend quand vous avez touché tous les deux, et au plus tard après 5 secondes.</li>
          </ul>
          <p>
            <b>Rendre la monnaie.</b> Les pertes se prennent d'abord sur les fantassins, puis les chars, puis les avions. Si la
            dernière unité détruite vaut plus que nécessaire, la différence est rendue en unités plus petites.
          </p>
          <table>
            <thead>
              <tr><th>Engagé</th><th>Défense</th><th>Dés</th><th>Résultat</th></tr>
            </thead>
            <tbody>
              <tr><td>36</td><td>40</td><td>attaquant</td><td>le défenseur perd 36, il lui reste 4</td></tr>
              <tr><td>36</td><td>40</td><td>défenseur</td><td>l'attaquant perd ses 36</td></tr>
              <tr><td>10</td><td>40</td><td>attaquant</td><td>il reste 30 au défenseur</td></tr>
              <tr><td>50</td><td>40</td><td>attaquant</td><td>territoire conquis</td></tr>
              <tr><td>3</td><td>1 char</td><td>attaquant</td><td>il reste 2 fantassins</td></tr>
              <tr><td>3</td><td>1 avion</td><td>attaquant</td><td>il reste 1 char et 2 fantassins</td></tr>
            </tbody>
          </table>
        </Section>

        <Section title="Les navires">
          <ul>
            <li>Un navire acheté se place au large d'un de tes territoires côtiers.</li>
            <li>Il peut embarquer jusqu'à {SHIP_CAPACITY} unités et attaquer le même tour. Plusieurs navires additionnent leur capacité.</li>
            <li>Une attaque par la mer est l'attaque du tour.</li>
            <li>Si elle échoue, les navires coulent avec leurs troupes. Si le territoire est conquis, les troupes débarquent et les navires restent au large de ce territoire.</li>
            <li><b>Bataille navale</b> : un de tes navires attaque un navire ennemi, où qu'il soit. Seuls les dés comptent ; le perdant coule, égalité pour le défenseur. C'est aussi l'attaque du tour.</li>
          </ul>
        </Section>

        <Section title="Capitales, élimination, reddition">
          <ul>
            <li>Les capitales ne bougent pas et n'ont pas de bonus de défense.</li>
            <li>Si ta capitale est prise, tu es éliminé : le vainqueur récupère tous tes territoires, vides. Tes troupes, ton argent, ta réserve et tes navires disparaissent.</li>
            <li>Un territoire vide est pris par n'importe quelle attaque gagnante.</li>
            <li>Tu peux te rendre (menu, puis « Se rendre », avec confirmation) : tes territoires deviennent neutres, tes troupes y restent comme troupes neutres, tes navires disparaissent.</li>
            <li>Quand il ne reste qu'un joueur, il gagne. « Revanche » relance une partie dans le même salon.</li>
          </ul>
        </Section>

        <Section title="Les neutres">
          <p>Les neutres n'attaquent jamais et ne reçoivent jamais de renforts. Quand on les attaque, un robot lance leurs dés.</p>
        </Section>

        <Section title="La carte">
          <ul>
            <li>Glisse pour te déplacer, pince pour zoomer (de ×1 à ×4). Touche deux fois la mer, ou le bouton de visée, pour revenir sur ta capitale.</li>
            <li>Le chiffre de chaque territoire est sa force totale ; le détail apparaît en zoomant. L'étoile marque une capitale.</li>
            <li>Les navires sont dessinés en mer, au large de leur territoire.</li>
            <li>Les pointillés marquent les 11 détroits. La Suisse, hachurée, est hors jeu.</li>
          </ul>
          <table>
            <tbody>
              {STRAITS.map(([n, w]) => (
                <tr key={n}><td>{n}</td><td>{w}</td></tr>
              ))}
            </tbody>
          </table>
        </Section>

        <Section title="Jouer à son tour">
          <ul>
            <li><b>Acheter</b> : choisis tes troupes, elles vont en réserve.</li>
            <li><b>Déplacer</b> : touche le territoire de départ, puis la destination en surbrillance, puis règle les quantités.</li>
            <li><b>Attaquer</b> : touche ton territoire, puis la cible en rouge, règle les troupes engagées et lance l'attaque. Pour une bataille navale, touche un navire ennemi.</li>
            <li><b>Passer</b> : termine ton tour (touche deux fois pour confirmer).</li>
            <li>Au placement, choisis le type d'unité et la quantité (×1, ×5, Tout), puis touche tes territoires.</li>
          </ul>
        </Section>

        <Section title="Partie en ligne">
          <ul>
            <li>Le créateur reçoit un code de 6 caractères à partager. Il lance la partie dès que 2 joueurs ont choisi un dirigeant (4 au maximum).</li>
            <li>Un joueur déconnecté voit son tour passé. Il peut être attaqué (ses dés partent tout seuls après 10 secondes) et reprend sa place à son retour, avec le même code et le même pseudo.</li>
            <li>N'importe qui peut mettre la partie en pause : tous les chronos s'arrêtent jusqu'à « Reprendre ».</li>
            <li>4 émojis (😂 💩 💣 😭) s'affichent 2 secondes au-dessus de ton dirigeant, un toutes les 2 secondes au plus.</li>
            <li>La musique et les bruitages se règlent séparément.</li>
          </ul>
        </Section>

        <Section title={`Les ${TERRITORIES.length} territoires`}>
          {ZONES.map((z) => {
            const list = TERRITORIES.filter((t) => t.zone === z);
            return (
              <p key={z}>
                <b>{ZONE_NAMES[z]} ({list.length})</b> : {list.map((t) => (t.capital ? `${t.name} ★` : t.name)).join(', ')}.
              </p>
            );
          })}
        </Section>

        <Section title="À propos">
          <p>
            Conquête est un jeu de stratégie historique. Il ne montre aucun symbole nazi ou fasciste, aucun crime de guerre,
            et ne glorifie aucun dirigeant : ils sont simplement nommés.
          </p>
          <p>Fond de carte : Natural Earth (domaine public), simplifié.</p>
        </Section>
      </div>
    </div>
  );
}
