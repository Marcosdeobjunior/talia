/*
 * As texturas do planeta realista, calculadas do mapa: o relevo segue a costa e
 * as montanhas do mundo, com o detalhe acrescentado aqui (litoral recortado,
 * vales de erosão, cristas), mais rios, lagos, clima e nuvens. Tudo em faces de
 * cubo (`cube.ts`). Puro e determinístico: roda num Web Worker ou nos testes.
 */
import { cellOfDir, faceDirs, neighbors, resample } from "./cube";
import { bakeClouds } from "./clouds";
import { erode } from "./erosion";
import { cellToDir, cubic, dirToCell } from "./grid";
import { clamp, fbm, ridged, smooth } from "./noise";

/** O que o planeta precisa saber do mundo (vai inteiro para o worker). */
export interface PlanetInput {
  cols: number;
  rows: number;
  /** Nível do mar na escala de `elevation`. */
  sea: number;
  seed: number;
  /** Alturas de desenho (`drawHeights`). */
  elevation: Float32Array;
  /** Umidade, 0 (árido) a 1. */
  moist: Float32Array;
  tempC: Float32Array;
  /** 1 onde há lago. */
  lake: Uint8Array;
  /** Rios como linhas, da nascente à foz, em células. */
  rivers: { points: [number, number][]; width: number }[];
}

export interface PlanetTextures {
  /** Lado das faces de altura e água. */
  n: number;
  /** Quilômetros; negativo no mar. */
  height: Float32Array;
  /** Por texel: rio, rio grande, lago, reservado. */
  water: Uint8Array;
  climateN: number;
  /** Por texel: temperatura ao nível do mar (°C), chuva (mm/ano), 0, 0. */
  climate: Float32Array;
  cloudN: number;
  /** Por texel: cúmulos, cirros. */
  clouds: Uint8Array;
}

const EROSION_STEPS = (n: number) => (n <= 256 ? 30 : n <= 512 ? 16 : 8);

/** Quilômetros de terra para uma altura da grade (a mesma escala do app). */
const kmOf = (e: number, sea: number) => (Math.max(0, e - sea) / 127) ** 1.6 * 5.2;

function prepare(input: PlanetInput) {
  const { cols, rows, sea, elevation } = input;
  const km = Float32Array.from(elevation, (e) => kmOf(e, sea));
  // o que se destaca da vizinhança vira serra (senão de perto fica tudo plano)
  const prom = new Float32Array(cols * rows);
  const r = Math.max(1, Math.round(cols / 100));
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      let s = 0;
      let count = 0;
      for (let j = -r; j <= r; j += 2 * Math.max(1, r >> 2))
        for (let i = -r; i <= r; i += 2 * Math.max(1, r >> 2)) {
          const yy = Math.min(rows - 1, Math.max(0, y + j));
          s += km[yy * cols + ((x + i + cols) % cols)]!;
          count++;
        }
      prom[y * cols + x] = Math.max(0, km[y * cols + x]! - s / count);
    }
  return { km, prom };
}

/** Altura da grade numa direção, com o litoral recortado. */
function sample(input: PlanetInput, x: number, y: number, z: number) {
  const { cols, rows, sea } = input;
  const warp = (dx: number, dy: number, dz: number) =>
    fbm(x * 45 + dx, y * 45 + dy, z * 45 + dz, 4) * 0.012 +
    fbm(x * 180 + dx, y * 180 + dy, z * 180 + dz, 3) * 0.003;
  const [cx, cy] = dirToCell(
    x + warp(0, 0, 0),
    y + warp(41, 41, 41),
    z + warp(83, 83, 83),
    cols,
    rows,
  );
  let e = cubic(input.elevation, cols, rows, cx, cy);
  const near = Math.exp(-(((e - sea) / 9) ** 2));
  if (near > 0.01) e += near * fbm(x * 130, y * 130, z * 130, 6, 0.6) * 8;
  return { e, cx, cy };
}

/** Uma resolução da erosão: monta o soerguimento, erode e devolve o relevo. */
function relief(
  input: PlanetInput,
  grids: ReturnType<typeof prepare>,
  n: number,
  from: { h: Float32Array; n: number } | null,
) {
  const { cols, rows, sea } = input;
  const M = 6 * n * n;
  const dirs = faceDirs(n);
  const nb = neighbors(n);
  const land = new Uint8Array(M);
  const uplift = new Float32Array(M);
  const target = new Float32Array(M);
  const grid = new Float32Array(M);
  for (let k = 0; k < M; k++) {
    const x = dirs[k * 3]!;
    const y = dirs[k * 3 + 1]!;
    const z = dirs[k * 3 + 2]!;
    const { e, cx, cy } = sample(input, x, y, z);
    grid[k] = e;
    if (e < sea - 0.5) continue;
    land[k] = 1;
    const km = kmOf(e, sea);
    const prom = Math.max(0, cubic(grids.prom, cols, rows, cx, cy));
    target[k] = km * 0.9 + prom * 0.7;
    const mount = Math.min(1, smooth(0.25, 1.3, km) + smooth(0.03, 0.35, prom));
    const grain = 0.25 + 1.5 * ridged(x * 38 + fbm(x * 20, y * 20, z * 20, 3), y * 38, z * 38, 5);
    const hills = smooth(-0.25, 0.5, fbm(x * 14, y * 14, z * 14, 5));
    uplift[k] = 0.02 + 0.1 * hills * hills + (km * (0.35 + 0.9 * mount) + prom * 1.5) * grain;
  }
  const h = erode({
    uplift,
    land,
    nb,
    n,
    iterations: EROSION_STEPS(n),
    from: from ? resample(from.h, from.n, dirs, n) : undefined,
  });
  return { n, dirs, nb, land, target, grid, h };
}

type Relief = ReturnType<typeof relief>;

/** Do relevo erodido às alturas finais: montanhas na altura do mapa e o fundo do mar. */
function finish(input: PlanetInput, r: Relief): Float32Array {
  const { n, dirs, land, target, grid, h } = r;
  const M = 6 * n * n;
  // a média local volta a ser a do mapa (a erosão rebaixa tudo)
  const C = Math.max(8, Math.min(96, n >> 3));
  const sumH = new Float32Array(6 * C * C);
  const sumT = new Float32Array(6 * C * C);
  for (let k = 0; k < M; k++) {
    if (!land[k]) continue;
    const c = cellOfDir(dirs[k * 3]!, dirs[k * 3 + 1]!, dirs[k * 3 + 2]!, C);
    sumH[c]! += h[k]!;
    sumT[c]! += 0.05 + target[k]! * 1.15;
  }
  const ratio = Float32Array.from(sumH, (s, c) => (s > 0 ? sumT[c]! / Math.max(1e-4, s) : 1));
  const scale = resample(ratio, C, dirs, n);
  const out = new Float32Array(M);
  for (let k = 0; k < M; k++) {
    const x = dirs[k * 3]!;
    const y = dirs[k * 3 + 1]!;
    const z = dirs[k * 3 + 2]!;
    if (land[k]) {
      let v = h[k]! * scale[k]!;
      // cristas e vales: a serra é recortada, não um platô (que viraria mancha de neve)
      const range = smooth(0.35, 1.4, v);
      if (range > 0) {
        const crest = ridged(x * 75 + fbm(x * 40, y * 40, z * 40, 3) * 1.6, y * 75, z * 75, 4);
        v *= 1 - range * (0.75 - 1.1 * crest);
      }
      v += Math.min(0.45, v * 0.35) * fbm(x * 260, y * 260, z * 260, 4, 0.6);
      out[k] = Math.max(0.0015, v < 4 ? v : 4 + 3 * (1 - Math.exp(-(v - 4) / 3)));
    } else {
      const depth = (input.sea - grid[k]!) / input.sea;
      const plate = fbm(x * 9, y * 9, z * 9, 6, 0.55);
      out[k] = -Math.max(
        0.01,
        0.012 +
          0.17 * smooth(0, 0.16, depth) +
          4.2 * smooth(0.1, 0.55, depth + plate * 0.16) +
          0.7 * plate * smooth(0.05, 0.3, depth) +
          0.35 * fbm(x * 60, y * 60, z * 60, 4, 0.55) * smooth(0.1, 0.3, depth),
      );
    }
  }
  return out;
}

/** Leitos dos rios e margens dos lagos. */
function water(input: PlanetInput, r: Relief, height: Float32Array): Uint8Array {
  const { cols, rows } = input;
  const { n, dirs, nb } = r;
  const M = 6 * n * n;
  const out = new Uint8Array(M * 4);
  const put = (c: number, channel: number, v: number) => {
    const i = c * 4 + channel;
    const byte = Math.round(v * 255);
    if (byte > out[i]!) out[i] = byte;
  };
  for (const river of input.rivers) {
    const pts = river.points;
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, ay] = pts[s]!;
      const [endX, by] = pts[s + 1]!;
      let bx = endX;
      // passa pela emenda de 180° pelo lado curto
      if (Math.abs(bx - ax) > cols / 2) bx += bx < ax ? cols : -cols;
      const length = Math.hypot(bx - ax, by - ay) * (n / (cols / 4));
      const steps = Math.ceil(length * 2) + 1;
      for (let q = 0; q < steps; q++) {
        const t = q / steps;
        let [x, y, z] = cellToDir(ax + (bx - ax) * t, ay + (by - ay) * t, cols, rows);
        x += fbm(x * 160, y * 160, z * 160, 3) * 0.004;
        y += fbm(x * 160 + 9, y * 160, z * 160, 3) * 0.004;
        z += fbm(x * 160, y * 160 + 5, z * 160, 3) * 0.004;
        const along = (s + t) / (pts.length - 1);
        const c = cellOfDir(x, y, z, n);
        put(c, 0, 0.55 + 0.45 * along);
        for (let o = 0; o < 8; o++)
          put(nb[c * 8 + o]!, 0, (0.2 + 0.25 * along) * (o < 4 ? 1 : 0.6));
        if (river.width > 1.6 && along > 0.45) put(c, 1, 0.8);
      }
    }
  }
  const lake = Float32Array.from(input.lake);
  for (let k = 0; k < M; k++) {
    out[k * 4 + 3] = 128;
    if (height[k]! <= 0) continue;
    const x = dirs[k * 3]!;
    const y = dirs[k * 3 + 1]!;
    const z = dirs[k * 3 + 2]!;
    const [cx, cy] = dirToCell(
      x + fbm(x * 70, y * 70, z * 70, 4) * 0.006,
      y + fbm(x * 70 + 41, y * 70, z * 70, 4) * 0.006,
      z + fbm(x * 70, y * 70 + 83, z * 70, 4) * 0.006,
      cols,
      rows,
    );
    out[k * 4 + 2] = Math.round(smooth(0.22, 0.78, cubic(lake, cols, rows, cx, cy)) * 255);
  }
  return out;
}

function climate(input: PlanetInput, n: number): Float32Array {
  const { cols, rows, moist } = input;
  const dirs = faceDirs(n);
  // temperatura ao nível do mar: o desenho desconta a altitude de novo
  const level = Float32Array.from(
    input.elevation,
    (e, i) => input.tempC[i]! + 6.2 * kmOf(e, input.sea),
  );
  const out = new Float32Array(6 * n * n * 4);
  for (let k = 0; k < 6 * n * n; k++) {
    const x = dirs[k * 3]!;
    const y = dirs[k * 3 + 1]!;
    const z = dirs[k * 3 + 2]!;
    const [cx, cy] = dirToCell(
      x + fbm(x * 12, y * 12, z * 12, 4) * 0.035,
      y + fbm(x * 12 + 41, y * 12, z * 12, 4) * 0.035,
      z + fbm(x * 12, y * 12 + 83, z * 12, 4) * 0.035,
      cols,
      rows,
    );
    out[k * 4] = cubic(level, cols, rows, cx, cy);
    out[k * 4 + 1] = 60 + clamp((cubic(moist, cols, rows, cx, cy) - 0.12) / 0.8) ** 1.5 * 1900;
  }
  return out;
}

/**
 * Calcula o planeta em resoluções crescentes. Todas as de `levels` a partir da
 * penúltima são entregues: primeiro o rascunho, depois o completo.
 */
export function bakePlanet(
  input: PlanetInput,
  levels: number[],
  emit: (textures: PlanetTextures) => void,
): void {
  const grids = prepare(input);
  const last = levels[levels.length - 1]!;
  const climateN = Math.min(512, last);
  const cloudN = Math.min(512, last);
  let sky: Pick<PlanetTextures, "climate" | "clouds"> | null = null;
  let from: { h: Float32Array; n: number } | null = null;
  for (let l = 0; l < levels.length; l++) {
    const r = relief(input, grids, levels[l]!, from);
    from = { h: r.h, n: r.n };
    if (l < levels.length - 2) continue;
    sky ??= { climate: climate(input, climateN), clouds: bakeClouds(input, cloudN) };
    const height = finish(input, r);
    emit({
      n: r.n,
      height,
      water: water(input, r, height),
      climateN,
      climate: sky.climate,
      cloudN,
      clouds: sky.clouds,
    });
  }
}

/**
 * As cidades ficam em terra firme, mesmo com o litoral recortado. À parte do
 * relevo, para criar uma cidade não obrigar a refazer o planeta. Devolve o
 * mesmo vetor quando nada muda.
 */
export function keepCitiesDry(
  height: Float32Array,
  n: number,
  cities: readonly (readonly [number, number, number])[],
): Float32Array {
  let out = height;
  const step = 2 / n;
  for (const [x, y, z] of cities) {
    // dois eixos tangentes à esfera no ponto
    const l = Math.hypot(x, z) || 1;
    const ex = z / l;
    const ez = -x / l;
    const nx = y * ez;
    const ny = z * ex - x * ez;
    const nz = -y * ex;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const k = cellOfDir(
          x + (ex * i + nx * j) * step,
          y + ny * j * step,
          z + (ez * i + nz * j) * step,
          n,
        );
        if (out[k]! >= 0.004) continue;
        if (out === height) out = height.slice();
        out[k] = 0.004;
      }
  }
  return out;
}
