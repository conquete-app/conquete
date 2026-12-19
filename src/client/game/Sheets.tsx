// Panneaux du bas : achat, déplacement, attaque, bataille navale, émojis, menu.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { BuyType, GameState, LeaderId, Reserve, Troops, UnitType } from '../../shared/types';
import { EMOJIS, LEADERS, PLANE_CARRY, PRICES, UNIT_NAMES, UNIT_VALUE } from '../../shared/constants';
import { TERR, isLandNeighbor, ofName } from '../../shared/map/graph';
import {
  LOCKED, analyzeAttack, analyzeMove, attackModes, attackTargets, copy, describeTroops, freshTroops, isZero, movableShips,
  moveDestinations, pieces, planeCanReach, returnableTroops, shipsAt, shipsNeeded, tankCanReach, value, zero,
} from '../../shared/engine';
import { flash, store } from '../store';
import { act, emit, leaveRoom } from '../net';
import { sound } from '../audio';
import { Emblem, Icon, UnitIcon } from '../icons';
import { leaderName, playerName, plural } from './hooks';

const UNITS: UnitType[] = ['inf', 'tank', 'plane'];
const MODE_LABEL = { land: 'Par la terre', air: 'Par les airs', sea: 'Par la mer' } as const;

// ---------- Briques ----------

export function Sheet({ title, sub, onClose, children }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="sheet-veil" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grip" />
        <div className="sheet-head">
          <h3>{title}</h3>
          {sub && <span className="sub">{sub}</span>}
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

/** Compteur − valeur + ; maintenir appuyé accélère, toucher la valeur bascule entre 0 et le maximum. */
export function Stepper({ value: v, min = 0, max, onChange }: { value: number; min?: number; max: number; onChange: (n: number) => void }) {
  const timer = useRef<number | null>(null);
  const cur = useRef(v);
  cur.current = v;
  const stop = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const hold = (dir: 1 | -1) => {
    let delay = 380;
    let n = 0;
    const step = () => {
      const next = Math.max(min, Math.min(max, cur.current + dir * (n > 12 ? 5 : 1)));
      if (next === cur.current) return stop();
      onChange(next);
      cur.current = next;
      n++;
      delay = Math.max(50, delay * 0.8);
      timer.current = window.setTimeout(step, delay);
    };
    step();
  };
  const btn = (dir: 1 | -1, label: string, disabled: boolean) => (
    <button
      type="button"
      disabled={disabled}
      aria-label={dir > 0 ? 'Plus' : 'Moins'}
      onPointerDown={(e) => {
        e.preventDefault();
        sound.play('click');
        hold(dir);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  return (
    <div className="stepper">
      {btn(-1, '−', v <= min)}
      <span className="v" onClick={() => onChange(v >= max ? min : max)}>{v}</span>
      {btn(1, '+', v >= max)}
    </div>
  );
}

function UnitLine({ type, leader, title, sub, children }: { type: BuyType; leader: LeaderId | null; title: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="line">
      <UnitIcon type={type} leader={leader} size={30} />
      <div className="what">
        <b>{title}</b>
        {sub && <span className="s">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

export function TroopLine({ t, leader, ships }: { t: Troops; leader: LeaderId | null; ships?: number }) {
  const parts = UNITS.filter((u) => t[u] > 0);
  return (
    <div className="troop-line">
      {parts.length === 0 && !ships && <span className="muted">aucune troupe</span>}
      {parts.map((u) => (
        <span key={u}>
          <UnitIcon type={u} leader={leader} size={20} />
          {t[u]}
        </span>
      ))}
      {!!ships && (
        <span>
          <UnitIcon type="ship" leader={leader} size={20} />
          {ships}
        </span>
      )}
    </div>
  );
}

const reserveText = (r: Reserve) => {
  const parts: string[] = [];
  for (const k of ['inf', 'tank', 'plane', 'ship'] as BuyType[]) if (r[k]) parts.push(plural(r[k], UNIT_NAMES[k].one, UNIT_NAMES[k].many));
  return parts.length ? parts.join(', ') : 'vide';
};

// ---------- Acheter ----------

export function BuySheet({ g, me, onClose }: { g: GameState; me: LeaderId; onClose: () => void }) {
  const p = g.players[me]!;
  const [o, setO] = useState<Reserve>({ inf: 0, tank: 0, plane: 0, ship: 0 });
  const [busy, setBusy] = useState(false);
  const cost = o.inf * PRICES.inf + o.tank * PRICES.tank + o.plane * PRICES.plane + o.ship * PRICES.ship;
  const left = p.money - cost;
  const cur = LEADERS[me];
  const buy = async () => {
    setBusy(true);
    const ok = await act('buy', o);
    setBusy(false);
    if (ok) {
      sound.play('cash');
      setO({ inf: 0, tank: 0, plane: 0, ship: 0 });
      if (g.phase !== 'placement') onClose();
    }
  };
  const desc: Record<BuyType, string> = {
    inf: 'valeur 1 · 1 territoire',
    tank: 'valeur 5 · 2 territoires chez toi',
    plane: `valeur 10 · vole chez toi, porte ${PLANE_CARRY} fantassins`,
    ship: 'transporte 15 · seul moyen de traverser la mer',
  };
  return (
    <Sheet title="Acheter" sub={`${p.money.toLocaleString('fr-FR')} ${p.money >= 2 ? cur.currencyPlural : cur.currency}`} onClose={onClose}>
      {(['inf', 'tank', 'plane', 'ship'] as BuyType[]).map((t) => (
        <UnitLine
          key={t}
          type={t}
          leader={me}
          title={<>{UNIT_NAMES[t].one[0].toUpperCase() + UNIT_NAMES[t].one.slice(1)} <span className="mono muted">· {PRICES[t].toLocaleString('fr-FR')}</span></>}
          sub={desc[t]}
        >
          <Stepper value={o[t]} max={o[t] + Math.max(0, Math.floor(left / PRICES[t]))} onChange={(n) => setO({ ...o, [t]: n })} />
        </UnitLine>
      ))}
      <div className="sum">
        <span className="muted">Total</span>
        <span className="big">{cost.toLocaleString('fr-FR')}</span>
      </div>
      <p className="status muted">
        Réserve : {reserveText(p.reserve)}.{' '}
        {g.phase === 'placement' ? 'Pose tes renforts sur la carte.' : 'Les renforts se posent au prochain placement.'}
      </p>
      <button className="btn primary block" disabled={cost === 0 || left < 0 || busy} onClick={buy}>
        {cost === 0 ? 'Choisis tes troupes' : `Acheter pour ${cost.toLocaleString('fr-FR')}`}
      </button>
    </Sheet>
  );
}

// ---------- Déplacer ----------

function defaultMove(g: GameState, me: LeaderId, from: string, to: string): Troops {
  const fresh = freshTroops(g, from);
  const back = returnableTroops(g, from, to);
  const avail: Troops = { inf: fresh.inf + back.inf, tank: fresh.tank + back.tank, plane: fresh.plane + back.plane };
  if (g.territories[from].owner !== me) return zero();
  const nShips = movableShips(g, me, from, to).length;
  const ok = (t: Troops) => pieces(t) > 0 && analyzeMove(g, me, from, to, { ...t, ships: nShips }).ok;
  if (ok(avail)) return avail;
  const land: Troops = {
    inf: isLandNeighbor(from, to) ? avail.inf : 0,
    tank: tankCanReach(g, me, from, to) ? avail.tank : 0,
    plane: planeCanReach(g, me, from, to) ? avail.plane : 0,
  };
  if (!isLandNeighbor(from, to)) land.inf = Math.min(avail.inf, land.plane * PLANE_CARRY);
  if (ok(land)) return land;
  const t = zero();
  if (nShips > 0) {
    for (const k of ['plane', 'tank', 'inf'] as UnitType[]) {
      while (t[k] < avail[k] && ok({ ...t, [k]: t[k] + 1 })) t[k]++;
    }
  }
  return t;
}

export function MoveSheet({ g, me, from, to, onClose, onDone }: { g: GameState; me: LeaderId; from: string; to: string; onClose: () => void; onDone: () => void }) {
  const fresh = freshTroops(g, from);
  const back = returnableTroops(g, from, to);
  const ownsFrom = g.territories[from].owner === me;
  const avail: Troops = ownsFrom ? { inf: fresh.inf + back.inf, tank: fresh.tank + back.tank, plane: fresh.plane + back.plane } : zero();
  const ships = movableShips(g, me, from, to);
  const [sel, setSel] = useState<Troops>(() => defaultMove(g, me, from, to));
  const [extraShips, setExtraShips] = useState(0);
  const [busy, setBusy] = useState(false);

  const probe = analyzeMove(g, me, from, to, { ...sel, ships: ships.length });
  const need = probe.ok ? probe.plan.shipsNeeded : 0;
  const nShips = Math.min(ships.length, Math.max(need, extraShips));
  const a = analyzeMove(g, me, from, to, { ...sel, ships: nShips });

  let status: ReactNode = null;
  if (!a.ok) status = <p className="status bad">{a.error}</p>;
  else {
    const p = a.plan;
    const bits: string[] = [];
    const walk = sub3(p.units, p.byShip);
    if (pieces(walk) > 0) bits.push(`${describeTroops(walk)} par la terre${p.carriedByPlane ? ` ou les airs (${p.carriedByPlane} portés par avion)` : ''}`);
    if (pieces(p.byShip) > 0) bits.push(`${describeTroops(p.byShip)} par navire`);
    if (p.shipIds.length) bits.push(`${plural(p.shipIds.length, 'navire', 'navires')} ${pieces(p.byShip) ? 'emmèneront tout ça' : 'à vide'}`);
    if (pieces(p.returning) > 0) bits.push(`${describeTroops(p.returning)} reviennent à leur point de départ`);
    status = <p className="status good">{bits.join(' · ') || 'Prêt.'}</p>;
  }

  const go = async () => {
    setBusy(true);
    const ok = await act('move', { from, to, ...sel, ships: nShips });
    setBusy(false);
    if (ok) {
      sound.play('place');
      onDone();
    }
  };

  return (
    <Sheet title="Déplacer" sub={`${TERR[from].name} → ${TERR[to].name}`} onClose={onClose}>
      {UNITS.filter((u) => avail[u] > 0).map((u) => (
        <UnitLine
          key={u}
          type={u}
          leader={me}
          title={UNIT_NAMES[u].many[0].toUpperCase() + UNIT_NAMES[u].many.slice(1)}
          sub={back[u] > 0 ? `${back[u]} peuvent revenir` : `${avail[u]} disponibles`}
        >
          <Stepper value={sel[u]} max={avail[u]} onChange={(n) => setSel({ ...sel, [u]: n })} />
        </UnitLine>
      ))}
      {ships.length > 0 && TERR[to].coastal && (
        <UnitLine type="ship" leader={me} title="Navires" sub={need > 0 ? `${need} nécessaire${need > 1 ? 's' : ''} pour ce trajet` : `${ships.length} au large`}>
          <Stepper value={nShips} min={need} max={ships.length} onChange={setExtraShips} />
        </UnitLine>
      )}
      {isZero(avail) && ships.length === 0 && <p className="status bad">Aucune troupe disponible ici.</p>}
      {status}
      <div className="row">
        <button className="btn small" onClick={() => setSel(avail)}>Tout</button>
        <button className="btn small" onClick={() => setSel(zero())}>Rien</button>
        <div className="grow" />
        <button className="btn primary" disabled={!a.ok || busy} onClick={go}>Déplacer</button>
      </div>
    </Sheet>
  );
}

const sub3 = (a: Troops, b: Troops): Troops => ({ inf: a.inf - b.inf, tank: a.tank - b.tank, plane: a.plane - b.plane });

// ---------- Attaquer ----------

type AttackMode = 'land' | 'air' | 'sea';

function maxAttack(g: GameState, me: LeaderId, from: string, mode: AttackMode): Troops {
  const all = copy(g.territories[from].troops);
  if (all.inf > 0) all.inf--;
  else if (all.tank > 0) all.tank--;
  else if (all.plane > 0) all.plane--;
  if (mode === 'air') {
    all.tank = 0;
    all.inf = Math.min(all.inf, all.plane * PLANE_CARRY);
  }
  if (mode === 'sea') {
    const n = shipsAt(g, from, me).filter((s) => s.movedFrom !== LOCKED).length;
    while (pieces(all) > 0 && shipsNeeded(all) > n) {
      if (all.inf > 0) all.inf--;
      else if (all.tank > 0) all.tank--;
      else all.plane--;
    }
  }
  return all;
}

/** Le plus petit engagement qui vide le territoire en cas de victoire ; sinon le maximum. */
function smartAttack(g: GameState, me: LeaderId, from: string, to: string, mode: AttackMode): Troops {
  const here = g.territories[from].troops;
  const target = Math.max(1, value(g.territories[to].troops));
  let best: Troops | null = null;
  let bestV = Infinity;
  let bestP = Infinity;
  const maxP = Math.min(here.plane, Math.ceil(target / UNIT_VALUE.plane) + 1);
  const maxT = mode === 'air' ? 0 : Math.min(here.tank, Math.ceil(target / UNIT_VALUE.tank) + 1);
  for (let p = 0; p <= maxP; p++) {
    for (let t = 0; t <= maxT; t++) {
      const cand = { inf: Math.min(here.inf, Math.max(0, target - 10 * p - 5 * t)), tank: t, plane: p };
      const v = value(cand);
      if (v < target) continue;
      if (!analyzeAttack(g, me, from, to, { ...cand, mode }).ok) continue;
      const pc = pieces(cand);
      if (v < bestV || (v === bestV && pc < bestP)) {
        best = cand;
        bestV = v;
        bestP = pc;
      }
    }
  }
  return best ?? maxAttack(g, me, from, mode);
}

export function AttackSheet({ g, me, from, to, onClose, onDone }: { g: GameState; me: LeaderId; from: string; to: string; onClose: () => void; onDone: () => void }) {
  const modes = attackModes(g, me, from, to);
  const here = g.territories[from].troops;
  const target = g.territories[to];
  const defVal = value(target.troops);
  const initialMode: AttackMode = modes.includes('land') ? 'land' : modes.includes('air') ? 'air' : 'sea';
  const [mode, setMode] = useState<AttackMode>(initialMode);
  const [sel, setSel] = useState<Troops>(() => smartAttack(g, me, from, to, initialMode));
  const [busy, setBusy] = useState(false);
  const a = analyzeAttack(g, me, from, to, { ...sel, mode });
  const engagedV = value(sel);
  const shipsHere = shipsAt(g, from, me).filter((s) => s.movedFrom !== LOCKED).length;

  const pickMode = (m: AttackMode) => {
    setMode(m);
    setSel(smartAttack(g, me, from, to, m));
  };
  const go = async () => {
    setBusy(true);
    const ok = await act('attack', { from, to, ...sel, mode });
    setBusy(false);
    if (ok) onDone();
  };

  const types = UNITS.filter((u) => here[u] > 0 && !(mode === 'air' && u === 'tank'));
  return (
    <Sheet title="Attaquer" sub={`${TERR[from].name} → ${TERR[to].name}`} onClose={onClose}>
      {modes.length > 1 && (
        <div className="modes">
          {modes.map((m) => (
            <button key={m} className={`btn${m === mode ? ' primary' : ''}`} onClick={() => pickMode(m)}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      )}
      <div className="vs">
        <div className="side">
          <Emblem leader={me} size={26} />
          <div className="n">{engagedV}</div>
          <div className="l">engagés</div>
        </div>
        <div className="x">contre</div>
        <div className="side">
          <Emblem leader={target.owner} size={26} />
          <div className="n">{defVal}</div>
          <div className="l">{target.owner ? leaderName(target.owner) : 'neutres'} · tout</div>
        </div>
      </div>
      {types.map((u) => (
        <UnitLine key={u} type={u} leader={me} title={UNIT_NAMES[u].many[0].toUpperCase() + UNIT_NAMES[u].many.slice(1)} sub={`${here[u]} sur place`}>
          <Stepper value={sel[u]} max={here[u]} onChange={(n) => setSel({ ...sel, [u]: n })} />
        </UnitLine>
      ))}
      {mode === 'sea' && (
        <p className="small muted" style={{ margin: '6px 0 0' }}>
          {plural(Math.max(0, shipsNeeded(sel)), 'navire', 'navires')} sur {shipsHere} au large. Échec : les navires coulent avec leurs troupes.
        </p>
      )}
      {mode === 'air' && (
        <p className="small muted" style={{ margin: '6px 0 0' }}>Au-dessus du détroit : avions seulement, {PLANE_CARRY} fantassins par avion au plus.</p>
      )}
      {a.ok ? (
        <p className="status">
          <b>Si tu gagnes :</b> {engagedV >= defVal ? 'territoire conquis.' : `l'ennemi perd ${engagedV}, il lui reste ${defVal - engagedV}.`}{' '}
          <b>Si tu perds :</b> tu perds {engagedV}.
        </p>
      ) : (
        <p className="status bad">{a.error}</p>
      )}
      <div className="row">
        <button className="btn small" onClick={() => setSel(maxAttack(g, me, from, mode))}>Tout</button>
        <button className="btn small" onClick={() => setSel(smartAttack(g, me, from, to, mode))}>Juste assez</button>
        <div className="grow" />
        <button className="btn danger" disabled={!a.ok || busy} onClick={go}>Attaquer !</button>
      </div>
    </Sheet>
  );
}

// ---------- Bataille navale ----------

export function NavalSheet({ g, me, target, onClose, onDone }: { g: GameState; me: LeaderId; target: string; onClose: () => void; onDone: () => void }) {
  const enemy = g.ships.find((s) => s.id === target);
  const mine = g.ships.filter((s) => s.owner === me && s.movedFrom !== LOCKED);
  const [pick, setPick] = useState(mine[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  if (!enemy) return null;
  const places = [...new Set(mine.map((s) => s.at))];
  const go = async () => {
    setBusy(true);
    const ok = await act('naval', { ship: pick, target });
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <Sheet title="Bataille navale" sub={`au large ${ofName(enemy.at)}`} onClose={onClose}>
      <p className="small" style={{ margin: '0 0 8px' }}>
        Navire de <b>{leaderName(enemy.owner)}</b>. Seuls les dés comptent : le perdant coule, égalité pour le défenseur. C'est ton attaque du tour.
      </p>
      <span className="label">Ton navire</span>
      {places.map((at) => {
        const here = mine.filter((s) => s.at === at);
        const on = here.some((s) => s.id === pick);
        return (
          <button key={at} className={`line pick${on ? ' on' : ''}`} onClick={() => setPick(here[0].id)}>
            <UnitIcon type="ship" leader={me} size={28} />
            <span className="what"><b>Au large {ofName(at)}</b><span className="s">{plural(here.length, 'navire', 'navires')}</span></span>
            {on && <Icon name="check" />}
          </button>
        );
      })}
      {mine.length === 0 && <p className="status bad">Aucun de tes navires ne peut attaquer ce tour.</p>}
      <button className="btn danger block" style={{ marginTop: 12 }} disabled={!pick || busy} onClick={go}>
        Attaquer le navire
      </button>
    </Sheet>
  );
}

// ---------- Émojis ----------

export function EmojiSheet({ onClose }: { onClose: () => void }) {
  const send = async (emoji: string) => {
    const res = await emit('emoji', { emoji });
    if (!res.ok) flash(res.error);
    onClose();
  };
  return (
    <Sheet title="Émojis" onClose={onClose}>
      <div className="emoji-row">
        {EMOJIS.map((e) => (
          <button key={e} onClick={() => send(e)} aria-label={`Envoyer ${e}`}>{e}</button>
        ))}
      </div>
    </Sheet>
  );
}

// ---------- Menu ----------

export function MenuSheet({ g, me, code, onClose }: { g: GameState; me: LeaderId | null; code: string; onClose: () => void }) {
  const [confirm, setConfirm] = useState<null | 'surrender' | 'quit'>(null);
  const active = me && g.players[me]?.status === 'active' && g.phase !== 'over';
  if (confirm === 'surrender') {
    return (
      <Sheet title="Se rendre ?" onClose={onClose}>
        <p>Tes territoires deviennent neutres, tes troupes y restent comme troupes neutres et tes navires disparaissent. Tu pourras regarder la fin de la partie.</p>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn grow" onClick={() => setConfirm(null)}>Annuler</button>
          <button
            className="btn danger grow"
            onClick={async () => {
              if (await act('surrender')) onClose();
            }}
          >
            Je me rends
          </button>
        </div>
      </Sheet>
    );
  }
  if (confirm === 'quit') {
    return (
      <Sheet title="Quitter la partie ?" onClose={onClose}>
        <p>
          {active
            ? `Tant que tu es absent, ton tour est passé et tes dés partent tout seuls. Pour revenir : code ${code} et le même pseudo.`
            : `Pour revenir regarder : code ${code}.`}
        </p>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn grow" onClick={() => setConfirm(null)}>Annuler</button>
          <button className="btn primary grow" onClick={() => void leaveRoom()}>Quitter</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="Menu" sub={<span className="mono">Code {code}</span>} onClose={onClose}>
      <button className="line pick" onClick={() => store.set({ overlay: 'manual' })}>
        <Icon name="book" /> <span className="what"><b>Manuel</b><span className="s">Toutes les règles</span></span>
      </button>
      <button className="line pick" onClick={() => store.set({ overlay: 'settings' })}>
        <Icon name="settings" /> <span className="what"><b>Réglages</b><span className="s">Musique, bruitages, secousse</span></span>
      </button>
      {active && (
        <button className="line pick" onClick={() => setConfirm('surrender')}>
          <Icon name="flag" /> <span className="what"><b>Se rendre</b><span className="s">Abandonner la partie</span></span>
        </button>
      )}
      <button className="line pick" onClick={() => setConfirm('quit')}>
        <Icon name="exit" /> <span className="what"><b>Quitter</b><span className="s">Revenir à l'accueil</span></span>
      </button>
    </Sheet>
  );
}

// ---------- Fiche d'un territoire ----------

export function InfoCard({ g, me, id, onMove, onAttack, onClose }: { g: GameState; me: LeaderId | null; id: string; onMove: () => void; onAttack: () => void; onClose: () => void }) {
  const t = g.territories[id];
  const def = TERR[id];
  const shipsHere = useMemo(() => {
    const m = new Map<LeaderId, number>();
    for (const s of g.ships) if (s.at === id) m.set(s.owner, (m.get(s.owner) ?? 0) + 1);
    return [...m.entries()];
  }, [g.ships, id]);
  const myTurn = !!me && g.phase === 'turn' && g.current === me && !g.combat && !g.pause;
  const mine = t.owner === me;
  const canMove = myTurn && mine && moveDestinations(g, me!, id).size > 0;
  const canAttack = myTurn && mine && !g.turn?.attackUsed && attackTargets(g, me!, id).size > 0;
  const owner = t.owner ? `${leaderName(t.owner)} · ${playerName(g, t.owner)}` : 'Neutre';
  const lockedNote = mine && t.moved ? describeTroops(Object.values(t.moved).reduce((acc, x) => ({ inf: acc.inf + x.inf, tank: acc.tank + x.tank, plane: acc.plane + x.plane }), zero())) : '';
  return (
    <div className="info-card" onPointerDown={(e) => e.stopPropagation()}>
      <Emblem leader={t.owner} size={34} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="t">
          {def.name} {def.capital && <span className="muted small">★{def.capital !== def.name ? ` ${def.capital}` : ' capitale'}</span>}
        </div>
        <div className="s">
          {owner} · force <b className="mono">{value(t.troops)}</b>
          {def.coastal ? '' : ' · sans côte'}
        </div>
        <TroopLine t={t.troops} leader={t.owner} />
        {shipsHere.length > 0 && (
          <div className="s">
            Au large : {shipsHere.map(([o, n]) => `${plural(n, 'navire', 'navires')} (${leaderName(o)})`).join(', ')}
          </div>
        )}
        {lockedNote && myTurn && <div className="s">Déjà déplacées ce tour : {lockedNote}</div>}
      </div>
      <div className="col" style={{ gap: 6 }}>
        {canMove && <button className="btn small" onClick={onMove}>Déplacer</button>}
        {canAttack && <button className="btn small danger" onClick={onAttack}>Attaquer</button>}
        {!canMove && !canAttack && (
          <button className="icon-btn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button>
        )}
      </div>
    </div>
  );
}
