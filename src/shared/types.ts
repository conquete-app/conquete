// Types partagés entre le serveur (qui fait foi) et le client (qui affiche).

export type LeaderId = 'de' | 'su' | 'it' | 'jp';
export type UnitType = 'inf' | 'tank' | 'plane';
export type BuyType = UnitType | 'ship';

/** Troupes d'un territoire : nombre de pièces de chaque type. */
export interface Troops {
  inf: number;
  tank: number;
  plane: number;
}

export interface Reserve extends Troops {
  ship: number;
}

/** Chrono : `ms` restant, en marche depuis `since` (heure serveur) ou figé si `since` est null. */
export interface Timer {
  ms: number;
  since: number | null;
}

export interface TerritoryState {
  /** null = neutre */
  owner: LeaderId | null;
  troops: Troops;
  /**
   * Troupes arrivées pendant ce tour, rangées par territoire d'origine.
   * Elles ne peuvent que revenir à leur origine. La clé « * » désigne des troupes
   * verrouillées (avancée après conquête, débarquement) qui ne bougent plus ce tour.
   */
  moved?: Record<string, Troops>;
}

export interface Ship {
  id: string;
  owner: LeaderId;
  /** Territoire côtier au large duquel se trouve le navire. */
  at: string;
  /** Origine si le navire s'est déplacé ce tour ; « * » s'il est verrouillé. */
  movedFrom: string | null;
}

export type PlayerStatus = 'active' | 'eliminated' | 'surrendered';

export interface PlayerState {
  leader: LeaderId;
  memberId: string;
  name: string;
  money: number;
  reserve: Reserve;
  status: PlayerStatus;
  connected: boolean;
  eliminatedBy: LeaderId | null;
}

export type CombatMode = 'land' | 'air' | 'sea' | 'naval';
export type CombatStage = 'shake' | 'result' | 'advance';
export type Dice = [number, number];

export interface CombatState {
  id: number;
  attacker: LeaderId;
  /** null = neutre (dés lancés par le robot) */
  defender: LeaderId | null;
  mode: CombatMode;
  /** Territoire d'attaque (position du navire attaquant pour une bataille navale). */
  from: string;
  /** Territoire visé (position du navire visé pour une bataille navale). */
  to: string;
  engaged: Troops;
  engagedValue: number;
  /** Navires engagés (attaque par mer) ou navire attaquant (bataille navale). */
  ships: string[];
  targetShip: string | null;
  defenderTroops: Troops;
  defenderValue: number;
  stage: CombatStage;
  /** shake : 10 s pour secouer ; result : affichage du résultat. */
  timer: Timer;
  /** Lancer automatique du robot (défenseur neutre). */
  robot: Timer | null;
  dice: { attacker: Dice | null; defender: Dice | null };
  /** Joueurs du combat qui ont touché « Continuer » après le verdict (étape result). */
  seen: LeaderId[];
  winner: 'attacker' | 'defender' | null;
  conquered: boolean;
  defenderAfter: Troops | null;
  eliminated: LeaderId | null;
  /** Troupes qui ont avancé dans le territoire conquis. */
  advanced: Troops | null;
}

export type GamePhase = 'turn' | 'placement' | 'over';

export interface LogEntry {
  id: number;
  t: number;
  text: string;
  /** Joueurs concernés (pour mettre en avant les messages importants). */
  who?: LeaderId[];
  kind?: 'turn' | 'combat' | 'conquest' | 'elimination' | 'surrender' | 'round' | 'info';
}

export interface TurnState {
  leader: LeaderId;
  timer: Timer;
  attackUsed: boolean;
  /** Joueur actif déconnecté : son tour s'arrête si ce délai expire. */
  grace: Timer | null;
}

export interface PlacementState {
  timer: Timer;
  ready: LeaderId[];
}

export interface PauseState {
  by: string;
  at: number;
  /** Pause automatique quand plus aucun joueur n'est connecté. */
  auto: boolean;
}

export interface GameState {
  phase: GamePhase;
  round: number;
  order: LeaderId[];
  current: LeaderId | null;
  players: Partial<Record<LeaderId, PlayerState>>;
  territories: Record<string, TerritoryState>;
  ships: Ship[];
  turn: TurnState | null;
  placement: PlacementState | null;
  combat: CombatState | null;
  pause: PauseState | null;
  winner: LeaderId | null;
  log: LogEntry[];
  startedAt: number;
  endedAt: number | null;
  conquests: Partial<Record<LeaderId, number>>;
  seq: { ship: number; log: number; combat: number };
}

// ---------- Vue du salon envoyée aux clients ----------

export interface MemberView {
  id: string;
  name: string;
  leader: LeaderId | null;
  connected: boolean;
  isHost: boolean;
}

export interface RoomView {
  code: string;
  phase: 'lobby' | 'game';
  members: MemberView[];
  game: GameState | null;
  /** Identifiant public du destinataire. */
  you: string;
  /** Heure du serveur au moment de l'envoi (pour les chronos). */
  serverNow: number;
}

export type Ack<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };
