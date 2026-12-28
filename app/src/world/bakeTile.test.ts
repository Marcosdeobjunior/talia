import { describe, expect, it, vi } from "vitest";
import { bakeTile } from "./bakeTile";
import { renderRealistic } from "./realistic";
import { bakePixels } from "./worldRender";
import { DEFAULT_OPTIONS, deriveWorld, generateWorld } from "./worldgen";

// Gerar um planeta inteiro (720 × 360 células) leva alguns segundos.
vi.setConfig({ testTimeout: 60000 });

describe("bakeTile", () => {
  it("usa o desenho realista só no satélite fora do disco polar", () => {
    const map = generateWorld({ ...DEFAULT_OPTIONS, seed: 11 });
    const d = deriveWorld(map);
    const region = { x: 300, y: 80, w: 4, h: 3 };
    const input = { map, d, mode: "satelite" as const, states: true, texture: 1 };
    expect(bakeTile(input, 20, region).data).toEqual(renderRealistic(map, d, region, 20).data);
    const relief = { ...input, mode: "relevo" as const };
    expect(bakeTile(relief, 20, region).data).toEqual(
      bakePixels(map, d, "relevo", true, 20, undefined, region).data,
    );
    const polar = { pole: 1 as const, rad: 0.2, n: 24, row0: 0, rows: 24 };
    expect(bakeTile(input, 30, region, polar).data).toEqual(
      bakePixels(map, d, "satelite", true, 30, undefined, region, polar).data,
    );
  });
});
