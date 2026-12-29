import { describe, expect, it } from "vitest";
import { placeAt } from "./townPick";
import { defaultMapOptions, generateVillage } from "./village";

const village = generateVillage({
  ...defaultMapOptions(5),
  road: true,
  geo: { seed: 5, population: 3000, roads: [0, Math.PI] },
});

describe("o lugar clicado na cidade", () => {
  it("uma construção tem tipo, endereço e bairro", () => {
    const b = village.buildings.find((q) => q.entry && q.model === "sobrado")!;
    const place = placeAt(village, b.center, "Porto Alvo")!;
    expect(place.kind).toBe("construcao");
    expect(place.tipo).toBe("Sobrado");
    expect(place.title).toMatch(/^Sobrado, .+ \d+ \(Porto Alvo\)$/);
    expect(place.description).toContain("Porto Alvo");
    expect(place.description).toContain(village.districts[b.district!]!.name);
  });

  it("cada construção tem um endereço só dela", () => {
    const titles = village.buildings.map((b) => placeAt(village, b.center, "X")!.title);
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.every((t) => !/undefined|NaN/.test(t))).toBe(true);
  });

  it("uma rua com nome é um lugar", () => {
    const road = village.roads.find((r) => r.name)!;
    const free = road.points.find(
      (p) => placeAt(village, p, "Porto Alvo")?.title === `${road.name} (Porto Alvo)`,
    );
    expect(free).toBeDefined();
    expect(placeAt(village, free!, "Porto Alvo")!.tipo).toBe("Rua");
  });

  it("o campo aberto não é lugar nenhum", () => {
    expect(placeAt(village, [-500, -500], "X")).toBeNull();
  });
});
