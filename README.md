# Conquête

Jeu de stratégie historique au tour par tour, de 2 à 4 amis, chacun sur son iPhone. On choisit un dirigeant de 1939,
on achète des troupes, on se déplace, on attaque, et l'on **secoue son téléphone** pour lancer les dés.
Le dernier dirigeant encore en jeu gagne.

- Application web à ajouter à l'écran d'accueil de l'iPhone (Safari, iOS 16 ou plus récent) : pas d'App Store, pas de compte, pas de publicité.
- Une partie se joue en ligne : il faut donc mettre le jeu sur un serveur (gratuit, voir plus bas) puis partager l'adresse avec ses amis.
- Les règles complètes sont dans le jeu : bouton **Manuel** sur l'accueil et dans le menu de la partie.

Le jeu ne montre aucun symbole nazi ou fasciste, aucun crime de guerre, et ne glorifie personne : les dirigeants sont simplement nommés, chaque camp est représenté par un emblème sobre.

---

## Ce que contient ce dossier

| Élément | Où |
|---|---|
| Le jeu complet (application pour téléphone + serveur) | `src/` |
| La carte : 82 territoires, voisins et 11 détroits | `CARTE.md` (lisible) et `src/shared/map/territories.json` (utilisé par le jeu) |
| Le manuel des règles | dans le jeu (bouton **Manuel**) ; texte dans `src/client/screens/Manual.tsx` |
| Ce mode d'emploi | `README.md` |

---

## 1. Essayer le jeu sur ton ordinateur

Il faut un Mac ou un PC. Compte 10 minutes la première fois.

1. **Installe Node.js.** Va sur <https://nodejs.org>, télécharge la version marquée **LTS** et installe-la comme n'importe quel logiciel.
2. **Ouvre un terminal.**
   - Mac : ouvre l'application **Terminal** (Applications → Utilitaires).
   - Windows : ouvre **PowerShell** depuis le menu Démarrer.
3. **Va dans le dossier du jeu.** Tape `cd ` (avec un espace), fais glisser le dossier `CONQUETE` dans la fenêtre du terminal, puis appuie sur Entrée.
4. **Installe ce dont le jeu a besoin** (une seule fois, environ 1 minute) :
   ```
   npm install
   ```
   Des messages s'affichent ; des avertissements (« warn ») sont normaux.
5. **Lance le jeu :**
   ```
   npm run dev
   ```
   Au bout de quelques secondes, le jeu **s'ouvre tout seul dans ton navigateur**, et le terminal affiche :
   ```
   CONQUÊTE est lancé.

   Sur cet ordinateur :              http://localhost:5173
   Sur un téléphone du même Wi-Fi :  http://192.168.1.42:5173
   ```
   Si le navigateur ne s'ouvre pas, tape l'adresse de la ligne « Sur cet ordinateur ». Utilise toujours **l'adresse affichée** : si un autre programme occupe déjà le port 5173, Conquête en prend un autre (5174…) et l'écrit à cet endroit.
   Laisse cette fenêtre ouverte tant que tu joues. Pour arrêter : `Ctrl` + `C`.
6. Pour simuler plusieurs joueurs sur l'ordinateur, ouvre la même adresse dans une deuxième fenêtre en navigation privée.

### Tester avec des téléphones sur le même Wi-Fi

Tape dans Safari, sur les téléphones connectés au même Wi-Fi que l'ordinateur, l'adresse de la ligne « Sur un téléphone du même Wi-Fi » (en entier, avec le numéro après les deux-points). Si le Mac demande d'accepter les connexions entrantes, réponds **Autoriser**.

En local, la secousse ne fonctionne pas (l'iPhone exige une adresse sécurisée en `https`) : un bouton **Lancer les dés** la remplace automatiquement. Une fois le jeu en ligne, la secousse marche.

---

## 2. Mettre le jeu en ligne gratuitement

Deux façons de jouer à distance :

- **Le plus simple : depuis ton ordinateur.** Une commande, aucun compte. L'ordinateur doit rester allumé pendant la partie, et le lien change à chaque fois.
- **Toujours en ligne : sur Render.** Deux comptes à créer, environ 15 minutes, puis une adresse fixe qui marche même ordinateur éteint.

### Le plus simple : depuis ton ordinateur

1. Dans le terminal, dans le dossier du jeu (voir partie 1), tape :
   ```
   npm run en-ligne
   ```
2. Au bout de quelques secondes, le terminal affiche **CONQUÊTE est en ligne !** et un lien du type `https://mots-au-hasard.trycloudflare.com` (sur Mac, il est déjà copié). Envoie-le à tes amis : ils l'ouvrent dans Safari, depuis n'importe où. Toi aussi, joue avec ce lien.
3. Laisse la fenêtre ouverte et l'ordinateur allumé et branché pendant la partie. Pour arrêter : `Ctrl` + `C`.

Le lien est en `https` : la secousse marche. La première fois, le jeu télécharge **cloudflared**, l'outil gratuit de Cloudflare qui crée ce lien public.

### Toujours en ligne : Render

Voici la méthode avec **Render** (offre gratuite, adresse `https` fournie). Les écrans de ces sites changent parfois un peu, mais les étapes restent les mêmes.

### Étape A : déposer le dossier sur GitHub

1. Crée un compte gratuit sur <https://github.com>.
2. En haut à droite, **+** → **New repository**. Donne un nom (par exemple `conquete`), laisse le reste par défaut, clique **Create repository**.
3. Sur la page qui s'affiche, clique **uploading an existing file**.
4. Fais glisser **le contenu** du dossier `CONQUETE` (pas le dossier lui-même) **sauf** les dossiers `node_modules` et `dist` s'ils existent. Dans le Finder : ouvre `CONQUETE`, sélectionne tout (`Cmd` + `A`), retire `node_modules` et `dist` de la sélection (`Cmd` + clic sur chacun), puis glisse le tout dans la page.
5. En bas, clique **Commit changes**.

### Étape B : créer le serveur sur Render

Le dossier contient un fichier `render.yaml` qui remplit les réglages tout seul :

1. Ouvre ce lien en remplaçant `TON-COMPTE` par ton nom GitHub : `https://render.com/deploy?repo=https://github.com/TON-COMPTE/conquete`
2. Connecte-toi (le plus simple : « Sign in with GitHub »), puis clique **Deploy Blueprint** (ou **Apply**).
3. Passe directement au point 5 ci-dessous.

Si le lien ne trouve pas ton dépôt (dépôt privé), fais-le à la main :

1. Crée un compte gratuit sur <https://render.com> (le plus simple : « Sign in with GitHub »).
2. **New** → **Web Service**, puis choisis ton dépôt `conquete` (autorise Render à y accéder si on te le demande).
3. Remplis les réglages :
   | Réglage | Valeur |
   |---|---|
   | Language / Runtime | `Node` |
   | Build Command | `npm install && npm run build` |
   | Start Command | `npm start` |
   | Instance Type | `Free` |
4. Clique **Create Web Service** (ou **Deploy**). La première construction prend quelques minutes.
5. Quand la page indique **Live**, ton adresse s'affiche en haut, du type `https://conquete-xxxx.onrender.com`. C'est l'adresse à envoyer à tes amis.

**Bon à savoir avec l'offre gratuite :**

- Après 15 minutes sans aucun joueur, le serveur se met en veille. La première ouverture suivante prend environ une minute : c'est normal, patiente.
- Les parties sont gardées en mémoire, pas sur disque : une mise en veille ou une mise à jour du serveur efface les parties en cours. Pendant qu'on joue, le serveur reste éveillé.
- Une partie sans aucun joueur connecté est supprimée au bout de 30 minutes.

### Mettre à jour le jeu en ligne

Dépose les fichiers modifiés sur GitHub (étape A, points 3 à 5) : Render reconstruit et relance le jeu tout seul.

### Autres hébergeurs

N'importe quel hébergeur qui fait tourner **Node.js** et accepte les **WebSockets**, avec une adresse **https**, convient (Railway, Fly.io, un petit serveur privé…). Commandes : `npm install && npm run build` pour construire, `npm start` pour lancer. Le port est lu dans la variable d'environnement `PORT` ; sans elle, Conquête prend le 3000, ou le suivant libre, et affiche l'adresse.

---

## 3. Installer le jeu sur l'iPhone

1. Ouvre l'adresse du jeu dans **Safari**.
2. Touche le bouton **Partager** (carré avec une flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Lance Conquête depuis son icône : il s'ouvre en plein écran.
4. Dans le salon, touche **Autoriser** pour les capteurs de mouvement : c'est ce qui permet de lancer les dés en secouant. Si tu refuses, un bouton **Lancer les dés** apparaît à la place.

## 4. Jouer en deux mots

1. Chacun choisit un pseudo (il est retenu sur le téléphone).
2. Une personne touche **Créer une partie** et partage le code de 6 caractères (bouton **Partager** : le lien ouvre directement l'écran « Rejoindre »).
3. Les autres touchent **Rejoindre** et tapent le code.
4. Chacun choisit un dirigeant (premier arrivé, premier servi), puis le créateur touche **Lancer la partie** (2 joueurs minimum).

Pendant la partie : **Acheter**, **Déplacer**, **Attaquer** (une fois par tour), **Passer**. Au placement, pose tes renforts. Les règles détaillées sont dans le **Manuel**.

Si un téléphone se déconnecte, rouvre simplement le jeu : il retrouve la partie tout seul. Depuis un autre appareil, rejoins avec le même code **et le même pseudo**.

---

## 5. En cas de souci

| Problème | Solution |
|---|---|
| `npm` n'est pas reconnu | Node.js n'est pas installé, ou le terminal a été ouvert avant l'installation : ferme-le et rouvre-le. |
| La page affiche « Introuvable », ou un autre site que Conquête | Cette adresse est celle d'un autre programme, souvent un ancien projet resté lancé (par exemple sur `localhost:3000`). Ouvre exactement l'adresse affichée par Conquête dans le terminal. Pour arrêter les anciens programmes, le plus simple est de redémarrer l'ordinateur. |
| Le téléphone ne trouve pas la page | Il doit être sur le même Wi-Fi que l'ordinateur, et l'adresse doit être tapée en entier, avec le numéro après les deux-points. Si le Mac a demandé d'accepter les connexions entrantes, il faut avoir répondu **Autoriser** (sinon : Réglages Système → Réseau → Coupe-feu → Options). |
| La page reste sur « Connexion au serveur… » | En local, vérifie que `npm run dev` tourne toujours. En ligne, attends la sortie de veille (environ une minute). |
| Le lien `trycloudflare.com` ne s'ouvre pas | Attends une minute après le lancement. Vérifie que la fenêtre de `npm run en-ligne` est toujours ouverte et que l'ordinateur n'est pas en veille. Sinon, relance la commande : elle donne un nouveau lien. |
| La secousse ne fait rien | Il faut l'adresse `https` (en ligne) et avoir touché **Autoriser** dans le salon. Sinon, utilise le bouton **Lancer les dés**. Si tu as refusé par erreur : ferme Safari complètement, rouvre le jeu et réautorise. |
| « Aucune partie avec ce code » | La partie a été supprimée (30 minutes sans joueur) ou le serveur a redémarré. Créez-en une nouvelle. |
| Pas de son | Vérifie le bouton silencieux de l'iPhone, puis **Réglages** dans le jeu (musique et bruitages se règlent séparément). |

---

## 6. Pour les développeurs

### Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | Un seul processus (`src/server/dev.ts`) : serveur de jeu avec Vite branché en middleware (rechargement à chaud, sur la même adresse). Port 5173, ou le suivant libre ; accessible sur le réseau local. Relancé à chaque modification du serveur en gardant le même port. Ouvre le navigateur au premier lancement (`BROWSER=none npm run dev` pour l'éviter). |
| `npm test` | Tests : règles du jeu (combats, pertes « en rendant la monnaie », déplacements, navires, chronos, déconnexions…), graphe de la carte (symétrie, 11 détroits, accessibilité), serveur de bout en bout et choix du port au lancement. |
| `npm run typecheck` | Vérification TypeScript. |
| `npm run en-ligne` | Construit, lance le serveur de production et ouvre un tunnel Cloudflare gratuit (TryCloudflare, sans compte) : affiche le lien public `https`. Télécharge le binaire officiel `cloudflared` dans `node_modules/.cache` s'il n'est pas installé. Empêche la veille du Mac (`caffeinate`) tant qu'il tourne. |
| `npm run build` puis `npm start` | Construction de production (`dist/`) et lancement : un seul processus sert l'application et les WebSockets sur `PORT` (imposé : erreur claire s'il est pris) ou, sans `PORT`, sur le 3000 ou le suivant libre. |
| `npm run map` | Régénère la carte depuis Natural Earth (`world-atlas` + `scripts/map/data`) : `territories.json`, `geo.json` et `CARTE.md`. |
| `npm run icons` | Régénère les icônes de l'application (nécessite Google Chrome). |
| `npm run ui-check -- http://localhost:5173 captures` | Parcours automatisé de l'interface à deux joueurs, format iPhone, avec captures d'écran (nécessite Google Chrome et un serveur lancé ; mettre l'adresse qu'il affiche). |

### Architecture

- **Serveur qui fait foi** (`src/server`) : Node, Express et Socket.IO. Il valide chaque action, tient les chronos et lance tous les dés ; la secousse du téléphone ne fait que demander le lancer. Les salons vivent en mémoire et sont supprimés après 30 minutes sans joueur connecté. Un appareil est reconnu par un identifiant gardé sur le téléphone, ce qui permet de reprendre sa place après une coupure. Points d'entrée : `index.ts` (production) et `dev.ts` (local, avec Vite) ; cœur commun dans `app.ts`. Au lancement (`launch.ts`), le port est sondé en IPv4 et en IPv6 avant l'écoute : sur Mac, un serveur peut sinon s'installer en IPv6 sur un port déjà pris en IPv4 par un autre programme, et le navigateur tombe au hasard sur l'un ou l'autre.
- **Moteur de règles partagé** (`src/shared/engine`) : fonctions pures sur l'état de la partie (`rules.ts` en lecture seule, utilisé aussi par le client pour ne proposer que des actions possibles ; `game.ts` pour les transitions : tour → placement → manche suivante → fin, combat en trois temps : dés, résultat, avancée).
- **Client** (`src/client`) : React et SVG. Carte en un tracé par territoire, zoom ×1 à ×4 par pincement, pastilles à taille constante à l'écran, sélection par la pastille la plus proche pour garder des zones tactiles larges. Sons synthétisés avec Web Audio (aucun fichier audio). Secousse détectée avec `DeviceMotionEvent` (seuil d'environ 15 m/s² sur deux relevés rapprochés), autorisation iOS demandée après un geste.
- **Carte** (`scripts/map`) : découpage des pays Natural Earth en 82 territoires, projection de Miller avec une loupe sur l'Europe, simplification topologique, calcul automatique des voisins et des côtes.

### Crédits

- Fond de carte : [Natural Earth](https://www.naturalearthdata.com), domaine public.
- Polices : Oswald et Source Serif 4 (SIL Open Font License), Roboto Mono (Apache 2.0), distribuées par Fontsource.
