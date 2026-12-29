/*
 * As cidades para o shader do planeta, que desenha a área construída no próprio
 * relevo: por cidade, a direção na esfera e o raio (radianos).
 */
import { METRO_FROM } from "../../../world/metro";
import { townRadius } from "../../../world/townPlan";
import { MAP_W } from "../../../world/village";
import { COLS, ROWS } from "../../../world/worldgen";
import { CITY_CELLS, metroCells } from "../city/zoom";
import { planetDir } from "./camera";

/** Quantas cabem no shader (o limite de uniforms de um WebGL2 qualquer). */
export const MAX_TOWNS = 160;

/** Unidade do desenho das ruas, em radianos. */
const UNIT = (CITY_CELLS / MAP_W) * ((2 * Math.PI) / COLS);
/** A mancha cobre até uns 3/4 do raio dado ao shader (o resto é a borda). */
const COVER = 0.775;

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
    // do tamanho da cidade desenhada, em qualquer zoom
    const people = population(b.id);
    // uma metrópole tem a escala dela no mapa, e a borda irregular fica junto dela
    const radius =
      people >= METRO_FROM
        ? metroCells(people) * ((2 * Math.PI) / COLS) * 0.65
        : townRadius(people) * UNIT;
    data.set([...planetDir(lon, lat), radius / COVER], i * 4);
  });
  return data;
}
