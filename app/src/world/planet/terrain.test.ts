import { describe, expect, it } from "vitest";
import { cellOfDir } from "./cube";
import { cellToDir } from "./grid";
import { bakePlanet, keepCitiesDry, type PlanetInput, type PlanetTextures } from "./terrain";

const cols = 72;
const rows = 36;
const SEA = 128;

/** Um continente retangular, com serra a oeste, um lago, um rio e o leste chuvoso. */
function world(extra: Partial<PlanetInput> = {}): PlanetInput {
  const elevation = new Float32Array(cols * rows).fill(60);
  const moist = new Float32Array(cols * rows).fill(0.6);
  const tempC = new Float32Array(cols * rows).fill(20);
  const lake = new Uint8Array(cols * rows);
  for (let y = 10; y < 26; y++)
    for (let x = 20; x < 52; x++) {
      const i = y * cols + x;
      elevation[i] = x >= 24 && x < 28 ? 225 : 140;
      moist[i] = x < 36 ? 0.15 : 0.9;
    }
  for (let y = 16; y < 20; y++) for (let x = 40; x < 44; x++) lake[y * cols + x] = 1;
  return {
    cols,
    rows,
    sea: SEA,
    seed: 7,
    elevation,
    moist,
    tempC,
    lake,
    rivers: [
      {
        width: 2,
        points: [
          [30, 12],
          [33, 16],
          [34, 26],
        ],
      },
    ],
    ...extra,
  };
}

/** Texel do ponto (x, y) em células, numa face de lado n. */
function at(x: number, y: number, n: number) {
  const lon = (x / cols) * 2 * Math.PI - Math.PI;
  const lat = Math.PI / 2 - (y / rows) * Math.PI;
  return cellOfDir(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon), n);
}

const bake = (input: PlanetInput) => {
  const out: PlanetTextures[] = [];
  bakePlanet(input, [32, 64, 96], (t) => out.push(t));
  return out;
};

describe("texturas do planeta", () => {
  const [first, draft, full] = bake(world()) as [PlanetTextures, PlanetTextures, PlanetTextures];
  const n = full.n;

  it("entrega rascunhos cada vez melhores e depois o planeta completo", () => {
    expect([first.n, draft.n, full.n]).toEqual([32, 64, 96]);
    expect(full.height.length).toBe(6 * n * n);
    expect(full.water.length).toBe(6 * n * n * 4);
    expect(full.climate.length).toBe(6 * full.climateN ** 2 * 4);
    expect(full.clouds.length).toBe(6 * full.cloudN ** 2 * 2);
  });

  it("mantém a terra e o mar onde o mapa põe", () => {
    expect(full.height[at(45, 14, n)]).toBeGreaterThan(0);
    expect(full.height[at(8, 18, n)]).toBeLessThan(-1);
    let same = 0;
    let total = 0;
    for (let y = 2; y < rows - 2; y++)
      for (let x = 0; x < cols; x++) {
        const land = world().elevation[y * cols + x]! >= SEA;
        total++;
        if (full.height[at(x + 0.5, y + 0.5, n)]! > 0 === land) same++;
      }
    expect(same / total).toBeGreaterThan(0.93);
  });

  it("põe em terra firme a cidade que caiu na água", () => {
    const k = at(8, 18, n);
    const dir = cellToDir(8, 18, cols, rows);
    const dry = keepCitiesDry(full.height, n, [dir]);
    expect(dry[k]).toBeGreaterThan(0);
    expect(full.height[k]).toBeLessThan(0);
    expect(keepCitiesDry(dry, n, [dir])).toBe(dry);
  });

  it("ergue a serra acima da planície", () => {
    const mean = (x0: number, x1: number) => {
      let s = 0;
      let c = 0;
      for (let y = 12; y < 24; y += 0.5)
        for (let x = x0; x < x1; x += 0.5) {
          s += full.height[at(x, y, n)]!;
          c++;
        }
      return s / c;
    };
    expect(mean(24.5, 27.5)).toBeGreaterThan(mean(44, 50) * 2);
  });

  it("marca o lago e o leito do rio", () => {
    expect(full.water[at(42, 18, n) * 4 + 2]).toBeGreaterThan(180);
    expect(full.water[at(48, 14, n) * 4 + 2]).toBe(0);
    const near = (x: number, y: number) => {
      let best = 0;
      for (let dx = -1; dx <= 1; dx += 0.25)
        for (let dy = -1; dy <= 1; dy += 0.25)
          best = Math.max(best, full.water[at(x + dx, y + dy, n) * 4]!);
      return best;
    };
    expect(near(33.5, 21)).toBeGreaterThan(100);
    expect(near(48, 21)).toBe(0);
  });

  it("chove mais onde o mapa é úmido", () => {
    const rain = (x: number, y: number) => full.climate[at(x, y, full.climateN) * 4 + 1]!;
    expect(rain(46, 14)).toBeGreaterThan(rain(30, 14) * 3);
  });

  it("é determinístico", () => {
    const again = bake(world())[2]!;
    expect(again.height).toEqual(full.height);
    expect(again.clouds).toEqual(full.clouds);
  });

  it("aceita um mundo sem rios, sem lagos, sem cidades ou só de mar", () => {
    const bare = bake(world({ rivers: [], lake: new Uint8Array(cols * rows) }))[2]!;
    expect(bare.height.every(Number.isFinite)).toBe(true);
    const sea = bake(world({ elevation: new Float32Array(cols * rows).fill(60) }))[2]!;
    expect(sea.height.every((v) => v < 0)).toBe(true);
  });
});
