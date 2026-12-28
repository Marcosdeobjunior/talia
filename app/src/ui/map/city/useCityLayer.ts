/*
 * As cidades sobre o mapa plano: a mesma da ficha (mesmas opções), desenhada
 * uma vez e guardada, com os nomes e a escala em metros.
 */
import { useCallback, useRef } from "react";
import type { Note } from "../../../manuscript/types";
import { settlementInfo } from "../../../world/settlement";
import { generateVillage, MAP_W, type VillageMap } from "../../../world/village";
import type { Derived, WorldMap } from "../../../world/worldgen";
import { drawCityLabels, METRES_PER_UNIT, paintCity } from "./draw";
import { CITY_CELLS, cityAlpha, citiesInView, cityRect, type View } from "./zoom";

/** Imagens de cidade guardadas (cada uma ocupa uns 14 MB). */
const KEEP = 6;

export function useCityLayer(map: WorldMap, derived: Derived, notes: readonly Note[]) {
  const cache = useRef(new Map<string, { village: VillageMap; image: HTMLCanvasElement }>());
  return useCallback(
    (
      ctx: CanvasRenderingContext2D,
      view: View,
      size: { w: number; h: number },
      look: "satelite" | "mapa",
      scale: boolean,
    ) => {
      const alpha = cityAlpha(view.s);
      if (alpha <= 0) return;
      const capitals = new Set(map.states.map((s) => s.capital));
      const shown = citiesInView(view, size, map.burgs);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingQuality = "high";
      for (const b of shown) {
        const note = notes.find((n) => n.id === b.noteId);
        const { preview } = settlementInfo(
          b,
          capitals.has(b.id),
          map.heights,
          derived,
          note?.fields ?? {},
          map.cultures ?? [],
        );
        const key = `${look}|${JSON.stringify(preview)}`;
        let city = cache.current.get(key);
        if (!city) {
          const village = generateVillage(preview);
          city = { village, image: paintCity(village, look) };
          for (const old of cache.current.keys()) {
            if (cache.current.size < KEEP) break;
            cache.current.delete(old);
          }
          cache.current.set(key, city);
        }
        const r = cityRect(b, view);
        ctx.drawImage(city.image, r.x, r.y, r.w, r.h);
        drawCityLabels(ctx, city.village, r, b.name, look);
      }
      if (scale && shown.length) metreScale(ctx, view, size);
      ctx.restore();
    },
    [map, derived, notes],
  );
}

/** Barra de escala em metros, na medida das construções. */
function metreScale(ctx: CanvasRenderingContext2D, view: View, size: { w: number; h: number }) {
  const metresPerPx = (METRES_PER_UNIT * MAP_W) / (view.s * CITY_CELLS);
  const target = metresPerPx * 120;
  const step = 10 ** Math.floor(Math.log10(target));
  const nice = (target / step >= 5 ? 5 : target / step >= 2 ? 2 : 1) * step;
  const len = nice / metresPerPx;
  // no lugar da escala em km, à esquerda do zoom
  const x = size.w - 84 - len;
  const y = size.h - 24;
  ctx.fillStyle = "rgba(0,0,0,.6)";
  ctx.fillRect(x - 8, y - 20, len + 16, 30);
  ctx.fillStyle = "#fff";
  ctx.fillRect(x, y, len, 3);
  ctx.font = '600 12px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${nice.toLocaleString("pt-BR")} m`, x + len / 2, y - 4);
}
