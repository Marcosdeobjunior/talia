/* Onde uma via passa por cima da água: o tabuleiro da ponte, com um pouco de cada margem. */
import type { Pt } from "./geom";
import { COLS } from "./worldgen";

export interface Bridge {
  points: Pt[];
  width: number;
}

/** Passo das amostras ao longo da via e quanto a ponte entra em cada margem. */
const STEP = 2;
const BANK = 5;

export function bridgesOf(
  roads: readonly { points: Pt[]; width: number }[],
  over: (p: Pt) => boolean,
): Bridge[] {
  const out: Bridge[] = [];
  for (const road of roads) {
    // a via em amostras, uma a cada poucos passos
    const samples: Pt[] = [];
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]!;
      const b = road.points[i]!;
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
      for (let k = 0; k < steps; k++)
        samples.push([a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps]);
    }
    samples.push(road.points[road.points.length - 1]!);
    const wet = samples.map(over);
    const margin = Math.ceil(BANK / STEP);
    for (let i = 0; i < samples.length; i++) {
      if (!wet[i]) continue;
      let j = i;
      while (wet[j + 1]) j++;
      // só é ponte se sai de terra firme e chega a terra firme
      if (i > 0 && j < samples.length - 1)
        out.push({
          points: samples.slice(Math.max(0, i - margin), j + margin + 1),
          width: road.width + 3,
        });
      i = j;
    }
  }
  return out;
}

/**
 * As pontes das estradas num quadrado do mapa (`i`, `j`), em unidades de desenho
 * a partir do canto dele, com `per` unidades por célula. A água só é consultada
 * (até meia célula além das bordas) se alguma estrada passar ali, e cada ponte
 * fica no quadrado onde cai o meio dela. `perX` encurta o eixo leste–oeste (no
 * globo, longe do equador, uma célula é mais estreita).
 */
export function tileBridges(
  roads: readonly { points: Pt[]; width: number }[],
  i: number,
  j: number,
  per: number,
  water: () => (p: Pt) => boolean,
  perX = per,
): Bridge[] {
  const near: { points: Pt[]; width: number }[] = [];
  const size = [perX, per];
  for (const road of roads) {
    const turn = Math.round((road.points[0]![0] - i) / COLS) * COLS;
    const at = ([x, y]: Pt): Pt => [(x - turn - i) * perX, (y - j) * per];
    let run: Pt[] = [];
    for (let k = 1; k < road.points.length; k++) {
      const a = at(road.points[k - 1]!);
      const b = at(road.points[k]!);
      const inside = [0, 1].every(
        (axis) =>
          Math.max(a[axis]!, b[axis]!) >= -size[axis]! / 2 &&
          Math.min(a[axis]!, b[axis]!) <= size[axis]! * 1.5,
      );
      if (inside) {
        if (!run.length) run.push(a);
        run.push(b);
      } else if (run.length) {
        near.push({ points: run, width: road.width });
        run = [];
      }
    }
    if (run.length) near.push({ points: run, width: road.width });
  }
  if (!near.length) return [];
  return bridgesOf(near, water()).filter((bridge) => {
    const [x, y] = bridge.points[Math.floor(bridge.points.length / 2)]!;
    return x >= 0 && x < perX && y >= 0 && y < per;
  });
}
