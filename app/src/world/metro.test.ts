import type { Pt } from "./geom";
import { describe, expect, it } from "vitest";
import { overlaps } from "./geom";
import { METRO_FROM, metroCount, metroPiece, metroRadius, planMetro, dryCenter } from "./metro";
import { parsePopulation } from "./settlement";
import { townRadius } from "./townPlan";

const SP = 13_000_000;
const sp = (era?: "atual") => planMetro({ seed: 7, population: SP, era });

describe("metrópole", () => {
  it("tem o tamanho real de São Paulo com 13 milhões de habitantes", () => {
    const km = (metroRadius(SP) * 2) / 1000;
    expect(km).toBeGreaterThan(15);
    expect(km).toBeLessThan(22);
  });

  it("continua do tamanho da cidade grande no limite", () => {
    expect(metroRadius(METRO_FROM) / townRadius(METRO_FROM)).toBeCloseTo(1, 1);
  });

  it("tem construções na proporção da população, na fantasia e no mundo real", () => {
    for (const era of [undefined, "atual"] as const) {
      const million = metroCount(planMetro({ seed: 7, population: 1_000_000, era }));
      const thirteen = metroCount(sp(era));
      expect(thirteen).toBeGreaterThan(500_000);
      expect(thirteen / million).toBeGreaterThan(7);
    }
  });

  it("enche de construções um trecho do centro e um da periferia, com porta e endereço", () => {
    const m = sp("atual");
    for (const [x, y] of [
      [0, 0],
      [m.radius * 0.6, 200],
    ]) {
      const v = metroPiece(m, { x: x!, y: y!, w: 640, h: 640 });
      expect(v.buildings.length).toBeGreaterThan(150);
      for (const b of v.buildings) {
        expect(b.entry).toBeDefined();
        expect(b.address?.street).toBeTruthy();
      }
    }
  });

  it("tem um centro construído, e não um cruzamento de todas as avenidas num ponto", () => {
    const m = sp("atual");
    const v = metroPiece(m, { x: -400, y: -400, w: 800, h: 800 });
    expect(v.buildings.length).toBeGreaterThan(300);
    const meet = m.avenues.filter((a) => a.points.some(([x, y]) => Math.hypot(x, y) < 100));
    expect(meet).toHaveLength(0);
  });

  it("não repete o nome dos bairros", () => {
    const names = sp().districts.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("não põe uma construção em cima da outra", () => {
    const v = metroPiece(sp(), { x: 900, y: -700, w: 640, h: 640 });
    const near = v.buildings;
    let bad = 0;
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const a = near[i]!;
        const b = near[j]!;
        if (Math.hypot(a.center[0] - b.center[0], a.center[1] - b.center[1]) > 90) continue;
        if (overlaps(a.corners, b.corners, -0.5)) bad++;
      }
    expect(bad).toBe(0);
  });

  it("gera a mesma casa em trechos diferentes", () => {
    const m = sp();
    const at = (x: number, y: number) =>
      metroPiece(m, { x, y, w: 640, h: 640 }).buildings.map(
        (b) =>
          `${Math.round(b.center[0] + x)},${Math.round(b.center[1] + y)},${b.model},${b.address!.number}`,
      );
    const a = new Set(at(0, 0));
    const shared = at(320, 0).filter((k) => a.has(k));
    expect(shared.length).toBeGreaterThan(100);
  });

  it("não constrói dentro da água", () => {
    const m = planMetro({ seed: 7, population: SP, wet: ([x]) => x > 100 });
    const v = metroPiece(m, { x: -320, y: -320, w: 640, h: 640 });
    expect(v.buildings.length).toBeGreaterThan(50);
    for (const b of v.buildings) for (const [x] of b.corners) expect(x - 320).toBeLessThan(101);
  });

  it("entende a população escrita por extenso", () => {
    expect(parsePopulation("13 milhões")).toBe(13_000_000);
    expect(parsePopulation("13 milhoes")).toBe(13_000_000);
    expect(parsePopulation("1,5 milhão")).toBe(1_500_000);
    expect(parsePopulation("800 mil")).toBe(800_000);
    expect(parsePopulation("13.000.000")).toBe(13_000_000);
    expect(parsePopulation("12 000 habitantes")).toBe(12_000);
  });
});

describe("metrópole na beira da água", () => {
  // um lago largo no meio e um rio estreito a leste
  const wet = ([x, y]: Pt) => Math.hypot(x, y) < 600 || Math.abs(x - 1500) < 40;
  const m = planMetro({ seed: 7, population: 13_000_000, walls: true, citadel: true, wet });

  /** O maior trecho seguido sobre a água, em unidades. */
  const longest = (points: Pt[]) => {
    let most = 0;
    let run = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1]!, points[i]!];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5);
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        run = wet([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) ? run + 5 : 0;
        most = Math.max(most, run);
      }
    }
    return most;
  };

  it("tem um ponto em terra firme perto do centro para chegar olhando ruas", () => {
    const [x, y] = dryCenter(m);
    expect(wet([x, y])).toBe(false);
    expect(Math.hypot(x, y)).toBeLessThan(1200);
    expect(dryCenter(planMetro({ seed: 7, population: 13_000_000 }))).toEqual([0, 0]);
  });

  it("não passa avenida por cima de água larga", () => {
    expect(Math.max(...m.avenues.map((a) => longest(a.points)))).toBeLessThanOrEqual(260);
  });

  it("ainda cruza o rio estreito com ponte", () => {
    expect(m.bridges.some((b) => b.points.some(([x]) => Math.abs(x - 1500) < 40))).toBe(true);
  });

  it("abre a muralha onde há água", () => {
    const dryWall = planMetro({ seed: 7, population: 13_000_000, walls: true });
    // uma faixa de água cortando a muralha da cidade velha
    const across = ([x]: Pt) => Math.abs(x) < 50;
    const cut = planMetro({ seed: 7, population: 13_000_000, walls: true, wet: across });
    const near = { x: -900, y: -900, w: 1800, h: 1800 };
    const open = metroPiece(cut, near).gates.filter((g) => across([g.x + near.x, g.y + near.y]));
    expect(open.length).toBeGreaterThan(4);
    expect(dryWall.wall).toEqual(cut.wall);
  });

  it("põe a cidadela e os marcos em terra firme", () => {
    expect(m.citadel!.some(wet)).toBe(false);
    expect(m.landmarks.some((l) => wet(l.at))).toBe(false);
  });
});
