/* O que o planeta realista lê do mundo, e a chave que diz quando refazê-lo. */
import { hasher } from "../hiCache";
import { drawHeights, riverLine } from "../worldRender";
import { COLS, ROWS, SEA, type Derived, type WorldMap } from "../worldgen";
import { cellToDir } from "./grid";
import type { CityLight } from "./lights";
import { hash } from "./noise";
import type { PlanetInput } from "./terrain";

/** Muda quando o desenho do planeta muda (invalida o que está guardado). */
const VERSION = 1;

export function planetInput(map: WorldMap, d: Derived): PlanetInput {
  return {
    cols: COLS,
    rows: ROWS,
    sea: SEA,
    seed: map.options.seed,
    elevation: drawHeights(d),
    moist: d.moist,
    tempC: d.tempC,
    lake: Uint8Array.from(d.lake, (v) => (v >= 0 ? 1 : 0)),
    rivers: d.rivers.map((r) => ({ points: riverLine(r, d), width: r.width })),
  };
}

export function planetCities(map: WorldMap): CityLight[] {
  const capitals = new Set(map.states.map((s) => s.capital));
  return map.burgs.map((b) => {
    // um número fixo por cidade, para as vilas não brilharem todas igual
    let id = 0;
    for (const c of b.id) id = (Math.imul(id, 31) + c.charCodeAt(0)) | 0;
    return {
      dir: cellToDir(b.x, b.y, COLS, ROWS),
      size: capitals.has(b.id) ? 1 : 0.2 + 0.55 * hash(id, 5, 9),
    };
  });
}

export function planetKey(input: PlanetInput): string {
  const h = hasher();
  h.text(`planeta:${VERSION}:${input.cols}x${input.rows}:${input.seed}`);
  for (const a of [input.elevation, input.moist, input.tempC, input.lake])
    h.bytes(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  h.text(JSON.stringify(input.rivers));
  return h.done();
}
