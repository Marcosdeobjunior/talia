import { describe, expect, it } from "vitest";
import { COLS, deriveWorld, generateWorld, ROWS } from "../worldgen";
import { planetCities, planetInput, planetKey } from "./input";

const map = generateWorld({ template: "terra", land: 0.3, states: 4, burgs: 12, seed: 11 });
const d = deriveWorld(map);

describe("o planeta a partir do mapa", () => {
  const input = planetInput(map, d);

  it("leva o relevo, o clima, os lagos e os rios do mundo", () => {
    expect([input.cols, input.rows, input.seed]).toEqual([COLS, ROWS, 11]);
    expect(input.elevation.length).toBe(COLS * ROWS);
    expect(input.rivers.length).toBe(d.rivers.length);
    expect(input.rivers[0]!.points.length).toBeGreaterThan(1);
    expect(input.lake.reduce((a, v) => a + v, 0)).toBe(d.lake.filter((v) => v >= 0).length);
  });

  it("capitais brilham mais que as outras cidades", () => {
    const cities = planetCities(map);
    const capitals = new Set(map.states.map((s) => s.capital));
    expect(cities.length).toBe(map.burgs.length);
    cities.forEach((c, i) => {
      expect(Math.hypot(...c.dir)).toBeCloseTo(1, 6);
      if (capitals.has(map.burgs[i]!.id)) expect(c.size).toBe(1);
      else expect(c.size).toBeLessThan(0.8);
    });
  });

  it("a chave muda com o relevo e não muda com o nome das cidades", () => {
    const key = planetKey(input);
    expect(planetKey(planetInput({ ...map, name: "Outro" }, d))).toBe(key);
    const raised = input.elevation.slice();
    raised[1234] = raised[1234]! + 3;
    expect(planetKey({ ...input, elevation: raised })).not.toBe(key);
    expect(planetKey({ ...input, rivers: input.rivers.slice(1) })).not.toBe(key);
  });
});
