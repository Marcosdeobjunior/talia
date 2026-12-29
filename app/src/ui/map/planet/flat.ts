/*
 * O planeta no mapa plano: um canvas WebGL2 por baixo das linhas e dos nomes, e
 * a "foto" do mundo inteiro para as outras vistas (minimapa, Atlas…).
 */
import { useEffect, useState } from "react";
import type { PlanetResult } from "../../../world/planet/job";
import { COLS, ROWS } from "../../../world/worldgen";
import { createPlanetProgram } from "./renderer";
import { FLAT_FRAGMENT } from "./shader";
import type { View } from "../city/zoom";

export interface FlatOptions {
  /** Mapa de ruas em vez da foto de satélite. */
  streets: boolean;
  rivers: boolean;
  /** Cidades (ver `townData`), desenhadas no relevo. */
  towns?: Float32Array;
  /** 0 a 1: ver `patchAlpha`. */
  townFade?: number;
  /** Só a máscara de água (branco), em vez do desenho. */
  water?: boolean;
}

export interface FlatRenderer {
  /** Há um planeta carregado e o contexto está de pé. */
  readonly ready: boolean;
  setPlanet(result: PlanetResult): void;
  /** Desenha a vista (em células do mapa) no canvas, na resolução dele. */
  draw(view: View, width: number, height: number, o: FlatOptions): void;
  clear(): void;
}

export function createFlatRenderer(
  canvas: HTMLCanvasElement,
  onLost: () => void,
): FlatRenderer | null {
  const made = createPlanetProgram(canvas, FLAT_FRAGMENT);
  if (!made) return null;
  const { gl, u, load, setTowns } = made;
  const loc = {
    size: u("size"),
    center: u("center"),
    dpp: u("dpp"),
    look: u("look"),
    rivers: u("k_rivers"),
  };
  let loaded = false;
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    onLost();
  });
  return {
    get ready() {
      return loaded && !lost;
    },
    setPlanet(result) {
      load(result);
      loaded = true;
    },
    draw(view, width, height, o) {
      /** Pixels do canvas por pixel da vista. */
      const k = canvas.width / width;
      const x = (width / 2 - view.x) / view.s;
      const y = (height / 2 - view.y) / view.s;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.size, canvas.width, canvas.height);
      gl.uniform2f(
        loc.center,
        (x / COLS) * 2 * Math.PI - Math.PI,
        Math.PI / 2 - (y / ROWS) * Math.PI,
      );
      gl.uniform1f(loc.dpp, (2 * Math.PI) / (COLS * view.s * k));
      gl.uniform1f(loc.look, o.water ? 2 : o.streets ? 1 : 0);
      gl.uniform1f(loc.rivers, o.rivers ? 1 : 0);
      setTowns(o.towns, o.townFade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    clear() {
      loaded = false;
    },
  };
}

/** Um só contexto fora da tela, para fotos e exportação. */
let offscreen: { canvas: HTMLCanvasElement; renderer: FlatRenderer } | null = null;
let offscreenPlanet: PlanetResult | null = null;

/** O planeta desenhado numa imagem nova, ou null sem WebGL2. */
export function renderFlat(
  result: PlanetResult,
  view: View,
  size: { w: number; h: number },
  pixels: { w: number; h: number },
  o: FlatOptions,
): HTMLCanvasElement | null {
  if (!offscreen) {
    const canvas = document.createElement("canvas");
    const renderer = createFlatRenderer(canvas, () => {
      offscreen = null;
      offscreenPlanet = null;
    });
    if (!renderer) return null;
    offscreen = { canvas, renderer };
  }
  const { canvas, renderer } = offscreen;
  if (offscreenPlanet !== result) {
    renderer.setPlanet(result);
    offscreenPlanet = result;
  }
  canvas.width = pixels.w;
  canvas.height = pixels.h;
  renderer.draw(view, size.w, size.h, o);
  // copiar na mesma tarefa, antes de o navegador descartar o desenho
  const out = document.createElement("canvas");
  out.width = pixels.w;
  out.height = pixels.h;
  out.getContext("2d")!.drawImage(canvas, 0, 0);
  return out;
}

export interface PlanetPhoto {
  canvas: HTMLCanvasElement;
  result: PlanetResult;
  seed: number;
  era: string;
}

/** O mundo inteiro em imagem, refeito a cada planeta (menor no rascunho). */
export function usePlanetPhoto(
  result: PlanetResult | null,
  seed: number,
  era: string,
  streets: boolean,
  towns: Float32Array,
): PlanetPhoto | null {
  const [photo, setPhoto] = useState<PlanetPhoto | null>(null);
  useEffect(() => {
    if (!result) return;
    const s = result.done ? 4 : 2;
    const size = { w: COLS * s, h: ROWS * s };
    // depois de a tela mostrar o que já tem
    const t = setTimeout(() => {
      const o = { streets, rivers: true, towns };
      const canvas = renderFlat(result, { s, x: 0, y: 0 }, size, size, o);
      if (canvas) setPhoto({ canvas, result, seed, era });
    }, 30);
    return () => clearTimeout(t);
    // a semente e a época são as do resultado que chegou
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, streets, towns]);
  return photo;
}
