import { describe, expect, it } from "vitest";
import { planMetro } from "../../../world/metro";
import { drawMetroLabels } from "./metroDraw";

/** Os textos escritos com o centro da tela num ponto da cidade, bem de perto. */
function written(at: [number, number]) {
  const texts: string[] = [];
  const ctx = {
    canvas: { getBoundingClientRect: () => ({ width: 300, height: 300 }) },
    measureText: (t: string) => ({ width: t.length * 5 }),
    fillText: (t: string) => texts.push(t),
    strokeText: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
  } as unknown as CanvasRenderingContext2D;
  const m = planMetro({ seed: 7, population: 13_000_000, era: "atual" });
  const k = 3;
  const t = { a: k, b: 0, c: 0, d: k, e: 150 - at[0] * k, f: 150 - at[1] * k };
  drawMetroLabels(ctx, m, "satelite", t, { w: 300, h: 300 }, null, []);
  return texts.filter((s) => /^(Rua|Travessa) /.test(s));
}

describe("nomes de ruas na metrópole", () => {
  it("não escreve nome de rua em cima da praça central", () => {
    expect(written([0, 0])).toEqual([]);
  });

  it("escreve os nomes das ruas fora dela", () => {
    expect(written([900, 700]).length).toBeGreaterThan(0);
  });
});
