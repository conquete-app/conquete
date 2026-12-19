// Carte SVG : un tracé par territoire, glisser pour se déplacer, pincer pour zoomer
// (×1 à ×4), double-toucher la mer pour recentrer. Les pastilles gardent une
// taille lisible à l'écran quel que soit le zoom.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GameState, LeaderId, Troops, UnitType } from '../../shared/types';
import { TERRITORY_IDS, TERR } from '../../shared/map/graph';
import { value } from '../../shared/engine/troops';
import geoRaw from '../map/geo.json';
import { MapSymbols, colorOf } from '../icons';

interface GeoTerritory {
  d: string;
  label: [number, number];
  sea: [number, number] | null;
  city: [number, number] | null;
}
interface Geo {
  width: number;
  height: number;
  territories: Record<string, GeoTerritory>;
  decor: Array<{ id: string; name: string; d: string }>;
  straits: Array<{ a: string; b: string; name: string; wrap?: boolean; lines: Array<Array<[number, number]>> }>;
  lakes: string[];
}

const geo = geoRaw as unknown as Geo;
const W = geo.width;
const H = geo.height;
const MIN_Z = 1;
const MAX_Z = 4;
const LAKES_D = geo.lakes.join(' ');

/** Distance (unités de carte) à la pastille voisine la plus proche : sert à n'afficher un nom que s'il a la place. */
const NEAREST: Record<string, number> = Object.fromEntries(
  TERRITORY_IDS.map((a) => {
    const [ax, ay] = geo.territories[a].label;
    let best = Infinity;
    for (const b of TERRITORY_IDS) {
      if (a === b) continue;
      const [bx, by] = geo.territories[b].label;
      best = Math.min(best, Math.hypot(ax - bx, ay - by));
    }
    return [a, best];
  }),
);

export type Highlight = 'move' | 'place' | 'attack' | 'sea' | 'source' | 'sel';

export interface MapProps {
  g: GameState;
  /** Surbrillances par territoire. */
  hl: Record<string, Highlight>;
  /** Camps dont les navires sont des cibles (bataille navale). */
  shipTargets: LeaderId[];
  onTap: (id: string | null) => void;
  onShipTap?: (owner: LeaderId, at: string) => void;
  /** Territoire où revenir (capitale du joueur). */
  home: string | null;
  /** Demande de recentrage : change `key` pour déclencher. */
  focus?: { key: number; id: string; z?: number } | null;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

interface View {
  cx: number;
  cy: number;
  z: number;
}

interface ShipGroup {
  key: string;
  owner: LeaderId;
  at: string;
  count: number;
  x: number;
  y: number;
}

export function MapView({ g, hl, shipTargets, onTap, onShipTap, home, focus }: MapProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useRef({ w: 0, h: 0 });
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const startAt = home ? geo.territories[home]?.label : null;
  const view = useRef<View>({ cx: startAt?.[0] ?? W * 0.5, cy: startAt?.[1] ?? H * 0.4, z: home ? 2.2 : 1.4 });
  const [z, setZ] = useState(view.current.z);
  const zFrame = useRef(0);
  const anim = useRef(0);

  const scale = (zz = view.current.z) => (zz * size.current.h) / H;

  const apply = useCallback(() => {
    const svg = svgRef.current;
    const { w, h } = size.current;
    if (!svg || !w || !h) return;
    const v = view.current;
    v.z = clamp(v.z, MIN_Z, MAX_Z);
    const s = (v.z * h) / H;
    const vw = w / s;
    const vh = h / s;
    v.cx = vw >= W ? W / 2 : clamp(v.cx, vw / 2, W - vw / 2);
    v.cy = vh >= H ? H / 2 : clamp(v.cy, vh / 2, H - vh / 2);
    svg.setAttribute('viewBox', `${(v.cx - vw / 2).toFixed(2)} ${(v.cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`);
    if (!zFrame.current) {
      zFrame.current = requestAnimationFrame(() => {
        zFrame.current = 0;
        setZ((old) => (Math.abs(old - view.current.z) > 0.004 ? view.current.z : old));
      });
    }
  }, []);

  // Taille du conteneur.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width === size.current.w && r.height === size.current.h) return;
      size.current = { w: r.width, h: r.height };
      setDims({ w: r.width, h: r.height });
      apply();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [apply]);

  const stopAnim = () => {
    if (anim.current) cancelAnimationFrame(anim.current);
    anim.current = 0;
  };

  const animateTo = useCallback(
    (cx: number, cy: number, zz: number, ms = 380) => {
      stopAnim();
      const from = { ...view.current };
      const t0 = performance.now();
      const step = (t: number) => {
        const k = easeOut(Math.min(1, (t - t0) / ms));
        view.current.cx = from.cx + (cx - from.cx) * k;
        view.current.cy = from.cy + (cy - from.cy) * k;
        view.current.z = from.z + (zz - from.z) * k;
        apply();
        anim.current = k < 1 ? requestAnimationFrame(step) : 0;
      };
      anim.current = requestAnimationFrame(step);
    },
    [apply],
  );

  const recenter = useCallback(() => {
    const at = home ? geo.territories[home]?.label : null;
    if (at) animateTo(at[0], at[1], Math.max(2.2, view.current.z));
    else animateTo(W / 2, H / 2, 1);
  }, [home, animateTo]);

  useEffect(() => {
    if (!focus) return;
    const at = geo.territories[focus.id]?.label;
    if (at) animateTo(at[0], at[1], focus.z ?? Math.max(view.current.z, 2));
  }, [focus?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Gestes ----------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<
    | null
    | { kind: 'pan'; x0: number; y0: number; cx0: number; cy0: number; t0: number; moved: boolean; samples: Array<{ t: number; x: number; y: number }> }
    | { kind: 'pinch'; d0: number; z0: number; px: number; py: number }
  >(null);
  const lastSeaTap = useRef(0);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toMap = (p: { x: number; y: number }) => {
    const s = scale();
    return { x: view.current.cx + (p.x - size.current.w / 2) / s, y: view.current.cy + (p.y - size.current.h / 2) / s };
  };

  const shipGroupsRef = useRef<ShipGroup[]>([]);
  const targetsRef = useRef(shipTargets);
  targetsRef.current = shipTargets;

  const hitTest = (clientX: number, clientY: number): { ship?: ShipGroup; id?: string | null } => {
    const p = local({ clientX, clientY });
    const m = toMap(p);
    const s = scale();
    if (onShipTap) {
      let best: ShipGroup | undefined;
      let bd = 20;
      for (const sg of shipGroupsRef.current) {
        const d = Math.hypot(sg.x - m.x, sg.y - m.y) * s;
        if (d < bd) {
          bd = d;
          best = sg;
        }
      }
      if (best) return { ship: best };
    }
    let bestId: string | null = null;
    let bd = Infinity;
    for (const id of TERRITORY_IDS) {
      const [lx, ly] = geo.territories[id].label;
      const d = Math.hypot(lx - m.x, ly - m.y) * s;
      if (d < bd) {
        bd = d;
        bestId = id;
      }
    }
    if (bestId && bd <= 22) return { id: bestId };
    const el = document.elementFromPoint(clientX, clientY);
    const id = el?.getAttribute?.('data-id');
    return { id: id && TERR[id] ? id : null };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    stopAnim();
    wrapRef.current?.setPointerCapture?.(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 1) {
      gesture.current = { kind: 'pan', x0: p.x, y0: p.y, cx0: view.current.cx, cy0: view.current.cy, t0: performance.now(), moved: false, samples: [{ t: performance.now(), x: p.x, y: p.y }] };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const mp = toMap(mid);
      gesture.current = { kind: 'pinch', d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), z0: view.current.z, px: mp.x, py: mp.y };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const gs = gesture.current;
    if (!gs) return;
    if (gs.kind === 'pan') {
      const dx = p.x - gs.x0;
      const dy = p.y - gs.y0;
      if (!gs.moved && Math.hypot(dx, dy) > 7) gs.moved = true;
      if (!gs.moved) return;
      const s = scale();
      view.current.cx = gs.cx0 - dx / s;
      view.current.cy = gs.cy0 - dy / s;
      const t = performance.now();
      gs.samples.push({ t, x: p.x, y: p.y });
      while (gs.samples.length > 2 && t - gs.samples[0].t > 90) gs.samples.shift();
      apply();
    } else if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      view.current.z = clamp((gs.z0 * d) / gs.d0, MIN_Z, MAX_Z);
      const s = scale();
      view.current.cx = gs.px - (mid.x - size.current.w / 2) / s;
      view.current.cy = gs.py - (mid.y - size.current.h / 2) / s;
      apply();
    }
  };

  const endPointer = (e: React.PointerEvent, cancelled: boolean) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const gs = gesture.current;
    if (gs?.kind === 'pinch') {
      // On continue en glissant avec le doigt restant, sans déclencher de toucher.
      const rest = [...pointers.current.values()][0];
      gesture.current = rest
        ? { kind: 'pan', x0: rest.x, y0: rest.y, cx0: view.current.cx, cy0: view.current.cy, t0: performance.now(), moved: true, samples: [] }
        : null;
      return;
    }
    if (!gs || pointers.current.size > 0) return;
    gesture.current = null;
    if (cancelled) return;
    if (!gs.moved) {
      if (performance.now() - gs.t0 > 650) return;
      const hit = hitTest(e.clientX, e.clientY);
      if (hit.ship) {
        onShipTap?.(hit.ship.owner, hit.ship.at);
        return;
      }
      if (!hit.id) {
        const now = performance.now();
        if (now - lastSeaTap.current < 380) {
          lastSeaTap.current = 0;
          recenter();
        } else {
          lastSeaTap.current = now;
        }
      }
      onTap(hit.id ?? null);
      return;
    }
    // Élan après un glissé.
    const smp = gs.samples;
    if (smp.length >= 2) {
      const a = smp[0];
      const b = smp[smp.length - 1];
      const dt = Math.max(1, b.t - a.t);
      let vx = (b.x - a.x) / dt;
      let vy = (b.y - a.y) / dt;
      if (performance.now() - b.t < 60 && Math.hypot(vx, vy) > 0.25) {
        let last = performance.now();
        const step = (t: number) => {
          const dtt = Math.min(40, t - last);
          last = t;
          const s = scale();
          view.current.cx -= (vx * dtt) / s;
          view.current.cy -= (vy * dtt) / s;
          const f = Math.pow(0.94, dtt / 16);
          vx *= f;
          vy *= f;
          apply();
          anim.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
        };
        anim.current = requestAnimationFrame(step);
      }
    }
  };

  // Molette (ordinateur) : zoom autour du pointeur.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopAnim();
      const p = local(e);
      const before = toMap(p);
      view.current.z = clamp(view.current.z * Math.exp(-e.deltaY * 0.0022), MIN_Z, MAX_Z);
      const s = scale();
      view.current.cx = before.x - (p.x - size.current.w / 2) / s;
      view.current.cy = before.y - (p.y - size.current.h / 2) / s;
      apply();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [apply]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    stopAnim();
    if (zFrame.current) cancelAnimationFrame(zFrame.current);
  }, []);

  // ---------- Rendu ----------
  const s = dims.h ? (z * dims.h) / H : 1;
  const owners = TERRITORY_IDS.map((id) => g.territories[id]?.owner ?? '-').join(',');

  const ships = useMemo(() => {
    const groups = new Map<string, { owner: LeaderId; at: string; count: number }>();
    for (const sh of g.ships) {
      const key = `${sh.at}|${sh.owner}`;
      const cur = groups.get(key);
      if (cur) cur.count++;
      else groups.set(key, { owner: sh.owner, at: sh.at, count: 1 });
    }
    const byAt = new Map<string, Array<{ owner: LeaderId; at: string; count: number }>>();
    for (const grp of groups.values()) {
      if (!byAt.has(grp.at)) byAt.set(grp.at, []);
      byAt.get(grp.at)!.push(grp);
    }
    const res: ShipGroup[] = [];
    for (const [at, list] of byAt) {
      const t = geo.territories[at];
      if (!t?.sea) continue;
      let [x, y] = t.sea;
      // Écarte l'icône de la pastille si elles se chevauchent.
      const [lx, ly] = t.label;
      const dist = Math.hypot(x - lx, y - ly) * s;
      if (dist < 28) {
        const dx = dist > 0.01 ? (x - lx) / Math.hypot(x - lx, y - ly) : 0;
        const dy = dist > 0.01 ? (y - ly) / Math.hypot(x - lx, y - ly) : 1;
        x = lx + (dx * 28) / s;
        y = ly + (dy * 28) / s;
      }
      list.sort((a, b) => a.owner.localeCompare(b.owner));
      list.forEach((grp, i) => {
        const off = (i - (list.length - 1) / 2) * (24 / s);
        res.push({ key: `${at}|${grp.owner}`, owner: grp.owner, at, count: grp.count, x: x + off, y });
      });
    }
    return res;
  }, [g.ships, s]);
  shipGroupsRef.current = ships;

  const cls = `map${z >= 2.3 ? ' detail' : ''}`;

  return (
    <div
      ref={wrapRef}
      className="map-wrap"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endPointer(e, false)}
      onPointerCancel={(e) => endPointer(e, true)}
    >
      <svg ref={svgRef} className={cls} xmlns="http://www.w3.org/2000/svg">
        <MapSymbols />
        <Grid />
        <TerritoryLayer owners={owners} />
        <rect x="0" y="0" width={W} height={H} fill="none" stroke="#2B2A26" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
        <g>
          {Object.entries(hl).map(([id, kind]) => {
            const t = geo.territories[id];
            return t ? <path key={id} d={t.d} className={`hl ${kind}`} /> : null;
          })}
        </g>
        <path d={LAKES_D} className="lake" />
        <g>
          {geo.straits.map((st) =>
            st.lines.map((ln, i) => (
              <line key={`${st.a}-${st.b}-${i}`} className="strait" x1={ln[0][0]} y1={ln[0][1]} x2={ln[1][0]} y2={ln[1][1]} />
            )),
          )}
        </g>
        <g className="ships" style={{ pointerEvents: 'none' }}>
          {ships.map((sg) => {
            const size = 26 / s;
            const target = shipTargets.includes(sg.owner);
            return (
              <g key={sg.key} transform={`translate(${sg.x} ${sg.y})`}>
                {target && <circle r={17 / s} className="ship-target" vectorEffect="non-scaling-stroke" />}
                <use href={`#u-${sg.owner}-ship`} x={-size / 2} y={-size / 2} width={size} height={size} />
                {sg.count > 1 && (
                  <g transform={`translate(${11 / s} ${-9 / s}) scale(${1 / s})`}>
                    <circle r="7.5" fill="#2B2A26" />
                    <text textAnchor="middle" dy="3.4" fontSize="10" fill="#F2E8D5">{sg.count}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
        <Badges g={g} z={z} s={s} />
      </svg>
      <button
        className="map-fab"
        aria-label="Recentrer sur ma capitale"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={recenter}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="12" r="6.5" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
          <path d="M12 2.5 V5.5 M12 18.5 V21.5 M2.5 12 H5.5 M18.5 12 H21.5" />
        </svg>
      </button>
    </div>
  );
}

const Grid = memo(function Grid() {
  const lines = [];
  for (let x = 120; x < W; x += 120) lines.push(<line key={`x${x}`} x1={x} y1={0} x2={x} y2={H} vectorEffect="non-scaling-stroke" />);
  for (let y = 120; y < H; y += 120) lines.push(<line key={`y${y}`} x1={0} y1={y} x2={W} y2={y} vectorEffect="non-scaling-stroke" />);
  return (
    <g stroke="#2B2A26" strokeOpacity="0.07" strokeWidth="1" style={{ pointerEvents: 'none' }}>
      {lines}
    </g>
  );
});

/** Couche des territoires : ne se redessine que si un propriétaire change. */
const TerritoryLayer = memo(function TerritoryLayer({ owners }: { owners: string }) {
  const list = owners.split(',');
  return (
    <g>
      {TERRITORY_IDS.map((id, i) => {
        const o = list[i];
        return <path key={id} d={geo.territories[id].d} data-id={id} className="terr" fill={colorOf(o === '-' ? null : (o as LeaderId))} />;
      })}
      {geo.decor.map((d) => (
        <path key={d.id} d={d.d} className="decor" />
      ))}
    </g>
  );
});

const UNIT_ORDER: UnitType[] = ['inf', 'tank', 'plane'];

function Badges({ g, z, s }: { g: GameState; z: number; s: number }) {
  const rpx = clamp(4 + 3.2 * z, 7.5, 16);
  const k = rpx / 10 / s;
  // Taille du nom plafonnée à ~11,5 px à l'écran.
  const nameSize = Math.min(9.5, 115 / rpx);
  const namePx = (nameSize * rpx) / 10;
  return (
    <g className="badges" style={{ pointerEvents: 'none' }}>
      {TERRITORY_IDS.map((id) => {
        const t = g.territories[id];
        const gt = geo.territories[id];
        if (!t || !gt) return null;
        const width = TERR[id].name.length * 0.55 * namePx;
        const named = z >= 1.5 && (z >= 3.7 || NEAREST[id] * s >= Math.max(58, width * 0.62 + 16));
        return <Badge key={id} id={id} x={gt.label[0]} y={gt.label[1]} k={k} owner={t.owner} troops={t.troops} named={named} nameSize={nameSize} />;
      })}
    </g>
  );
}

const Badge = memo(function Badge({
  id, x, y, k, owner, troops, named, nameSize,
}: {
  id: string; x: number; y: number; k: number; owner: LeaderId | null; troops: Troops; named: boolean; nameSize: number;
}) {
  const v = value(troops);
  const cap = !!TERR[id].capital;
  const digits = String(v).length;
  const textW = digits * 7.2;
  const starW = cap ? 10 : 0;
  const w = Math.max(18, 8 + textW + starW);
  const stroke = owner ? colorOf(owner) : '#8C8676';
  const faction = owner ?? 'neutral';
  const items = UNIT_ORDER.filter((u) => troops[u] > 0);
  const itemW = items.map((u) => 13 + String(troops[u]).length * 5.6 + 3);
  const rowW = itemW.reduce((a, b) => a + b, 0) + 4;
  let cursor = -rowW / 2 + 2;
  return (
    <g className={`badge${v === 0 ? ' dim' : ''}`} transform={`translate(${x} ${y}) scale(${k})`}>
      {named && <text className="tname" y={-13} textAnchor="middle" fontSize={nameSize}>{TERR[id].name}</text>}
      <rect x={-w / 2} y={-9} width={w} height={18} rx={9} fill="#F7F0E1" stroke={stroke} strokeWidth={owner ? 2.6 : 1.4} />
      {cap && (
        <path
          transform={`translate(${-w / 2 + 9} 0) scale(0.62)`}
          d="M0 -8 L2.35 -3.2 L7.6 -2.5 L3.8 1.2 L4.7 6.5 L0 4 L-4.7 6.5 L-3.8 1.2 L-7.6 -2.5 L-2.35 -3.2 Z"
          fill="#2B2A26"
        />
      )}
      <text x={starW / 2} textAnchor="middle" dy="4.1" fontSize="11.5" fill="#2B2A26">{v}</text>
      {items.length > 0 && (
        <g className="detail">
          <rect x={-rowW / 2} y={11} width={rowW} height={14} rx={3} fill="#F7F0E1" stroke="#8C8676" strokeWidth={0.8} />
          {items.map((u, i) => {
            const x0 = cursor;
            cursor += itemW[i];
            return (
              <g key={u}>
                <use href={`#u-${faction}-${u}`} x={x0} y={12.2} width={11.5} height={11.5} />
                <text x={x0 + 13} y={21.6} fontSize="8.6" fill="#2B2A26">{troops[u]}</text>
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
});
