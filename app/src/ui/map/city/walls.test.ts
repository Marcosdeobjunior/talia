import { describe, expect, it } from "vitest";
import { wallRuns } from "./walls";
import type { Pt } from "../../../world/geom";

const square: Pt[] = [
  [0, 0],
  [200, 0],
  [200, 200],
  [0, 200],
];
/** Água nos pontos em que a função diz. */
const water = (wet: (x: number, y: number) => boolean) => (p: Pt) => wet(p[0], p[1]);

describe("muralha", () => {
  it("sem água nem portão, é uma volta inteira com torre em cada canto", () => {
    const { runs, towers } = wallRuns(square, () => false);
    expect(runs).toHaveLength(1);
    expect(towers).toHaveLength(4);
  });

  it("um portão de estrada só interrompe o muro", () => {
    const { runs, towers } = wallRuns(
      square,
      water((x, y) => y === 0 && x > 95 && x < 105),
    );
    expect(runs.length).toBeGreaterThanOrEqual(1);
    // os quatro cantos e as duas torres do portão
    expect(towers).toHaveLength(6);
  });

  it("não deixa pedaços soltos no meio da água", () => {
    // o lado de cima é um lago, com uma ilhota de 20 no meio
    const { runs, towers } = wallRuns(
      square,
      water((x, y) => y === 0 && x > 10 && x < 190 && !(x > 90 && x < 110)),
    );
    const inLake = (p: Pt) => p[1] === 0 && p[0] > 40 && p[0] < 160;
    expect(runs.flat().some(inLake)).toBe(false);
    expect(towers.some(inLake)).toBe(false);
  });
});
