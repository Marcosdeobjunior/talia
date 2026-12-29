/*
 * As ruas de cada cidade sobre o relevo (a da ficha, com o mar e o rio do
 * mapa), desenhadas uma vez e guardadas, com os nomes e a escala em metros. De
 * longe a área construída é pintada pelo próprio relevo.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Note } from "../../../manuscript/types";
import { settlementInfo } from "../../../world/settlement";
import type { Wonder } from "../../../world/buildingModels";
import type { Sector } from "../../../world/economy";
import type { Pt } from "../../../world/geom";
import { generateVillage, MAP_H, MAP_W, townFrame, type VillageMap } from "../../../world/village";
import { COLS, ROWS, type Burg, type Derived, type WorldMap } from "../../../world/worldgen";
import { drawCityLabels, METRES_PER_UNIT, paintCity } from "./draw";
import { CITY_CELLS, cityAlpha, citiesInView, cityRect, DEEP_S, type View } from "./zoom";

/** Largura máxima de uma miniatura (px). */
const THUMB = 1024;
/** Imagens grandes guardadas (até uns 30 MB cada) e miniaturas (até 3 MB cada). */
const KEEP = 6;
const KEEP_SMALL = 60;

type Look = "satelite" | "mapa";
type Frame = ReturnType<typeof townFrame>;

export function useCityLayer(
  map: WorldMap,
  derived: Derived,
  notes: readonly Note[],
  /** Máscara de água sob a cidade, no planeta desenhado (null sem WebGL2). */
  water: ((b: Burg, stretch: number, frame: Frame) => HTMLCanvasElement | null) | null,
  /** A vocação e a maravilha de cada cidade. */
  about?: (b: Burg) => { sector?: Sector; wonder?: Wonder },
) {
  const villages = useRef(new Map<string, VillageMap>());
  const images = useRef(new Map<string, HTMLCanvasElement>());
  const thumbs = useRef(new Map<string, HTMLCanvasElement>());
  // onde o desenho de cada cidade tem o centro (a praça), no mapa
  const centers = useRef(new Map<string, { x: number; y: number }>());
  const options = useOptions(map, derived, notes, about);
  // outro planeta: as cidades são refeitas sobre a água nova
  useEffect(() => {
    for (const cache of [villages, images, thumbs]) cache.current.clear();
  }, [water]);
  /** Quantas vezes o desenho de cada cidade é maior que o comum. */
  const scales = useMemo(
    () => new Map(map.burgs.map((b) => [b.id, townFrame(options(b).geo?.population).scale])),
    [map, options],
  );
  const scaleOf = useCallback((b: Burg) => scales.get(b.id) ?? 1, [scales]);
  /** Onde está o meio da cidade desenhada: o zoom vai para lá, e não para a água ao lado. */
  const centerOf = useCallback(
    (b: Burg) => centers.current.get(`${b.id}|${b.x},${b.y}`) ?? { x: b.x, y: b.y },
    [],
  );
  /** A cidade desenhada, do cache ou pintada agora, na resolução pedida por `width` (px). */
  const cityOf = useCallback(
    (b: Burg, look: Look, stretch: number, width: number) => {
      const preview = options(b);
      const key = `${b.x},${b.y}|${!!water}|${stretch}|${JSON.stringify(preview)}`;
      const village = kept(villages.current, key, KEEP_SMALL, () => {
        const frame = townFrame(preview.geo?.population);
        const mask = water?.(b, stretch, frame);
        return generateVillage(preview, mask ? { wet: wetIn(mask, frame) } : {});
      });
      // de longe basta a miniatura, que cabe várias na memória
      const small = width <= Math.min(MAP_W, (THUMB * MAP_W) / village.width);
      const image = small
        ? kept(thumbs.current, `${look}|${key}`, KEEP_SMALL, () =>
            paintCity(village, look, Math.min(1, THUMB / village.width)),
          )
        : kept(images.current, `${look}|${key}`, KEEP, () => paintCity(village, look));
      return { village, image };
    },
    [options, water],
  );
  const draw = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      view: View,
      size: { w: number; h: number },
      look: Look,
      scale: boolean,
    ) => {
      const alpha = cityAlpha(view.s);
      if (alpha <= 0) return;
      const shown = citiesInView(view, size, map.burgs, scaleOf);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingQuality = "high";
      for (const b of shown) {
        const r = cityRect(b, view, scaleOf(b));
        const city = cityOf(b, look, 1, view.s * CITY_CELLS * window.devicePixelRatio);
        const k = CITY_CELLS / MAP_W;
        centers.current.set(`${b.id}|${b.x},${b.y}`, {
          x: b.x + (city.village.center[0] - city.village.width / 2) * k,
          y: b.y + (city.village.center[1] - city.village.height / 2) * k,
        });
        ctx.drawImage(city.image, r.x, r.y, r.w, r.h);
        drawCityLabels(ctx, city.village, r, b.name, look);
      }
      // antes disso vale a escala em km do mapa
      if (scale && shown.length && view.s > DEEP_S) metreScale(ctx, view.s, size);
      ctx.restore();
    },
    [map, cityOf, scaleOf],
  );
  /**
   * As mesmas cidades sobre o globo: perto o bastante, a superfície é quase
   * plana e cada desenho entra por uma transformação afim.
   */
  const drawOnGlobe = useCallback(
    (ctx: CanvasRenderingContext2D, globe: GlobeSurface) => {
      const alpha = cityAlpha(globe.pxPerCell);
      if (alpha <= 0) return;
      const cell = (2 * Math.PI) / COLS;
      const width = CITY_CELLS * cell;
      const height = width * (MAP_H / MAP_W);
      let drawn = false;
      ctx.save();
      ctx.imageSmoothingQuality = "high";
      for (const b of map.burgs) {
        const lon = (b.x / COLS) * 2 * Math.PI - Math.PI;
        const lat = Math.PI / 2 - (b.y / ROWS) * Math.PI;
        const c = globe.project(lon, lat);
        if (!c || c.depth < 0.5) continue;
        const scale = scaleOf(b);
        // um grau de longitude encolhe longe do equador; o desenho não
        const stretch = Math.min(4, Math.round(20 / Math.cos(lat)) / 20);
        const east = globe.project(lon + (width / 2) * scale * stretch, lat);
        const north = globe.project(lon, lat + (height / 2) * scale);
        if (!east || !north) continue;
        const reach = Math.hypot(east.x - c.x, east.y - c.y) * 1.3;
        if (c.x + reach < 0 || c.x - reach > globe.size.w) continue;
        if (c.y + reach < 0 || c.y - reach > globe.size.h) continue;
        const wide = 2 * Math.hypot(east.x - c.x, east.y - c.y);
        const city = cityOf(b, "satelite", stretch, (wide / scale) * window.devicePixelRatio);
        const { width: iw, height: ih } = city.image;
        const m = [
          (2 * (east.x - c.x)) / iw,
          (2 * (east.y - c.y)) / iw,
          (2 * (c.x - north.x)) / ih,
          (2 * (c.y - north.y)) / ih,
        ] as const;
        ctx.save();
        ctx.globalAlpha = alpha;
        // no lado da noite a cidade escurece junto com o planeta
        const day = globe.daylight(lon, lat);
        if (day < 1) ctx.filter = `brightness(${0.25 + 0.75 * day})`;
        ctx.transform(...m, c.x - (m[0] * iw + m[2] * ih) / 2, c.y - (m[1] * iw + m[3] * ih) / 2);
        ctx.drawImage(city.image, 0, 0);
        ctx.restore();
        const h = wide * (MAP_H / MAP_W);
        ctx.globalAlpha = alpha;
        drawCityLabels(
          ctx,
          city.village,
          { x: c.x - wide / 2, y: c.y - h / 2, w: wide, h },
          b.name,
          "satelite",
        );
        drawn = true;
      }
      if (drawn && globe.pxPerCell > DEEP_S) metreScale(ctx, globe.pxPerCell, globe.size);
      ctx.restore();
    },
    [map, cityOf, scaleOf],
  );
  return [draw, centerOf, drawOnGlobe, scaleOf] as const;
}

/** O item do cache, ou um novo, descartando os mais antigos além de `limit`. */
function kept<T>(cache: Map<string, T>, key: string, limit: number, make: () => T): T {
  let item = cache.get(key);
  if (item === undefined) {
    item = make();
    for (const old of cache.keys()) {
      if (cache.size < limit) break;
      cache.delete(old);
    }
    cache.set(key, item);
  }
  return item;
}

/** O que a cidade precisa saber do globo para se desenhar nele. */
export interface GlobeSurface {
  project(lon: number, lat: number): { x: number; y: number; depth: number } | null;
  /** Pixels de tela por célula do mapa, no centro. */
  pxPerCell: number;
  size: { w: number; h: number };
  /** 0 (noite) a 1 (dia) no ponto. */
  daylight(lon: number, lat: number): number;
}

/** Opções da cidade desenhada: as mesmas da ficha. */
function useOptions(
  map: WorldMap,
  derived: Derived,
  notes: readonly Note[],
  about?: (b: Burg) => { sector?: Sector; wonder?: Wonder },
) {
  return useMemo(() => {
    const capitals = new Set(map.states.map((s) => s.capital));
    return (b: Burg) => {
      const note = notes.find((n) => n.id === b.noteId);
      const { preview } = settlementInfo(
        b,
        capitals.has(b.id),
        map.heights,
        derived,
        note?.fields ?? {},
        map.cultures ?? [],
      );
      // o mar e o rio são os do mapa: a cidade não traz os dela
      return {
        ...preview,
        river: false,
        geo: preview.geo && {
          ...preview.geo,
          coast: null,
          river: null,
          port: false,
          ...about?.(b),
        },
      };
    };
  }, [map, derived, notes, about]);
}

/** Lê a máscara de água do planeta (branco = água) nas coordenadas do desenho. */
function wetIn(mask: HTMLCanvasElement, frame: Frame) {
  const ctx = mask.getContext("2d", { willReadFrequently: true })!;
  const { data, width, height } = ctx.getImageData(0, 0, mask.width, mask.height);
  return ([x, y]: Pt) => {
    const px = Math.round((x / frame.width) * (width - 1));
    const py = Math.round((y / frame.height) * (height - 1));
    if (px < 0 || py < 0 || px >= width || py >= height) return false;
    return data[(py * width + px) * 4]! > 127;
  };
}

/** Barra de escala em metros, na medida das construções. */
function metreScale(
  ctx: CanvasRenderingContext2D,
  pxPerCell: number,
  size: { w: number; h: number },
) {
  const metresPerPx = (METRES_PER_UNIT * MAP_W) / (pxPerCell * CITY_CELLS);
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
