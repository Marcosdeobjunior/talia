/*
 * A cidade no zoom do mapa plano: quando aparece e até onde se aproxima. Ela é
 * desenhada bem maior que o real (0,8 célula, uns 44 km), para surgir antes de
 * o relevo (cerca de 10 km por ponto) virar um borrão.
 */

/** Largura da cidade no mapa, em células (a altura segue o desenho, 640×400). */
export const CITY_CELLS = 0.8;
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

/** 0 (cidade é só o ponto) a 1 (ruas inteiras), pela largura dela na tela. */
export function cityAlpha(s: number): number {
  const t = Math.min(1, Math.max(0, (s * CITY_CELLS - 60) / 160));
  return t * t * (3 - 2 * t);
}

export function cityRect(burg: Place, view: View) {
  const w = view.s * CITY_CELLS;
  const h = w * ASPECT;
  return { x: burg.x * view.s + view.x - w / 2, y: burg.y * view.s + view.y - h / 2, w, h };
}

export function citiesInView<T extends Place>(view: View, size: Size, burgs: readonly T[]): T[] {
  if (cityAlpha(view.s) <= 0) return [];
  return burgs.filter((b) => {
    const r = cityRect(b, view);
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
  burgs: readonly Place[];
  min: number;
  max: number;
}): { s: number; mx: number; my: number } {
  const { view, mx, my } = o;
  const wanted = Math.max(o.min, view.s * o.factor);
  const free = { s: wanted, mx, my };
  if (o.factor <= 1 || wanted <= o.max) return free;
  let best: { x: number; y: number } | null = null;
  let distance = Infinity;
  for (const burg of o.burgs) {
    const r = cityRect(burg, view);
    const x = r.x + r.w / 2;
    const y = r.y + r.h / 2;
    const d = Math.hypot(x - mx, y - my);
    // sobre o desenho da cidade, ou perto do ponto dela
    const near = d <= NEAR || (Math.abs(x - mx) <= r.w / 2 && Math.abs(y - my) <= r.h / 2);
    if (near && d < distance) {
      distance = d;
      best = { x, y };
    }
  }
  if (!best) return { s: Math.max(o.max, view.s), mx, my };
  const s = Math.min(CITY_MAX_S, wanted);
  // já com as ruas abertas, o ponteiro escolhe o trecho
  if (view.s * CITY_CELLS > NEAR * 3) return { s, mx, my };
  return { s, mx: best.x, my: best.y };
}
