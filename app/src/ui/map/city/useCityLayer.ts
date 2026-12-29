/*
 * As ruas de cada cidade sobre o relevo (a da ficha, com o mar e o rio do
 * mapa), desenhadas uma vez e guardadas, com os nomes e a escala em metros. De
 * longe a área construída é pintada pelo próprio relevo.
 */
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Note } from "../../../manuscript/types";
import { approaches, landRoads, type Approach } from "../../../world/approaches";
import { tileBridges, type Bridge } from "../../../world/bridges";
import { settlementInfo } from "../../../world/settlement";
import type { Wonder } from "../../../world/buildingModels";
import type { Sector } from "../../../world/economy";
import { smooth, type Pt } from "../../../world/geom";
import { placeAt, type Place } from "../../../world/townPick";
import { METRO_FROM, metroHalf, metroPiece, planMetro, dryCenter } from "../../../world/metro";
import { generateVillage, MAP_H, MAP_W, townFrame, type VillageMap } from "../../../world/village";
import { COLS, ROWS, type Burg, type Derived, type WorldMap } from "../../../world/worldgen";
import { drawCityLabels, METRES_PER_UNIT, paintBridges, paintCity } from "./draw";
import { drawMetro, drawMetroLabels, type Affine, type MetroEntry } from "./metroDraw";
import {
  CITY_CELLS,
  cityAlpha,
  cityDepth,
  citiesInView,
  cityRect,
  cityUnit,
  DEEP_S,
  metroAlpha,
  townShown,
  type View,
} from "./zoom";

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
  water:
    ((b: Burg, stretch: number, frame: Frame, per?: number) => HTMLCanvasElement | null) | null,
  /** A vocação e a maravilha de cada cidade. */
  about?: (b: Burg) => { sector?: Sector; wonder?: Wonder },
) {
  const villages = useRef(new Map<string, VillageMap>());
  const images = useRef(new Map<string, HTMLCanvasElement>());
  const thumbs = useRef(new Map<string, HTMLCanvasElement>());
  // onde o desenho de cada cidade tem o centro (a praça), no mapa
  const centers = useRef(new Map<string, { x: number; y: number }>());
  const options = useOptions(map, derived, notes, about);
  const roads = useMemo(() => landRoads(map, derived), [map, derived]);
  /** As estradas do mapa que chegam a cada cidade. */
  const arms = useMemo(
    () =>
      new Map(
        map.burgs.map((b) => [
          b.id,
          approaches(
            b,
            roads,
            map.burgs.filter((o) => o.id !== b.id),
          ),
        ]),
      ),
    [map, roads],
  );
  // as cidades como estão na tela agora, para saber o que foi clicado
  const onScreen = useRef(new Map<string, Drawn>());
  /** As pontes das estradas num quadrado de uma célula, vistas uma vez. */
  const spans = useMemo(() => {
    const seen = new Map<string, Bridge[]>();
    const per = MAP_W / CITY_CELLS;
    return (i: number, j: number, stretch: number) =>
      kept(seen, `${i},${j},${stretch}`, 400, () => {
        const perX = per / stretch;
        // a máscara cobre pelo menos meia célula além de cada borda
        const frame = { ...townFrame(), width: per * 2, height: per * 2 };
        const mapWater = () => {
          const mask = water?.({ x: i + 0.5, y: j + 0.5 } as Burg, stretch, frame);
          if (!mask) return () => false;
          const wet = wetIn(mask, frame);
          return ([x, y]: Pt) => wet([per + x - perX / 2, y + per / 2]);
        };
        return tileBridges(roads, i, j, per, mapWater, perX);
      });
  }, [roads, water]);
  // outro planeta: as cidades são refeitas sobre a água nova
  useEffect(() => {
    for (const cache of [villages, images, thumbs]) cache.current.clear();
  }, [water]);
  /** As metrópoles (a maior por último, por cima). */
  const metros = useMemo(
    () =>
      map.burgs
        .map((b) => ({ burg: b, population: options(b).geo?.population ?? 0 }))
        .filter((c) => c.population >= METRO_FROM)
        .sort((a, b) => a.population - b.population)
        .map((c) => ({
          ...c,
          unit: cityUnit(c.population),
          half: metroHalf(c.population) * cityUnit(c.population),
        })),
    [map, options],
  );
  /** Cidades engolidas pela mancha de uma metrópole: viram um nome dentro dela. */
  const absorbed = useMemo(() => {
    const own = new Set(metros.map((c) => c.burg.id));
    return new Map(
      map.burgs.flatMap((b) => {
        const into = own.has(b.id)
          ? undefined
          : metros.find(
              (c) => Math.hypot(wrap(b.x - c.burg.x), b.y - c.burg.y) < c.half / METRO_MARGIN,
            );
        return into ? [[b.id, into.burg.id] as const] : [];
      }),
    );
  }, [map, metros]);
  const plans = useRef(new Map<string, MetroEntry>());
  useEffect(() => plans.current.clear(), [water]);
  /** O plano da metrópole, do cache ou feito agora. */
  const metroOf = useCallback(
    (b: Burg, stretch: number): MetroEntry => {
      const preview = options(b);
      const population = preview.geo!.population!;
      const unit = cityUnit(population);
      const paths = (arms.get(b.id) ?? []).map((a) => ({
        width: a.width,
        points: a.points.map(([x, y]): Pt => [(x - b.x) / (unit * stretch), (y - b.y) / unit]),
      }));
      const id = `${b.x},${b.y}|${!!water}|${stretch}|${JSON.stringify(preview)}|${paths.length}`;
      return kept(plans.current, id, KEEP_METROS, () => {
        const half = metroHalf(population);
        const frame = { ...townFrame(), width: half * 2, height: half * 2 };
        const mask = water?.(b, stretch, frame, 1 / unit);
        const wet = mask ? wetIn(mask, frame) : null;
        const geo = preview.geo!;
        return {
          id,
          overview: {},
          plan: planMetro({
            seed: preview.seed,
            population,
            era: geo.era,
            style: geo.style,
            sector: geo.sector,
            wonder: geo.wonder,
            walls: preview.walls,
            citadel: preview.citadel,
            paths,
            wet: wet ? ([x, y]) => wet([x + half, y + half]) : undefined,
          }),
        };
      });
    },
    [options, water, arms],
  );
  /** As cidades vizinhas que viraram parte desta metrópole. */
  const swallowed = useCallback(
    (c: { burg: Burg; unit: number }, stretch: number) =>
      map.burgs
        .filter((b) => absorbed.get(b.id) === c.burg.id)
        .map((b) => ({
          name: b.name,
          at: [wrap(b.x - c.burg.x) / (c.unit * stretch), (b.y - c.burg.y) / c.unit] as Pt,
        })),
    [map, absorbed],
  );
  /** Quantas vezes o desenho de cada cidade é maior que o comum. */
  const scales = useMemo(
    () => new Map(map.burgs.map((b) => [b.id, townFrame(options(b).geo?.population).scale])),
    [map, options],
  );
  const scaleOf = useCallback((b: Burg) => scales.get(b.id) ?? 1, [scales]);
  /**
   * Onde está o meio da cidade desenhada (o zoom vai para lá, e não para a água ao
   * lado) e, numa metrópole, até onde ela vai e quanto se pode aproximar.
   */
  const centerOf = useCallback(
    (b: Burg): { x: number; y: number; half?: number; depth?: number } => {
      const metro = metros.find((c) => c.burg.id === b.id);
      if (metro) return { x: b.x, y: b.y, half: metro.half, depth: cityDepth(metro.population) };
      return centers.current.get(`${b.id}|${b.x},${b.y}`) ?? { x: b.x, y: b.y };
    },
    [metros],
  );
  /** Para onde voar (no mapa plano) para ver as ruas: ponto em células e zoom. */
  const streetView = useCallback(
    (b: Burg): { x: number; y: number; s: number } => {
      const metro = metros.find((c) => c.burg.id === b.id);
      if (!metro) return { ...centerOf(b), s: 1800 / scaleOf(b) };
      // o centro pode cair num rio: chega na terra firme mais próxima
      const [x, y] = dryCenter(metroOf(metro.burg, 1).plan);
      return { x: b.x + x * metro.unit, y: b.y + y * metro.unit, s: 1.2 / metro.unit };
    },
    [metros, scaleOf, centerOf, metroOf],
  );
  /** Quantas vezes mais perto que o normal se pode chegar neste ponto do mapa. */
  const depthAt = useCallback(
    (x: number, y: number) =>
      metros.reduce(
        (best, c) =>
          Math.abs(wrap(x - c.burg.x)) < c.half * 1.5 && Math.abs(y - c.burg.y) < c.half
            ? Math.max(best, cityDepth(c.population))
            : best,
        1,
      ),
    [metros],
  );
  /** A cidade desenhada, do cache ou pintada agora, na resolução pedida por `width` (px). */
  const cityOf = useCallback(
    (b: Burg, look: Look, stretch: number, width: number) => {
      const plain = options(b);
      const frame = townFrame(plain.geo?.population);
      // as estradas do mapa entram na cidade pelo mesmo traçado
      const unit = CITY_CELLS / MAP_W;
      const paths = (arms.get(b.id) ?? []).map((a) => ({
        width: a.width,
        points: a.points.map(([x, y]): Pt => [
          frame.width / 2 + (x - b.x) / (unit * stretch),
          frame.height / 2 + (y - b.y) / unit,
        ]),
      }));
      const preview =
        plain.geo && paths.length ? { ...plain, road: true, geo: { ...plain.geo, paths } } : plain;
      const key = `${b.x},${b.y}|${!!water}|${stretch}|${JSON.stringify(preview)}`;
      const village = kept(villages.current, key, KEEP_SMALL, () => {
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
    [options, water, arms],
  );
  const draw = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      view: View,
      size: { w: number; h: number },
      look: Look,
      scale: boolean,
      again?: () => void,
    ) => {
      const alpha = cityAlpha(view.s);
      const big = metros.filter((c) => {
        const x = c.burg.x * view.s + view.x;
        const y = c.burg.y * view.s + view.y;
        const r = c.half * view.s;
        return (
          metroAlpha(view.s, c.population) > 0 &&
          x + r > 0 &&
          x - r < size.w &&
          y + r > 0 &&
          y - r < size.h
        );
      });
      if (alpha <= 0 && !big.length) return;
      const small = map.burgs.filter(
        (b) => !absorbed.has(b.id) && !metros.some((c) => c.burg.id === b.id),
      );
      const shown = alpha > 0 ? citiesInView(view, size, small, scaleOf) : [];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingQuality = "high";
      // além do mapa-múndi as estradas continuam aqui, até a beira de cada cidade
      if (view.s > DEEP_S) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, size.w, size.h);
        for (const b of shown) {
          const r = cityRect(b, view, scaleOf(b));
          ctx.rect(r.x, r.y, r.w, r.h);
        }
        for (const c of big) {
          const r = c.half * view.s;
          ctx.rect(c.burg.x * view.s + view.x - r, c.burg.y * view.s + view.y - r, r * 2, r * 2);
        }
        ctx.clip("evenodd");
        for (const shift of [-COLS, 0, COLS])
          paintCountryRoads(ctx, roads, look, view.s, derived.era, ([x, y]) => [
            view.x + (x + shift) * view.s,
            view.y + y * view.s,
          ]);
        const unit = view.s * (CITY_CELLS / MAP_W);
        const first = Math.max(0, Math.floor(-view.y / view.s));
        const last = Math.min(ROWS - 1, Math.floor((size.h - view.y) / view.s));
        for (let j = first; j <= last; j++)
          for (let i = Math.floor(-view.x / view.s); i * view.s + view.x < size.w; i++) {
            const bridges = spans(((i % COLS) + COLS) % COLS, j, 1);
            if (!bridges.length) continue;
            ctx.save();
            ctx.translate(view.x + i * view.s, view.y + j * view.s);
            ctx.scale(unit, unit);
            paintBridges(ctx, { bridges }, bridgeLook(look, derived.era));
            ctx.restore();
          }
        ctx.restore();
      }
      let pending = false;
      for (const c of big) {
        const entry = metroOf(c.burg, 1);
        const unit = view.s * c.unit;
        const t = {
          a: unit,
          b: 0,
          c: 0,
          d: unit,
          e: c.burg.x * view.s + view.x,
          f: c.burg.y * view.s + view.y,
        };
        ctx.globalAlpha = metroAlpha(view.s, c.population);
        pending = drawMetro(ctx, entry, look, t, size) || pending;
        // antes disso o nome ainda é o do mapa-múndi
        if (townShown(view.s))
          drawMetroLabels(ctx, entry.plan, look, t, size, c.burg.name, swallowed(c, 1));
        onScreen.current.set(c.burg.id, {
          burg: c.burg,
          metro: entry,
          stretch: 1,
          px: unit,
          unit: c.unit,
        });
      }
      if (pending) again?.();
      ctx.globalAlpha = alpha;
      for (const b of shown) {
        const r = cityRect(b, view, scaleOf(b));
        const city = cityOf(b, look, 1, view.s * CITY_CELLS * window.devicePixelRatio);
        const k = CITY_CELLS / MAP_W;
        centers.current.set(`${b.id}|${b.x},${b.y}`, {
          x: b.x + (city.village.center[0] - city.village.width / 2) * k,
          y: b.y + (city.village.center[1] - city.village.height / 2) * k,
        });
        onScreen.current.set(b.id, {
          burg: b,
          village: city.village,
          stretch: 1,
          px: view.s * (CITY_CELLS / MAP_W),
          unit: CITY_CELLS / MAP_W,
        });
        ctx.drawImage(city.image, r.x, r.y, r.w, r.h);
        drawCityLabels(ctx, city.village, r, b.name, look);
      }
      // antes disso vale a escala em km do mapa
      if (scale && (shown.length || big.length) && view.s > DEEP_S) {
        const mid = [(size.w / 2 - view.x) / view.s, (size.h / 2 - view.y) / view.s] as const;
        metreScale(ctx, view.s, size, CITY_CELLS / MAP_W / depthAt(...mid));
      }
      ctx.restore();
    },
    [map, derived, roads, spans, cityOf, scaleOf, metros, absorbed, metroOf, swallowed, depthAt],
  );
  /**
   * As mesmas cidades sobre o globo: perto o bastante, a superfície é quase
   * plana e cada desenho entra por uma transformação afim.
   */
  const drawOnGlobe = useCallback(
    (ctx: CanvasRenderingContext2D, globe: GlobeSurface) => {
      const alpha = cityAlpha(globe.pxPerCell);
      if (alpha <= 0 && !metros.some((c) => metroAlpha(globe.pxPerCell, c.population) > 0)) return;
      const cell = (2 * Math.PI) / COLS;
      const width = CITY_CELLS * cell;
      const height = width * (MAP_H / MAP_W);
      let drawn = false;
      ctx.save();
      ctx.imageSmoothingQuality = "high";
      if (globe.pxPerCell > DEEP_S) {
        ctx.globalAlpha = alpha;
        paintCountryRoads(ctx, roads, "satelite", globe.pxPerCell, derived.era, ([x, y]) => {
          const p = globe.project(
            (x / COLS) * 2 * Math.PI - Math.PI,
            Math.PI / 2 - (y / ROWS) * Math.PI,
          );
          return p && p.depth > 0.5 ? [p.x, p.y] : null;
        });
        globeBridges(ctx, globe, roads, spans, derived.era);
      }
      let pending = false;
      for (const c of metros) {
        const fade = metroAlpha(globe.pxPerCell, c.population);
        if (fade <= 0) continue;
        const b = c.burg;
        const lat = Math.PI / 2 - (b.y / ROWS) * Math.PI;
        const stretch = Math.min(4, Math.round(20 / Math.cos(lat)) / 20);
        // a superfície é curva: a conta parte do ponto da cidade que está no meio da tela
        const mid = globe.center;
        const inside =
          !!mid &&
          Math.abs(wrap(mid[0] - b.x)) < c.half * stretch &&
          Math.abs(mid[1] - b.y) < c.half;
        const [ax, ay] = inside ? mid : [b.x, b.y];
        const ux = wrap(ax - b.x) / (c.unit * stretch);
        const uy = (ay - b.y) / c.unit;
        const reach = Math.max(1, Math.hypot(globe.size.w, globe.size.h) / 2);
        const long = Math.min(metroHalf(c.population), reach / (globe.pxPerCell * c.unit));
        const lonA = (ax / COLS) * 2 * Math.PI - Math.PI;
        const latA = Math.PI / 2 - (ay / ROWS) * Math.PI;
        const o = globe.project(lonA, latA);
        const east = globe.project(lonA + long * c.unit * stretch * cell, latA);
        const north = globe.project(lonA, latA + long * c.unit * cell);
        if (!o || !east || !north || o.depth < 0.35) continue;
        const a = (east.x - o.x) / long;
        const bb = (east.y - o.y) / long;
        const cc = (o.x - north.x) / long;
        const d = (o.y - north.y) / long;
        const t: Affine = {
          a,
          b: bb,
          c: cc,
          d,
          e: o.x - (a * ux + cc * uy),
          f: o.y - (bb * ux + d * uy),
        };
        const far = c.half * globe.pxPerCell * 1.6;
        if (!inside && (o.x + far < 0 || o.x - far > globe.size.w)) continue;
        if (!inside && (o.y + far < 0 || o.y - far > globe.size.h)) continue;
        const entry = metroOf(b, stretch);
        ctx.save();
        ctx.globalAlpha = fade;
        const day = globe.daylight(lonA, latA);
        if (day < 1) ctx.filter = `brightness(${0.25 + 0.75 * day})`;
        pending = drawMetro(ctx, entry, "satelite", t, globe.size) || pending;
        ctx.filter = "none";
        if (townShown(globe.pxPerCell))
          drawMetroLabels(
            ctx,
            entry.plan,
            "satelite",
            t,
            globe.size,
            b.name,
            swallowed(c, stretch),
          );
        ctx.restore();
        onScreen.current.set(b.id, {
          burg: b,
          metro: entry,
          stretch,
          px: globe.pxPerCell * c.unit,
          unit: c.unit,
        });
        drawn = true;
      }
      if (pending) globe.again?.();
      for (const b of alpha > 0 ? map.burgs : []) {
        if (absorbed.has(b.id) || metros.some((c) => c.burg.id === b.id)) continue;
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
        onScreen.current.set(b.id, {
          burg: b,
          village: city.village,
          stretch,
          px: globe.pxPerCell * (CITY_CELLS / MAP_W),
          unit: CITY_CELLS / MAP_W,
        });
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
      if (drawn && globe.pxPerCell > DEEP_S) {
        const unit = globe.center
          ? CITY_CELLS / MAP_W / depthAt(...globe.center)
          : CITY_CELLS / MAP_W;
        metreScale(ctx, globe.pxPerCell, globe.size, unit);
      }
      ctx.restore();
    },
    [map, derived, roads, spans, cityOf, scaleOf, metros, absorbed, metroOf, swallowed, depthAt],
  );
  /** A casa ou a rua sob o ponto do mapa, se o desenho já as mostra. */
  const pick = useCallback(
    (x: number, y: number): { burg: Burg; place: Place } | null => {
      // as metrópoles primeiro: as vizinhas fazem parte delas
      const order = [...map.burgs].sort(
        (a, b) =>
          Number(!!onScreen.current.get(b.id)?.metro) - Number(!!onScreen.current.get(a.id)?.metro),
      );
      for (const b of order) {
        const drawn = onScreen.current.get(b.id);
        // longe, uma casa é um ponto: o clique é na cidade, não nela
        if (!drawn || drawn.px < 0.4 || drawn.burg.x !== b.x || drawn.burg.y !== b.y) continue;
        const { village, metro, stretch, unit } = drawn;
        const at: Pt = [wrap(x - b.x) / (unit * stretch), (y - b.y) / unit];
        let place: Place | null;
        if (metro) {
          // o trecho fixo em volta do clique
          const box = {
            x: Math.floor(at[0] / PICK) * PICK,
            y: Math.floor(at[1] / PICK) * PICK,
            w: PICK,
            h: PICK,
          };
          place = placeAt(metroPiece(metro.plan, box), [at[0] - box.x, at[1] - box.y], b.name);
        } else
          place = placeAt(
            village!,
            [village!.width / 2 + at[0], village!.height / 2 + at[1]],
            b.name,
          );
        if (place) return { burg: b, place };
      }
      return null;
    },
    [map],
  );
  return [draw, centerOf, drawOnGlobe, streetView, pick, depthAt] as const;
}

/** Metade do lado de uma metrópole para o raio dela (ver `metroHalf`). */
const METRO_MARGIN = 1.35;
/** Lado do trecho montado para saber o que foi clicado numa metrópole. */
const PICK = 320;
/** Planos de metrópole na memória (cada um com a imagem da cidade inteira). */
const KEEP_METROS = 4;

/** Diferença de colunas pelo caminho mais curto em volta do planeta. */
const wrap = (dx: number) => (((dx % COLS) + COLS * 1.5) % COLS) - COLS / 2;

interface Drawn {
  burg: Burg;
  village?: VillageMap;
  metro?: MetroEntry;
  /** Células por unidade do desenho. */
  unit: number;
  stretch: number;
  /** Pixels de tela por unidade do desenho. */
  px: number;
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
  /** O ponto do mapa (células) no meio da tela. */
  center?: [number, number] | null;
  /** Ainda falta detalhe: desenhar de novo. */
  again?(): void;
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

/** As cores do tabuleiro, as mesmas das pontes dentro das cidades. */
const bridgeLook = (look: Look, era: Derived["era"]) =>
  look === "mapa"
    ? { rail: "#8f8b82", deck: "#fff7d6" }
    : {
        shadow: true,
        rail: era === "atual" ? "#c9cbc8" : "#8d8474",
        deck: era === "atual" ? "#74777b" : "#c2b08a",
      };

/** As pontes das estradas perto de cada trecho à vista no globo. */
function globeBridges(
  ctx: CanvasRenderingContext2D,
  globe: GlobeSurface,
  roads: readonly Approach[],
  spans: (i: number, j: number, stretch: number) => Bridge[],
  era: Derived["era"],
) {
  const per = MAP_W / CITY_CELLS;
  const cell = (2 * Math.PI) / COLS;
  const lonLat = (x: number, y: number) =>
    [x * cell - Math.PI, Math.PI / 2 - (y / ROWS) * Math.PI] as const;
  // os quadrados por onde passa uma estrada visível
  const tiles = new Set<number>();
  for (const road of roads)
    for (const [x, y] of road.points) {
      const p = globe.project(...lonLat(x, y));
      if (!p || p.depth < 0.5) continue;
      if (p.x < 0 || p.y < 0 || p.x > globe.size.w || p.y > globe.size.h) continue;
      const i = ((Math.floor(x) % COLS) + COLS) % COLS;
      tiles.add(Math.floor(y) * COLS + i);
    }
  for (const tile of tiles) {
    const i = tile % COLS;
    const j = (tile - i) / COLS;
    const [lon, lat] = lonLat(i, j);
    const stretch = Math.min(4, Math.round(20 / Math.cos(lat)) / 20);
    const bridges = spans(i, j, stretch);
    if (!bridges.length) continue;
    const corner = globe.project(lon, lat);
    const east = globe.project(lon + cell * stretch, lat);
    const south = globe.project(lon, lat - cell);
    if (!corner || !east || !south) continue;
    ctx.save();
    ctx.transform(
      (east.x - corner.x) / per,
      (east.y - corner.y) / per,
      (south.x - corner.x) / per,
      (south.y - corner.y) / per,
      corner.x,
      corner.y,
    );
    paintBridges(ctx, { bridges }, bridgeLook("satelite", era));
    ctx.restore();
  }
}

/** As estradas entre as cidades, na escala das construções. */
function paintCountryRoads(
  ctx: CanvasRenderingContext2D,
  roads: readonly Approach[],
  look: Look,
  pxPerCell: number,
  era: Derived["era"],
  at: (p: Pt) => Pt | null,
) {
  const unit = (pxPerCell * CITY_CELLS) / MAP_W;
  const lines = roads.map((r) => ({ width: r.width, points: smooth(r.points, 2).map(at) }));
  ctx.lineCap = ctx.lineJoin = "round";
  // as mesmas cores das estradas do desenho das cidades
  const passes = [
    (w: number): [number, string] =>
      look === "mapa" ? [w + 1.6, w >= 6 ? "#d9a441" : "#c4c1b8"] : [w + 1.4, "rgba(52,42,26,.6)"],
    (w: number): [number, string] =>
      look === "mapa"
        ? [w, w >= 6 ? "#fde293" : "#ffffff"]
        : [w, era === "atual" ? "#6d7074" : "#bca982"],
  ];
  for (const paint of passes)
    for (const line of lines) {
      const [width, color] = paint(line.width);
      ctx.beginPath();
      let pen = false;
      for (const p of line.points) {
        if (p) ctx[pen ? "lineTo" : "moveTo"](p[0], p[1]);
        pen = !!p;
      }
      ctx.lineWidth = width * unit;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
}

/** Barra de escala em metros, na medida das construções. */
function metreScale(
  ctx: CanvasRenderingContext2D,
  pxPerCell: number,
  size: { w: number; h: number },
  /** Células por unidade do desenho. */
  unit: number,
) {
  const metresPerPx = METRES_PER_UNIT / (pxPerCell * unit);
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
