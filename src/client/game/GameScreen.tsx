// Écran de jeu : barre du haut, carte, barre d'outils ou plateau de placement,
// panneaux, combat et voiles.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BuyType, GameState, LeaderId, RoomView } from '../../shared/types';
import { LEADERS, LEADER_IDS, UNIT_NAMES } from '../../shared/constants';
import { TERR, theName } from '../../shared/map/graph';
import { LOCKED, attackTargets, moveDestinations, territoriesOf } from '../../shared/engine';
import { useApp } from '../store';
import { act } from '../net';
import { sound } from '../audio';
import { Icon, UnitIcon } from '../icons';
import { MapView, type Highlight } from './MapView';
import { TopBar, PlayerStrip } from './TopBar';
import { AttackSheet, BuySheet, EmojiSheet, InfoCard, MenuSheet, MoveSheet, NavalSheet } from './Sheets';
import { CombatOverlay } from './Combat';
import { EliminatedOverlay, EndScreen, PauseOverlay } from './Overlays';
import { leaderName, playerName } from './hooks';

type Tool = 'move' | 'attack' | null;
type SheetState =
  | { kind: 'buy' }
  | { kind: 'move'; from: string; to: string }
  | { kind: 'attack'; from: string; to: string }
  | { kind: 'naval'; target: string }
  | { kind: 'emoji' }
  | { kind: 'menu' };
type Mult = 1 | 5 | 'all';
interface Toast {
  key: number;
  text: string;
  alert?: boolean;
}

function myLeader(room: RoomView): LeaderId | null {
  const g = room.game;
  if (!g) return null;
  for (const l of LEADER_IDS) if (g.players[l]?.memberId === room.you) return l;
  return null;
}

export function GameScreen() {
  const room = useApp((s) => s.room)!;
  const g = room.game!;
  const me = myLeader(room);
  const myP = me ? g.players[me] : undefined;
  const active = myP?.status === 'active';
  const myTurn = !!active && g.phase === 'turn' && g.current === me && !g.pause;
  const canAct = myTurn && !g.combat;
  const placing = !!active && g.phase === 'placement' && !g.placement?.ready.includes(me!) && !g.pause;

  const [tool, setTool] = useState<Tool>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [hint, setHint] = useState<{ key: number; text: string } | null>(null);
  const [placeType, setPlaceType] = useState<BuyType>('inf');
  const [mult, setMult] = useState<Mult>(1);
  const [watching, setWatching] = useState(false);
  const [confirmPass, setConfirmPass] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastKey = useRef(0);

  const toast = useCallback((text: string, alert = false) => {
    const key = ++toastKey.current;
    setToasts((list) => [...list.slice(-2), { key, text, alert }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.key !== key)), 3400);
  }, []);

  const showHint = useCallback((text: string) => {
    const key = Date.now();
    setHint({ key, text });
    setTimeout(() => setHint((h) => (h?.key === key ? null : h)), 2600);
  }, []);

  // Changement de tour ou de phase : on range les outils.
  useEffect(() => {
    setTool(null);
    setFrom(null);
    setConfirmPass(false);
    setSheet((s) => (s && (s.kind === 'move' || s.kind === 'attack' || s.kind === 'naval') ? null : s));
  }, [g.current, g.phase, g.round]);

  // Un combat commence : on ferme les panneaux d'action.
  useEffect(() => {
    if (g.combat) {
      setSheet((s) => (s && s.kind !== 'buy' && s.kind !== 'menu' ? null : s));
      setFrom(null);
    }
  }, [!!g.combat]); // eslint-disable-line react-hooks/exhaustive-deps

  // Après une attaque, l'outil « Attaquer » n'a plus d'usage.
  useEffect(() => {
    if (g.turn?.attackUsed && tool === 'attack') {
      setTool(null);
      setFrom(null);
    }
  }, [g.turn?.attackUsed, tool]);

  // Début de mon tour.
  useEffect(() => {
    if (g.phase === 'turn' && g.current === me && active) {
      sound.play('bugle');
      try { navigator.vibrate?.(80); } catch { /* sans vibration */ }
      toast('À toi de jouer !');
    }
  }, [g.current, g.round, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Placement : revenus versés.
  useEffect(() => {
    if (g.phase === 'placement' && active) sound.play('cash');
  }, [g.phase, g.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // Choix automatique d'un type d'unité disponible au placement.
  useEffect(() => {
    if (!myP || g.phase !== 'placement') return;
    if (myP.reserve[placeType] > 0) return;
    const next = (['inf', 'tank', 'plane', 'ship'] as BuyType[]).find((t) => myP.reserve[t] > 0);
    if (next) setPlaceType(next);
  }, [myP?.reserve, g.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Journal : notifications et sons.
  const lastLog = useRef(g.log.length ? g.log[g.log.length - 1].id : 0);
  useEffect(() => {
    const fresh = g.log.filter((e) => e.id > lastLog.current);
    if (!fresh.length) return;
    lastLog.current = fresh[fresh.length - 1].id;
    for (const e of fresh) {
      switch (e.kind) {
        case 'turn':
          if (!e.who?.includes(me!)) toast(e.text);
          break;
        case 'conquest':
          if (!g.combat) toast(e.text);
          break;
        case 'elimination':
          toast(e.text, true);
          sound.play('siren');
          break;
        case 'surrender':
        case 'info':
          toast(e.text, e.who?.includes(me!) ?? false);
          if (e.kind === 'surrender') sound.play('radio');
          break;
        case 'round':
          toast(e.text);
          break;
        default:
          break;
      }
    }
  }, [g.log]); // eslint-disable-line react-hooks/exhaustive-deps

  // Émojis : son, et notification pour ceux des spectateurs.
  const emojis = useApp((s) => s.emojis);
  const lastEmoji = useRef(0);
  useEffect(() => {
    const fresh = emojis.filter((e) => e.key > lastEmoji.current);
    if (!fresh.length) return;
    lastEmoji.current = fresh[fresh.length - 1].key;
    sound.play('pop');
    for (const e of fresh) {
      const isPlayer = LEADER_IDS.some((l) => g.players[l]?.memberId === e.from);
      if (!isPlayer) {
        const m = room.members.find((x) => x.id === e.from);
        toast(`${e.emoji}  ${m?.name ?? 'Spectateur'}`);
      }
    }
  }, [emojis]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Surbrillances ----------
  const myShips = useMemo(() => (me ? g.ships.filter((s) => s.owner === me) : []), [g.ships, me]);
  const { hl, sources, targets } = useMemo(() => {
    const hl: Record<string, Highlight> = {};
    const sources = new Set<string>();
    const targets = new Map<string, Highlight>();
    if (!me) return { hl, sources, targets };
    const mine = territoriesOf(g, me);
    if (placing) {
      for (const id of mine) if (placeType !== 'ship' || TERR[id].coastal) hl[id] = 'place';
    } else if (canAct && tool === 'move') {
      const candidates = new Set([...mine, ...myShips.map((s) => s.at)]);
      for (const id of candidates) if (moveDestinations(g, me, id).size > 0) sources.add(id);
      if (from) {
        for (const d of moveDestinations(g, me, from)) targets.set(d, 'move');
      }
    } else if (canAct && tool === 'attack') {
      for (const id of mine) if (attackTargets(g, me, id).size > 0) sources.add(id);
      if (from) {
        for (const [to, modes] of attackTargets(g, me, from)) targets.set(to, modes.includes('land') || modes.includes('air') ? 'attack' : 'sea');
      }
    }
    if (tool && canAct) {
      if (from) {
        hl[from] = 'sel';
        for (const [id, k] of targets) hl[id] = k;
      } else {
        for (const id of sources) hl[id] = 'source';
      }
    }
    if (sel && !hl[sel] && !tool && !placing) hl[sel] = 'sel';
    return { hl, sources, targets };
  }, [g, me, placing, placeType, canAct, tool, from, sel, myShips]);

  const navalReady = canAct && tool === 'attack' && !g.turn?.attackUsed && myShips.some((s) => s.movedFrom !== LOCKED);
  const shipTargets = useMemo(
    () => (navalReady ? LEADER_IDS.filter((l) => l !== me && g.ships.some((s) => s.owner === l)) : []),
    [navalReady, g.ships, me],
  );

  // ---------- Toucher la carte ----------
  const onTap = (id: string | null) => {
    if (sheet) return;
    if (placing && me && myP) {
      if (!id) return;
      if (g.territories[id].owner !== me) return showHint('Pose tes renforts sur un de tes territoires.');
      if (placeType === 'ship' && !TERR[id].coastal) return showHint('Un navire se pose au large d\'un territoire côtier.');
      const avail = myP.reserve[placeType];
      if (!avail) return showHint(`Plus de ${UNIT_NAMES[placeType].many} en réserve.`);
      const n = mult === 'all' ? avail : Math.min(mult, avail);
      void act('place', { unit: placeType, to: id, count: n }).then((ok) => ok && sound.play('place'));
      return;
    }
    if (canAct && tool === 'move') {
      if (!id) return setFrom(null);
      if (!from) {
        if (sources.has(id)) setFrom(id);
        else showHint(g.territories[id].owner === me ? 'Aucune troupe ne peut partir d\'ici.' : 'Choisis un de tes territoires.');
        return;
      }
      if (id === from) return setFrom(null);
      if (targets.has(id)) return setSheet({ kind: 'move', from, to: id });
      if (sources.has(id)) return setFrom(id);
      return showHint(g.territories[id].owner === me ? 'Hors de portée depuis ce territoire.' : 'On ne se déplace que chez soi : pour entrer, il faut attaquer.');
    }
    if (canAct && tool === 'attack') {
      if (!id) return setFrom(null);
      if (!from) {
        if (sources.has(id)) setFrom(id);
        else if (g.territories[id].owner === me) showHint('Il faut au moins 2 troupes et une cible à portée.');
        else showHint('Touche d\'abord ton territoire de départ.');
        return;
      }
      if (id === from) return setFrom(null);
      if (targets.has(id)) return setSheet({ kind: 'attack', from, to: id });
      if (sources.has(id)) return setFrom(id);
      return showHint('Cible hors de portée : voisine, ou côtière avec un navire.');
    }
    setSel(id && id !== sel ? id : null);
  };

  const onShipTap = (owner: LeaderId, at: string) => {
    if (navalReady && owner !== me) {
      const target = g.ships.find((s) => s.owner === owner && s.at === at);
      if (target) setSheet({ kind: 'naval', target: target.id });
      return;
    }
    onTap(at);
  };

  const startTool = (t: Tool, origin: string | null = null) => {
    sound.play('click');
    setSel(null);
    if (tool === t && !origin) {
      setTool(null);
      setFrom(null);
      return;
    }
    setTool(t);
    setFrom(origin);
  };

  const pass = () => {
    if (!confirmPass) {
      setConfirmPass(true);
      setTimeout(() => setConfirmPass(false), 3000);
      return;
    }
    setConfirmPass(false);
    setTool(null);
    setFrom(null);
    void act('pass');
  };

  // ---------- Bandeau d'étape ----------
  let banner = '';
  let bannerMine = false;
  if (g.phase === 'turn' && g.current && !g.combat) {
    if (myTurn) {
      bannerMine = true;
      if (tool === 'move') banner = from ? `Depuis ${theName(from)} : touche la destination` : 'Déplacer : touche le territoire de départ';
      else if (tool === 'attack') banner = from ? `Depuis ${theName(from)} : touche la cible` : shipTargets.length ? 'Attaquer : ton territoire, ou un navire ennemi' : 'Attaquer : touche ton territoire de départ';
      else banner = g.turn?.attackUsed ? 'Attaque faite : déplace encore, puis passe' : 'À toi : déplace, attaque une fois, puis passe';
    } else {
      banner = `Tour de ${leaderName(g.current)} · ${playerName(g, g.current)}`;
    }
  } else if (g.phase === 'placement') {
    bannerMine = placing;
    banner = placing ? 'Placement : touche tes territoires' : active ? 'Prêt : en attente des autres' : 'Placement des renforts';
  }

  if (g.phase === 'over') return <EndScreen g={g} me={me} />;

  const closeSheet = () => setSheet(null);
  const doneAction = () => {
    setSheet(null);
    setFrom(null);
  };

  let sheetEl = null;
  if (sheet && me) {
    if (sheet.kind === 'buy' && active) sheetEl = <BuySheet g={g} me={me} onClose={closeSheet} />;
    if (sheet.kind === 'move') sheetEl = <MoveSheet key={`${sheet.from}-${sheet.to}`} g={g} me={me} from={sheet.from} to={sheet.to} onClose={closeSheet} onDone={doneAction} />;
    if (sheet.kind === 'attack') sheetEl = <AttackSheet key={`${sheet.from}-${sheet.to}`} g={g} me={me} from={sheet.from} to={sheet.to} onClose={closeSheet} onDone={doneAction} />;
    if (sheet.kind === 'naval') sheetEl = <NavalSheet g={g} me={me} target={sheet.target} onClose={closeSheet} onDone={doneAction} />;
  }
  if (sheet?.kind === 'emoji') sheetEl = <EmojiSheet onClose={closeSheet} />;
  if (sheet?.kind === 'menu') sheetEl = <MenuSheet g={g} me={me} code={room.code} onClose={closeSheet} />;

  const showInfo = !!sel && !tool && !placing && !sheet;
  const eliminated = myP?.status === 'eliminated' && !watching && !g.combat;

  return (
    <div className="game">
      <TopBar g={g} me={me} onMenu={() => setSheet({ kind: 'menu' })} />
      <PlayerStrip g={g} me={me} />
      <div className="map-area">
        <MapView
          g={g}
          hl={hl}
          shipTargets={shipTargets}
          onTap={onTap}
          onShipTap={onShipTap}
          home={me ? LEADERS[me].capital : null}
        />
        {banner && <div className={`banner${bannerMine ? ' mine' : ''}`}>{banner}</div>}
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.key} className={`toast${t.alert ? ' alert' : ''}`}>{t.text}</div>
          ))}
        </div>
        {showInfo && (
          <InfoCard
            g={g}
            me={me}
            id={sel!}
            onMove={() => startTool('move', sel)}
            onAttack={() => startTool('attack', sel)}
            onClose={() => setSel(null)}
          />
        )}
        {hint && !showInfo && <div className="map-hint" key={hint.key}>{hint.text}</div>}
      </div>

      {g.phase === 'placement' ? (
        <PlacementTray
          g={g}
          me={me}
          type={placeType}
          setType={setPlaceType}
          mult={mult}
          setMult={setMult}
          onBuy={() => setSheet({ kind: 'buy' })}
          onEmoji={() => setSheet({ kind: 'emoji' })}
          onPause={() => void act('pause')}
        />
      ) : (
        <div className="bottombar">
          <button className="tool" disabled={!active} onClick={() => setSheet({ kind: 'buy' })}>
            <Icon name="buy" />
            <span>Acheter</span>
          </button>
          <button className={`tool${tool === 'move' ? ' on' : ''}`} disabled={!canAct} onClick={() => startTool('move')}>
            <Icon name="move" />
            <span>Déplacer</span>
          </button>
          <button className={`tool attack${tool === 'attack' ? ' on' : ''}`} disabled={!canAct || !!g.turn?.attackUsed} onClick={() => startTool('attack')}>
            <Icon name="attack" />
            <span>Attaquer</span>
          </button>
          <button
            className={`tool${confirmPass ? ' on' : ''}`}
            disabled={!myTurn || (!!g.combat && g.combat.stage !== 'advance')}
            onClick={pass}
          >
            <Icon name="pass" />
            <span>{confirmPass ? 'Confirmer' : 'Passer'}</span>
          </button>
          <button className="tool" onClick={() => setSheet({ kind: 'emoji' })}>
            <Icon name="emoji" />
            <span>Émoji</span>
          </button>
          <button className="tool" disabled={!!g.pause} onClick={() => void act('pause')}>
            <Icon name="pause" />
            <span>Pause</span>
          </button>
        </div>
      )}

      {sheetEl}
      {g.combat && <CombatOverlay g={g} me={me} />}
      {eliminated && me && <EliminatedOverlay g={g} me={me} onWatch={() => setWatching(true)} />}
      {g.pause && <PauseOverlay g={g} onMenu={() => setSheet({ kind: 'menu' })} />}
    </div>
  );
}

function PlacementTray({
  g, me, type, setType, mult, setMult, onBuy, onEmoji, onPause,
}: {
  g: GameState; me: LeaderId | null; type: BuyType; setType: (t: BuyType) => void; mult: Mult; setMult: (m: Mult) => void;
  onBuy: () => void; onEmoji: () => void; onPause: () => void;
}) {
  const p = me ? g.players[me] : undefined;
  if (!p || p.status !== 'active') {
    return (
      <div className="tray">
        <div className="tray-actions">
          <span className="grow muted">Les joueurs posent leurs renforts…</span>
          <button className="icon-btn" onClick={onEmoji} aria-label="Émojis"><Icon name="emoji" /></button>
          <button className="icon-btn" onClick={onPause} aria-label="Pause"><Icon name="pause" /></button>
        </div>
      </div>
    );
  }
  const ready = !!g.placement?.ready.includes(me!);
  const r = p.reserve;
  const total = r.inf + r.tank + r.plane + r.ship;
  return (
    <div className="tray">
      <div className="tray-units">
        {(['inf', 'tank', 'plane', 'ship'] as BuyType[]).map((t) => (
          <button
            key={t}
            className={`unit-chip${type === t && !ready ? ' on' : ''}`}
            disabled={ready || r[t] === 0}
            onClick={() => {
              sound.play('click');
              setType(t);
            }}
          >
            <UnitIcon type={t} leader={me} size={26} />
            <span className="n">{r[t]}</span>
            <span className="t">{UNIT_NAMES[t].many}</span>
          </button>
        ))}
      </div>
      <div className="tray-actions">
        <div className="seg">
          {([1, 5, 'all'] as Mult[]).map((m) => (
            <button key={String(m)} className={mult === m ? 'on' : ''} onClick={() => setMult(m)} disabled={ready}>
              {m === 'all' ? 'Tout' : `×${m}`}
            </button>
          ))}
        </div>
        <button className="icon-btn" onClick={onBuy} aria-label="Acheter"><Icon name="buy" /></button>
        <button className="icon-btn" onClick={onEmoji} aria-label="Émojis"><Icon name="emoji" /></button>
        <button className="icon-btn" onClick={onPause} aria-label="Pause"><Icon name="pause" /></button>
        <button className="btn primary grow" disabled={ready} onClick={() => void act('ready')}>
          {ready ? 'Prêt ✓' : 'Prêt'}
        </button>
      </div>
      <div className="tray-hint">
        {ready
          ? 'En attente des autres joueurs…'
          : total
            ? `Touche tes territoires pour poser : ${mult === 'all' ? 'tout' : `×${mult}`} ${UNIT_NAMES[type].many}.`
            : 'Réserve vide : achète des troupes ou touche « Prêt ».'}
      </div>
    </div>
  );
}
