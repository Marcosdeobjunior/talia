/*
 * Os pixels de um trecho do fundo do mapa, com o desenho certo para o estilo: o Satélite usa o
 * realista (`realistic.ts`); os outros estilos e o disco dos polos usam `bakePixels`.
 */
import type { BakeInput } from "./bakeAsync";
import { renderRealistic } from "./realistic";
import { bakePixels, setBakeTexture, type BaseRegion, type PolarSpec } from "./worldRender";

export function bakeTile(input: BakeInput, res: number, region: BaseRegion, polar?: PolarSpec) {
  if (input.mode === "satelite" && !polar)
    return renderRealistic(input.map, input.d, region, res, input.texture);
  setBakeTexture(input.texture);
  return bakePixels(input.map, input.d, input.mode, input.states, res, input.faith, region, polar);
}
