/*
 * A cidade no zoom do mapa plano: quando aparece e até onde se aproxima. Ela é
 * desenhada bem maior que o real (0,8 célula, uns 44 km), para surgir antes de
 * o relevo (cerca de 10 km por ponto) virar um borrão.
 */
import { METRO_FROM, metroRadius } from "../../../world/metro";
import { townRadius } from "../../../world/townPlan";
import { MAP_W } from "../../../world/village";

/** Largura da cidade no mapa, em células (a altura segue o desenho, 640×400). */
export const CITY_CELLS = 0.8;
/** Raio de uma metrópole no mapa, em células: cresce bem mais devagar que o real. */
export const metroCells = (population: number) =>
  ((townRadius(METRO_FROM) * CITY_CELLS) / MAP_W) *
  (Math.min(40e6, population) / METRO_FROM) ** 0.3;

/** Quantas células mede uma unidade do desenho da cidade. */
export const cityUnit = (population: number) =>
  population >= METRO_FROM ? metroCells(population) / metroRadius(population) : CITY_CELLS / MAP_W;

/** Quantas vezes mais perto se chega numa cidade, para as casas terem o mesmo tamanho. */
export const cityDepth = (population: number) => CITY_CELLS / MAP_W / cityUnit(population);

/** 0 a 1: a metrópole aparece quando já ocupa um pedaço visível da tela. */
export const metroAlpha = (s: number, population: number) =>
  ramp(2 * s * metroCells(population), 24, 36);

/** Zoom máximo (pixels por célula), só perto de uma cidade. */
export const CITY_MAX_S = 4000;
/** Zoom máximo do globo realista (o raio é o menor lado da tela vezes isto). */
export const GLOBE_MAX_ZOOM = 240;
/** Acima deste zoom as linhas do mapa-múndi saem: só relevo e cidade. */
export const DEEP_S = 200;

const ASPECT = 400 / 640;
/** Distância (px) do ponteiro à cidade para o zoom ir até ela. */
const NEAR = 200;

export interface View {
  s: number;
  x: number;
  y: number;
}
type Place = { x: number; y: number };
type Size = { w: number; h: number };

/** De 0 a 1 entre `from` e `from + span`, com entrada e saída suaves. */
function ramp(v: number, from: number, span: number) {
  const t = Math.min(1, Math.max(0, (v - from) / span));
  return t * t * (3 - 2 * t);
}

/** 0 (sem desenho) a 1 (ruas inteiras), pela largura do desenho na tela. */
export const cityAlpha = (s: number) => ramp(s * CITY_CELLS, 40, 40);

/** Com o desenho já visível, ele toma o lugar do ponto e o nome vai para cima dele. */
export const townShown = (s: number) => cityAlpha(s) >= 0.5;

/** O ponto (marcador, maravilha) está sob o desenho de uma cidade que já aparece. */
export const coveredByTown = (at: Place, burgs: readonly Place[], s: number) =>
  townShown(s) && burgs.some((b) => Math.hypot(b.x - at.x, b.y - at.y) < 1.2);

/**
 * Força da área construída pintada no relevo: inteira até o desenho das ruas
 * estar completo e só então sai, por baixo dele, para a cidade nunca sumir.
 */
export const patchAlpha = (s: number) => 1 - ramp(s * CITY_CELLS, 80, 80);

/** `scale`: cidade grande tem o desenho maior que o comum (ver `townFrame`). */
export function cityRect(burg: Place, view: View, scale = 1) {
  const w = view.s * CITY_CELLS * scale;
  const h = w * ASPECT;
  return { x: burg.x * view.s + view.x - w / 2, y: burg.y * view.s + view.y - h / 2, w, h };
}

export function citiesInView<T extends Place>(
  view: View,
  size: Size,
  burgs: readonly T[],
  scaleOf: (b: T) => number = () => 1,
): T[] {
  if (cityAlpha(view.s) <= 0) return [];
  return burgs.filter((b) => {
    const r = cityRect(b, view, scaleOf(b));
    return r.x < size.w && r.x + r.w > 0 && r.y < size.h && r.y + r.h > 0;
  });
}

/**
 * Próximo zoom e o ponto da tela que fica parado. Além de `max`, só perto de
 * uma cidade, e ancorado nela (para ela crescer em vez de fugir da tela).
 */
export function zoomStep(o: {
  view: View;
  factor: number;
  mx: number;
  my: number;
  /** `half`: metade do lado de uma metrópole (células); `depth`: ver `cityDepth`. */
  burgs: readonly (Place & { half?: number; depth?: number })[];
  min: number;
  max: number;
}): { s: number; mx: number; my: number } {
  const { view, mx, my } = o;
  const wanted = Math.max(o.min, view.s * o.factor);
  const free = { s: wanted, mx, my };
  if (o.factor <= 1 || wanted <= o.max) return free;
  let best: { x: number; y: number; half?: number; depth?: number } | null = null;
  let distance = Infinity;
  for (const burg of o.burgs) {
    const r = cityRect(burg, view);
    const x = r.x + r.w / 2;
    const y = r.y + r.h / 2;
    const d = Math.hypot(x - mx, y - my);
    const reach = (burg.half ?? 0) * view.s;
    const inMetro = !!burg.half && Math.abs(x - mx) <= reach && Math.abs(y - my) <= reach;
    // sobre o desenho da cidade, ou perto do ponto dela
    const near =
      inMetro || d <= NEAR || (Math.abs(x - mx) <= r.w / 2 && Math.abs(y - my) <= r.h / 2);
    // dentro de uma metrópole, é ela que vale
    const rank = inMetro ? d - 1e9 : d;
    if (near && rank < distance) {
      distance = rank;
      best = { x, y, half: burg.half, depth: burg.depth };
    }
  }
  if (!best) return { s: Math.max(o.max, view.s), mx, my };
  const s = Math.min(CITY_MAX_S * (best.depth ?? 1), wanted);
  // já com as ruas abertas, o ponteiro escolhe o trecho
  if (view.s * Math.max(CITY_CELLS, best.half ?? 0) > NEAR * 3) return { s, mx, my };
  return { s, mx: best.x, my: best.y };
}
