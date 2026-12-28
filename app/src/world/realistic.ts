/*
 * O estilo Satélite com cara de jogo: relevo detalhado com erosão, sombras projetadas, água com
 * profundidade, florestas de árvores carimbadas e construções (castelos e casas na fantasia;
 * quarteirões e lavouras no mundo real).
 *
 * É uma função pura por blocos: tudo sai da posição no planeta (em células), então blocos vizinhos
 * encaixam sem emenda, inclusive no meridiano de 180°. O ruído é periódico na longitude. Cada bloco
 * calcula uma margem a mais em volta, para as sombras, as distâncias e as copas que vêm de fora.
 * Os rios, as estradas e os nomes continuam vetoriais (`worldDraw`); aqui o terreno só abre o vale
 * sob os rios e garante chão sob as estradas e as cidades.
 */
import { drawHeights, riverLine, roadLine, type BaseRegion } from "./worldRender";
import { COLS, ROWS, SEA, type Burg, type Derived, type WorldState } from "./worldgen";

/** Do mapa, só o que o desenho usa (é o que vai para o Web Worker). */
export interface RealisticMap {
  burgs: Pick<Burg, "id" | "x" | "y">[];
  states: Pick<WorldState, "capital">[];
}

type RGB = readonly [number, number, number];
type Pt = [number, number];

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mod = (v: number, n: number) => ((v % n) + n) % n;

// ---- ruído (periódico na longitude) ----

function hash(a: number, b: number, c = 0) {
  let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Ruído de valor em [0, 1] com cerca de `f` ondas por célula (`fy`: na vertical). */
function noise(x: number, y: number, f: number, seed = 0, fy = f) {
  // Um número inteiro de ondas na volta do planeta, para não haver emenda.
  const period = Math.max(1, Math.round(COLS * f));
  const u = (x * period) / COLS;
  const v = y * fy;
  const xi = Math.floor(u);
  const yi = Math.floor(v);
  let tx = u - xi;
  let ty = v - yi;
  tx = tx * tx * (3 - 2 * tx);
  ty = ty * ty * (3 - 2 * ty);
  const x0 = mod(xi, period);
  const x1 = x0 + 1 === period ? 0 : x0 + 1;
  const a = hash(x0, yi, seed);
  const b = hash(x1, yi, seed);
  const c = hash(x0, yi + 1, seed);
  const d = hash(x1, yi + 1, seed);
  return (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
}

/** Soma de oitavas em −1..1; para antes das ondas menores que um pixel (`res`). */
function fbm(x: number, y: number, f: number, octaves: number, res: number, seed = 0) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves && f <= res * 0.7; o++) {
    sum += (noise(x, y, f, seed + o) * 2 - 1) * amp;
    norm += amp;
    f *= 2.03;
    amp *= 0.52;
  }
  return norm ? sum / norm : 0;
}

/*
 * O relevo usa ruído de gradiente em 3D, sobre um cilindro (a longitude dá a volta sozinha) e
 * girado a cada oitava. O ruído de valor acima é uma grade reta: bom para manchas de cor, mas nas
 * cristas das serras ele aparece como quadriculado.
 */
const TAU = Math.PI * 2;
const RADIUS = COLS / TAU;

/** Um dos 12 gradientes das arestas do cubo (Perlin), sorteado pelo canto. */
function corner(a: number, b: number, c: number, x: number, y: number, z: number) {
  const h = (hash(a, b, c) * 16) | 0;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Ruído de gradiente em cerca de −1..1. */
function perlin(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fade(fx);
  const v = fade(fy);
  const near = lerp(
    lerp(corner(xi, yi, zi, fx, fy, fz), corner(xi + 1, yi, zi, fx - 1, fy, fz), u),
    lerp(corner(xi, yi + 1, zi, fx, fy - 1, fz), corner(xi + 1, yi + 1, zi, fx - 1, fy - 1, fz), u),
    v,
  );
  const far = lerp(
    lerp(corner(xi, yi, zi + 1, fx, fy, fz - 1), corner(xi + 1, yi, zi + 1, fx - 1, fy, fz - 1), u),
    lerp(
      corner(xi, yi + 1, zi + 1, fx, fy - 1, fz - 1),
      corner(xi + 1, yi + 1, zi + 1, fx - 1, fy - 1, fz - 1),
      u,
    ),
    v,
  );
  return lerp(near, far, fade(fz));
}

/** Ponto do planeta (em células) → ponto no cilindro, já girado (fora dos eixos da grade). */
const POINT: [number, number, number] = [0, 0, 0];
function cylinder(x: number, y: number) {
  const a = (x / COLS) * TAU;
  const px = Math.cos(a) * RADIUS;
  const pz = Math.sin(a) * RADIUS;
  POINT[0] = 0.8 * px - 0.36 * y + 0.48 * pz;
  POINT[1] = 0.6 * px + 0.48 * y - 0.64 * pz;
  POINT[2] = 0.8 * y + 0.6 * pz;
  return POINT;
}

/** Soma de oitavas de ruído de gradiente, em cerca de −1..1 (como `fbm`, para o relevo). */
function hills(x: number, y: number, f: number, octaves: number, res: number, seed = 0) {
  let [px, py, pz] = cylinder(x, y);
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves && f <= res * 0.7; o++) {
    const k = seed * 17.31 + o * 5.17;
    sum += perlin(px * f + k, py * f - k, pz * f + k * 0.5) * amp;
    norm += amp;
    // Gira um pouco a cada oitava, para as grades não se somarem.
    [px, py] = [0.8 * px - 0.6 * py, 0.6 * px + 0.8 * py];
    [py, pz] = [0.8 * py - 0.6 * pz, 0.6 * py + 0.8 * pz];
    f *= 2.07;
    amp *= 0.52;
  }
  return norm ? clamp((sum / norm) * 1.5, -1, 1) : 0;
}

/** Multifractal de cristas: picos com espinhaços. */
export function ridged(x: number, y: number, f: number, octaves: number, res: number) {
  let [px, py, pz] = cylinder(x, y);
  let sum = 0;
  let amp = 0.5;
  let weight = 1;
  let norm = 0;
  for (let o = 0; o < octaves && f <= res * 0.5; o++) {
    const k = 40 + o * 7.77;
    let n = 1 - Math.min(1, Math.abs(perlin(px * f + k, py * f - k, pz * f + k * 0.5)) * 1.9);
    n *= n * weight;
    weight = clamp(n * 1.8);
    sum += n * amp;
    norm += amp;
    [px, py] = [0.8 * px - 0.6 * py, 0.6 * px + 0.8 * py];
    [py, pz] = [0.8 * py - 0.6 * pz, 0.6 * py + 0.8 * pz];
    f *= 2.1;
    amp *= 0.55;
  }
  return norm ? sum / norm : 0;
}

/**
 * Um nível de erosão: ondas alinhadas à descida (`dx`, `dy` = direção atravessada à encosta),
 * somadas em células sorteadas. Devolve a altura em −1..1 e o gradiente dela.
 */
const GULLY: [number, number, number] = [0, 0, 0];
function gully(x: number, y: number, f: number, dx: number, dy: number) {
  const period = Math.max(1, Math.round(COLS * f));
  const u = (x * period) / COLS;
  const v = y * f;
  const xi = Math.floor(u);
  const yi = Math.floor(v);
  const fx = u - xi;
  const fy = v - yi;
  let h = 0;
  let gx = 0;
  let gy = 0;
  let sum = 0;
  for (let j = -1; j <= 2; j++)
    for (let i = -1; i <= 2; i++) {
      const cx = mod(xi + i, period);
      const px = fx - i + hash(cx, yi + j, 201) * 0.5;
      const py = fy - j + hash(cx, yi + j, 202) * 0.5;
      const w = Math.exp(-(px * px + py * py) * 2) - 0.01111;
      if (w <= 0) continue;
      const a = (px * dx + py * dy) * 2 * Math.PI;
      const s = Math.sin(a) * w;
      h += Math.cos(a) * w;
      gx -= s * dx;
      gy -= s * dy;
      sum += w;
    }
  GULLY[0] = h / sum;
  GULLY[1] = gx / sum;
  GULLY[2] = gy / sum;
  return GULLY;
}

// ---- leitura da grade ----

function bilinear(f: ArrayLike<number>, x: number, y: number) {
  const fx = x - 0.5;
  const fy = clamp(y - 0.5, 0, ROWS - 1.001);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const c0 = mod(x0, COLS);
  const c1 = c0 + 1 === COLS ? 0 : c0 + 1;
  const r = y0 * COLS;
  return (
    (f[r + c0]! * (1 - tx) + f[r + c1]! * tx) * (1 - ty) +
    (f[r + COLS + c0]! * (1 - tx) + f[r + COLS + c1]! * tx) * ty
  );
}

/** B-spline cúbica: arredonda os degraus da grade (o recorte vem depois, do ruído). */
const bspline = (t: number, k: number) =>
  k === 0
    ? (1 - t) ** 3 / 6
    : k === 1
      ? (3 * t * t * t - 6 * t * t + 4) / 6
      : k === 2
        ? (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6
        : (t * t * t) / 6;
function cubic(h: ArrayLike<number>, x: number, y: number) {
  const fx = x - 0.5;
  const fy = clamp(y - 0.5, 0, ROWS - 1.001);
  const x1 = Math.floor(fx);
  const y1 = Math.floor(fy);
  const tx = fx - x1;
  const ty = fy - y1;
  let sum = 0;
  for (let j = 0; j < 4; j++) {
    const r = clamp(y1 - 1 + j, 0, ROWS - 1) * COLS;
    const wy = bspline(ty, j);
    for (let i = 0; i < 4; i++) sum += h[r + mod(x1 - 1 + i, COLS)]! * bspline(tx, i) * wy;
  }
  return sum;
}

const cellAt = (x: number, y: number) =>
  clamp(Math.floor(y), 0, ROWS - 1) * COLS + mod(Math.floor(x), COLS);

// ---- o que só depende do mundo (uma vez por `Derived`) ----

interface Line {
  points: Pt[];
  /** Meio e meia largura em x, menor e maior y: para pular o que está longe do bloco. */
  cx: number;
  hw: number;
  y0: number;
  y1: number;
}
interface Prepared {
  heights: Float32Array;
  /** Quanto cada célula é serra (0 a 1). */
  rough: Float32Array;
  /** Distância do mar até a terra, em células (até 8): a água funda longe da costa. */
  offshore: Float32Array;
  /** Células de lago e as vizinhas (1 = lago, 2 = lago salgado): a cor não faz quadrados. */
  lakes: Float32Array;
  salt: Float32Array;
  rivers: (Line & { mouth: boolean })[];
  roads: Line[];
}
const prepared = new WeakMap<Derived, Prepared>();

function line(points: Pt[]): Line {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const [x, y] of points) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return { points, cx: (x0 + x1) / 2, hw: (x1 - x0) / 2, y0, y1 };
}

function prepare(d: Derived): Prepared {
  let p = prepared.get(d);
  if (p) return p;
  const heights = drawHeights(d);
  const rough = new Float32Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const l = heights[y * COLS + mod(x - 2, COLS)]!;
      const r = heights[y * COLS + mod(x + 2, COLS)]!;
      const u = heights[Math.max(0, y - 2) * COLS + x]!;
      const b = heights[Math.min(ROWS - 1, y + 2) * COLS + x]!;
      const steep = Math.max(0, Math.abs(l - r) + Math.abs(u - b) - 8) / 100;
      rough[i] = clamp((heights[i]! - SEA - 18) / 50 + steep);
    }
  // Busca em largura a partir da terra, só até onde a cor ainda muda.
  const offshore = new Float32Array(COLS * ROWS).fill(8);
  const queue: number[] = [];
  for (let i = 0; i < offshore.length; i++)
    if (d.land[i]) {
      offshore[i] = 0;
      queue.push(i);
    }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const next = offshore[i]! + 1;
    if (next >= 8) continue;
    const x = i % COLS;
    const row = i - x;
    for (const j of [row + mod(x - 1, COLS), row + mod(x + 1, COLS), i - COLS, i + COLS])
      if (j >= 0 && j < offshore.length && offshore[j]! > next) {
        offshore[j] = next;
        queue.push(j);
      }
  }
  const lakes = new Float32Array(COLS * ROWS);
  const salt = new Float32Array(COLS * ROWS);
  for (const lake of d.lakes)
    for (const i of lake.cells) {
      const x = i % COLS;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = i - x + dy * COLS + mod(x + dx, COLS);
          if (j < 0 || j >= lakes.length || d.ocean[j]) continue;
          lakes[j] = 1;
          if (lake.salty) salt[j] = 1;
        }
    }
  p = {
    heights,
    rough,
    offshore,
    lakes,
    salt,
    rivers: d.rivers.map((r) => ({ ...line(riverLine(r, d)), mouth: !!r.mouth })),
    roads: d.roads.map((r) => line(roadLine(r, d))),
  };
  prepared.set(d, p);
  return p;
}

// ---- operações sobre o bloco ----

/** Média numa janela quadrada de raio `r` (pela soma acumulada). */
function blur(src: Float32Array, W: number, H: number, r: number) {
  const S = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      row += src[y * W + x]!;
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1]! + row;
    }
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(W, x + r + 1);
      const sum =
        S[y1 * (W + 1) + x1]! -
        S[y0 * (W + 1) + x1]! -
        S[y1 * (W + 1) + x0]! +
        S[y0 * (W + 1) + x0]!;
      out[y * W + x] = sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** Distância (em pixels, até `cap`) de cada pixel de `mask == inside` até o lado de fora. */
function distance(mask: Uint8Array, W: number, H: number, inside: number, cap: number) {
  const d = new Float32Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === inside ? cap : 0;
  const pass = (i: number, j: number, c: number) => {
    const v = d[j]! + c;
    if (v < d[i]!) d[i] = v;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x > 0) pass(i, i - 1, 1);
      if (y > 0) {
        pass(i, i - W, 1);
        if (x > 0) pass(i, i - W - 1, 1.414);
        if (x < W - 1) pass(i, i - W + 1, 1.414);
      }
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      if (x < W - 1) pass(i, i + 1, 1);
      if (y < H - 1) {
        pass(i, i + W, 1);
        if (x < W - 1) pass(i, i + W + 1, 1.414);
        if (x > 0) pass(i, i + W - 1, 1.414);
      }
    }
  return d;
}

// ---- paletas ----

// Cores tiradas de imagens de satélite de verdade: pouco saturadas, mata escura acinzentada,
// desertos claros rosados e mar azul, sem contorno claro nas costas.
const EARTH = {
  sand: [203, 180, 154],
  dry: [141, 127, 105],
  grass: [94, 103, 80],
  lush: [66, 82, 62],
  taiga: [64, 78, 66],
  tundra: [112, 110, 95],
  rock: [132, 121, 108],
  rock2: [98, 91, 82],
  beach: [176, 164, 140],
  shallow: [76, 108, 150],
  mid: [50, 78, 132],
  abyss: [33, 54, 103],
  seabed: [88, 122, 148],
  lake: [56, 84, 128],
  pine: [50, 62, 49],
  leaf: [64, 80, 53],
} as const;
type Palette = { [K in keyof typeof EARTH]: RGB };
const MODERN: Palette = EARTH;
/** A fantasia é o mesmo planeta, só um pouco mais verde. */
const FANTASY: Palette = {
  ...EARTH,
  grass: [93, 108, 74],
  lush: [62, 86, 58],
  leaf: [60, 82, 50],
};
const SNOW: RGB = [232, 235, 238];
const SEA_ICE: RGB = [212, 222, 232];
const SALT: RGB = [122, 160, 166];
const FIELDS: RGB[] = [
  [112, 118, 84],
  [148, 136, 104],
  [86, 100, 66],
  [132, 112, 90],
  [162, 150, 116],
  [100, 110, 76],
];

/** Abaixo desta resolução (pixels por célula) árvores e casas seriam menores que um pixel. */
const DETAIL_RES = 14;

/**
 * Os pixels do trecho `region` (em células) a `res` pixels por célula. `texture`: a força do grão
 * do terreno (o mesmo controle dos outros estilos).
 */
export function renderRealistic(
  map: RealisticMap,
  d: Derived,
  region: BaseRegion,
  res: number,
  texture = 1,
): { data: Uint8ClampedArray<ArrayBuffer>; W: number; H: number } {
  const OW = Math.max(1, Math.ceil(region.w * res - 1e-6));
  const OH = Math.max(1, Math.ceil(region.h * res - 1e-6));
  const M = clamp(Math.round(res * 0.5), 24, 64);
  const W = OW + 2 * M;
  const H = OH + 2 * M;
  const N = W * H;
  const ox = region.x * res - M;
  const oy = region.y * res - M;
  const X = (px: number) => (ox + px + 0.5) / res;
  const Y = (py: number) => (oy + py + 0.5) / res;
  const middle = region.x + region.w / 2;
  /** Célula → pixel do bloco, pela volta do planeta mais perto do meio dele. */
  const toPx = (x: number, y: number): Pt => [
    (middle + mod(x - middle + COLS / 2, COLS) - COLS / 2) * res - ox,
    y * res - oy,
  ];
  const fantasy = d.era !== "atual";
  const P: Palette = fantasy ? FANTASY : MODERN;
  const { heights, rough, offshore, lakes, salt, rivers, roads } = prepare(d);

  // ---- 1. rios, estradas e cidades: onde abrir vale e onde garantir chão ----
  const bed = new Float32Array(N);
  const water = new Float32Array(N);
  const dry = new Float32Array(N);
  /** Disco de borda suave (fica o maior valor). */
  const stamp = (buf: Float32Array, px: number, py: number, r: number, soft: number) => {
    const reach = r + soft;
    if (px < -reach || py < -reach || px > W + reach || py > H + reach) return;
    const x1 = Math.min(W - 1, Math.ceil(px + reach));
    const y1 = Math.min(H - 1, Math.ceil(py + reach));
    for (let y = Math.max(0, Math.floor(py - reach)); y <= y1; y++)
      for (let x = Math.max(0, Math.floor(px - reach)); x <= x1; x++) {
        const v = clamp((reach - Math.hypot(x + 0.5 - px, y + 0.5 - py)) / soft);
        if (v > buf[y * W + x]!) buf[y * W + x] = v;
      }
  };
  /** Pontos ao longo de uma linha, a cada ~1,5 pixel, só perto do bloco. */
  const along = (l: Line, visit: (px: number, py: number, fromEnd: number) => void) => {
    const reach = W / 2 / res + 1;
    if (Math.abs(mod(l.cx - middle + COLS / 2, COLS) - COLS / 2) > l.hw + reach) return;
    if (l.y1 < (oy - M) / res || l.y0 > (oy + H + M) / res) return;
    let left = 0;
    for (let k = l.points.length - 1; k > 0; k--) {
      const [ax, ay] = l.points[k - 1]!;
      const [bx, by] = l.points[k]!;
      const len = Math.hypot(bx - ax, by - ay);
      const n = Math.max(1, Math.ceil((len * res) / 1.5));
      for (let s = 0; s <= n; s++) {
        const t = s / n;
        const [px, py] = toPx(bx + (ax - bx) * t, by + (ay - by) * t);
        visit(px, py, left + len * t);
      }
      left += len;
    }
  };
  for (const r of rivers)
    along(r, (px, py, fromMouth) => {
      // No gelo não há vale nem foz à mostra (viravam um risco escuro no polo).
      if (d.tempC[cellAt((px + ox) / res, (py + oy) / res)]! < -6) return;
      stamp(bed, px, py, res * 0.02, res * 0.16);
      if (r.mouth && fromMouth < 0.7) stamp(water, px, py, res * 0.03, Math.max(1, res * 0.03));
    });
  for (const r of roads)
    along(r, (px, py) => stamp(dry, px, py, res * 0.03, Math.max(1, res * 0.08)));
  const towns = map.burgs.map((b) => ({ b, p: toPx(b.x, b.y) }));
  for (const { p } of towns) stamp(dry, p[0], p[1], res * 0.12, Math.max(2, res * 0.25));

  // ---- 2. relevo: forma larga (grade, costa recortada, picos e colinas) ----
  const Z = new Float32Array(N); // altura acima do mar
  const mount = new Float32Array(N);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const x = X(px);
      const y = Y(py);
      const wx = x + hills(x, y, 0.9, 5, res, 1) * 0.4;
      const wy = y + hills(x, y, 0.9, 5, res, 9) * 0.4;
      let e = cubic(heights, wx, wy) - SEA;
      // O recorte só vale perto de uma costa da grade: no mar aberto e raso, o
      // ruído inventaria ilhotas.
      const near =
        (1 - smooth(3, 13, Math.abs(e))) * (1 - smooth(0.6, 2, bilinear(offshore, wx, wy)));
      if (near > 0) e += near * hills(wx, wy, 1.6, 8, res, 17) * 7;
      if (e > 0) {
        const rg = bilinear(rough, wx, wy);
        const inland = smooth(0, 10, e);
        if (rg > 0) {
          // Entorta bem o desenho: as serras serpenteiam em vez de seguir em fileiras.
          const mx = wx + hills(wx, wy, 0.4, 3, res, 25) * 1.3;
          const my = wy + hills(wx, wy, 0.4, 3, res, 33) * 1.3;
          // Trechos mais altos e trechos quase sem cristas, para as cadeias não se repetirem.
          const range = 0.05 + 1.3 * smooth(-0.18, 0.36, hills(wx, wy, 0.3, 3, res, 41));
          // Poucas cristas largas (a espinha da serra) e as miúdas só em cima delas.
          const spine = ridged(mx, my, 0.27, 3, res);
          const spurs = ridged(mx, my, 0.9, 3, res) * smooth(0.12, 0.45, spine);
          const peaks = (spine * 1.15 + spurs * 0.4 - 0.26) * range;
          e = e * (1 - 0.3 * rg * inland) + inland * rg * peaks * (fantasy ? 92 : 78);
        }
        mount[i] = rg * inland;
        e += inland * hills(wx, wy, 1.8, 3, res, 50) * (3 + rg * 3);
        e = Math.max(0.3, e);
      }
      Z[i] = e;
    }

  // ---- 3. erosão: sulcos que descem a encosta e se ramificam ----
  const g = clamp(Math.round(res * 0.12), 1, M >> 2);
  const soft = blur(Z, W, H, g);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      let e = Z[i]!;
      if (e > 0) {
        const x = X(px);
        const y = Y(py);
        // Inclinação da forma larga, em altura por célula.
        const k = res / (2 * g);
        let sx =
          (soft[py * W + Math.min(W - 1, px + g)]! - soft[py * W + Math.max(0, px - g)]!) * k;
        let sy =
          (soft[Math.min(H - 1, py + g) * W + px]! - soft[Math.max(0, py - g) * W + px]!) * k;
        let f = 1.05;
        let amp = 2.2 + mount[i]! * 7;
        const coast = smooth(0, 9, e);
        for (let o = 0; o < 5 && f < res / 6; o++) {
          const len = Math.hypot(sx, sy);
          const steep = smooth(3, 45, len);
          if (steep > 0) {
            const bendx = (hills(x, y, f * 0.8, 1, res, 131) * 0.45) / f;
            const bendy = (hills(x, y, f * 0.8, 1, res, 137) * 0.45) / f;
            const [h, gx, gy] = gully(x + bendx, y + bendy, f, -sy / len, sx / len);
            e += (h - 0.12) * amp * steep * coast;
            sx += gx * amp * steep * f * 3.2;
            sy += gy * amp * steep * f * 3.2;
          }
          f *= 2.02;
          amp *= 0.46;
        }
        e += hills(x, y, 6, 4, res, 140) * (0.5 + mount[i]! * 0.7);
        e = Math.max(0.3, e);
        e += (Math.min(e, Math.max(0.5, soft[i]! * 0.55)) - e) * smooth(0, 1, bed[i]!);
      }
      // Foz aberta até o mar, e chão sob as estradas e as cidades.
      if (water[i]! > 0) e += (Math.min(e, -2) - e) * water[i]!;
      if (dry[i]! > 0) e += (Math.max(e, 3) - e) * dry[i]!;
      Z[i] = e;
    }

  const land = new Uint8Array(N);
  const zs = res * (fantasy ? 0.017 : 0.014); // pixels por unidade de altura
  const Zs = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    land[i] = Z[i]! > 0 ? 1 : 0;
    Zs[i] = Math.max(0, Z[i]!) * zs;
  }
  const around = blur(Zs, W, H, clamp(Math.round(res * 0.18), 2, M >> 1));
  const cap = M - 4;
  const seaDist = distance(land, W, H, 0, cap);
  const landDist = distance(land, W, H, 1, cap);

  // ---- 4. luz: sol baixo no noroeste, com sombra projetada ----
  const SUN = [-0.55, -0.55, 0.63] as const;
  const tan = SUN[2] / Math.hypot(SUN[0], SUN[1]);
  const light = new Float32Array(N);
  const slope = new Float32Array(N);
  const shadow = new Float32Array(N);
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const gx = (Zs[px < W - 1 ? i + 1 : i]! - Zs[px > 0 ? i - 1 : i]!) / 2;
      const gy = (Zs[py < H - 1 ? i + W : i]! - Zs[py > 0 ? i - W : i]!) / 2;
      const len = Math.hypot(gx, gy, 1);
      slope[i] = Math.hypot(gx, gy);
      light[i] = (-gx * SUN[0] - gy * SUN[1] + SUN[2]) / len;
      let high = 0;
      for (let t = 1.5; t < cap; t *= 1.22) {
        const sx = Math.round(px - t * 0.707);
        const sy = Math.round(py - t * 0.707);
        if (sx < 0 || sy < 0) break;
        const over = Zs[sy * W + sx]! - Zs[i]! - t * tan;
        if (over > high) high = over;
      }
      shadow[i] = clamp(high / 1.6);
    }

  // ---- 5. materiais ----
  const rgb = new Float32Array(N * 3);
  const forest = new Float32Array(N);
  const coldness = new Float32Array(N);
  const put = (i: number, c: RGB) => {
    rgb[i * 3] = c[0];
    rgb[i * 3 + 1] = c[1];
    rgb[i * 3 + 2] = c[2];
  };
  const get = (i: number): RGB => [rgb[i * 3]!, rgb[i * 3 + 1]!, rgb[i * 3 + 2]!];
  for (let py = 0; py < H; py++)
    for (let px = 0; px < W; px++) {
      const i = py * W + px;
      const x = X(px);
      const y = Y(py);
      const e = Z[i]!;
      const jx = x + fbm(x, y, 1.3, 5, res, 61) * 0.7;
      const jy = y + fbm(x, y, 1.3, 5, res, 69) * 0.7;
      const t = bilinear(d.tempC, jx, jy);
      const m = bilinear(d.moist, jx, jy);
      coldness[i] = t;
      if (e <= 0) {
        const lake = smooth(0.25, 0.6, bilinear(lakes, x, y));
        const dist = seaDist[i]! / res;
        // A plataforma continental tem larguras diferentes: nada de um contorno igual em volta.
        const shelf = 3.2 + fbm(x, y, 0.45, 4, res, 74) * 5;
        const far = smooth(-0.5, Math.max(1.2, shelf), bilinear(offshore, jx, jy));
        const depth = clamp((-e / 45) * 0.55 + far * 0.55 + fbm(x, y, 0.5, 4, res, 71) * 0.18);
        let c: RGB =
          depth < 0.45
            ? mix(P.shallow, P.mid, smooth(0, 0.45, depth))
            : mix(P.mid, P.abyss, smooth(0.45, 1, depth));
        // Dorsais e fossas do fundo, mal aparecendo através da água.
        const floor =
          (ridged(
            x + fbm(x, y, 0.08, 4, res, 72) * 22,
            y + fbm(x, y, 0.08, 4, res, 76) * 22,
            0.045,
            4,
            res,
          ) -
            0.3) *
            0.11 +
          fbm(x, y, 0.22, 5, res, 73) * 0.07;
        const k0 = 1 + floor * smooth(0.3, 0.8, depth);
        c = [c[0] * k0, c[1] * k0, c[2] * k0];
        if (lake > 0) {
          const tint = mix(P.lake, SALT, 0.6 * bilinear(salt, x, y));
          // Mais claro na margem, mais fundo no meio.
          c = mix(c, mix(tint, P.mid, smooth(0.05, 0.5, dist) * 0.55), lake);
        }
        const shoal = 1 - smooth(0, 0.22, dist);
        c = mix(c, P.seabed, shoal * shoal * 0.3 * clamp(0.5 + fbm(x, y, 0.8, 3, res, 75) * 2));
        const wave =
          (res > 20 ? (noise(x, y, 14, 80, 22) - 0.5) * 0.04 : 0) +
          (res > 54 ? (noise(x, y, 37, 81, 49) - 0.5) * 0.025 : 0);
        c = [c[0] * (1 + wave), c[1] * (1 + wave), c[2] * (1 + wave)];
        if (res >= DETAIL_RES && lake < 0.5) {
          const foam =
            (1 - smooth(0.5, 2.2, seaDist[i]!)) * smooth(0.35, 0.75, noise(x, y, 26, 82));
          const surf =
            Math.max(0, Math.sin(dist * 46 + noise(x, y, 5, 83) * 5)) ** 8 *
            (1 - smooth(0.03, 0.2, dist)) *
            smooth(0.4, 0.7, noise(x, y, 8, 84));
          c = mix(c, [190, 204, 212], clamp(foam * 0.35 + surf * 0.2));
        }
        c = mix(c, SEA_ICE, smooth(-2, -8, t + fbm(x, y, 0.5, 3, res, 85) * 2));
        put(i, c);
        continue;
      }
      // Chão contínuo por temperatura e umidade, sem manchas com cara de célula.
      let c = mix(P.sand, P.dry, smooth(0.12, 0.3, m));
      c = mix(c, P.grass, smooth(0.28, 0.48, m));
      c = mix(c, P.lush, smooth(0.52, 0.78, m));
      const coldLand = mix(P.tundra, P.taiga, smooth(0.25, 0.5, m) * smooth(-6, 2, t));
      c = mix(coldLand, c, smooth(2, 16, t));
      const patch = fbm(x, y, 2.6, 6, res, 90);
      const grain = fbm(x, y, 11, 4, res, 95) * texture;
      c = mix(c, P.dry, clamp(patch * 1.6) * 0.45);
      c = mix(c, P.lush, clamp(-patch * 1.6) * 0.3 * smooth(0.25, 0.5, m));
      // Manchas largas de solo, como nas fotos: nenhuma planície é de uma cor só.
      const wide = fbm(jx, jy, 0.35, 4, res, 93);
      c = mix(
        c,
        wide > 0 ? P.tundra : P.taiga,
        clamp(Math.abs(wide) * 1.5) * 0.35 * smooth(0.2, 0.4, m),
      );
      const k = 1 + grain * 0.2 + wide * (m < 0.25 ? 0.18 : 0.08);
      c = [c[0] * k, c[1] * k, c[2] * k];
      if (m < 0.22 && t > 8) {
        const dune = Math.sin((x * 0.8 + y * 0.45) * 8 * Math.PI + fbm(x, y, 1.5, 3, res, 99) * 9);
        const f = 1 + dune * 0.07 * texture * (1 - smooth(0.14, 0.22, m));
        c = [c[0] * f, c[1] * f, c[2] * f];
      }
      const steep = slope[i]!;
      const rock = clamp(smooth(0.85, 1.9, steep) + smooth(58, 92, e + patch * 18));
      c = mix(c, mix(P.rock, P.rock2, clamp(0.5 + grain * 1.4)), rock * 0.92);
      const shore = (1 - smooth(1, 3.2, landDist[i]! / Math.max(1, res / 32))) * smooth(-2, 4, t);
      const beach = shore * (1 - smooth(0.3, 0.8, steep));
      c = mix(c, P.beach, beach);
      const line = 92 + Math.max(0, t) * 1.5;
      const white = smooth(line - 8, line + 8, e + patch * 18) + smooth(-3, -11, t + patch * 4);
      const snow = clamp(white) * (1 - smooth(0.8, 1.9, steep) * 0.85);
      c = mix(c, SNOW, snow);
      put(i, c);
      const wood = smooth(0.4, 0.62, m + fbm(x, y, 1.7, 6, res, 101) * 0.45);
      forest[i] =
        wood *
        smooth(-7, -1, t) *
        (1 - rock) *
        (1 - snow) *
        (1 - beach) *
        smooth(2, 5, e) *
        (1 - smooth(48, 76, e + patch * 20)) *
        (1 - smooth(0.55, 1.3, steep)) *
        smooth(-0.34, 0.02, fbm(x, y, 0.8, 6, res, 107)) *
        (1 - bed[i]!);
    }

  // ---- 6. lavouras (mundo real) ----
  if (!fantasy)
    for (let py = 0; py < H; py++)
      for (let px = 0; px < W; px++) {
        const i = py * W + px;
        if (!land[i] || slope[i]! > 0.6 || coldness[i]! < -1 || bed[i]! > 0.5) continue;
        const x = X(px);
        const y = Y(py);
        const cell = cellAt(
          x + fbm(x, y, 2, 4, res, 111) * 0.6,
          y + fbm(x, y, 2, 4, res, 113) * 0.6,
        );
        let near = 9;
        for (const { p } of towns) near = Math.min(near, Math.hypot(px - p[0], py - p[1]) / res);
        const farm = Math.max(
          d.biome[cell] === 15 ? 1 : 0,
          1 - smooth(0.5, 1.6, near + fbm(x, y, 2, 4, res, 115) * 0.7),
        );
        if (farm <= 0.3) continue;
        // Talhões em quadras com ângulos diferentes de vizinhança em vizinhança.
        const bx = Math.floor(x * 2.2);
        const by = Math.floor(y * 2.2);
        const block = mod(bx, Math.round(COLS * 2.2));
        const a = hash(block, by, 5) * 1.6;
        const lx = x - bx / 2.2;
        const ly = y - by / 2.2;
        const u = (lx * Math.cos(a) + ly * Math.sin(a)) * 14;
        const v = (-lx * Math.sin(a) + ly * Math.cos(a)) * 8;
        const fu = Math.floor(u);
        const fv = Math.floor(v);
        const id = (block * 7919 + by * 104729) | 0;
        if (hash(fu, fv, id) > farm * 0.85) continue;
        const tone = FIELDS[Math.floor(hash(fu, fv, id + 1) * FIELDS.length)]!;
        const furrow = res > 60 ? Math.sin(u * 38) * 0.04 : 0;
        const edge = res >= DETAIL_RES && Math.min(u - fu, v - fv) < 0.07 ? 0.8 : 1;
        const f = edge * (1 + furrow);
        put(i, mix(get(i), [tone[0] * f, tone[1] * f, tone[2] * f], 0.85));
        forest[i] = 0;
      }

  // Chão da mata (mais escuro); de longe, sem árvores uma a uma, a própria copa.
  for (let i = 0; i < N; i++) {
    const wood = forest[i]!;
    if (!land[i] || wood <= 0) continue;
    if (res < DETAIL_RES) {
      put(i, mix(get(i), coldness[i]! < 7 ? P.pine : P.leaf, wood * 0.8));
      continue;
    }
    const k = 1 - wood * 0.22;
    rgb[i * 3]! *= k * 0.96;
    rgb[i * 3 + 1]! *= k;
    rgb[i * 3 + 2]! *= k * 0.96;
  }

  // ---- 7. aplica a luz ----
  for (let i = 0; i < N; i++) {
    if (!land[i]) {
      const lit = 1 - shadow[i]! * 0.25;
      rgb[i * 3]! *= lit;
      rgb[i * 3 + 1]! *= lit;
      rgb[i * 3 + 2]! *= lit;
      continue;
    }
    const occlusion = clamp(1 + (Zs[i]! - around[i]!) * 0.06, 0.74, 1.1);
    const sun = clamp(0.68 + (light[i]! / SUN[2]) * 0.34, 0.62, 1.22);
    const lit = sun * occlusion * (1 - shadow[i]! * 0.16);
    const shade = clamp(1 - lit);
    rgb[i * 3]! *= lit;
    rgb[i * 3 + 1]! *= lit * (1 + shade * 0.03);
    rgb[i * 3 + 2]! *= lit * (1 + shade * 0.12);
  }

  // ---- 8. árvores e construções (carimbadas, com sombra) ----
  const blend = (x: number, y: number, c: RGB, a: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
    const i = (y * W + x) * 3;
    rgb[i] = rgb[i]! + (c[0] - rgb[i]!) * a;
    rgb[i + 1] = rgb[i + 1]! + (c[1] - rgb[i + 1]!) * a;
    rgb[i + 2] = rgb[i + 2]! + (c[2] - rgb[i + 2]!) * a;
  };
  const SHADE: RGB = [8, 16, 14];
  const ellipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    paint: (u: number, v: number) => RGB,
    a = 1,
  ) => {
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const u = (x + 0.5 - cx) / rx;
        const v = (y + 0.5 - cy) / ry;
        const cover = clamp((1 - Math.hypot(u, v)) * Math.min(rx, ry) + 0.5);
        if (cover > 0) blend(x, y, paint(u, v), cover * a);
      }
  };
  const box = (x: number, y: number, w: number, h: number, c: RGB, a = 1) => {
    for (let yy = Math.floor(y); yy < y + h; yy++)
      for (let xx = Math.floor(x); xx < x + w; xx++) {
        const cover =
          clamp(Math.min(xx + 1 - x, x + w - xx)) * clamp(Math.min(yy + 1 - y, y + h - yy));
        blend(xx, yy, c, cover * a);
      }
  };
  const shadeAt = (i: number) =>
    land[i] ? clamp(0.55 + (light[i]! / SUN[2]) * 0.5, 0.45, 1.25) * (1 - shadow[i]! * 0.3) : 1;

  if (res >= DETAIL_RES) {
    // Uma árvore por casa de uma grade fixa no planeta (igual em todos os blocos).
    const wanted = fantasy ? Math.max(0.05, 3 / res) : Math.max(0.036, 2.4 / res);
    const around360 = Math.round(COLS / wanted);
    const step = COLS / around360;
    const gy1 = Math.ceil((oy + H) / res / step);
    const gx1 = Math.ceil((ox + W) / res / step);
    for (let gy = Math.floor(oy / res / step); gy <= gy1; gy++)
      for (let gx = Math.floor(ox / res / step); gx <= gx1; gx++) {
        const id = mod(gx, around360);
        const px = (gx + hash(id, gy, 1) * 0.9 + (gy & 1) * 0.5) * step * res - ox;
        const py = (gy + hash(id, gy, 2) * 0.9) * step * res - oy;
        const ix = Math.floor(px);
        const iy = Math.floor(py);
        if (ix < 0 || iy < 0 || ix >= W || iy >= H) continue;
        const i = iy * W + ix;
        if (forest[i]! < 0.08 + hash(id, gy, 3) * 0.55) continue;
        if (towns.some(({ p }) => Math.hypot(px - p[0], py - p[1]) < res * 0.7)) continue;
        const size = step * res * (0.78 + hash(id, gy, 4) * 0.34);
        const conifer = coldness[i]! + (hash(id, gy, 8) - 0.5) * 8 < 7;
        const k = shadeAt(i) ** 1.7 * (0.9 + hash(id, gy, 9) * 0.2);
        const base = conifer ? P.pine : P.leaf;
        const tone = (f: number): RGB => [base[0] * k * f, base[1] * k * f, base[2] * k * f];
        ellipse(px + size * 0.4, py + size * 0.25, size * 0.6, size * 0.4, () => SHADE, 0.26);
        // Copa vista de cima.
        ellipse(px, py, size * 0.55, size * 0.52, (u, v) =>
          tone(1 - u * 0.16 - v * 0.18 + (hash(id, gy, ((u + 2) * 9 + v * 47) | 0) - 0.5) * 0.22),
        );
      }

    const capitals = new Set(map.states.map((s) => s.capital));
    for (const { b, p } of towns) {
      const [cx, cy] = p;
      if (cx < -2 * res || cy < -2 * res || cx > W + 2 * res || cy > H + 2 * res) continue;
      const big = capitals.has(b.id);
      // O sorteio de cada cidade vem da posição dela.
      const seed = (Math.round(b.x * 64) * 7919 + Math.round(b.y * 64) * 104729) | 0;
      const rand = (k: number, c: number) => hash(seed, k, c);
      if (!fantasy) {
        const R = res * (big ? 1.1 : 0.65);
        const a = (rand(1, 3) * Math.PI) / 2;
        const co = Math.cos(a);
        const si = Math.sin(a);
        const blockw = Math.max(2.4, res * 0.045);
        for (let y = Math.floor(cy - R * 1.4); y <= cy + R * 1.4; y++)
          for (let x = Math.floor(cx - R * 1.4); x <= cx + R * 1.4; x++) {
            if (x < 0 || y < 0 || x >= W || y >= H || !land[y * W + x]) continue;
            const dx = x + 0.5 - cx;
            const dy = y + 0.5 - cy;
            const dist = Math.hypot(dx, dy) / R + fbm(X(x), Y(y), 5, 4, res, 121) * 0.75;
            if (dist > 1) continue;
            const u = (dx * co + dy * si) / blockw;
            const v = (-dx * si + dy * co) / blockw;
            const street = u - Math.floor(u) < 0.2 || v - Math.floor(v) < 0.2;
            const h = hash(Math.floor(u * 2), Math.floor(v * 2), seed);
            const park = hash(Math.floor(u / 2), Math.floor(v / 2), seed + 1) > 0.9;
            const c: RGB = street
              ? [128, 124, 120]
              : park
                ? [70, 98, 50]
                : h > 0.82
                  ? [168, 112, 92]
                  : h > 0.45
                    ? [184, 178, 168]
                    : [142, 138, 134];
            const l = shadeAt(y * W + x);
            blend(x, y, [c[0] * l, c[1] * l, c[2] * l], (1 - smooth(0.55, 1, dist)) * 0.95);
          }
        continue;
      }
      const s = res * (big ? 0.36 : 0.25);
      const houses = big ? 34 : 14;
      for (let k = 0; k < houses; k++) {
        const angle = rand(k, 20) * Math.PI * 2;
        const rr = s * (0.9 + rand(k, 21) * (big ? 2.1 : 1.6));
        const hx = cx + Math.cos(angle) * rr * 1.2;
        const hy = cy + Math.sin(angle) * rr * 0.75;
        const ix = Math.floor(hx);
        const iy = Math.floor(hy);
        if (ix < 0 || iy < 0 || ix >= W || iy >= H || !land[iy * W + ix]) continue;
        const w = s * 0.42;
        const h = s * 0.26;
        const l = shadeAt(iy * W + ix);
        ellipse(hx + w * 0.5, hy + h * 0.9, w * 0.8, h * 0.6, () => SHADE, 0.4);
        box(hx - w / 2, hy, w, h, [168 * l, 160 * l, 144 * l]);
        for (let j = 0; j < h; j++) {
          const half = w * 0.62 * (j / h);
          box(hx - half, hy - h + j, half, 1, [146 * l, 104 * l, 86 * l]);
          box(hx, hy - h + j, half, 1, [108 * l, 80 * l, 70 * l]);
        }
      }
      if (!big) continue;
      // Castelo da capital: muralha com ameias e três torres (um pouco acima do ponto
      // da cidade, para o marcador ficar no portão).
      const top0 = cy - s * 0.45;
      const wall: RGB = [170, 162, 148];
      ellipse(cx + s * 0.6, top0 + s * 0.55, s * 1.6, s * 0.6, () => SHADE, 0.45);
      box(cx - s * 1.05, top0 - s * 0.15, s * 2.1, s * 0.62, wall);
      for (let k = 0; k < 90; k++)
        box(
          cx - s + rand(k, 30) * s * 1.9,
          top0 - s * 0.1 + rand(k, 31) * s * 0.52,
          s * 0.09,
          s * 0.035,
          [120, 112, 100],
          0.55,
        );
      for (let k = 0; k < 8; k++)
        box(cx - s * 1.05 + k * s * 0.27, top0 - s * 0.27, s * 0.15, s * 0.13, wall);
      box(cx - s * 0.18, top0 + s * 0.15, s * 0.36, s * 0.34, [72, 54, 40]);
      for (const [dx, th, tw] of [
        [-1.05, 1, 0.46],
        [1.05, 1, 0.46],
        [0, 1.7, 0.66],
      ] as const) {
        const tx = cx + dx * s;
        const w = tw * s;
        const h = th * s;
        const top = top0 + s * 0.45 - h;
        box(tx - w / 2, top, w / 2, h, [196, 188, 172]);
        box(tx, top, w / 2, h, [132, 126, 118]);
        const roof = w * 1.25;
        for (let j = 0; j < roof; j++) {
          const half = w * 0.66 * (j / roof);
          box(tx - half, top - roof + j, half, 1, [128, 96, 86]);
          box(tx, top - roof + j, half, 1, [90, 66, 62]);
        }
        box(tx - w * 0.07, top + h * 0.28, w * 0.14, h * 0.16, [40, 32, 28]);
      }
    }
  }

  // ---- 9. cor final ----
  const out = new Uint8ClampedArray(OW * OH * 4);
  const contrast = 0.06;
  for (let y = 0; y < OH; y++)
    for (let x = 0; x < OW; x++) {
      const i = ((y + M) * W + x + M) * 3;
      const o = (y * OW + x) * 4;
      for (let k = 0; k < 3; k++) {
        const v = rgb[i + k]! / 255;
        out[o + k] = (v + contrast * v * (1 - v) * (2 * v - 1)) * 255;
      }
      out[o + 3] = 255;
    }
  return { data: out, W: OW, H: OH };
}
