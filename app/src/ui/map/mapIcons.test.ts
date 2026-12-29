import { describe, expect, it } from "vitest";
import { cityDotRadius } from "./mapIcons";

describe("marcador de cidade", () => {
  it("cresce com a população", () => {
    const sizes = [200, 1000, 5000, 20000].map((p) => cityDotRadius(p, false));
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]!).toBeGreaterThan(sizes[i - 1]!);
  });

  it("é maior na capital e não passa do legível", () => {
    expect(cityDotRadius(5000, true)).toBeGreaterThan(cityDotRadius(5000, false));
    expect(cityDotRadius(10_000_000, true)).toBeLessThanOrEqual(8);
    expect(cityDotRadius(0, false)).toBeGreaterThanOrEqual(2.5);
  });
});
