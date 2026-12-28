import { describe, expect, it } from "vitest";
import { cloudAmount, planetCamera, planetDir } from "./camera";

const dot = (a: readonly number[], b: readonly number[]) =>
  a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

describe("câmera do planeta", () => {
  it("usa o mesmo sistema das texturas (y para o norte, z na longitude 0)", () => {
    const close = (a: readonly number[], b: number[]) =>
      b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, 6));
    close(planetDir(0, 0), [0, 0, 1]);
    close(planetDir(Math.PI / 2, 0), [1, 0, 0]);
    close(planetDir(0, Math.PI / 2), [0, 1, 0]);
  });

  it("olha o ponto do centro, com leste à direita e norte para cima", () => {
    const c = planetCamera(1.1, 0.4);
    expect(dot(c.f, planetDir(1.1, 0.4))).toBeCloseTo(1, 6);
    expect(dot(c.r, planetDir(1.11, 0.4))).toBeGreaterThan(0);
    expect(dot(c.u, planetDir(1.1, 0.41))).toBeGreaterThan(0);
    for (const [a, b] of [
      [c.f, c.r],
      [c.f, c.u],
      [c.r, c.u],
    ] as const)
      expect(dot(a, b)).toBeCloseTo(0, 6);
  });
});

describe("nuvens pelo zoom", () => {
  it("cheias de longe, somem ao aproximar", () => {
    expect(cloudAmount(0.3)).toBe(1);
    expect(cloudAmount(0.42)).toBe(1);
    expect(cloudAmount(0.8)).toBeGreaterThan(0.2);
    expect(cloudAmount(0.8)).toBeLessThan(0.8);
    expect(cloudAmount(1.2)).toBe(0);
    expect(cloudAmount(5)).toBe(0);
  });
});
