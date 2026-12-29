import { describe, expect, it } from "vitest";
import { FARMHOUSE, SPECIALS, WONDERS, type BuildingModel } from "./buildingModels";
import type { Sector } from "./economy";
import { distToPolyline, insidePoly, overlaps, type Pt } from "./geom";
import { defaultMapOptions, generateVillage, type VillageGeo } from "./village";

const city = (extra: Partial<VillageGeo> = {}, seed = 11, wet?: (p: Pt) => boolean) =>
  generateVillage(
    {
      ...defaultMapOptions(seed),
      size: "cidade",
      plaza: true,
      temple: true,
      walls: true,
      citadel: true,
      geo: { seed, population: 9000, style: "temperado", roads: [0, 2.2, 4], ...extra },
    },
    wet && { wet },
  );

const count = (m: ReturnType<typeof city>, id: BuildingModel) =>
  m.buildings.filter((b) => b.model === id).length;

/** Distância do ponto à via mais próxima, já descontada a meia largura dela. */
const toRoad = (m: ReturnType<typeof city>, p: Pt) =>
  Math.min(...m.roads.map((r) => distToPolyline(p, r.points) - r.width / 2));

describe("traçado da cidade", () => {
  it("toda construção tem porta para uma via", () => {
    for (const seed of [3, 11, 42]) {
      const m = city({}, seed);
      for (const b of m.buildings) {
        const { door, street } = b.entry!;
        expect(distToPolyline(door, [...b.corners, b.corners[0]!])).toBeLessThan(0.01);
        expect(toRoad(m, street)).toBeLessThan(0.01);
        expect(Math.hypot(door[0] - street[0], door[1] - street[1])).toBeLessThan(9);
      }
    }
  });

  it("nenhuma construção fica em cima de uma via", () => {
    const m = city();
    for (const b of m.buildings)
      for (let i = 0; i < 4; i++) {
        const a = b.corners[i]!;
        const c = b.corners[(i + 1) % 4]!;
        for (let t = 0; t <= 1; t += 0.1)
          expect(toRoad(m, [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t])).toBeGreaterThan(
            0,
          );
      }
    for (const b of m.buildings)
      for (const r of m.roads)
        for (const p of r.points) expect(insidePoly(p, b.corners)).toBe(false);
  });

  it("construções não se sobrepõem", () => {
    const bs = city({ sector: "industria" }).buildings;
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++)
        expect(overlaps(bs[i]!.corners, bs[j]!.corners)).toBe(false);
  });

  it("todas as vias se ligam entre si", () => {
    const m = city();
    const touches = (a: Pt[], b: Pt[]) => a.some((p) => distToPolyline(p, b) < 2.5);
    const seen = new Set([0]);
    for (let grew = true; grew;) {
      grew = false;
      m.roads.forEach((r, i) => {
        if (seen.has(i)) return;
        for (const j of seen)
          if (touches(r.points, m.roads[j]!.points) || touches(m.roads[j]!.points, r.points)) {
            seen.add(i);
            grew = true;
            return;
          }
      });
    }
    expect(seen.size).toBe(m.roads.length);
  });

  it("nada é construído na água e as ruas locais param na margem", () => {
    const wet = ([x]: Pt) => x > 380;
    const m = city({}, 11, wet);
    for (const b of m.buildings) for (const c of b.corners) expect(wet(c)).toBe(false);
    for (const f of m.fields) for (const c of f.corners) expect(wet(c)).toBe(false);
    for (const t of m.trees) expect(wet([t.x, t.y])).toBe(false);
    for (const r of m.roads.filter((r) => r.kind !== "estrada"))
      for (const p of r.points) expect(wet(p)).toBe(false);
  });

  it("tem bairros com nome e vias com nomes diferentes", () => {
    const m = city();
    expect(m.districts.length).toBeGreaterThanOrEqual(4);
    expect(m.districts.map((d) => d.name)).toContain("Centro");
    expect(new Set(m.districts.map((d) => d.name)).size).toBe(m.districts.length);
    const names = m.roads.map((r) => r.name);
    expect(names.every(Boolean)).toBe(true);
    expect(new Set(names).size).toBe(names.length);
  });

  it("os nomes não mudam ao redistribuir as casas", () => {
    const geo = { seed: 5, population: 9000, style: "temperado" as const, roads: [0] };
    const a = generateVillage({ ...defaultMapOptions(1), geo });
    const b = generateVillage({ ...defaultMapOptions(2), geo });
    expect(b.roads[0]!.name).toBe(a.roads[0]!.name);
  });
});

describe("zonas e vocação", () => {
  const farms = (m: ReturnType<typeof city>) => m.buildings.filter((b) => b.model === FARMHOUSE);

  it("toda cidade tem comércio, indústria e fazendas afastadas", () => {
    const m = city({ sector: "comercio" });
    expect(count(m, "loja")).toBeGreaterThan(2);
    expect(count(m, "oficina") + count(m, "galpao")).toBeGreaterThan(1);
    expect(farms(m).length).toBeGreaterThanOrEqual(2);
    const far = (p: Pt) => Math.hypot((p[0] - m.center[0]) / 1.35, p[1] - m.center[1]);
    const houses = m.buildings.filter((b) => b.model === "terrea");
    const mean = (ps: Pt[]) => ps.reduce((s, p) => s + far(p), 0) / ps.length;
    expect(mean(farms(m).map((b) => b.center))).toBeGreaterThan(
      mean(houses.map((b) => b.center)) * 1.4,
    );
  });

  it.each(Object.keys(SPECIALS) as Sector[])("cidade de %s tem os prédios dela", (sector) => {
    for (const seed of [2, 11]) {
      const m = city({ sector }, seed);
      const found = SPECIALS[sector].filter((id) => count(m, id) > 0);
      expect(found.length, `${sector} ${seed}`).toBeGreaterThanOrEqual(2);
    }
    const village = generateVillage({
      ...defaultMapOptions(4),
      geo: { seed: 4, population: 900, style: "temperado", sector },
    });
    expect(SPECIALS[sector].some((id) => count(village, id) > 0)).toBe(true);
  });

  it("cidade agrícola tem bem mais fazendas que as outras", () => {
    expect(farms(city({ sector: "agricultura" })).length).toBeGreaterThanOrEqual(
      farms(city({ sector: "servicos" })).length * 2,
    );
  });

  it("uma maravilha, quando há, é construída uma vez", () => {
    for (const wonder of WONDERS) {
      const m = city({ wonder });
      expect(count(m, wonder), wonder).toBe(1);
    }
    expect(WONDERS.reduce((s, w) => s + count(city(), w), 0)).toBe(0);
  });
});

describe("muralha e água", () => {
  it("abre onde passaria dentro da água", () => {
    // um rio estreito cortando a muralha
    const wet = ([x]: [number, number]) => x > 366 && x < 390;
    const m = generateVillage(
      { ...defaultMapOptions(5), walls: true, geo: { seed: 5, population: 9000, roads: [0, 3] } },
      { wet },
    );
    const wall = m.wall!;
    for (let i = 0; i < wall.length; i++) {
      const a = wall[i]!;
      const b = wall[(i + 1) % wall.length]!;
      for (let t = 0; t <= 1; t += 0.05) {
        const p: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (!wet(p)) continue;
        expect(m.gates.some((g) => Math.hypot(p[0] - g.x, p[1] - g.y) < g.width / 2 + 2)).toBe(
          true,
        );
      }
    }
  });
});

describe("nomes dos bairros e água", () => {
  it("ficam em terra, mesmo com um lago no meio da cidade", () => {
    // água em tudo que fica ao sul da praça, menos uma faixa de cada lado
    const wet = ([x, y]: [number, number]) => y > 215 && y < 300 && x > 270 && x < 370;
    for (let seed = 1; seed <= 12; seed++) {
      const m = generateVillage(
        { ...defaultMapOptions(seed), plaza: true, geo: { seed, population: 9000, roads: [0, 3] } },
        { wet },
      );
      for (const d of m.districts) expect([seed, d.name, wet(d.at)]).toEqual([seed, d.name, false]);
    }
  });
});
