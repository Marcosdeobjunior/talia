/*
 * O desenho de cada modelo de construção, visto de cima. A planta é feita de
 * partes retangulares dentro do lote (assim casas em L, com pátio etc. ficam com
 * silhueta própria), cada uma com seu telhado, e alguns detalhes por cima.
 */
import type { BuildingModel } from "../../../world/buildingModels";
import type { Pt } from "../../../world/geom";
import type { Building } from "../../../world/village";

/** Retângulo dentro do lote: início e tamanho, de 0 a 1 (x = lado comprido). */
type Part = readonly [x: number, y: number, w: number, d: number];
type Roof = "duas" | "quatro" | "plano" | "piramide" | "redondo";

interface Look {
  parts: readonly Part[];
  roof: Roof;
  /** Cores do telhado: no mundo de fantasia e no atual. */
  color: readonly [string, string];
  /** Detalhes por cima, em coordenadas do lote. */
  detail?: (p: Pen) => void;
  /** No modo Mapa, o lote inteiro é desenhado assim em vez de prédio. */
  flat?: boolean;
}

interface Pen {
  era?: "atual";
  rect(part: Part, color: string): void;
  dot(x: number, y: number, r: number, color: string): void;
}

const FULL: readonly Part[] = [[0, 0, 1, 1]];

const chimney = (x: number, y: number) => (p: Pen) => {
  p.rect([x, y, 0.1, 0.18], "#5b534c");
  p.rect([x + 0.02, y + 0.04, 0.06, 0.1], "#2b2724");
};

/** Toldo listrado na frente da loja. */
const awning = (color: string) => (p: Pen) => {
  for (let i = 0; i < 6; i++) p.rect([i / 6, 0.84, 1 / 6, 0.22], i % 2 ? "#efe7d5" : color);
};

const LOOKS: Record<BuildingModel, Look> = {
  // 10 residências
  terrea: { parts: FULL, roof: "duas", color: ["#a2614a", "#b06a52"], detail: chimney(0.72, 0.18) },
  geminada: {
    parts: [
      [0, 0, 0.49, 1],
      [0.51, 0.08, 0.49, 0.92],
    ],
    roof: "duas",
    color: ["#8f5640", "#8c7a6c"],
  },
  sobrado: {
    parts: FULL,
    roof: "duas",
    color: ["#7c4734", "#9aa0a3"],
    detail: (p) => {
      p.rect([0.18, 0.62, 0.16, 0.24], "#d8c8a6");
      p.rect([0.62, 0.62, 0.16, 0.24], "#d8c8a6");
    },
  },
  "em-l": {
    parts: [
      [0, 0, 1, 0.52],
      [0, 0.52, 0.46, 0.48],
    ],
    roof: "duas",
    color: ["#ad7355", "#bd7d5e"],
    detail: (p) => p.dot(0.72, 0.76, 0.12, "#4f6b34"),
  },
  patio: {
    parts: [
      [0, 0, 1, 0.32],
      [0, 0.68, 1, 0.32],
      [0, 0.32, 0.28, 0.36],
      [0.72, 0.32, 0.28, 0.36],
    ],
    roof: "quatro",
    color: ["#b4805a", "#c9c2b4"],
    detail: (p) => p.dot(0.5, 0.5, 0.11, "#557038"),
  },
  "quatro-aguas": { parts: FULL, roof: "quatro", color: ["#8d6b55", "#7f858a"] },
  comprida: {
    parts: [[0, 0.18, 1, 0.64]],
    roof: "duas",
    color: ["#8a7248", "#a8866c"],
    detail: chimney(0.12, 0.34),
  },
  chale: {
    parts: [[0.14, 0, 0.72, 1]],
    roof: "piramide",
    color: ["#5f6f55", "#6f7d86"],
    detail: chimney(0.62, 0.16),
  },
  casarao: {
    parts: [
      [0.12, 0, 0.76, 0.82],
      [0, 0.14, 0.14, 0.54],
      [0.86, 0.14, 0.14, 0.54],
      [0.36, 0.82, 0.28, 0.18],
    ],
    roof: "quatro",
    color: ["#6d4a52", "#8d7f78"],
    detail: (p) => {
      chimney(0.22, 0.14)(p);
      chimney(0.68, 0.14)(p);
    },
  },
  predio: {
    parts: FULL,
    roof: "plano",
    color: ["#8c8377", "#b6b9b8"],
    detail: (p) => {
      p.rect([0.14, 0.18, 0.2, 0.3], "#6b6f73");
      p.rect([0.55, 0.5, 0.28, 0.24], "#7d8287");
    },
  },
  // comércios
  loja: {
    parts: [[0, 0, 1, 0.84]],
    roof: "plano",
    color: ["#96705a", "#bdb6a8"],
    detail: awning("#b03a2e"),
  },
  padaria: {
    parts: [[0, 0, 1, 0.84]],
    roof: "duas",
    color: ["#b98250", "#c08a58"],
    detail: (p) => {
      awning("#c9892c")(p);
      chimney(0.76, 0.12)(p);
    },
  },
  taverna: {
    parts: [
      [0, 0, 1, 0.66],
      [0.5, 0.66, 0.5, 0.34],
    ],
    roof: "duas",
    color: ["#5a3f34", "#6d5a50"],
    detail: (p) => {
      p.dot(0.14, 0.84, 0.09, "#d9b26a");
      p.dot(0.34, 0.86, 0.09, "#d9b26a");
    },
  },
  ferraria: {
    parts: [[0, 0, 0.64, 1]],
    roof: "duas",
    color: ["#4a4a4e", "#585d63"],
    detail: (p) => {
      p.rect([0.66, 0.2, 0.34, 0.66], "#3a332c");
      p.dot(0.82, 0.52, 0.11, "#e07a2c");
      p.dot(0.82, 0.52, 0.05, "#ffd27a");
    },
  },
  // prédios públicos
  prefeitura: {
    parts: [
      [0, 0, 1, 0.62],
      [0, 0.62, 0.22, 0.38],
      [0.78, 0.62, 0.22, 0.38],
      [0.38, 0.36, 0.24, 0.46],
    ],
    roof: "quatro",
    color: ["#4f6272", "#5a6f80"],
    detail: (p) => {
      p.dot(0.5, 0.6, 0.11, "#ece3cc");
      p.dot(0.5, 0.6, 0.03, "#33302b");
      p.rect([0.49, 0.86, 0.015, 0.14], "#3a2c1e");
      p.rect([0.505, 0.86, 0.11, 0.07], "#c0392b");
    },
  },
  mercado: {
    parts: [[0, 0, 1, 1]],
    roof: "plano",
    color: ["#b3a58a", "#c3bcae"],
    flat: true,
    detail: (p) => {
      const tents = ["#b03a2e", "#2e6f9e", "#c9892c", "#4c7a3f"];
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) {
          const x = 0.05 + col * 0.24;
          const y = 0.07 + row * 0.31;
          p.rect([x + 0.02, y + 0.04, 0.18, 0.22], "rgba(10,10,10,.28)");
          p.rect([x, y, 0.18, 0.22], tents[(row + col) % 4]!);
          p.rect([x + 0.06, y, 0.06, 0.22], "rgba(255,255,255,.55)");
        }
    },
  },
  escola: {
    parts: [
      [0, 0, 1, 0.38],
      [0, 0.38, 0.24, 0.62],
      [0.76, 0.38, 0.24, 0.62],
    ],
    roof: "duas",
    color: ["#a8552f", "#c4733f"],
    detail: (p) => {
      p.rect([0.27, 0.42, 0.46, 0.55], "rgba(196,168,120,.85)");
      p.dot(0.5, 0.69, 0.1, "rgba(120,96,60,.8)");
    },
  },
  hospital: {
    parts: [
      [0.3, 0, 0.4, 1],
      [0, 0.3, 0.3, 0.4],
      [0.7, 0.3, 0.3, 0.4],
    ],
    roof: "plano",
    color: ["#d9d3c4", "#e6e8e8"],
    detail: (p) => {
      p.rect([0.45, 0.34, 0.1, 0.32], "#c0392b");
      p.rect([0.34, 0.45, 0.32, 0.1], "#c0392b");
    },
  },
  biblioteca: {
    parts: [[0, 0, 1, 0.82]],
    roof: "quatro",
    color: ["#53705c", "#6d8a80"],
    detail: (p) => {
      p.rect([0.08, 0.82, 0.84, 0.18], "#d8d0bc");
      for (let i = 0; i < 6; i++) p.dot(0.14 + i * 0.145, 0.91, 0.045, "#8f877a");
    },
  },
  quartel: {
    parts: [
      [0, 0, 1, 0.3],
      [0, 0.3, 0.18, 0.7],
      [0.82, 0.3, 0.18, 0.7],
    ],
    roof: "duas",
    color: ["#6a6258", "#77806a"],
    detail: (p) => {
      p.rect([0.2, 0.34, 0.6, 0.66], "rgba(150,128,92,.8)");
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 5; col++)
          p.dot(0.3 + col * 0.1, 0.55 + row * 0.2, 0.025, "#3c3a30");
    },
  },
  torre: {
    parts: [[0, 0, 1, 1]],
    roof: "piramide",
    color: ["#3f4c63", "#55606e"],
    detail: (p) => p.dot(0.5, 0.5, 0.12, "#e2c46a"),
  },
  moinho: {
    parts: [[0.18, 0.18, 0.64, 0.64]],
    roof: "redondo",
    color: ["#9a7b56", "#a58b66"],
    detail: (p) => {
      // as quatro pás, em cruz
      for (let i = -7; i <= 7; i++) {
        const t = i / 14;
        p.dot(0.5 + t, 0.5 + t, 0.05, "#e8dfc8");
        p.dot(0.5 + t, 0.5 - t, 0.05, "#e8dfc8");
      }
      p.dot(0.5, 0.5, 0.09, "#4a3a28");
    },
  },
};

export const lookOf = (model: BuildingModel): Look => LOOKS[model];

/** O lote como origem e dois lados, com x no lado comprido. */
function frame(corners: readonly Pt[]) {
  let k = corners;
  const len = (i: number, j: number) => Math.hypot(k[j]![0] - k[i]![0], k[j]![1] - k[i]![1]);
  if (len(0, 1) < len(1, 2)) k = [k[1]!, k[2]!, k[3]!, k[0]!];
  const [o, a, , b] = k as [Pt, Pt, Pt, Pt];
  const ux: Pt = [a[0] - o[0], a[1] - o[1]];
  const uy: Pt = [b[0] - o[0], b[1] - o[1]];
  return (x: number, y: number): Pt => [o[0] + ux[0] * x + uy[0] * y, o[1] + ux[1] * x + uy[1] * y];
}

const quad = (at: (x: number, y: number) => Pt, [x, y, w, d]: Part): Pt[] => [
  at(x, y),
  at(x + w, y),
  at(x + w, y + d),
  at(x, y + d),
];

/** As partes do prédio no chão. */
export function footprint(model: BuildingModel, corners: readonly Pt[]): Pt[][] {
  const at = frame(corners);
  return LOOKS[model].parts.map((part) => quad(at, part));
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly Pt[], color: string) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const mid = (a: Pt, b: Pt, t = 0.5): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const LIT = "rgba(255,240,215,.2)";
const DIM = "rgba(0,0,0,.24)";

/** Sombreado das águas do telhado, com a luz do noroeste. */
function roofShade(ctx: CanvasRenderingContext2D, q: Pt[], roof: Roof) {
  if (roof === "redondo") return;
  let k = q;
  const len = (i: number, j: number) => Math.hypot(k[j]![0] - k[i]![0], k[j]![1] - k[i]![1]);
  if (len(0, 1) < len(1, 2)) k = [k[1]!, k[2]!, k[3]!, k[0]!];
  const [a, b, c, d] = k as [Pt, Pt, Pt, Pt];
  if (roof === "plano") {
    const center = mid(a, c);
    poly(
      ctx,
      k.map((p) => mid(center, p, 0.8)),
      "rgba(255,255,255,.14)",
    );
    return;
  }
  const inset = roof === "duas" ? 0 : roof === "quatro" ? 0.25 : 0.5;
  const left = mid(a, d);
  const right = mid(b, c);
  const m1 = mid(left, right, inset);
  const m2 = mid(left, right, 1 - inset);
  poly(ctx, [a, b, m2, m1], LIT);
  poly(ctx, [m1, m2, c, d], DIM);
  if (inset) {
    poly(ctx, [a, m1, d], "rgba(255,240,215,.08)");
    poly(ctx, [b, c, m2], "rgba(0,0,0,.34)");
  }
  ctx.beginPath();
  ctx.moveTo(m1[0], m1[1]);
  ctx.lineTo(m2[0], m2[1]);
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = "rgba(255,235,210,.4)";
  ctx.stroke();
}

function pen(ctx: CanvasRenderingContext2D, corners: readonly Pt[], era?: "atual"): Pen {
  const at = frame(corners);
  const size = Math.min(
    Math.hypot(corners[1]![0] - corners[0]![0], corners[1]![1] - corners[0]![1]),
    Math.hypot(corners[2]![0] - corners[1]![0], corners[2]![1] - corners[1]![1]),
  );
  return {
    era,
    rect: (part, color) => poly(ctx, quad(at, part), color),
    dot: (x, y, r, color) => {
      const p = at(x, y);
      ctx.beginPath();
      ctx.arc(p[0], p[1], r * size, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    },
  };
}

/** Visto de satélite: sombra, telhados e detalhes. */
export function paintModel(ctx: CanvasRenderingContext2D, b: Building, era?: "atual") {
  const look = LOOKS[b.model!];
  const parts = footprint(b.model!, b.corners);
  const height = Math.min(9, 1 + b.floors * (era ? 0.8 : 0.7) + (b.model === "torre" ? 5 : 0));
  if (!look.flat)
    for (const q of parts)
      for (let s = 1; s <= 3; s++) {
        const o = (height * s) / 3;
        const moved = q.map(([x, y]) => [x + o, y + o] as Pt);
        poly(ctx, moved, "rgba(8,14,20,.3)");
      }
  const color = look.color[era ? 1 : 0];
  for (const q of parts) {
    if (look.roof === "redondo") {
      const c = mid(q[0]!, q[2]!);
      const r = Math.hypot(q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]) / 2;
      const g = ctx.createRadialGradient(c[0] - r * 0.4, c[1] - r * 0.4, 0, c[0], c[1], r);
      g.addColorStop(0, "#d2b58a");
      g.addColorStop(1, color);
      ctx.beginPath();
      ctx.arc(c[0], c[1], r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      continue;
    }
    poly(ctx, q, color);
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = "rgba(20,14,10,.5)";
    ctx.stroke();
    if (!look.flat) roofShade(ctx, q, look.roof);
  }
  look.detail?.(pen(ctx, b.corners, era));
}

/** Modo Mapa, para os lotes que não são prédio (a feira). */
export function paintModelFlat(ctx: CanvasRenderingContext2D, b: Building) {
  poly(ctx, b.corners, "#f3ead6");
  LOOKS[b.model!].detail?.(pen(ctx, b.corners));
}
