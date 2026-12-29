/*
 * A extensão de um estado ou de uma cidade, célula a célula, para destacar ao
 * passar o mouse no nome. A de uma cidade são as terras do estado dela mais
 * perto dela que das outras cidades do mesmo estado.
 */
import { cellOf, COLS, ROWS } from "./worldgen";

type City = { id: string; x: number; y: number };

/** 0 fora, 1 dentro, 2 na borda. `owner` é o estado de cada célula (-1: nenhum). */
export function territory(
  owner: ArrayLike<number>,
  burgs: readonly City[],
  of: { state: number } | { burg: string },
): Uint8Array {
  const inside = new Uint8Array(COLS * ROWS);
  if ("state" in of) {
    for (let i = 0; i < inside.length; i++) inside[i] = owner[i] === of.state ? 1 : 0;
  } else {
    const city = burgs.find((b) => b.id === of.burg);
    const k = city ? owner[cellOf(city.x, city.y)]! : -1;
    if (k >= 0) {
      const rivals = burgs.filter((b) => owner[cellOf(b.x, b.y)] === k);
      for (let y = 0; y < ROWS; y++) {
        const narrow = Math.cos((0.5 - (y + 0.5) / ROWS) * Math.PI);
        for (let x = 0; x < COLS; x++) {
          const i = y * COLS + x;
          if (owner[i] !== k) continue;
          let best = Infinity;
          let id = "";
          for (const b of rivals) {
            const around = Math.abs(x + 0.5 - b.x);
            const d = Math.hypot(Math.min(around, COLS - around) * narrow, y + 0.5 - b.y);
            if (d < best) [best, id] = [d, b.id];
          }
          if (id === of.burg) inside[i] = 1;
        }
      }
    }
  }
  const cells = Uint8Array.from(inside);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      if (!inside[i]) continue;
      const out =
        !inside[y * COLS + ((x + 1) % COLS)] ||
        !inside[y * COLS + ((x + COLS - 1) % COLS)] ||
        (y > 0 && !inside[i - COLS]) ||
        (y < ROWS - 1 && !inside[i + COLS]);
      if (out) cells[i] = 2;
    }
  return cells;
}
