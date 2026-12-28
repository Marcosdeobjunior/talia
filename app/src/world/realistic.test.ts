import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderRealistic, ridged } from "./realistic";
import { yieldToEvents } from "./testing";
import {
  COLS,
  DEFAULT_OPTIONS,
  SEA,
  deriveWorld,
  generateWorld,
  withEra,
  type Derived,
  type WorldMap,
} from "./worldgen";

// Gerar um planeta inteiro (720 × 360 células) leva alguns segundos.
vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

let map: WorldMap;
let d: Derived;

beforeAll(async () => {
  map = generateWorld({ ...DEFAULT_OPTIONS, seed: 7 });
  await yieldToEvents();
  d = deriveWorld(map);
});

/** Quanto duas imagens do mesmo tamanho diferem: a média e a parte muito diferente. */
function difference(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let sum = 0;
  let far = 0;
  for (let i = 0; i < a.length; i++) {
    const v = Math.abs(a[i]! - b[i]!);
    sum += v;
    if (v > 8) far++;
  }
  return { mean: sum / a.length, far: far / a.length };
}

/** Um trecho em volta de uma cidade (tem terra, e quase sempre costa ou rio). */
const around = (w: number, h: number) => {
  const b = map.burgs[0]!;
  return { x: Math.floor(b.x - w / 2), y: Math.floor(b.y - h / 2), w, h };
};

describe("renderRealistic", () => {
  it("devolve uma imagem opaca no tamanho do trecho", () => {
    const img = renderRealistic(map, d, around(3, 2), 20);
    expect([img.W, img.H]).toEqual([60, 40]);
    expect(img.data.length).toBe(60 * 40 * 4);
    for (let i = 3; i < img.data.length; i += 4) expect(img.data[i]).toBe(255);
  });

  it("os blocos juntos dão a mesma imagem do trecho inteiro", () => {
    const region = around(6, 4);
    const res = 32;
    const whole = renderRealistic(map, d, region, res);
    const joined = new Uint8ClampedArray(whole.data.length);
    for (const [ox, oy] of [
      [0, 0],
      [3, 0],
      [0, 2],
      [3, 2],
    ] as const) {
      const tile = renderRealistic(map, d, { x: region.x + ox, y: region.y + oy, w: 3, h: 2 }, res);
      for (let y = 0; y < tile.H; y++)
        joined.set(
          tile.data.subarray(y * tile.W * 4, (y + 1) * tile.W * 4),
          ((oy * res + y) * whole.W + ox * res) * 4,
        );
    }
    const diff = difference(whole.data, joined);
    expect(diff.mean).toBeLessThan(0.5);
    expect(diff.far).toBeLessThan(0.01);
  });

  it("dá a volta no meridiano de 180° sem emenda", () => {
    const region = { x: -2, y: 100, w: 4, h: 3 };
    const here = renderRealistic(map, d, region, 24);
    const there = renderRealistic(map, d, { ...region, x: region.x + COLS }, 24);
    expect(difference(here.data, there.data).far).toBeLessThan(0.001);
  });

  it("desenha a época real de um jeito diferente da fantasia", () => {
    const real = deriveWorld(withEra(map, "atual"));
    const a = renderRealistic(map, d, around(4, 3), 24);
    const b = renderRealistic(withEra(map, "atual"), real, around(4, 3), 24);
    expect(difference(a.data, b.data).far).toBeGreaterThan(0.1);
  });

  it("põe chão sob uma cidade que cairia na água", () => {
    // Uma cidade no meio de uma célula de mar aberto.
    const open = (col: number, row: number) => {
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) if (d.land[(row + dy) * COLS + col + dx]) return false;
      return true;
    };
    const col = Array.from({ length: COLS - 6 }, (_, i) => i + 3).find((c) => open(c, 150));
    expect(col).toBeDefined();
    const x = col! + 0.5;
    const y = 150.5;
    const region = { x: x - 1, y: y - 1, w: 2, h: 2 };
    const res = 8; // sem casas desenhadas: só o chão
    const center = (m: WorldMap) => {
      const img = renderRealistic(m, d, region, res);
      const k = (res * img.W + res) * 4;
      return { red: img.data[k]!, blue: img.data[k + 2]! };
    };
    const water = center({ ...map, burgs: [] });
    expect(water.blue).toBeGreaterThan(water.red + 20);
    const town = center({ ...map, burgs: [{ id: "c", name: "Porto", x, y }] });
    expect(town.blue).toBeLessThan(town.red + 20);
  });

  it("não inventa ilhotas no mar aberto, mesmo raso", async () => {
    // Um mar quase no nível da terra, com um continente longe do trecho olhado.
    const heights = new Uint8Array(map.heights.length).fill(SEA - 1);
    for (let y = 100; y < 260; y++) heights.fill(SEA + 30, y * COLS + 50, y * COLS + 200);
    await yieldToEvents();
    const flat = { ...map, heights, burgs: [] };
    const sea = deriveWorld(flat);
    const img = renderRealistic(flat, sea, { x: 450, y: 160, w: 20, h: 12 }, 16);
    let land = 0;
    for (let i = 0; i < img.data.length; i += 4) if (img.data[i]! + 10 > img.data[i + 2]!) land++;
    expect(land / (img.W * img.H)).toBeLessThan(0.001);
  });
});

describe("ridged (o ruído das cordilheiras)", () => {
  /**
   * Quanto as encostas preferem os eixos da grade: 0 sem preferência nenhuma, perto de 1 quando as
   * cristas saem alinhadas na horizontal e na vertical (ou nas diagonais).
   */
  function gridBias() {
    let re = 0;
    let im = 0;
    let total = 0;
    const e = 0.02;
    for (let y = 100; y < 180; y += 0.37)
      for (let x = 200; x < 280; x += 0.41) {
        const gx = ridged(x + e, y, 0.45, 3, 64) - ridged(x - e, y, 0.45, 3, 64);
        const gy = ridged(x, y + e, 0.45, 3, 64) - ridged(x, y - e, 0.45, 3, 64);
        const m = Math.hypot(gx, gy);
        const a = 4 * Math.atan2(gy, gx);
        re += m * Math.cos(a);
        im += m * Math.sin(a);
        total += m;
      }
    return Math.hypot(re, im) / total;
  }

  it("não desenha as serras em quadriculado", () => {
    expect(gridBias()).toBeLessThan(0.05);
  });

  it("dá a volta no planeta sem emenda", () => {
    for (let y = 40; y < 320; y += 17)
      expect(ridged(0.001, y, 0.45, 3, 64)).toBeCloseTo(ridged(COLS + 0.001, y, 0.45, 3, 64), 6);
  });
});
