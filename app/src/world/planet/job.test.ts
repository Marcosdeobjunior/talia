import { describe, expect, it } from "vitest";
import { cellOfDir } from "./cube";
import { runPlanetJob, type PlanetResult } from "./job";
import type { PlanetInput } from "./terrain";

const cols = 72;
const rows = 36;
const elevation = new Float32Array(cols * rows).fill(60);
for (let y = 10; y < 26; y++) for (let x = 20; x < 52; x++) elevation[y * cols + x] = 145;
const input: PlanetInput = {
  cols,
  rows,
  sea: 128,
  seed: 3,
  elevation,
  moist: new Float32Array(cols * rows).fill(0.5),
  tempC: new Float32Array(cols * rows).fill(18),
  lake: new Uint8Array(cols * rows),
  rivers: [],
};
/** uma cidade no meio do mar: o trabalho tem de lhe dar chão e luz */
const cities = [{ dir: [0, 0, -1] as const, size: 1 }];

describe("trabalho do planeta", () => {
  const results: PlanetResult[] = [];
  runPlanetJob({ input, cities, levels: [32, 64, 96] }, (r) => results.push(r));

  it("entrega cada resolução assim que fica pronta, com as cidades em terra e acesas", () => {
    expect(results.map((r) => [r.textures.n, r.done])).toEqual([
      [32, false],
      [64, false],
      [96, true],
    ]);
    const last = results[2]!;
    const k = cellOfDir(0, 0, -1, 96);
    expect(last.height[k]).toBeGreaterThan(0);
    expect(last.lights[k]).toBeGreaterThan(0);
    // o que vai para o cache é o relevo sem as cidades
    expect(last.textures.height[k]).toBeLessThan(0);
  });

  it("com o planeta já pronto, só refaz as luzes", () => {
    const again: PlanetResult[] = [];
    const cached = results[2]!.textures;
    runPlanetJob({ input, cities: [], levels: [32, 64, 96], cached }, (r) => again.push(r));
    expect(again.length).toBe(1);
    expect(again[0]!.textures).toBe(cached);
    expect(again[0]!.done).toBe(true);
    expect(again[0]!.lights.every((v) => v === 0)).toBe(true);
  });
});
