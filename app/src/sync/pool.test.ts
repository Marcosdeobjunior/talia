import { describe, expect, it } from "vitest";
import { runPool } from "./pool";

const tick = () => new Promise((r) => setTimeout(r, 1));

describe("runPool", () => {
  it("roda todos sem passar do limite", async () => {
    let active = 0;
    let peak = 0;
    const done: number[] = [];
    await runPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await tick();
      done.push(n);
      active--;
    });
    expect(peak).toBe(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("para de começar novos e repassa o erro", async () => {
    const started: number[] = [];
    await expect(
      runPool([1, 2, 3, 4, 5], 1, async (n) => {
        started.push(n);
        if (n === 2) throw new Error("falhou");
      }),
    ).rejects.toThrow("falhou");
    expect(started).toEqual([1, 2]);
  });

  it("lista vazia", async () => {
    await runPool([], 4, async () => {
      throw new Error("não deveria rodar");
    });
  });
});
