import { describe, expect, it } from "vitest";
import { defaultMapOptions, generateVillage, MAP_W } from "../../../world/village";
import { drawCityLabels } from "./draw";

/** Um contexto de mentira que só anota onde cada texto foi escrito. */
function recorder() {
  const written: { text: string; y: number }[] = [];
  let y = 0;
  const ctx = new Proxy(
    {
      canvas: { getBoundingClientRect: () => ({ width: 1000, height: 800 }) },
      measureText: (t: string) => ({ width: t.length * 7 }),
      translate: (_x: number, at: number) => (y = at),
      fillText: (text: string) => written.push({ text, y }),
    } as Record<string, unknown>,
    { get: (target, key: string) => target[key] ?? (() => {}), set: () => true },
  );
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written };
}

describe("nome da cidade desenhada", () => {
  const village = generateVillage({ ...defaultMapOptions(3), size: "cidade" });
  const at = (width: number) => {
    const { ctx, written } = recorder();
    const rect = { x: 400, y: 300, w: width, h: width * 0.625 };
    drawCityLabels(ctx, village, rect, "Serion", "satelite");
    return { written, rect };
  };

  it("fica acima do desenho já quando ele é pequeno, para não ficar coberto", () => {
    const { written, rect } = at(90);
    const name = written.find((w) => w.text === "Serion")!;
    const tops = village.buildings.map((b) => b.center[1]).sort((a, b) => a - b);
    const top = rect.y + tops[Math.floor(tops.length * 0.05)]! * (rect.w / MAP_W);
    expect(name.y).toBeLessThanOrEqual(top - 8);
  });

  it("não cobre os telhados quando a cidade já é grande na tela", () => {
    const { written, rect } = at(640);
    const name = written.find((w) => w.text === "Serion")!;
    const roofs = village.buildings.map((b) => Math.min(...b.corners.map((c) => c[1])));
    roofs.sort((a, b) => a - b);
    const roof = rect.y + roofs[Math.floor(roofs.length * 0.05)]! * (rect.w / MAP_W);
    // o nome (17 px de altura, centrado) termina antes do telhado mais alto
    expect(name.y + 8).toBeLessThanOrEqual(roof);
  });

  it("num povoado pequeno os bairros não se amontoam sobre as casas", () => {
    const districts = (population: number) => {
      const v = generateVillage({
        ...defaultMapOptions(9),
        geo: { seed: 9, population, roads: [0, 3] },
      });
      const { ctx, written } = recorder();
      drawCityLabels(ctx, v, { x: 200, y: 200, w: 640, h: 400 }, "Serion", "satelite");
      const names = v.districts.map((d) => d.name.toLocaleUpperCase("pt-BR"));
      return written.filter((w) => names.includes(w.text)).length;
    };
    expect(districts(400)).toBe(0);
    expect(districts(20000)).toBeGreaterThan(2);
  });

  it("numa cidade de desenho maior, o nome segue acima dos telhados dela", () => {
    const big = generateVillage({
      ...defaultMapOptions(9),
      geo: { seed: 9, population: 64_000, roads: [0, 3] },
    });
    const { ctx, written } = recorder();
    const rect = { x: 100, y: 100, w: 800, h: 800 * (big.height / big.width) };
    drawCityLabels(ctx, big, rect, "Serion", "satelite");
    const name = written.find((w) => w.text === "Serion")!;
    const roofs = big.buildings.map((b) => Math.min(...b.corners.map((c) => c[1])));
    roofs.sort((a, b) => a - b);
    const roof = rect.y + roofs[Math.floor(roofs.length * 0.05)]! * (rect.w / big.width);
    expect(name.y + 8).toBeLessThanOrEqual(roof);
    expect(name.y).toBeGreaterThan(roof - 40);
  });

  it("não se escreve enquanto o desenho quase não aparece", () => {
    expect(at(30).written).toEqual([]);
  });
});
