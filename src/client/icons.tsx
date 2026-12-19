// Icônes dessinées à la main : emblèmes sobres, silhouettes d'unités propres à
// chaque camp, pictogrammes d'interface. Aucun symbole politique interdit.
import type { CSSProperties, ReactNode } from 'react';
import type { BuyType, LeaderId } from '../shared/types';

const INK = '#2B2A26';
const PAPER = '#F2E8D5';
const SKIN = '#E6D9BE';
export const NEUTRAL = '#D9C9A8';
export const COLORS: Record<LeaderId, string> = { de: '#6B7378', su: '#A63D32', it: '#7E8F6A', jp: '#C08A2E' };
export const colorOf = (l: LeaderId | null | undefined) => (l ? COLORS[l] : NEUTRAL);

type Faction = LeaderId | 'neutral';

// ---------- Emblèmes ----------

function EmblemShapes({ leader }: { leader: Faction }) {
  switch (leader) {
    case 'de':
      // Écu gris et aigle stylisé (simple, sans aucun autre symbole).
      return (
        <g>
          <path d="M6 5 H34 V19 C34 28 27.5 33.5 20 36.5 C12.5 33.5 6 28 6 19 Z" fill={COLORS.de} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <g fill={PAPER}>
            <path d="M20 11.2 C21.6 11.2 22.4 12.3 22.3 13.6 L24.2 14.4 L22.1 15 L21.8 17.2 L29.5 12.6 L27.8 16.2 L30 16 L26.6 19.2 L28.2 19.6 L23.2 22.2 L22 24.2 L24.6 28.2 L21.4 26.6 L20 29.4 L18.6 26.6 L15.4 28.2 L18 24.2 L16.8 22.2 L11.8 19.6 L13.4 19.2 L10 16 L12.2 16.2 L10.5 12.6 L18.2 17.2 L17.9 15 L17.7 13.6 C17.6 12.3 18.4 11.2 20 11.2 Z" />
          </g>
        </g>
      );
    case 'su':
      return (
        <g>
          <circle cx="20" cy="20" r="16.5" fill={PAPER} stroke={INK} strokeWidth="1.6" />
          <path d="M20 6.5 L23.3 15.6 L33 15.9 L25.4 21.8 L28.1 31.1 L20 25.6 L11.9 31.1 L14.6 21.8 L7 15.9 L16.7 15.6 Z" fill={COLORS.su} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
        </g>
      );
    case 'it':
      return (
        <g>
          <circle cx="20" cy="20" r="16.5" fill="#3F7A4A" stroke={INK} strokeWidth="1.6" />
          <circle cx="20" cy="20" r="11" fill="#F7F1E4" />
          <circle cx="20" cy="20" r="5.6" fill="#B23A2B" />
        </g>
      );
    case 'jp':
      return (
        <g>
          <rect x="4" y="8" width="32" height="24" rx="2" fill="#F7F1E4" stroke={INK} strokeWidth="1.6" />
          <circle cx="20" cy="20" r="7.2" fill="#B5302A" />
        </g>
      );
    default:
      return (
        <g>
          <path d="M6 5 H34 V19 C34 28 27.5 33.5 20 36.5 C12.5 33.5 6 28 6 19 Z" fill={NEUTRAL} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M6.2 15 H33.8 V20 H6.2 Z" fill="#C2B08B" />
        </g>
      );
  }
}

export function Emblem({ leader, size = 28, style }: { leader: LeaderId | null; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ flex: 'none', ...style }} aria-hidden="true">
      <EmblemShapes leader={leader ?? 'neutral'} />
    </svg>
  );
}

// ---------- Silhouettes d'unités ----------

const HELMETS: Record<Faction, ReactNode> = {
  // Casque à jupe évasée.
  de: <path d="M6.8 16.2 C7.6 15.1 9.1 14.7 9.7 13.2 C10.1 8.6 12.7 6 16 6 C19.3 6 21.9 8.6 22.3 13.2 C22.9 14.7 24.4 15.1 25.2 16.2 Z" />,
  // Casque rond à bord fin.
  su: <path d="M9 14.6 C9 9.2 12 6 16 6 C20 6 23 9.2 23 14.6 L24.4 15.8 H7.6 Z" />,
  // Casque rond à petite visière et crête.
  it: (
    <g>
      <path d="M9.2 15.2 C9.2 9.4 12.2 6.2 16 6.2 C19.8 6.2 22.8 9.4 22.8 15.2 Z" />
      <path d="M8 15.2 H24 L23 16.4 H9 Z" />
      <path d="M15.2 4.8 H16.8 V9 H15.2 Z" />
    </g>
  ),
  // Casque avec couvre-nuque en tissu.
  jp: (
    <g>
      <path d="M9.6 14.2 C9.6 9.1 12.4 6.2 16 6.2 C19.6 6.2 22.4 9.1 22.4 14.2 Z" />
      <path d="M9.4 13.2 L8.2 20.4 L11.2 19.6 L11 14.2 Z" />
      <path d="M22.6 13.2 L23.8 20.4 L20.8 19.6 L21 14.2 Z" />
    </g>
  ),
  // Casque plat générique (neutres).
  neutral: <path d="M5.6 14.6 C7.6 13.8 9.4 13.6 10 13 C10.5 9.1 13 7.4 16 7.4 C19 7.4 21.5 9.1 22 13 C22.6 13.6 24.4 13.8 26.4 14.6 C22 15.8 10 15.8 5.6 14.6 Z" />,
};

const TURRETS: Record<Faction, { turret: string; barrel: [number, number] }> = {
  de: { turret: 'M10.6 16 V12.2 H20 L21.6 13.8 V16 Z', barrel: [21, 28] },
  su: { turret: 'M10.4 16 L12.2 11.8 H19 L21.6 16 Z', barrel: [20, 30.6] },
  it: { turret: 'M12 16 V12.8 H18.8 L20 16 Z', barrel: [19.4, 26] },
  jp: { turret: 'M11.4 16 C11.4 13 13.4 11.6 16 11.6 C18.6 11.6 20.6 13 20.6 16 Z', barrel: [20, 26.6] },
  neutral: { turret: 'M11 16 V12.6 H19.6 L20.8 16 Z', barrel: [20, 26] },
};

const WINGS: Record<Faction, string> = {
  de: 'M3 13.2 H29 V16.6 L17.8 17.6 H14.2 L3 16.6 Z',
  su: 'M2.4 14.6 L14.2 11.6 H17.8 L29.6 14.6 V16.6 L17.8 17.2 H14.2 L2.4 16.6 Z',
  it: 'M2.8 14 L14.2 11.8 H17.8 L29.2 14 V16.8 L17.8 17.6 H14.2 L2.8 16.8 Z',
  jp: 'M4.2 13 C2.2 13 2 16.8 4.2 16.8 L14.2 17.4 H17.8 L27.8 16.8 C30 16.8 29.8 13 27.8 13 L17.8 12 H14.2 Z',
  neutral: 'M3 14 L14.2 12 H17.8 L29 14 V16.6 L17.8 17.4 H14.2 L3 16.6 Z',
};

function UnitShapes({ type, faction }: { type: BuyType; faction: Faction }) {
  const fill = faction === 'neutral' ? NEUTRAL : COLORS[faction];
  const common = { stroke: INK, strokeWidth: 1.1, strokeLinejoin: 'round' as const };
  switch (type) {
    case 'inf':
      return (
        <g {...common}>
          <path d="M5 30 C5 23.2 10 20.6 16 20.6 C22 20.6 27 23.2 27 30 Z" fill={fill} />
          <circle cx="16" cy="15.6" r="4.6" fill={SKIN} />
          <g fill={fill}>{HELMETS[faction]}</g>
        </g>
      );
    case 'tank': {
      const t = TURRETS[faction];
      return (
        <g {...common}>
          <rect x={t.barrel[0]} y="13.2" width={t.barrel[1] - t.barrel[0]} height="1.6" fill={INK} strokeWidth="0.4" />
          <path d={t.turret} fill={fill} />
          <path d="M4 20 L6.2 16 H26 L28.6 20 Z" fill={fill} />
          <rect x="3" y="19.6" width="26" height="7.4" rx="3.7" fill="#3A3832" />
          {[7, 11.6, 16.2, 20.8, 25].map((x) => (
            <circle key={x} cx={x} cy="23.3" r="1.9" fill="#CDBF9F" strokeWidth="0.6" />
          ))}
        </g>
      );
    }
    case 'plane':
      return (
        <g {...common}>
          <path d={WINGS[faction]} fill={fill} />
          <path d="M11 24.6 H21 L20.4 27 H11.6 Z" fill={fill} />
          <path d="M16 3.2 C17.3 3.2 17.8 5 17.8 7 V24 L16 29.2 L14.2 24 V7 C14.2 5 14.7 3.2 16 3.2 Z" fill={fill} />
          <path d="M12.6 3.4 H19.4" strokeWidth="1.4" />
          {faction === 'jp' && <circle cx="8" cy="14.9" r="1.3" fill="#B5302A" strokeWidth="0" />}
          {faction === 'su' && <circle cx="8" cy="15.2" r="1.2" fill="#F2E8D5" strokeWidth="0.5" />}
        </g>
      );
    case 'ship':
      return (
        <g {...common}>
          {faction === 'jp' ? (
            <path d="M12.2 15 V9.6 H13.6 V7.2 H15.4 V9.6 H16.8 V15 Z" fill={fill} />
          ) : (
            <path d="M12.8 15 V10.6 H16.4 V15 Z" fill={fill} />
          )}
          <path d="M19.4 18.8 V13.2 H21.9 V18.8 Z" fill={fill} />
          {(faction === 'su' || faction === 'it') && <path d="M16.9 18.8 V14.2 H18.9 V18.8 Z" fill={fill} />}
          <path d="M9.6 18.8 V15 H19 V18.8 Z" fill={fill} />
          <rect x="23" y="16.8" width="5.6" height="1.2" fill={INK} strokeWidth="0.3" />
          <rect x="4.6" y="16.8" width="4.6" height="1.2" fill={INK} strokeWidth="0.3" />
          <path d="M1.6 18.8 H30.4 L27 25 H5.6 Z" fill={fill} />
          <path d="M3 27.4 Q6 26.2 9 27.4 T15 27.4 T21 27.4 T27 27.4" fill="none" strokeWidth="0.9" />
        </g>
      );
  }
}

export function UnitIcon({ type, leader, size = 22, style }: { type: BuyType; leader: LeaderId | null; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" style={{ flex: 'none', ...style }} aria-hidden="true">
      <UnitShapes type={type} faction={leader ?? 'neutral'} />
    </svg>
  );
}

/** Symboles réutilisables dans la carte SVG (<use href="#u-de-ship" />). */
export function MapSymbols() {
  const factions: Faction[] = ['de', 'su', 'it', 'jp', 'neutral'];
  const types: BuyType[] = ['inf', 'tank', 'plane', 'ship'];
  return (
    <defs>
      {factions.flatMap((f) =>
        types.map((t) => (
          <symbol key={`${f}-${t}`} id={`u-${f}-${t}`} viewBox="0 0 32 32">
            <UnitShapes type={t} faction={f} />
          </symbol>
        )),
      )}
      <symbol id="star" viewBox="-10 -10 20 20">
        <path d="M0 -8 L2.35 -3.2 L7.6 -2.5 L3.8 1.2 L4.7 6.5 L0 4 L-4.7 6.5 L-3.8 1.2 L-7.6 -2.5 L-2.35 -3.2 Z" fill={INK} stroke={PAPER} strokeWidth="1.6" strokeLinejoin="round" paintOrder="stroke" />
      </symbol>
      <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="#E9DFC9" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="#8C8676" strokeWidth="1.4" />
      </pattern>
    </defs>
  );
}

// ---------- Pictogrammes d'interface ----------

type IconName =
  | 'menu' | 'buy' | 'move' | 'attack' | 'pass' | 'emoji' | 'pause' | 'play' | 'close' | 'back' | 'share' | 'copy'
  | 'phone' | 'star' | 'check' | 'locate' | 'book' | 'settings' | 'exit' | 'flag' | 'dice' | 'sound' | 'music' | 'anchor';

const PATHS: Record<IconName, ReactNode> = {
  menu: <path d="M4 7 H20 M4 12 H20 M4 17 H20" />,
  buy: (
    <g>
      <ellipse cx="12" cy="6.5" rx="7" ry="2.8" />
      <path d="M5 6.5 V11.5 C5 13 8.1 14.3 12 14.3 C15.9 14.3 19 13 19 11.5 V6.5" />
      <path d="M5 11.5 V16.5 C5 18 8.1 19.3 12 19.3 C15.9 19.3 19 18 19 16.5 V11.5" />
    </g>
  ),
  move: (
    <g>
      <path d="M4 17 C7 9 13 7 19.5 8" strokeDasharray="2.4 2.2" />
      <path d="M16 4.6 L20 8 L16.4 11.8" />
    </g>
  ),
  attack: (
    <g>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2.5 V6 M12 18 V21.5 M2.5 12 H6 M18 12 H21.5" />
    </g>
  ),
  pass: (
    <g>
      <path d="M5 5.5 L14 12 L5 18.5 Z" />
      <path d="M18 5.5 V18.5" />
    </g>
  ),
  emoji: (
    <g>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.3 14 C9.4 16 14.6 16 15.7 14" />
      <path d="M9 9.6 V10.4 M15 9.6 V10.4" strokeWidth="2.2" />
    </g>
  ),
  pause: <path d="M9 5.5 V18.5 M15 5.5 V18.5" strokeWidth="2.6" />,
  play: <path d="M7 5 L19 12 L7 19 Z" />,
  close: <path d="M6 6 L18 18 M18 6 L6 18" />,
  back: <path d="M15 5 L8 12 L15 19" />,
  share: (
    <g>
      <path d="M12 3.5 V14.5 M8 7.5 L12 3.5 L16 7.5" />
      <path d="M7 10.5 H5.5 V20 H18.5 V10.5 H17" />
    </g>
  ),
  copy: (
    <g>
      <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" />
      <path d="M15.5 5.5 V4.5 H4.5 V15.5 H5.5" />
    </g>
  ),
  phone: (
    <g>
      <rect x="7" y="2.5" width="10" height="19" rx="2.4" />
      <path d="M10.5 18.5 H13.5" />
    </g>
  ),
  star: <path d="M12 3.5 L14.5 9 L20.3 9.5 L15.9 13.3 L17.3 19 L12 16 L6.7 19 L8.1 13.3 L3.7 9.5 L9.5 9 Z" />,
  check: <path d="M5 12.5 L10 17.5 L19 6.5" />,
  locate: (
    <g>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <path d="M12 2.5 V5.5 M12 18.5 V21.5 M2.5 12 H5.5 M18.5 12 H21.5" />
    </g>
  ),
  book: (
    <g>
      <path d="M12 6.5 C10 5 7 4.6 4 5 V18.5 C7 18.1 10 18.5 12 20 C14 18.5 17 18.1 20 18.5 V5 C17 4.6 14 5 12 6.5 Z" />
      <path d="M12 6.5 V20" />
    </g>
  ),
  settings: (
    <g>
      <path d="M4 7 H14 M18 7 H20 M4 17 H6 M10 17 H20" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </g>
  ),
  exit: (
    <g>
      <path d="M10 4.5 H5.5 V19.5 H10" />
      <path d="M10 12 H20 M16.5 8.5 L20 12 L16.5 15.5" />
    </g>
  ),
  flag: (
    <g>
      <path d="M6 21 V3.5" />
      <path d="M6 4.5 C9 3 11.5 6 14.5 5 C16.5 4.4 17.5 4 19 4 V12.5 C17.5 12.5 16.5 12.9 14.5 13.5 C11.5 14.5 9 11.5 6 13" />
    </g>
  ),
  dice: (
    <g>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" />
      <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </g>
  ),
  sound: (
    <g>
      <path d="M4 9.5 H7.5 L12 5.5 V18.5 L7.5 14.5 H4 Z" />
      <path d="M15.5 9 C16.6 10.5 16.6 13.5 15.5 15 M18 6.5 C20.4 9.5 20.4 14.5 18 17.5" />
    </g>
  ),
  music: (
    <g>
      <path d="M9 17.5 V5.5 L19 3.5 V15.5" />
      <circle cx="6.8" cy="17.5" r="2.3" />
      <circle cx="16.8" cy="15.5" r="2.3" />
    </g>
  ),
  anchor: (
    <g>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7 V20 M8 10.5 H16 M4.5 13 C5 17.5 8.5 20 12 20 C15.5 20 19 17.5 19.5 13" />
    </g>
  ),
};

export function Icon({ name, size = 24, style }: { name: IconName; size?: number; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ flex: 'none', ...style }}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

export type { IconName };
