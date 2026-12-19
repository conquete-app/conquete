// Barre du haut (joueur actif, chrono, argent) et bandeau des joueurs.
import { useEffect, useRef, useState } from 'react';
import type { GameState, LeaderId, Timer } from '../../shared/types';
import { LEADERS, PLACEMENT_MS, TURN_MS } from '../../shared/constants';
import { incomeOf, territoriesOf } from '../../shared/engine';
import { useApp } from '../store';
import { sound } from '../audio';
import { Emblem, Icon } from '../icons';
import { timeLeft } from './hooks';

export function Chrono({ timer, total, mine }: { timer: Timer | null; total: number; mine: boolean }) {
  const [ms, setMs] = useState(() => timeLeft(timer));
  const lastSec = useRef(-1);
  const running = !!timer && timer.since !== null;
  useEffect(() => {
    let raf = 0;
    let shown = -1;
    const loop = () => {
      const left = timeLeft(timer);
      if (Math.abs(left - shown) > 40 || left === 0) {
        shown = left;
        setMs(left);
      }
      const sec = Math.ceil(left / 1000);
      if (mine && running && sec !== lastSec.current && sec <= 10 && sec > 0 && lastSec.current !== -1) sound.play('tick');
      lastSec.current = sec;
      if (running && left > 0) raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [timer?.ms, timer?.since, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!timer) return <div className="chrono" />;
  const C = 2 * Math.PI * 19;
  const frac = Math.max(0, Math.min(1, ms / total));
  const low = ms < 10_000;
  return (
    <div className={`chrono${low ? ' low' : ''}${running ? '' : ' frozen'}`} role="timer" aria-label={`${Math.ceil(ms / 1000)} secondes`}>
      <svg viewBox="0 0 46 46" width="46" height="46">
        <circle cx="23" cy="23" r="19" fill="none" stroke="rgba(43,42,38,0.15)" strokeWidth="3.5" />
        <circle
          cx="23"
          cy="23"
          r="19"
          fill="none"
          stroke={low ? '#B23A2B' : '#2B2A26'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - frac)}
        />
      </svg>
      <span className="num">{Math.ceil(ms / 1000)}</span>
    </div>
  );
}

export function TopBar({ g, me, onMenu }: { g: GameState; me: LeaderId | null; onMenu: () => void }) {
  const myPlayer = me ? g.players[me] : undefined;
  const active = myPlayer?.status === 'active';
  let lead: string;
  let sub: string;
  let emblem: LeaderId | null = null;
  let timer: Timer | null = null;
  let total = TURN_MS;
  if (g.phase === 'turn' && g.current) {
    emblem = g.current;
    lead = LEADERS[g.current].leader;
    sub = g.current === me ? 'À toi de jouer' : `${g.players[g.current]?.name ?? ''} · manche ${g.round}`;
    timer = g.turn?.timer ?? null;
  } else if (g.phase === 'placement') {
    lead = 'Placement';
    sub = `Fin de la manche ${g.round}`;
    timer = g.placement?.timer ?? null;
    total = PLACEMENT_MS;
  } else {
    lead = 'Fin';
    sub = `${g.round} manche${g.round > 1 ? 's' : ''}`;
  }
  const mine = g.phase === 'turn' ? g.current === me : g.phase === 'placement' && active && !g.placement?.ready.includes(me!);

  return (
    <div className="topbar">
      <button className="icon-btn" onClick={onMenu} aria-label="Menu">
        <Icon name="menu" />
      </button>
      <div className="active-player">
        {emblem ? <Emblem leader={emblem} size={30} /> : <Icon name="flag" size={26} />}
        <div className="who">
          <div className="lead">{lead}</div>
          <div className="sub">{sub}</div>
        </div>
      </div>
      <Chrono timer={timer} total={total} mine={!!mine} />
      <div className="money">
        {myPlayer && active ? (
          <>
            <div className="amount">{myPlayer.money.toLocaleString('fr-FR')}</div>
            <div className="cur">{myPlayer.money >= 2 ? LEADERS[me!].currencyPlural : LEADERS[me!].currency}</div>
            <div className="inc">+{incomeOf(g, me!).toLocaleString('fr-FR')} / manche</div>
          </>
        ) : (
          <div className="cur">{myPlayer ? (myPlayer.status === 'eliminated' ? 'Éliminé' : 'Rendu') : 'Spectateur'}</div>
        )}
      </div>
    </div>
  );
}

export function PlayerStrip({ g, me }: { g: GameState; me: LeaderId | null }) {
  const emojis = useApp((s) => s.emojis);
  return (
    <div className="strip">
      {g.order.map((l) => {
        const p = g.players[l]!;
        const out = p.status !== 'active';
        const count = territoriesOf(g, l).length;
        const ready = g.phase === 'placement' && g.placement?.ready.includes(l);
        return (
          <div
            key={l}
            className={`chip${g.current === l ? ' current' : ''}${out ? ' out' : ''}${l === me ? ' me' : ''}`}
            title={p.name}
          >
            <Emblem leader={l} size={18} />
            <span className="nm">{LEADERS[l].leader}</span>
            <span className="cnt">{out ? '' : count}</span>
            {!p.connected && !out && <span className="off" title="Déconnecté" />}
            {ready && <Icon name="check" size={13} style={{ color: 'var(--ok)' }} />}
            {emojis
              .filter((e) => e.from === p.memberId)
              .map((e) => (
                <span className="emoji-pop" key={e.key}>{e.emoji}</span>
              ))}
          </div>
        );
      })}
    </div>
  );
}
