// Recettes de la carte : comment les pays Natural Earth (domaine public)
// sont regroupés ou découpés pour former les 82 territoires du jeu.
// Toutes les coordonnées sont en degrés (longitude, latitude).

export const TERRITORIES = [
  // --- Joueurs (16) ---
  { id: 'berlin', name: 'Berlin', zone: 'joueurs', capital: 'Berlin', home: 'de' },
  { id: 'rhenanie', name: 'Rhénanie', zone: 'joueurs', home: 'de' },
  { id: 'baviere', name: 'Bavière', zone: 'joueurs', home: 'de' },
  { id: 'autriche', name: 'Autriche', zone: 'joueurs', home: 'de' },
  { id: 'moscou', name: 'Moscou', zone: 'joueurs', capital: 'Moscou', home: 'su' },
  { id: 'leningrad', name: 'Leningrad', zone: 'joueurs', home: 'su' },
  { id: 'ukraine', name: 'Ukraine', zone: 'joueurs', home: 'su' },
  { id: 'volga', name: 'Volga', zone: 'joueurs', home: 'su' },
  { id: 'rome', name: 'Rome', zone: 'joueurs', capital: 'Rome', home: 'it' },
  { id: 'italie-nord', name: 'Italie du Nord', zone: 'joueurs', home: 'it' },
  { id: 'piemont-ligurie', name: 'Piémont-Ligurie', zone: 'joueurs', home: 'it' },
  { id: 'italie-sud', name: 'Italie du Sud', zone: 'joueurs', home: 'it' },
  { id: 'tokyo', name: 'Tokyo', zone: 'joueurs', capital: 'Tokyo', home: 'jp' },
  { id: 'coree', name: 'Corée', zone: 'joueurs', home: 'jp' },
  { id: 'mandchourie', name: 'Mandchourie', zone: 'joueurs', home: 'jp' },
  { id: 'mongolie-interieure', name: 'Mongolie intérieure', zone: 'joueurs', home: 'jp' },

  // --- Europe (17) ---
  { id: 'grande-bretagne', name: 'Grande-Bretagne', zone: 'europe', capital: 'Londres' },
  { id: 'irlande', name: 'Irlande', zone: 'europe' },
  { id: 'islande', name: 'Islande', zone: 'europe' },
  { id: 'france', name: 'France', zone: 'europe', capital: 'Paris' },
  { id: 'espagne', name: 'Espagne', zone: 'europe', capital: 'Madrid' },
  { id: 'portugal', name: 'Portugal', zone: 'europe' },
  { id: 'benelux', name: 'Benelux', zone: 'europe' },
  { id: 'danemark', name: 'Danemark', zone: 'europe' },
  { id: 'scandinavie', name: 'Scandinavie', zone: 'europe' },
  { id: 'finlande', name: 'Finlande', zone: 'europe' },
  { id: 'pologne', name: 'Pologne', zone: 'europe' },
  { id: 'pays-baltes', name: 'Pays baltes', zone: 'europe' },
  { id: 'tchecoslovaquie', name: 'Tchécoslovaquie', zone: 'europe' },
  { id: 'hongrie', name: 'Hongrie', zone: 'europe' },
  { id: 'roumanie', name: 'Roumanie', zone: 'europe' },
  { id: 'yougoslavie', name: 'Yougoslavie', zone: 'europe' },
  { id: 'balkans-sud', name: 'Balkans du Sud', zone: 'europe' },

  // --- Reste de l'URSS (7) ---
  { id: 'bielorussie', name: 'Biélorussie', zone: 'urss' },
  { id: 'caucase', name: 'Caucase', zone: 'urss' },
  { id: 'oural', name: 'Oural', zone: 'urss' },
  { id: 'kazakhstan', name: 'Kazakhstan', zone: 'urss' },
  { id: 'siberie-occidentale', name: 'Sibérie occidentale', zone: 'urss' },
  { id: 'siberie-orientale', name: 'Sibérie orientale', zone: 'urss' },
  { id: 'extreme-orient', name: 'Extrême-Orient russe', zone: 'urss' },

  // --- Moyen-Orient et Asie (13) ---
  { id: 'turquie', name: 'Turquie', zone: 'asie', capital: 'Ankara' },
  { id: 'levant-irak', name: 'Levant-Irak', zone: 'asie' },
  { id: 'iran-afghanistan', name: 'Iran-Afghanistan', zone: 'asie' },
  { id: 'arabie', name: 'Arabie', zone: 'asie' },
  { id: 'inde', name: 'Inde', zone: 'asie', capital: 'New Delhi' },
  { id: 'birmanie', name: 'Birmanie', zone: 'asie' },
  { id: 'indochine-siam', name: 'Indochine-Siam', zone: 'asie' },
  { id: 'chine-nord', name: 'Chine du Nord', zone: 'asie', capital: 'Pékin' },
  { id: 'chine-centrale', name: 'Chine centrale', zone: 'asie' },
  { id: 'chine-sud', name: 'Chine du Sud', zone: 'asie' },
  { id: 'mongolie', name: 'Mongolie', zone: 'asie' },
  { id: 'indes-neerlandaises', name: 'Indes néerlandaises', zone: 'asie' },
  { id: 'philippines', name: 'Philippines', zone: 'asie' },

  // --- Afrique (11) ---
  { id: 'maroc', name: 'Maroc', zone: 'afrique' },
  { id: 'algerie-tunisie', name: 'Algérie-Tunisie', zone: 'afrique' },
  { id: 'libye', name: 'Libye', zone: 'afrique' },
  { id: 'egypte', name: 'Égypte', zone: 'afrique', capital: 'Le Caire' },
  { id: 'soudan', name: 'Soudan', zone: 'afrique' },
  { id: 'ethiopie', name: 'Éthiopie', zone: 'afrique' },
  { id: 'afrique-occidentale', name: 'Afrique occidentale', zone: 'afrique' },
  { id: 'congo-angola', name: 'Congo-Angola', zone: 'afrique' },
  { id: 'afrique-est', name: "Afrique de l'Est", zone: 'afrique' },
  { id: 'afrique-sud', name: 'Afrique du Sud', zone: 'afrique' },
  { id: 'madagascar', name: 'Madagascar', zone: 'afrique' },

  // --- Amériques (14) ---
  { id: 'alaska', name: 'Alaska', zone: 'ameriques' },
  { id: 'canada-ouest', name: 'Canada Ouest', zone: 'ameriques' },
  { id: 'canada-est', name: 'Canada Est', zone: 'ameriques', capital: 'Ottawa' },
  { id: 'groenland', name: 'Groenland', zone: 'ameriques' },
  { id: 'etats-unis-ouest', name: 'États-Unis Ouest', zone: 'ameriques' },
  { id: 'etats-unis-centre', name: 'États-Unis Centre', zone: 'ameriques' },
  { id: 'etats-unis-est', name: 'États-Unis Est', zone: 'ameriques', capital: 'Washington' },
  { id: 'mexique', name: 'Mexique', zone: 'ameriques', capital: 'Mexico' },
  { id: 'amerique-centrale', name: 'Amérique centrale-Caraïbes', zone: 'ameriques' },
  { id: 'colombie-venezuela', name: 'Colombie-Venezuela', zone: 'ameriques' },
  { id: 'andes', name: 'Andes', zone: 'ameriques' },
  { id: 'bresil-nord', name: 'Brésil Nord', zone: 'ameriques' },
  { id: 'bresil-sud', name: 'Brésil Sud', zone: 'ameriques', capital: 'Rio de Janeiro' },
  { id: 'argentine', name: 'Argentine', zone: 'ameriques', capital: 'Buenos Aires' },

  // --- Océanie (4) ---
  { id: 'australie-ouest', name: 'Australie Ouest', zone: 'oceanie' },
  { id: 'australie-est', name: 'Australie Est', zone: 'oceanie' },
  { id: 'nouvelle-zelande', name: 'Nouvelle-Zélande', zone: 'oceanie' },
  { id: 'nouvelle-guinee', name: 'Nouvelle-Guinée', zone: 'oceanie' },
];

// Position réelle des capitales (pour le repère dessiné sur la carte).
export const CAPITAL_CITIES = {
  berlin: [13.4, 52.52],
  moscou: [37.62, 55.75],
  rome: [12.5, 41.9],
  tokyo: [139.7, 35.7],
  'grande-bretagne': [-0.12, 51.5],
  france: [2.35, 48.85],
  espagne: [-3.7, 40.42],
  turquie: [32.85, 39.93],
  inde: [77.2, 28.6],
  'chine-nord': [116.4, 39.9],
  egypte: [31.24, 30.04],
  'canada-est': [-75.7, 45.42],
  'etats-unis-est': [-77.04, 38.9],
  mexique: [-99.13, 19.43],
  'bresil-sud': [-43.2, -22.9],
  argentine: [-58.4, -34.6],
};

// Détroits (traversée par avion possible, pas à pied).
export const STRAITS = [
  ['grande-bretagne', 'france', 'Pas de Calais'],
  ['grande-bretagne', 'irlande', "Mer d'Irlande"],
  ['espagne', 'maroc', 'Gibraltar'],
  ['danemark', 'scandinavie', 'Øresund'],
  ['tokyo', 'coree', 'Détroit de Corée'],
  ['alaska', 'extreme-orient', 'Béring'],
  ['indochine-siam', 'indes-neerlandaises', 'Malacca'],
  ['australie-est', 'nouvelle-guinee', 'Torrès'],
  ['afrique-est', 'madagascar', 'Mozambique'],
  ['arabie', 'iran-afghanistan', 'Ormuz'],
  ['philippines', 'indes-neerlandaises', 'Mer de Célèbes'],
];

// Pays entièrement rattachés à un territoire.
export const WHOLE = {
  'grande-bretagne': ['Isle of Man'],
  irlande: ['Ireland'],
  islande: ['Iceland'],
  france: ['Monaco'],
  espagne: ['Andorra'],
  benelux: ['Belgium', 'Netherlands', 'Luxembourg'],
  danemark: ['Denmark'],
  scandinavie: ['Norway', 'Sweden'],
  finlande: ['Finland', 'Åland'],
  pologne: ['Poland'],
  'pays-baltes': ['Estonia', 'Latvia', 'Lithuania'],
  tchecoslovaquie: ['Czechia', 'Slovakia'],
  hongrie: ['Hungary'],
  roumanie: ['Romania', 'Moldova'],
  yougoslavie: ['Slovenia', 'Croatia', 'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Kosovo', 'Macedonia'],
  'balkans-sud': ['Albania', 'Greece', 'Bulgaria'],
  autriche: ['Austria', 'Liechtenstein'],
  'italie-nord': ['San Marino'],
  rome: ['Vatican'],
  'italie-sud': ['Malta'],
  ukraine: ['Ukraine'],
  bielorussie: ['Belarus'],
  caucase: ['Georgia', 'Armenia', 'Azerbaijan'],
  kazakhstan: ['Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan'],
  coree: ['North Korea', 'South Korea'],
  tokyo: ['Japan'],
  turquie: ['Turkey'],
  'levant-irak': ['Syria', 'Lebanon', 'Israel', 'Palestine', 'Jordan', 'Iraq', 'Cyprus', 'N. Cyprus'],
  'iran-afghanistan': ['Iran', 'Afghanistan'],
  arabie: ['Saudi Arabia', 'Yemen', 'Oman', 'United Arab Emirates', 'Qatar', 'Kuwait', 'Bahrain'],
  inde: ['India', 'Pakistan', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka', 'Siachen Glacier'],
  birmanie: ['Myanmar'],
  'indochine-siam': ['Thailand', 'Laos', 'Cambodia', 'Vietnam', 'Singapore'],
  'chine-sud': ['Taiwan', 'Hong Kong', 'Macao'],
  mongolie: ['Mongolia'],
  'indes-neerlandaises': ['Brunei', 'Timor-Leste'],
  philippines: ['Philippines'],
  maroc: ['Morocco', 'W. Sahara'],
  'algerie-tunisie': ['Algeria', 'Tunisia'],
  libye: ['Libya'],
  egypte: ['Egypt'],
  soudan: ['Sudan', 'S. Sudan', 'Chad'],
  ethiopie: ['Ethiopia', 'Eritrea', 'Djibouti', 'Somalia', 'Somaliland'],
  'afrique-occidentale': [
    'Mauritania', 'Senegal', 'Gambia', 'Guinea-Bissau', 'Guinea', 'Sierra Leone', 'Liberia',
    "Côte d'Ivoire", 'Mali', 'Burkina Faso', 'Ghana', 'Togo', 'Benin', 'Niger', 'Nigeria',
  ],
  'congo-angola': ['Cameroon', 'Central African Rep.', 'Eq. Guinea', 'Gabon', 'Congo', 'Dem. Rep. Congo', 'Angola'],
  'afrique-est': ['Kenya', 'Uganda', 'Tanzania', 'Rwanda', 'Burundi', 'Malawi', 'Mozambique'],
  'afrique-sud': ['South Africa', 'Namibia', 'Botswana', 'Zimbabwe', 'Zambia', 'Lesotho', 'eSwatini'],
  madagascar: ['Madagascar'],
  groenland: ['Greenland'],
  'canada-est': ['St. Pierre and Miquelon'],
  mexique: ['Mexico'],
  'amerique-centrale': [
    'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica', 'Panama', 'Cuba',
    'Jamaica', 'Haiti', 'Dominican Rep.', 'Puerto Rico', 'Bahamas', 'Trinidad and Tobago',
  ],
  'colombie-venezuela': ['Colombia', 'Venezuela', 'Guyana'],
  andes: ['Ecuador', 'Peru', 'Bolivia', 'Chile'],
  'bresil-nord': ['Suriname'],
  argentine: ['Argentina', 'Uruguay', 'Paraguay', 'Falkland Is.'],
  'nouvelle-zelande': ['New Zealand'],
  'nouvelle-guinee': ['Papua New Guinea'],
};

// Pays découpés. Chaque règle s'applique dans l'ordre :
//  - drop : polygones (îles) supprimés selon leur centre ;
//  - islands : polygones attribués entiers selon leur centre ;
//  - cuts : découpe ordonnée du reste [territoire, polygone] ; le dernier prend le reste (polygone null).
// box(lon1, lat1, lon2, lat2) construit un rectangle.
const box = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2], [x1, y1]];
const inBox = (x1, y1, x2, y2) => ([x, y]) => x >= x1 && x <= x2 && y >= y1 && y <= y2;

export const SPLIT = {
  Germany: {
    cuts: [
      ['baviere', box(9.4, 46, 16, 50.45)],
      ['berlin', [[10.4, 50.45], [16, 50.45], [16, 56], [8.0, 56], [8.0, 54.0], [9.9, 53.4], [10.4, 52.3], [10.4, 50.45]]],
      ['rhenanie', null],
    ],
  },
  Italy: {
    islands: [
      [inBox(7.5, 38.5, 10.2, 41.5), 'rome'], // Sardaigne
      [inBox(11.5, 35.5, 16, 38.5), 'italie-sud'], // Sicile et îlots
    ],
    cuts: [
      ['piemont-ligurie', [[5, 46.8], [8.75, 46.8], [8.75, 44.75], [10.05, 44.33], [10.05, 43.5], [5, 43.5], [5, 46.8]]],
      ['italie-nord', [[8.75, 48], [19, 48], [19, 43.75], [12.75, 43.75], [10.05, 44.33], [8.75, 44.75], [8.75, 48]]],
      ['rome', [[5, 48], [19, 48], [19, 42.15], [16, 42.15], [13.0, 41.2], [5, 41.2], [5, 48]]],
      ['italie-sud', null],
    ],
  },
  Russia: {
    drop: [([x, y]) => y > 77.5 || (x > 176 && y > 69 && y < 72)], // îles arctiques, île Wrangel
    islands: [
      [([x]) => x < 23, 'pologne'], // Kaliningrad
      [inBox(32, 44, 36.8, 46.3), 'ukraine'], // Crimée
    ],
    cuts: [
      ['caucase', [[36, 40], [50, 40], [50, 46.4], [44.5, 46.4], [44.5, 47.8], [38.0, 47.8], [38.0, 46.4], [36, 46.4], [36, 40]]],
      ['leningrad', [[20, 56.8], [30, 56.8], [34, 57.6], [44, 57.6], [44, 80], [20, 80], [20, 56.8]]],
      ['moscou', box(20, 46.4, 42.3, 57.6)],
      ['volga', [[42.3, 46.4], [52.6, 46.4], [52.6, 58.6], [48, 60], [44, 57.6], [42.3, 57.6], [42.3, 46.4]]],
      ['oural', box(40, 40, 65, 80)],
      ['siberie-occidentale', box(65, 40, 89, 80)],
      ['siberie-orientale', box(89, 40, 125, 80)],
      ['extreme-orient', null],
    ],
  },
  China: {
    islands: [[([, y]) => y < 20.4, 'chine-sud']], // Hainan
    cuts: [
      ['mandchourie', [[119.3, 38.5], [136, 38.5], [136, 54.5], [124, 54.5], [121.5, 47], [119.3, 42], [119.3, 38.5]]],
      ['mongolie-interieure', [[106, 37.5], [111, 39.6], [114, 41.3], [117.5, 42.0], [119.3, 42], [121.5, 47], [124, 54.5], [106, 54.5], [106, 37.5]]],
      ['chine-nord', [[70, 36.5], [100, 36.5], [104, 34.6], [110, 33.7], [116, 33.3], [119.5, 34.0], [125, 34.4], [125, 55], [70, 55], [70, 36.5]]],
      ['chine-sud', [[95, 15], [125, 15], [125, 26.0], [119, 26.9], [113, 26.1], [108, 26.6], [104, 26.2], [100, 27.0], [95, 27.6], [95, 15]]],
      ['chine-centrale', null],
    ],
  },
  'United States of America': {
    drop: [([x, y]) => x > 0 || x < -172 || (y < 25 && x < -150)], // Aléoutiennes ouest, Hawaï
    islands: [[([x, y]) => x < -129 && y > 50, 'alaska']],
    cuts: [
      ['etats-unis-ouest', box(-130, 20, -104.05, 50)],
      ['etats-unis-centre', box(-104.05, 20, -90, 50)],
      ['etats-unis-est', null],
    ],
  },
  Canada: {
    drop: [([x, y]) => y > 66.5 && !(x > -82 && x < -60 && y < 74)], // archipel arctique sauf Baffin
    cuts: [
      ['canada-ouest', box(-150, 40, -95.15, 85)],
      ['canada-est', null],
    ],
  },
  Brazil: {
    cuts: [
      ['bresil-nord', box(-80, -11.6, -30, 10)],
      ['bresil-sud', null],
    ],
  },
  Australia: {
    drop: [([, y]) => y < -45],
    cuts: [
      ['australie-ouest', box(100, -50, 135, -5)],
      ['australie-est', null],
    ],
  },
  'United Kingdom': {
    drop: [([, y]) => y < 49.5],
    islands: [[inBox(-8.5, 54, -5.4, 55.4), 'irlande']], // Irlande du Nord
    cuts: [['grande-bretagne', null]],
  },
  France: {
    islands: [
      [inBox(-6, 41, 10, 52), 'france'],
      [inBox(-55, 1, -51, 6.5), 'bresil-nord'], // Guyane
    ],
    dropRest: true,
  },
  Spain: { drop: [([x, y]) => y < 36 || x < -10], cuts: [['espagne', null]] },
  Portugal: { drop: [([x]) => x < -10], cuts: [['portugal', null]] },
  Malaysia: {
    islands: [
      [([x]) => x < 106, 'indochine-siam'],
      [([x]) => x >= 106, 'indes-neerlandaises'],
    ],
  },
  Indonesia: {
    islands: [[([x]) => x >= 134, 'nouvelle-guinee']],
    cuts: [['indes-neerlandaises', null]],
  },
};

// Filtres supplémentaires appliqués aux pays entiers (îles lointaines).
export const COUNTRY_DROP = {
  Netherlands: ([x]) => x < 0,
  Norway: ([x, y]) => y > 72 || x < 0,
  Denmark: ([x]) => x < 0,
  India: ([x, y]) => x > 91.5 && y < 15,
  Japan: ([, y]) => y < 30,
  Chile: ([x]) => x < -80,
  Ecuador: ([x]) => x < -85,
  Colombia: ([x]) => x < -80,
  'New Zealand': ([x, y]) => x < 160 || y > -33,
  Yemen: ([x]) => x > 50,
  'Eq. Guinea': ([x]) => x < 6,
  Greenland: ([, y]) => y > 84,
};

// Décor (terres non jouables) : la Suisse, neutre pendant la guerre.
export const DECOR = {
  suisse: { name: 'Suisse', countries: ['Switzerland'] },
};

// Territoires qui ne touchent qu'une mer fermée (Caspienne) : pas de navire.
export const NOT_COASTAL = ['kazakhstan', 'volga'];
