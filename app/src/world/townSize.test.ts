import { describe, expect, it } from "vitest";
import { townRadius } from "./townPlan";
import { defaultMapOptions, generateVillage } from "./village";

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

  it("no mundo real, a mesma proporção em populações maiores", () => {
    expect(townRadius(60 * 6000, "atual")).toBeCloseTo(townRadius(6000), 0);
  });
});
