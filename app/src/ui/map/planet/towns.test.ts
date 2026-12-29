import { describe, expect, it } from "vitest";
import { townRadius } from "../../../world/townPlan";
import { MAP_W } from "../../../world/village";
import { COLS, ROWS } from "../../../world/worldgen";
import { CITY_CELLS, metroCells } from "../city/zoom";
import { MAX_TOWNS, townData } from "./towns";

const burg = (id: string, x: number, y: number) => ({ id, x, y });
/** O meio do mapa: latitude e longitude zero. */
const middle = burg("a", COLS / 2, ROWS / 2);

describe("cidades no relevo", () => {
  it("põe cada cidade no ponto dela do planeta", () => {
    const d = townData([middle], new Set(), () => 1000);
    expect(d).toHaveLength(4);
    expect(d[0]).toBeCloseTo(0, 6);
    expect(d[1]).toBeCloseTo(0, 6);
    expect(d[2]).toBeCloseTo(1, 6);
  });

  it("dá área maior às cidades grandes", () => {
    const radius = (population: number) => townData([middle], new Set(), () => population)[3]!;
    expect(radius(9000)).toBeGreaterThan(radius(800));
  });

  it("a área construída tem o tamanho da cidade desenhada", () => {
    for (const population of [200, 2000, 20000, 200000]) {
      // a mancha cobre até uns 3/4 do raio dela (o resto é a borda irregular)
      const patch = townData([middle], new Set(), () => population)[3]! * 0.775;
      const cell = (2 * Math.PI) / COLS;
      const drawn = townRadius(population) * (CITY_CELLS / MAP_W) * cell;
      expect(patch / drawn).toBeGreaterThan(0.8);
      expect(patch / drawn).toBeLessThan(1.25);
    }
  });

  it("a mancha de uma metrópole não passa muito da cidade desenhada", () => {
    const population = 13_000_000;
    // o ruído da borda leva a mancha até uma vez e meia o raio dado ao shader
    const reach = townData([middle], new Set(), () => population)[3]! * 1.5;
    const drawn = metroCells(population) * ((2 * Math.PI) / COLS);
    expect(reach / drawn).toBeGreaterThan(0.7);
    expect(reach / drawn).toBeLessThan(1.3);
  });

  it("com cidades demais, mantém as capitais", () => {
    const many = Array.from({ length: MAX_TOWNS + 5 }, (_, i) => burg(`c${i}`, i, ROWS / 2));
    const last = many[many.length - 1]!;
    const d = townData(many, new Set([last.id]), () => 1000);
    expect(d).toHaveLength(MAX_TOWNS * 4);
    const capital = townData([last], new Set([last.id]), () => 1000);
    expect([...d.slice(0, 4)]).toEqual([...capital]);
  });
});
