import { describe, expect, it } from "vitest";
import { cellOfDir, faceDirs, neighbors, resample } from "./cube";

const angle = (d: Float32Array, a: number, b: number) =>
  Math.acos(
    Math.min(
      1,
      d[a * 3]! * d[b * 3]! + d[a * 3 + 1]! * d[b * 3 + 1]! + d[a * 3 + 2]! * d[b * 3 + 2]!,
    ),
  );

describe("cubo-esfera", () => {
  const N = 8;
  const d = faceDirs(N);

  it("a direção de cada texel volta para o mesmo texel", () => {
    expect(d.length).toBe(6 * N * N * 3);
    for (let k = 0; k < 6 * N * N; k++)
      expect(cellOfDir(d[k * 3]!, d[k * 3 + 1]!, d[k * 3 + 2]!, N)).toBe(k);
  });

  it("os vizinhos são próximos na esfera, inclusive entre faces", () => {
    const nb = neighbors(N);
    const step = Math.PI / 2 / N;
    for (let k = 0; k < 6 * N * N; k++)
      for (let o = 0; o < 8; o++) {
        const j = nb[k * 8 + o]!;
        expect(j).not.toBe(k);
        expect(angle(d, k, j)).toBeLessThan(step * 2.3);
      }
  });

  it("amplia um campo sem deixar emenda entre as faces", () => {
    const small = faceDirs(16);
    const src = Float32Array.from({ length: 6 * 16 * 16 }, (_, k) => small[k * 3 + 1]!);
    const big = faceDirs(32);
    const out = resample(src, 16, big, 32);
    for (let k = 0; k < out.length; k++)
      expect(Math.abs(out[k]! - big[k * 3 + 1]!)).toBeLessThan(0.08);
  });
});
