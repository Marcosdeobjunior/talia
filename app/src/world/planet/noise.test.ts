import { describe, expect, it } from "vitest";
import { fbm, noise, ridged } from "./noise";

describe("ruído do planeta", () => {
  it("é determinístico, limitado, variado e contínuo", () => {
    const values: number[] = [];
    for (let i = 0; i < 2000; i++) {
      const x = i * 0.137;
      const v = noise(x, x * 0.71, -x * 0.33);
      expect(v).toBe(noise(x, x * 0.71, -x * 0.33));
      expect(Math.abs(v)).toBeLessThanOrEqual(1.3);
      expect(Math.abs(v - noise(x + 0.001, x * 0.71, -x * 0.33))).toBeLessThan(0.02);
      values.push(v);
    }
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.8);
  });

  it("fbm soma oitavas e ridged fica entre 0 e 1", () => {
    expect(fbm(1.3, 2.1, 0.4, 1)).toBeCloseTo(0.5 * noise(1.3, 2.1, 0.4), 10);
    for (let i = 0; i < 200; i++) {
      const r = ridged(i * 0.31, i * 0.17, i * 0.09, 4);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
  });
});
