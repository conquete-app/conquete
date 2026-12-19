// Salon : code à partager, joueurs, choix des dirigeants, lancement.
import { useState } from 'react';
import type { LeaderId } from '../../shared/types';
import { LEADERS, LEADER_IDS, MIN_PLAYERS } from '../../shared/constants';
import { flash, store, useApp } from '../store';
import { emit, leaveRoom } from '../net';
import { Emblem, Icon, COLORS } from '../icons';
import { needsMotionPermission, requestMotion } from '../shake';

export function Lobby() {
  const room = useApp((s) => s.room)!;
  const motion = useApp((s) => s.motion);
  const [copied, setCopied] = useState(false);
  const me = room.members.find((m) => m.id === room.you);
  const players = room.members.filter((m) => m.leader);
  const canStart = players.length >= MIN_PLAYERS;
  const link = `${location.origin}/?code=${room.code}`;

  const pick = async (l: LeaderId) => {
    const res = await emit('lobby:pick', { leader: me?.leader === l ? null : l });
    if (!res.ok) flash(res.error);
  };
  const start = async () => {
    const res = await emit('lobby:start');
    if (!res.ok) flash(res.error);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      flash('Copie impossible : dicte le code à tes amis.');
    }
  };
  const share = async () => {
    const text = `Rejoins ma partie de Conquête ! Code : ${room.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Conquête', text, url: link });
      } catch { /* partage annulé */ }
    } else {
      await copy();
    }
  };

  return (
    <div className="app">
      <div className="screen">
        <div className="screen-head">
          <button className="icon-btn" onClick={() => void leaveRoom()} aria-label="Quitter le salon">
            <Icon name="back" />
          </button>
          <h2>Salon</h2>
          <button className="icon-btn" onClick={() => store.set({ overlay: 'manual' })} aria-label="Manuel">
            <Icon name="book" />
          </button>
        </div>

        <div className="lobby-code">
          <span className="label" style={{ marginBottom: 2 }}>Code de la partie</span>
          <div className="code">{room.code}</div>
          <div className="row">
            <button className="btn small" onClick={copy}>
              <span className="row"><Icon name={copied ? 'check' : 'copy'} size={16} /> {copied ? 'Copié' : 'Copier'}</span>
            </button>
            <button className="btn small" onClick={share}>
              <span className="row"><Icon name="share" size={16} /> Partager</span>
            </button>
          </div>
        </div>

        <div className="members">
          {room.members.map((m) => (
            <div className="member" key={m.id}>
              <span className={m.connected ? 'dot' : 'dot off'} />
              {m.leader ? <Emblem leader={m.leader} size={22} /> : <span style={{ width: 22 }} />}
              <span className="name">
                {m.name}
                {m.id === room.you && <span className="muted"> (toi)</span>}
              </span>
              {m.isHost && <span className="tag">Créateur</span>}
              <span className="small muted">{m.leader ? LEADERS[m.leader].leader : 'spectateur'}</span>
            </div>
          ))}
          {room.members.length < 4 && (
            <div className="member muted small" style={{ borderBottom: 'none' }}>
              En attente d'amis… ({room.members.length}/4)
            </div>
          )}
        </div>

        <span className="label">Choisis ton dirigeant</span>
        <div className="leaders">
          {LEADER_IDS.map((l) => {
            const info = LEADERS[l];
            const owner = room.members.find((m) => m.leader === l);
            const mine = owner?.id === room.you;
            return (
              <button
                key={l}
                className={`leader-card${mine ? ' mine' : ''}${owner && !mine ? ' taken' : ''}`}
                onClick={() => pick(l)}
                disabled={!!owner && !mine}
              >
                <span className="band" style={{ background: COLORS[l] }} />
                <span className="row" style={{ marginTop: 4 }}>
                  <Emblem leader={l} size={30} />
                  <span className="lname">{info.leader}</span>
                </span>
                <span className="info">{info.country}</span>
                <span className="who">{owner ? (mine ? 'Ton choix' : `Pris par ${owner.name}`) : 'Libre'}</span>
              </button>
            );
          })}
        </div>
        {!me?.leader && (
          <p className="small muted" style={{ margin: '8px 0 0' }}>
            Sans dirigeant, tu regarderas la partie sans jouer. Les dirigeants absents restent neutres.
          </p>
        )}

        {needsMotionPermission() && (
          <div className="notice">
            <Icon name="phone" />
            <span className="grow">Les dés se lancent en secouant le téléphone : autorise les capteurs de mouvement.</span>
            <button className="btn small" onClick={() => void requestMotion()}>Autoriser</button>
          </div>
        )}
        {motion === 'denied' && (
          <div className="notice">
            <Icon name="dice" />
            <span>Capteurs refusés : tu lanceras les dés avec un bouton. (Réglages de Safari pour changer d'avis.)</span>
          </div>
        )}

        <div className="grow" style={{ minHeight: 18 }} />
        <div className="sticky-foot">
          {me?.isHost ? (
            <>
              <button className="btn primary block" disabled={!canStart} onClick={start}>
                Lancer la partie
              </button>
              {!canStart && <p className="small muted center" style={{ margin: '8px 0 0' }}>Il faut au moins 2 joueurs avec un dirigeant.</p>}
            </>
          ) : (
            <p className="center muted" style={{ margin: '6px 0' }}>
              <i>En attente du lancement par {room.members.find((m) => m.isHost)?.name ?? 'le créateur'}…</i>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
