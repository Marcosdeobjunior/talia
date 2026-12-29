import { describe, expect, it } from "vitest";
import { bridgesOf, tileBridges } from "./bridges";
import type { Pt } from "./geom";
import { defaultMapOptions, generateVillage } from "./village";

const road = { points: [[0, 100] as Pt, [200, 100] as Pt], width: 6, main: true };
/** Um rio de 40 de largura correndo de cima a baixo em x = 100. */
const river = (p: Pt) => Math.abs(p[0] - 100) < 20;

describe("pontes", () => {
  it("cobre o trecho sobre a água e um pouco das duas margens", () => {
    const [bridge, ...others] = bridgesOf([road], river);
    expect(others).toEqual([]);
    const xs = bridge!.points.map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(80);
    expect(Math.min(...xs)).toBeGreaterThan(70);
    expect(Math.max(...xs)).toBeGreaterThan(120);
    expect(Math.max(...xs)).toBeLessThan(130);
    expect(bridge!.width).toBeGreaterThan(road.width);
  });

  it("não há ponte sem água nem onde a via só acaba na água", () => {
    expect(bridgesOf([road], () => false)).toEqual([]);
    expect(bridgesOf([road], (p) => p[0] > 150)).toEqual([]);
  });

  it("a cidade cortada por um rio tem ponte onde a estrada o atravessa", () => {
    const wet = (p: Pt) => Math.abs(p[0] - 380) < 18;
    const m = generateVillage(
      { ...defaultMapOptions(5), geo: { seed: 5, population: 900, roads: [0, Math.PI] } },
      { wet },
    );
    expect(m.bridges.length).toBeGreaterThan(0);
    expect(m.bridges[0]!.points.some(wet)).toBe(true);
    for (const b of m.buildings) expect(wet(b.center)).toBe(false);
  });
});

describe("pontes das estradas fora das cidades", () => {
  // uma estrada de oeste a leste, em células, e um rio perto da divisa de dois quadrados
  const long = { points: [[0, 5.5] as Pt, [20, 5.5] as Pt], width: 6 };
  const at = (cell: number) => (p: Pt) => Math.abs(p[0] / 100 + cell - 7.02) < 0.1;

  it("cada ponte sai num quadrado só, o do meio dela", () => {
    expect(tileBridges([long], 6, 5, 100, () => at(6))).toEqual([]);
    const [bridge, ...others] = tileBridges([long], 7, 5, 100, () => at(7));
    expect(others).toEqual([]);
    expect(bridge!.points.every(([, y]) => y === 50)).toBe(true);
  });

  it("não olha a água de um quadrado sem estrada", () => {
    let asked = 0;
    tileBridges([long], 6, 40, 100, () => {
      asked++;
      return () => false;
    });
    expect(asked).toBe(0);
  });
});
