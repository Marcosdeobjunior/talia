import { describe, expect, it } from "vitest";
import { COLS, ROWS } from "../../world/worldgen";
import { areaAlpha, areaAt, AREA_PIXELS, type AreaHit } from "./areas";

const hits: AreaHit[] = [
  { of: { state: 2 }, box: [0, 0, 200, 40] },
  { of: { burg: "a" }, box: [50, 10, 90, 24] },
];

describe("nome sob o mouse", () => {
  it("diz de qual estado ou cidade é o território a destacar", () => {
    expect(areaAt(hits, 10, 10)).toEqual({ state: 2 });
    expect(areaAt(hits, 300, 10)).toBeNull();
  });

  it("onde os nomes se cruzam, vale o que está por cima", () => {
    expect(areaAt(hits, 60, 15)).toEqual({ burg: "a" });
  });
});

describe("destaque no globo", () => {
  it("tem a borda suave: entre uma célula de dentro e uma de fora, meio-tom", () => {
    const cells = new Uint8Array(COLS * ROWS);
    cells[10 * COLS + 10] = 1;
    const inside = AREA_PIXELS[1][3];
    expect(areaAlpha(cells, 10.5, 10.5)).toBeCloseTo(inside);
    expect(areaAlpha(cells, 11, 10.5)).toBeCloseTo(inside / 2);
    expect(areaAlpha(cells, 12, 10.5)).toBe(0);
  });
});
