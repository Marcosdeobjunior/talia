import { describe, expect, it } from "vitest";
import { approaches, merged } from "./approaches";
import { distToPolyline, type Pt } from "./geom";
import { defaultMapOptions, generateVillage } from "./village";
import { COLS } from "./worldgen";

const city = { x: 100.3, y: 80.6 };
/** Uma estrada de oeste a leste passando pela célula da cidade. */
const through = {
  points: Array.from({ length: 31 }, (_, i) => [95 + i / 3, 80.5] as Pt),
  width: 6,
};

describe("estradas que chegam à cidade", () => {
  it("saem do centro dela e seguem o traçado do mapa para os dois lados", () => {
    const arms = approaches(city, [through], []);
    expect(arms).toHaveLength(2);
    for (const arm of arms) {
      expect(arm.points[0]).toEqual([city.x, city.y]);
      for (const [, y] of arm.points.slice(1)) expect(y).toBe(80.5);
      expect(arm.width).toBe(6);
    }
    const ends = arms.map((a) => a.points[a.points.length - 1]![0]).sort((a, b) => a - b);
    expect(ends).toEqual([95, 105]);
  });

  it("não inventam estrada que passa longe, nem repetem a mesma saída", () => {
    const far = { points: through.points.map(([x, y]) => [x, y + 8] as Pt), width: 6 };
    expect(approaches(city, [far], [])).toEqual([]);
    expect(approaches(city, [through, { ...through, width: 3 }], [])).toHaveLength(2);
  });

  it("acham a cidade do outro lado da emenda do mapa", () => {
    const wrapped = { points: through.points.map(([x, y]) => [x + COLS, y] as Pt), width: 6 };
    const arms = approaches(city, [wrapped], []);
    expect(arms).toHaveLength(2);
    expect(Math.abs(arms[0]!.points[1]![0] - city.x)).toBeLessThan(2);
  });

  it("param antes de outra cidade, que desenha a própria chegada", () => {
    const east = approaches(city, [through], [{ x: 104.5, y: 80.5 }]).find(
      (a) => a.points[a.points.length - 1]![0] > city.x,
    )!;
    expect(east.points[east.points.length - 1]![0]).toBeLessThan(104.3);
  });
});

describe("estradas quase sobrepostas", () => {
  const off = (dy: number, width: number) => ({
    points: through.points.map(([x, y]) => [x, y + dy] as Pt),
    width,
  });

  it("viram um traçado só, o da mais larga", () => {
    const [wide, thin] = merged([off(0.15, 4), through]);
    expect(wide!.width).toBe(6);
    for (const [, y] of wide!.points) expect(y).toBe(80.5);
    expect(thin!.width).toBe(4);
    for (const [, y] of thin!.points) expect(y).toBeCloseTo(80.5, 6);
  });

  it("as afastadas ficam onde estão, e a que se separa continua livre", () => {
    const [, far] = merged([through, off(2, 4)]);
    expect(far!.points[0]![1]).toBe(82.5);
    const fork = {
      points: through.points.map(([x, y], i) => [x, y + Math.max(0, i - 15) * 0.2] as Pt),
      width: 4,
    };
    const [, branch] = merged([through, fork]);
    expect(branch!.points[30]![1]).toBeCloseTo(83.5, 6);
  });
});

describe("ruas da cidade", () => {
  const paths: Pt[][] = [
    [
      [320, 200],
      [520, 330],
      [900, 480],
    ],
    [
      [320, 200],
      [100, 120],
      [-300, 80],
    ],
  ];
  const village = () =>
    generateVillage({
      ...defaultMapOptions(5),
      road: true,
      geo: {
        seed: 5,
        population: 900,
        roads: [0, Math.PI],
        paths: paths.map((points, i) => ({ points, width: i ? 6 : 8 })),
      },
    });

  it("uma estrada só ainda dá uma cidade inteira", () => {
    const geo = { seed: 5, population: 5000, roads: [0] };
    const open = generateVillage({ ...defaultMapOptions(5), road: true, geo });
    const one = generateVillage({
      ...defaultMapOptions(5),
      road: true,
      geo: { ...geo, paths: [{ points: paths[0]!, width: 8 }] },
    });
    expect(one.buildings.length).toBeGreaterThan(open.buildings.length * 0.8);
  });

  it("as estradas seguem o traçado dado, e não só a direção", () => {
    const main = village().roads.filter((r) => r.width >= 6);
    expect(main.length).toBeGreaterThanOrEqual(2);
    for (const path of paths) {
      // um ponto do caminho já fora do centro está sobre uma das vias
      const on = main.some((r) => distToPolyline(path[1]!, r.points) < 25);
      expect(on).toBe(true);
    }
  });
});
