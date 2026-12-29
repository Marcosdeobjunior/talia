import { describe, expect, it } from "vitest";
import { territory } from "./territory";
import { COLS, ROWS } from "./worldgen";

/** Metade oeste do estado 0, metade leste do 1, e uma faixa de mar no alto. */
const owner = new Int16Array(COLS * ROWS);
for (let i = 0; i < owner.length; i++)
  owner[i] = Math.floor(i / COLS) < 20 ? -1 : i % COLS < COLS / 2 ? 0 : 1;
const at = (x: number, y: number) => y * COLS + x;
const burgs = [
  { id: "a", x: 50.5, y: 100.5 },
  { id: "b", x: 250.5, y: 100.5 },
  { id: "c", x: 500.5, y: 100.5 },
];

describe("território", () => {
  it("de um estado são as terras dele", () => {
    const cells = territory(owner, burgs, { state: 0 });
    expect(cells[at(100, 100)]).toBeGreaterThan(0);
    expect(cells[at(500, 100)]).toBe(0);
    expect(cells[at(100, 5)]).toBe(0);
  });

  it("marca a borda à parte, para o contorno", () => {
    const cells = territory(owner, burgs, { state: 0 });
    expect(cells[at(100, 100)]).toBe(1);
    expect(cells[at(COLS / 2 - 1, 100)]).toBe(2);
  });

  it("de uma cidade são as terras do estado dela mais perto dela que das outras", () => {
    const cells = territory(owner, burgs, { burg: "a" });
    expect(cells[at(50, 100)]).toBeGreaterThan(0);
    expect(cells[at(140, 100)]).toBeGreaterThan(0);
    expect(cells[at(160, 100)]).toBe(0);
    // a cidade c é de outro estado: não divide terra com a
    expect(cells[at(500, 100)]).toBe(0);
  });
});
