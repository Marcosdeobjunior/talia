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

  it("não se escreve enquanto o desenho quase não aparece", () => {
    expect(at(30).written).toEqual([]);
  });
});
