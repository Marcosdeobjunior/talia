/*
 * Os trechos de muralha que se desenham: ela se abre onde passa uma via e onde
 * daria na água, e os tocos que sobrariam soltos no meio do lago ficam de fora.
 */
import type { Pt } from "../../../world/geom";

/** Vão que ainda é o mesmo muro (um portão) e o menor muro que se desenha. */
const GATE = 24;
const SHORTEST = 60;

export function wallRuns(wall: Pt[], open: (p: Pt) => boolean) {
  // a volta inteira, um ponto a cada unidade
  const ring: { p: Pt; corner: boolean }[] = [];
  wall.forEach((a, i) => {
    const b = wall[(i + 1) % wall.length]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let k = 0; k < steps; k++)
      ring.push({
        p: [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps],
        corner: k === 0,
      });
  });
  const shut = ring.map((r) => !open(r.p));
  const first = shut.indexOf(false);
  if (first < 0) return { runs: [[...wall, wall[0]!]], towers: wall };
  // começa num vão, para nenhum trecho ficar partido entre o fim e o começo
  const groups: { p: Pt; corner: boolean }[][][] = [];
  let gap = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const at = (first + i) % ring.length;
    if (!shut[at]) {
      gap++;
      continue;
    }
    if (gap > GATE || !groups.length) groups.push([]);
    const group = groups[groups.length - 1]!;
    if (gap > 0 || !group.length) group.push([]);
    group[group.length - 1]!.push(ring[at]!);
    gap = 0;
  }
  const kept = groups.filter((g) => g.reduce((n, run) => n + run.length, 0) >= SHORTEST).flat();
  const towers: Pt[] = [];
  for (const run of kept)
    run.forEach((r, i) => {
      if (r.corner || i === 0 || i === run.length - 1) towers.push(r.p);
    });
  return { runs: kept.map((run) => run.map((r) => r.p)), towers };
}
