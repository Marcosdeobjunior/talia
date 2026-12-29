import { describe, expect, it } from "vitest";
import { townRadius, townSize } from "./townPlan";
import { SHOPS } from "./buildingModels";
import { defaultMapOptions, generateVillage, MAP_W } from "./village";

/** Até onde vão as casas (sem as fazendas), a partir do centro. */
function reach(population: number) {
  const m = generateVillage({
    ...defaultMapOptions(9),
    geo: { seed: 9, population, roads: [0, 3] },
  });
  const far = m.buildings
    .filter((b) => !b.kind && b.model !== "fazenda")
    .map((b) => Math.hypot(b.center[0] - m.center[0], b.center[1] - m.center[1]))
    .sort((a, b) => a - b);
  return far[Math.floor(far.length * 0.9)]!;
}

describe("tamanho da cidade", () => {
  const populations = [300, 1500, 6000, 20000];

  it("cresce com a população em toda a faixa das cidades do mapa", () => {
    const radii = populations.map((p) => townRadius(p));
    for (let i = 1; i < radii.length; i++) expect(radii[i]!).toBeGreaterThan(radii[i - 1]! * 1.2);
  });

  it("e o desenho acompanha", () => {
    const drawn = populations.map(reach);
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]!).toBeGreaterThan(drawn[i - 1]!);
    expect(drawn[drawn.length - 1]!).toBeGreaterThan(drawn[0]! * 2.5);
  });

  it("os mesmos habitantes dão o mesmo tamanho na fantasia e no mundo real", () => {
    for (const p of populations)
      expect(townSize(p, "atual").radius).toBe(townSize(p, undefined).radius);
  });
});

describe("construções pela população", () => {
  const town = (population: number, era?: "atual") =>
    generateVillage({
      ...defaultMapOptions(9),
      geo: { seed: 9, population, roads: [0, 3], era },
    });

  it.each([undefined, "atual"] as const)(
    "crescem em toda a faixa, sem parecer vila (%s)",
    (era) => {
      const counts = [200, 1000, 5000, 20000, 64000].map((p) => town(p, era).buildings.length);
      for (let i = 1; i < counts.length; i++)
        expect(counts[i]!).toBeGreaterThan(counts[i - 1]! * 1.6);
      expect(counts[counts.length - 1]!).toBeGreaterThan(750);
    },
  );

  it("o comércio e os serviços crescem junto", () => {
    const count = (population: number, models: readonly string[]) =>
      town(population).buildings.filter((b) => b.model && models.includes(b.model)).length;
    expect(count(64000, SHOPS)).toBeGreaterThan(count(5000, SHOPS) * 3);
    expect(count(64000, ["escola"])).toBeGreaterThan(1);
  });

  it("a cidade grande ganha um desenho maior, com tudo dentro dele", () => {
    const m = town(64000, "atual");
    expect(m.width).toBeGreaterThan(MAP_W);
    for (const b of m.buildings)
      for (const [x, y] of b.corners) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(m.width);
        expect(y).toBeLessThanOrEqual(m.height);
      }
    expect(town(400).width).toBe(MAP_W);
  });
});
