import { describe, expect, it } from "vitest";
import { COLS, ROWS } from "../../../world/worldgen";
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

  it("dá área maior às capitais e às cidades grandes", () => {
    const radius = (capital: boolean, population: number) =>
      townData([middle], new Set(capital ? ["a"] : []), () => population)[3]!;
    expect(radius(false, 9000)).toBeGreaterThan(radius(false, 800));
    expect(radius(true, 9000)).toBeGreaterThan(radius(false, 9000));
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
