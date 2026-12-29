import { describe, expect, it } from "vitest";
import {
  CITY_CELLS,
  CITY_MAX_S,
  cityAlpha,
  cityRect,
  citiesInView,
  coveredByTown,
  DEEP_S,
  patchAlpha,
  zoomStep,
  cityDepth,
  metroCells,
} from "./zoom";

const size = { w: 1200, h: 800 };
/** Vista com a célula (100, 50) no meio da tela. */
const at = (s: number) => ({ s, x: size.w / 2 - 100 * s, y: size.h / 2 - 50 * s });
const burgs = [{ id: "a", x: 100, y: 50 }];
const step = (s: number, factor: number, mx: number, my: number) =>
  zoomStep({ view: at(s), factor, mx, my, burgs, min: 2, max: 30 });

describe("cidade no zoom", () => {
  it("some de longe e aparece inteira de perto", () => {
    expect(cityAlpha(30)).toBe(0);
    expect(cityAlpha(220 / CITY_CELLS)).toBe(1);
    const mid = cityAlpha(56 / CITY_CELLS);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it("não some em zoom nenhum: a área construída só sai com as ruas já inteiras", () => {
    for (let s = 1; s <= CITY_MAX_S; s *= 1.05)
      expect([Math.round(s), Math.max(cityAlpha(s), patchAlpha(s))]).toEqual([Math.round(s), 1]);
    expect(patchAlpha(DEEP_S)).toBe(0);
  });

  it("com o desenho na tela, os marcadores colados à cidade dão lugar a ele", () => {
    const wonder = { x: 99.4, y: 49.3 };
    expect(coveredByTown(wonder, burgs, 150)).toBe(true);
    expect(coveredByTown(wonder, burgs, 10)).toBe(false);
    expect(coveredByTown({ x: 104, y: 50 }, burgs, 150)).toBe(false);
  });

  it("fica centrada no ponto da cidade", () => {
    const r = cityRect(burgs[0]!, at(1000));
    expect(r.w).toBeCloseTo(800);
    expect(r.h).toBeCloseTo(500);
    expect(r.x + r.w / 2).toBeCloseTo(600);
    expect(r.y + r.h / 2).toBeCloseTo(400);
  });

  it("só lista as cidades que aparecem na tela", () => {
    const far = { id: "b", x: 300, y: 50 };
    expect(citiesInView(at(1000), size, [...burgs, far]).map((c) => c.id)).toEqual(["a"]);
    expect(citiesInView(at(30), size, burgs)).toEqual([]);
  });

  it("longe de cidades, o zoom para no limite de sempre", () => {
    expect(step(25, 2, 100, 100).s).toBe(30);
  });

  it("perto de uma cidade, passa do limite e ancora nela", () => {
    const next = step(25, 2, 680, 450);
    expect(next.s).toBe(50);
    expect([next.mx, next.my]).toEqual([600, 400]);
  });

  it("não passa do zoom máximo das ruas nem do mínimo", () => {
    expect(step(3000, 3, 600, 400).s).toBe(CITY_MAX_S);
    expect(step(3, 0.1, 10, 10).s).toBe(2);
  });

  it("ao afastar, o zoom segue o ponteiro", () => {
    const next = step(1000, 0.5, 680, 450);
    expect([next.s, next.mx, next.my]).toEqual([500, 680, 450]);
  });

  it("já dentro da cidade, ainda aproxima com o ponteiro longe do centro dela", () => {
    const next = step(2000, 1.5, 1150, 750);
    expect(next.s).toBe(3000);
  });
});

describe("cidade maior que o quadro comum", () => {
  const view = { s: 1000, x: 0, y: 0 };
  const size = { w: 800, h: 600 };
  // o quadro comum (800 px) acaba antes da tela; o da cidade grande entra nela
  const burg = { x: -0.6, y: 0.3 };

  it("continua desenhada quando só a beirada aparece", () => {
    expect(citiesInView(view, size, [burg])).toHaveLength(0);
    expect(citiesInView(view, size, [burg], () => 2)).toHaveLength(1);
  });

  it("ocupa um retângulo maior, centrado no mesmo ponto", () => {
    const small = cityRect(burg, view);
    const big = cityRect(burg, view, 2);
    expect(big.w).toBeCloseTo(small.w * 2);
    expect(big.x + big.w / 2).toBeCloseTo(small.x + small.w / 2);
    expect(big.y + big.h / 2).toBeCloseTo(small.y + small.h / 2);
  });
});

describe("metrópole no mapa", () => {
  const half = 2.3;
  const sp = { x: 100, y: 100, half, depth: cityDepth(13_000_000) };
  const view = { s: 3000, x: -100 * 3000 + 500, y: -100 * 3000 + 400 };

  it("é bem maior que uma cidade grande, mas não toma o continente", () => {
    expect(metroCells(13_000_000)).toBeGreaterThan(1.2);
    expect(metroCells(13_000_000)).toBeLessThan(2.2);
  });

  it("deixa aproximar até as casas em qualquer ponto dela", () => {
    const step = { view, factor: 100, mx: 900, my: 700, min: 1, max: 30 };
    const next = zoomStep({ ...step, burgs: [sp] });
    expect(next.s).toBeGreaterThan(CITY_MAX_S * 5);
    expect([next.mx, next.my]).toEqual([900, 700]);
    expect(zoomStep({ ...step, burgs: [{ x: 100, y: 100 }] }).s).toBeLessThanOrEqual(CITY_MAX_S);
  });
});
