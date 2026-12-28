import { describe, expect, it } from "vitest";
import { faceDirs, neighbors } from "./cube";
import { drainage, erode } from "./erosion";
import { fbm } from "./noise";

const n = 32;
const M = 6 * n * n;
const dirs = faceDirs(n);
const nb = neighbors(n);
const land = Uint8Array.from({ length: M }, (_, k) =>
  dirs[k * 3 + 1]! + 0.3 * fbm(dirs[k * 3]! * 3, dirs[k * 3 + 1]! * 3, dirs[k * 3 + 2]! * 3, 4) >
  0.25
    ? 1
    : 0,
);
const uplift = Float32Array.from({ length: M }, (_, k) =>
  land[k] ? 0.3 + 0.2 * fbm(dirs[k * 3]! * 9, dirs[k * 3 + 1]! * 9, dirs[k * 3 + 2]! * 9, 3) : 0,
);

describe("erosão fluvial", () => {
  const h = erode({ uplift, land, nb, n, iterations: 12 });

  it("toda a terra escoa até o mar, sem buracos sem saída", () => {
    const d = drainage(h, land, nb, 0);
    expect(d.count).toBe(land.reduce((a, v) => a + v, 0));
    let pits = 0;
    for (let k = 0; k < M; k++) {
      if (!land[k]) continue;
      let lower = false;
      for (let o = 0; o < 8; o++) if (h[nb[k * 8 + o]!]! < h[k]!) lower = true;
      if (!lower) pits++;
    }
    expect(pits).toBeLessThan(d.count * 0.02);
  });

  it("deixa o mar em zero e cava vales por onde passa mais água", () => {
    const d = drainage(h, land, nb, 0);
    const area = new Float64Array(M);
    for (let q = d.count - 1; q >= 0; q--) {
      const k = d.order[q]!;
      area[k]! += 1;
      const r = d.receiver[k]!;
      if (land[r]) area[r]! += area[k]!;
    }
    let big = 0;
    let bigN = 0;
    let all = 0;
    for (let k = 0; k < M; k++) {
      if (!land[k]) {
        expect(h[k]).toBe(0);
        continue;
      }
      expect(h[k]).toBeGreaterThan(0);
      all += h[k]!;
      if (area[k]! > 20) {
        big += h[k]!;
        bigN++;
      }
    }
    expect(bigN).toBeGreaterThan(0);
    expect(big / bigN).toBeLessThan((all / d.count) * 0.9);
  });

  it("é determinística", () => {
    expect(erode({ uplift, land, nb, n, iterations: 12 })).toEqual(h);
  });

  it("aceita um mundo sem terra ou sem mar", () => {
    const none = new Uint8Array(M);
    expect(erode({ uplift, land: none, nb, n, iterations: 2 }).every((v) => v === 0)).toBe(true);
    const all = new Uint8Array(M).fill(1);
    expect(erode({ uplift, land: all, nb, n, iterations: 2 }).every(Number.isFinite)).toBe(true);
  });
});
