/*
 * Passar o mouse no nome de um estado ou de uma cidade destaca, com baixa
 * opacidade, a extensão do território (ver `territory`).
 */
import { COLS, ROWS } from "../../world/worldgen";

/** De quem é o território. */
export type Area = { state: number } | { burg: string };

/** Um nome (ou ponto) desenhado, na tela. */
export interface AreaHit {
  of: Area;
  box: [x0: number, y0: number, x1: number, y1: number];
}

export const areaKey = (of: Area) => ("state" in of ? `e${of.state}` : `c${of.burg}`);

/** O território do nome sob o ponto; onde se cruzam, o desenhado por último. */
export function areaAt(hits: readonly AreaHit[], x: number, y: number): Area | null {
  for (let i = hits.length - 1; i >= 0; i--) {
    const [x0, y0, x1, y1] = hits[i]!.box;
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return hits[i]!.of;
  }
  return null;
}

/** Cor (RGBA) de cada valor de `territory`: dentro, quase transparente; a borda, mais. */
export const AREA_PIXELS = [
  [0, 0, 0, 0],
  [255, 240, 200, 80],
  [255, 250, 230, 180],
] as const;

/** A transparência num ponto qualquer (em células), suavizada entre as vizinhas. */
export function areaAlpha(cells: Uint8Array, x: number, y: number): number {
  const x0 = Math.floor(x - 0.5);
  const y0 = Math.floor(y - 0.5);
  const tx = x - 0.5 - x0;
  const ty = y - 0.5 - y0;
  const at = (i: number, j: number) =>
    j < 0 || j >= ROWS ? 0 : AREA_PIXELS[cells[j * COLS + ((i + COLS) % COLS)]!]![3];
  return (
    (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) +
    (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty
  );
}

/** O território numa imagem do tamanho da grade do mapa. */
export function areaCanvas(cells: Uint8Array): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = COLS;
  c.height = ROWS;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(COLS, ROWS);
  cells.forEach((v, i) => {
    if (v) img.data.set(AREA_PIXELS[v]!, i * 4);
  });
  ctx.putImageData(img, 0, 0);
  return c;
}
