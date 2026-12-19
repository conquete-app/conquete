// Combat plein écran : chacun secoue son téléphone, obus puis dés, verdict, avancée.
import { useEffect, useRef, useState } from 'react';
import type { CombatState, Dice, GameState, LeaderId, Troops, UnitType } from '../../shared/types';
import { LEADERS, PLANE_CARRY, UNIT_NAMES } from '../../shared/constants';
import { capitalize, isPluralName, ofName, theName } from '../../shared/map/graph';
import { defaultAdvance, describeTroops, resultWaiting, validateAdvance, value } from '../../shared/engine';
import { useApp } from '../store';
import { act } from '../net';
import { sound } from '../audio';
import { needsMotionPermission, requestMotion, useShake } from '../shake';
import { Emblem, Icon, UnitIcon } from '../icons';
import { leaderName, playerName, plural, timeLeft, useTick } from './hooks';
import { Stepper } from './Sheets';

type Role = 'attacker' | 'defender' | 'spectator';
type Reveal = 'none' | 'shelling' | 'shown';

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function Die({ v, roll, delay = 0 }: { v: number; roll?: boolean; delay?: number }) {
  return (
    <div className={`die${roll ? ' roll' : ''}${v ? '' : ' ph'}`} style={{ animationDelay: `${delay}ms` }}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[v]?.includes(i) ? 'on' : ''} />
      ))}
    </div>
  );
}

function Shells() {
  return (
    <div className="shells" aria-hidden="true">
      {[18, 50, 80].map((x, i) => (
        <div key={x} style={{ position: 'absolute', left: `${x}%`, top: 0 }}>
          <svg className="shell" width="10" height="26" viewBox="0 0 10 26" style={{ animationDelay: `${i * 110}ms` }}>
            <path d="M2 0 H8 V14 C8 19 5 25 5 25 C5 25 2 19 2 14 Z" fill="#2B2A26" />
            <rect x="1.5" y="3" width="7" height="2" fill="#B23A2B" />
          </svg>
          <div className="blast" style={{ left: -25, top: 28, animationDelay: `${520 + i * 110}ms` }} />
        </div>
      ))}
    </div>
  );
}

/** Animation d'arrivée des dés d'un camp : obus, puis dés. */
function useReveal(id: number, dice: Dice | null): Reveal {
  const [state, setState] = useState<Reveal>(dice ? 'shown' : 'none');
  const prev = useRef({ id, has: !!dice });
  const has = !!dice;
  useEffect(() => {
    const was = prev.current;
    prev.current = { id, has };
    if (!has) {
      setState('none');
      return;
    }
    if (was.id === id && was.has) {
      setState('shown');
      return;
    }
    setState('shelling');
    sound.play('shell');
    const t = setTimeout(() => {
      setState('shown');
      sound.play('dice');
    }, 820);
    return () => clearTimeout(t);
  }, [id, has]);
  return state;
}

const sum = (d: Dice | null) => (d ? d[0] + d[1] : 0);

function Camp({
  leader, name, label, force, units, dice, reveal, loss, me,
}: {
  leader: LeaderId | null; name: string; label: string; force: string; units: string; dice: Dice | null; reveal: Reveal; loss: string; me: boolean;
}) {
  return (
    <div className="camp">
      <div className="who">
        <Emblem leader={leader} size={30} />
        <span>{name}{me && <span className="muted"> (toi)</span>}</span>
      </div>
      <div className="force">
        <span className="muted small">{label}</span>
        <span style={{ fontSize: 22 }}>{force}</span>
      </div>
      <div className="units">{units}</div>
      <div className="dice-zone">
        {reveal === 'shelling' && <Shells />}
        {reveal === 'shown' && dice ? (
          <>
            <Die v={dice[0]} roll />
            <Die v={dice[1]} roll delay={90} />
            <span className="dsum">{sum(dice)}</span>
          </>
        ) : (
          <>
            <Die v={0} />
            <Die v={0} />
          </>
        )}
      </div>
      <div className={`loss${loss === 'Aucune perte' ? ' none' : ''}`}>{loss}</div>
    </div>
  );
}

export function CombatOverlay({ g, me }: { g: GameState; me: LeaderId | null }) {
  const c = g.combat!;
  const motion = useApp((s) => s.motion);
  const role: Role = me === c.attacker ? 'attacker' : me && me === c.defender ? 'defender' : 'spectator';
  const myDice = role === 'attacker' ? c.dice.attacker : role === 'defender' ? c.dice.defender : null;
  const [sent, setSent] = useState(false);
  const [continued, setContinued] = useState(false);
  const [hidden, setHidden] = useState<number | null>(null);
  /** Combat dont les dés ont fini d'atterrir : « Continuer » n'est proposé qu'à partir de là. */
  const [settled, setSettled] = useState<number | null>(null);
  const canRoll = role !== 'spectator' && c.stage === 'shake' && !myDice && !g.pause && !sent;

  useEffect(() => {
    setSent(false);
    setContinued(false);
    if (role === 'defender') {
      sound.play('siren');
      try { navigator.vibrate?.([120, 80, 120]); } catch { /* sans vibration */ }
    } else {
      sound.play('radio');
    }
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const roll = async () => {
    if (!canRoll) return;
    setSent(true);
    const ok = await act('shake', {}, true);
    if (!ok) setSent(false);
  };
  useShake(canRoll && motion === 'granted', () => void roll());
  useTick(c.stage === 'shake', 200);

  const ra = useReveal(c.id, c.dice.attacker);
  const rd = useReveal(c.id, c.dice.defender);
  const done = c.stage !== 'shake' && ra === 'shown' && rd === 'shown' && !!c.winner;
  const attackerWon = c.winner === 'attacker';

  useEffect(() => {
    if (!done) return;
    // Les dés atterrissent en 650 ms (+ 90 ms pour le second) : « Continuer » arrive ensuite.
    const t = setTimeout(() => setSettled(c.id), 750);
    return () => clearTimeout(t);
  }, [done, c.id]);

  useEffect(() => {
    if (!done) return;
    const won = (role === 'attacker' && attackerWon) || (role === 'defender' && !attackerWon);
    const lost = role !== 'spectator' && !won;
    if (c.conquered || c.mode === 'naval') sound.play('boom');
    if (won) setTimeout(() => sound.play('bugle'), 350);
    if (lost) setTimeout(() => sound.play('defeat'), 350);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  // Après le verdict : « Continuer » (bouton, ou toucher n'importe où) au lieu d'attendre les 5 secondes.
  const iTapped = continued || (!!me && c.seen.includes(me));
  const canContinue = done && settled === c.id && c.stage === 'result' && role !== 'spectator' && !g.pause && !iTapped;
  const othersWaiting = resultWaiting(g).filter((l) => l !== me);
  const goOn = async () => {
    if (!canContinue) return;
    setContinued(true);
    sound.play('click');
    const ok = await act('continue', {}, true);
    if (!ok) setContinued(false);
  };

  if (hidden === c.id) {
    return (
      <button className="combat-pill" onClick={() => setHidden(null)}>
        Combat en cours · voir
      </button>
    );
  }

  const naval = c.mode === 'naval';
  const attackerName = `${leaderName(c.attacker)} · ${playerName(g, c.attacker)}`;
  const defenderName = c.defender ? `${leaderName(c.defender)} · ${playerName(g, c.defender)}` : 'Neutres (robot)';
  const how = { land: '', air: ' par les airs', sea: ' par la mer', naval: '' }[c.mode];
  const left = timeLeft(c.timer);

  // Pertes affichées une fois les deux lancers révélés.
  let lossA = '';
  let lossD = '';
  if (done) {
    if (naval) {
      lossA = attackerWon ? 'Aucune perte' : 'Navire coulé';
      lossD = attackerWon ? 'Navire coulé' : 'Aucune perte';
    } else if (attackerWon) {
      lossA = 'Aucune perte';
      lossD = c.conquered ? `−${c.defenderValue} · territoire perdu` : `−${c.engagedValue}`;
    } else {
      lossA = `−${c.engagedValue}${c.mode === 'sea' ? ' · navires coulés' : ''}`;
      lossD = 'Aucune perte';
    }
  }

  let verdict = null;
  if (done) {
    const tie = sum(c.dice.attacker) === sum(c.dice.defender);
    let title: string;
    let tone = '';
    if (role === 'attacker') {
      title = attackerWon ? 'Victoire !' : 'Défaite';
      tone = attackerWon ? 'win' : 'lose';
    } else if (role === 'defender') {
      title = attackerWon ? 'Défaite' : 'Victoire !';
      tone = attackerWon ? 'lose' : 'win';
    } else {
      title = attackerWon ? `${leaderName(c.attacker)} l'emporte` : c.defender ? `${leaderName(c.defender)} résiste` : 'Les neutres résistent';
    }
    let sub: string;
    if (naval) sub = attackerWon ? 'Le navire attaqué coule.' : 'Le navire attaquant coule.';
    else if (attackerWon && c.eliminated) sub = `${LEADERS[c.eliminated].capitalName} est tombée : ${leaderName(c.eliminated)} est éliminé !`;
    else if (attackerWon && c.conquered) sub = `${capitalize(theName(c.to))} ${isPluralName(c.to) ? 'tombent' : 'tombe'}.`;
    else if (attackerWon) sub = `La défense perd ${c.engagedValue}.`;
    else sub = `L'attaque perd ${c.engagedValue}.${c.mode === 'sea' ? ' Les navires coulent.' : ''}`;
    if (tie) sub = `Égalité : la défense l'emporte. ${sub}`;
    verdict = (
      <div className={`verdict ${tone}`} key={`v${c.id}`}>
        {title}
        <span className="s">{sub}</span>
      </div>
    );
  }

  let middle;
  if (verdict) middle = verdict;
  else if (c.stage === 'shake' || !done) {
    const waitingFor: string[] = [];
    if (!c.dice.attacker && role !== 'attacker') waitingFor.push(`de ${leaderName(c.attacker)}`);
    if (!c.dice.defender && role !== 'defender') waitingFor.push(c.defender ? `de ${leaderName(c.defender)}` : 'du robot');
    middle = (
      <div className="center">
        <div className="mono" style={{ fontSize: 34, fontWeight: 700, color: left < 4000 ? 'var(--alert)' : undefined }}>
          {c.stage === 'shake' ? Math.ceil(left / 1000) : ''}
        </div>
        <div className="waiting">
          {canRoll
            ? 'Secoue ton téléphone !'
            : waitingFor.length
              ? `En attente ${waitingFor.join(' et ')}…`
              : 'Les obus tombent…'}
        </div>
      </div>
    );
  }

  return (
    <div
      className="combat"
      role="dialog"
      aria-label="Combat"
      onClick={(e) => {
        if (canContinue && !(e.target as HTMLElement).closest('button')) void goOn();
      }}
    >
      <div className="combat-head">
        {role === 'spectator' && (
          <button className="icon-btn" style={{ position: 'absolute', right: 8, top: 'calc(var(--st) + 4px)' }} onClick={() => setHidden(c.id)} aria-label="Réduire">
            <Icon name="close" />
          </button>
        )}
        <h2>{naval ? 'Bataille navale' : 'Combat'}</h2>
        <div className="where">
          {naval
            ? `Au large ${ofName(c.to)}`
            : `${leaderName(c.attacker)} attaque ${theName(c.to)}${how}`}
        </div>
      </div>

      <Camp
        leader={c.attacker}
        name={attackerName}
        label={naval ? 'navire' : 'engagés'}
        force={naval ? '1' : String(c.engagedValue)}
        units={naval ? '' : `${describeTroops(c.engaged)}${c.mode === 'sea' ? ` · ${plural(c.ships.length, 'navire', 'navires')}` : ''}`}
        dice={c.dice.attacker}
        reveal={ra}
        loss={lossA}
        me={role === 'attacker'}
      />

      <div className="mid">
        <div className="rule" />
        {middle}
        <div className="rule" />
      </div>

      <Camp
        leader={c.defender}
        name={defenderName}
        label={naval ? 'navire' : 'défense'}
        force={naval ? '1' : String(c.defenderValue)}
        units={naval ? '' : describeTroops(c.defenderTroops)}
        dice={c.dice.defender}
        reveal={rd}
        loss={lossD}
        me={role === 'defender'}
      />

      <div className="combat-foot">
        {canRoll && (
          <div className="shake-cta">
            {motion === 'granted' ? (
              <>
                <span className="phone"><Icon name="phone" size={40} /></span>
                <span className="big">Secoue ton téléphone !</span>
                <button className="btn small" onClick={() => void roll()}>ou touche ici pour lancer</button>
              </>
            ) : (
              <>
                <button className="btn primary block big-roll" onClick={() => void roll()}>
                  <span className="row" style={{ justifyContent: 'center' }}><Icon name="dice" /> Lancer les dés</span>
                </button>
                {needsMotionPermission() && motion !== 'denied' && (
                  <button className="btn small ghost" onClick={() => void requestMotion()}>
                    Activer la secousse
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {done && c.stage === 'result' && role !== 'spectator' && (
          canContinue ? (
            <button className="btn primary block big-roll" onClick={() => void goOn()}>
              Continuer
            </button>
          ) : iTapped && othersWaiting.length > 0 ? (
            <p className="waiting center">En attente de {othersWaiting.map((l) => leaderName(l)).join(' et ')}…</p>
          ) : null
        )}
        {c.stage === 'advance' && done && role === 'attacker' && <AdvancePanel g={g} c={c} />}
        {c.stage === 'advance' && done && role !== 'attacker' && (
          <p className="waiting center">{leaderName(c.attacker)} choisit les troupes qui avancent…</p>
        )}
      </div>
    </div>
  );
}

function AdvancePanel({ g, c }: { g: GameState; c: CombatState }) {
  const here = g.territories[c.from].troops;
  const [sel, setSel] = useState<Troops>(() => defaultAdvance(g, c));
  const [busy, setBusy] = useState(false);
  const err = validateAdvance(g, c, sel);
  const types: UnitType[] = (['inf', 'tank', 'plane'] as UnitType[]).filter((u) => here[u] > 0 && !(c.mode === 'air' && u === 'tank'));
  useTick(true, 500);
  const go = async () => {
    setBusy(true);
    const ok = await act('advance', sel);
    setBusy(false);
    if (ok) sound.play('place');
  };
  return (
    <div className="advance-box">
      <div className="row" style={{ marginBottom: 4 }}>
        <b className="grow">Avancer vers {theName(c.to)}</b>
        <span className="mono small muted">{Math.ceil(timeLeft(g.turn?.timer) / 1000)} s</span>
      </div>
      {types.map((u) => (
        <div className="line" key={u}>
          <UnitIcon type={u} leader={c.attacker} size={26} />
          <div className="what">
            <b>{UNIT_NAMES[u].many[0].toUpperCase() + UNIT_NAMES[u].many.slice(1)}</b>
            <span className="s">{here[u]} sur place</span>
          </div>
          <Stepper value={sel[u]} max={here[u]} onChange={(n) => setSel({ ...sel, [u]: n })} />
        </div>
      ))}
      {c.mode === 'air' && <p className="small muted" style={{ margin: '4px 0' }}>Par les airs : {PLANE_CARRY} fantassins par avion, pas de chars.</p>}
      <p className={`status${err ? ' bad' : ''}`}>{err ?? `Force ${value(sel)} avance, au moins une troupe reste.`}</p>
      <button className="btn primary block" disabled={!!err || busy} onClick={go}>Avancer</button>
    </div>
  );
}
