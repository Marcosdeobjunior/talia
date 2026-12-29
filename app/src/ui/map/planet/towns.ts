/*
 * As cidades para o shader do planeta, que desenha a área construída no próprio
 * relevo: por cidade, a direção na esfera e o raio (radianos).
 */
import { COLS, ROWS } from "../../../world/worldgen";
import { planetDir } from "./camera";

/** Quantas cabem no shader (o limite de uniforms de um WebGL2 qualquer). */
export const MAX_TOWNS = 160;

/** Raio de uma cidade grande: meio desenho das ruas (0,3 célula). */
const RADIUS = (0.3 * 2 * Math.PI) / COLS;

export function townData(
  burgs: readonly { id: string; x: number; y: number }[],
  capitals: ReadonlySet<string>,
  population: (id: string) => number,
): Float32Array {
  const chosen = [...burgs]
    .sort(
      (a, b) =>
        Number(capitals.has(b.id)) - Number(capitals.has(a.id)) ||
        population(b.id) - population(a.id),
    )
    .slice(0, MAX_TOWNS);
  const data = new Float32Array(chosen.length * 4);
  chosen.forEach((b, i) => {
    const lon = (b.x / COLS) * 2 * Math.PI - Math.PI;
    const lat = Math.PI / 2 - (b.y / ROWS) * Math.PI;
    const size = capitals.has(b.id) ? 1.25 : population(b.id) >= 5000 ? 1 : 0.75;
    data.set([...planetDir(lon, lat), RADIUS * size], i * 4);
  });
  return data;
}
