import { describe, expect, it } from "vitest";
import { cellOfDir, faceDirs, neighbors } from "./cube";
import { bakeLights } from "./lights";

const n = 64;
const dirs = faceDirs(n);
const nb = neighbors(n);
/** terra em z > 0 (metade da esfera), mar no resto */
const height = Float32Array.from({ length: 6 * n * n }, (_, k) =>
  dirs[k * 3 + 2]! > 0 ? 0.3 : -1,
);
const at = (x: number, y: number, z: number) => {
  const l = Math.hypot(x, y, z);
  return cellOfDir(x / l, y / l, z / l, n);
};

describe("luzes das cidades", () => {
  const lights = bakeLights(
    [
      { dir: [0, 0, 1], size: 1 },
      { dir: [0.6, 0, 0.8], size: 0.2 },
      { dir: [1, 0, 0.02], size: 1 },
    ],
    height,
    dirs,
    nb,
    n,
  );

  it("acende a cidade, mais forte na maior", () => {
    expect(lights[at(0, 0, 1)]).toBeGreaterThan(200);
    expect(lights[at(0.6, 0, 0.8)]).toBeGreaterThan(20);
    expect(lights[at(0.6, 0, 0.8)]!).toBeLessThan(lights[at(0, 0, 1)]!);
  });

  it("não acende o mar nem o outro lado do mundo", () => {
    expect(lights[at(1, 0, -0.02)]).toBe(0);
    expect(lights[at(0, 0, -1)]).toBe(0);
    expect(lights[at(-0.7, 0.1, 0.7)]).toBe(0);
  });

  it("sem cidades fica tudo apagado", () => {
    expect(bakeLights([], height, dirs, nb, n).every((v) => v === 0)).toBe(true);
  });
});
