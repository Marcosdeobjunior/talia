/*
 * As estradas do mapa-múndi que chegam a uma cidade, como braços que saem do
 * centro dela pelo mesmo traçado: é por eles que as ruas se ligam ao mapa.
 */
import type { Pt } from "./geom";
import { COLS, type Derived, type RouteType, type WorldMap } from "./worldgen";
import { roadLine } from "./worldRender";

export interface Approach {
  /** Em células do mapa, do centro da cidade para fora. */
  points: Pt[];
  width: number;
}

/** Largura de cada tipo de via, nas unidades do desenho de cidade. */
const WIDTH: Record<RouteType, number> = { principal: 8, estrada: 6, trilha: 4, maritima: 0 };

/** As estradas por terra do mapa (geradas e desenhadas), em células. */
export function landRoads(map: WorldMap, d: Derived): Approach[] {
  return merged(
    [
      ...d.roads.map((r) => ({ points: roadLine(r, d), width: WIDTH[r.type] })),
      ...(map.routes ?? []).map((r, k) => ({
        points: d.routes[k]?.points ?? r.points,
        width: WIDTH[r.type],
      })),
    ].filter((r) => r.width > 0 && r.points.length > 1),
  );
}

/** Distância (células) em que duas estradas são o mesmo caminho. */
const SAME = 0.3;

/**
 * Da mais larga à mais estreita, o trecho que corre quase em cima de outra
 * passa a segui-la: de perto seriam estradas paralelas a poucos quilômetros.
 */
export function merged(roads: readonly Approach[]): Approach[] {
  // os trechos já aceitos, por célula que atravessam
  const grid = new Map<string, [Pt, Pt][]>();
  const near = (p: Pt): Pt => {
    let best = p;
    let dist = SAME;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const [a, b] of grid.get(`${Math.floor(p[0]) + dx},${Math.floor(p[1]) + dy}`) ?? []) {
          const vx = b[0] - a[0];
          const vy = b[1] - a[1];
          const len = vx * vx + vy * vy;
          const t = len
            ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len))
            : 0;
          const q: Pt = [a[0] + vx * t, a[1] + vy * t];
          const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (d < dist) [best, dist] = [q, d];
        }
    return best;
  };
  return [...roads]
    .sort((a, b) => b.width - a.width)
    .map((road) => {
      const points = road.points.map(near);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]!;
        const b = points[i]!;
        for (let x = Math.floor(Math.min(a[0], b[0])); x <= Math.max(a[0], b[0]); x++)
          for (let y = Math.floor(Math.min(a[1], b[1])); y <= Math.max(a[1], b[1]); y++)
            (grid.get(`${x},${y}`) ?? grid.set(`${x},${y}`, []).get(`${x},${y}`)!).push([a, b]);
      }
      return { points, width: road.width };
    });
}

/** Até onde (células) uma estrada conta como passando pela cidade. */
const REACH = 1.2;
/** Os pontos colados ao centro saem, para a chegada não fazer cotovelos. */
const NEAR = 0.2;
/** Distância de outra cidade em que o braço para (ela desenha a própria chegada). */
const HAND_OFF = 0.3;

export function approaches(
  city: { x: number; y: number },
  roads: readonly { points: Pt[]; width: number }[],
  others: readonly { x: number; y: number }[],
): Approach[] {
  const out: Approach[] = [];
  const ranked = [...roads].sort((a, b) => b.width - a.width);
  for (const road of ranked) {
    let nearest = -1;
    let best = REACH;
    let turn = 0;
    road.points.forEach(([x, y], i) => {
      const around = Math.round((x - city.x) / COLS) * COLS;
      const d = Math.hypot(x - around - city.x, y - city.y);
      if (d < best) [best, nearest, turn] = [d, i, around];
    });
    if (nearest < 0) continue;
    for (const step of [-1, 1]) {
      const points: Pt[] = [];
      for (let i = nearest; i >= 0 && i < road.points.length; i += step) {
        const [x, y] = [road.points[i]![0] - turn, road.points[i]![1]];
        if (!points.length && Math.hypot(x - city.x, y - city.y) < NEAR) continue;
        if (others.some((o) => Math.hypot(x - o.x, y - o.y) < HAND_OFF)) break;
        points.push([x, y]);
      }
      if (!points.length) continue;
      const [fx, fy] = points[0]!;
      const repeated = out.some(
        (a) => Math.hypot(a.points[1]![0] - fx, a.points[1]![1] - fy) < HAND_OFF,
      );
      if (!repeated) out.push({ points: [[city.x, city.y], ...points], width: road.width });
    }
  }
  return out;
}
