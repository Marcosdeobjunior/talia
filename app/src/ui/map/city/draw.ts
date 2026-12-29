/*
 * A cidade desenhada em canvas, nos dois estilos do mapa: "satélite" (telhados
 * com sombra, lavouras, árvores) e "mapa" (ruas claras e contorno dos prédios).
 * Só o que se constrói é pintado: o terreno e a água são os do mapa.
 */
import {
  modelLabel,
  PUBLIC,
  SHOPS,
  WONDERS,
  type BuildingModel,
} from "../../../world/buildingModels";
import { distToSegment, type Pt } from "../../../world/geom";
import { MAP_W, type Building, type VillageMap } from "../../../world/village";
import { footprint, lookOf, paintModel, paintModelFlat, paintShadow } from "./models";
import { wallRuns } from "./walls";
import { CITY_CELLS, townShown } from "./zoom";

/** Pixels da imagem por unidade do desenho (2560 × 1600). */
/** Pixels da imagem por unidade do desenho, para ver de perto. */
const K = 4;
const MOST_PIXELS = 3600;
/** Metros que uma unidade do desenho representa (para a escala). */
export const METRES_PER_UNIT = 2;

export type Look = "satelite" | "mapa";
type Road = VillageMap["roads"][number];

function path(ctx: CanvasRenderingContext2D, pts: readonly Pt[], close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  if (close) ctx.closePath();
}

function stroke(ctx: CanvasRenderingContext2D, width: number, style: string) {
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
}

function fill(ctx: CanvasRenderingContext2D, style: string | CanvasGradient) {
  ctx.fillStyle = style;
  ctx.fill();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

const shift = (pts: readonly Pt[], dx: number, dy: number) =>
  pts.map(([x, y]) => [x + dx, y + dy] as Pt);

/** Caminhos primeiro, a via principal por cima. */
const byRank = (roads: Road[]) => {
  const rank = (r: Road) => (r.main ? 3 : r.kind === "estrada" ? 2 : r.kind === "caminho" ? 0 : 1);
  return [...roads].sort((a, b) => rank(a) - rank(b));
};

/** As bordas de todas as vias e só então os leitos: os cruzamentos ficam lisos. */
export function paintRoads(
  ctx: CanvasRenderingContext2D,
  roads: Road[],
  casing: (r: Road) => [number, string],
  bed: (r: Road) => [number, string],
) {
  const sorted = byRank(roads);
  for (const paint of [casing, bed])
    for (const r of sorted) {
      path(ctx, r.points, false);
      stroke(ctx, ...paint(r));
    }
}

/** O tabuleiro das pontes: sombra na água, guarda-corpos, pilares e a pista. */
export function paintBridges(
  ctx: CanvasRenderingContext2D,
  v: Pick<VillageMap, "bridges">,
  look: { rail: string; deck: string; shadow?: boolean },
) {
  ctx.save();
  ctx.lineCap = "butt";
  for (const b of v.bridges) {
    if (look.shadow) {
      path(ctx, shift(b.points, 3, 4.5), false);
      stroke(ctx, b.width + 1, "rgba(5,14,22,.38)");
    }
    path(ctx, b.points, false);
    stroke(ctx, b.width + 1.6, look.rail);
    // pilares aparecendo dos dois lados, a intervalos
    if (look.shadow)
      for (let i = 6; i < b.points.length - 4; i += 7) {
        const [ax, ay] = b.points[i]!;
        const [bx, by] = b.points[i + 1]!;
        const len = Math.hypot(bx - ax, by - ay) || 1;
        const nx = (-(by - ay) / len) * (b.width / 2 + 1.6);
        const ny = ((bx - ax) / len) * (b.width / 2 + 1.6);
        for (const side of [-1, 1]) {
          disc(ctx, ax + nx * side, ay + ny * side, 1.5);
          fill(ctx, look.rail);
        }
      }
    path(ctx, b.points, false);
    stroke(ctx, b.width - 1.4, look.deck);
  }
  ctx.restore();
}

export function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  disc(ctx, x + r * 0.6, y + r * 0.6, r);
  fill(ctx, "rgba(10,20,8,.35)");
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, "#789444");
  g.addColorStop(1, "#2f451f");
  disc(ctx, x, y, r);
  fill(ctx, g);
}

/** Chão pisado em volta das casas, em manchas suaves que se perdem no terreno. */
function paintGround(ctx: CanvasRenderingContext2D, v: VillageMap) {
  const tone =
    v.style === "deserto" ? "196,170,122" : v.style === "neve" ? "196,200,204" : "152,140,112";
  for (const b of v.buildings) {
    const [x, y] = b.center;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 18);
    g.addColorStop(0, `rgba(${tone},.24)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - 18, y - 18, 36, 36);
  }
}

function paintFields(ctx: CanvasRenderingContext2D, v: VillageMap) {
  const crops = ["#8a8c46", "#b39a52", "#5f7a34", "#9c7c4e"];
  v.fields.forEach((f, i) => {
    path(ctx, f.corners);
    fill(ctx, crops[i % crops.length]!);
    ctx.save();
    ctx.clip();
    const [cx, cy] = f.corners[0]!;
    const dx = Math.cos(f.angle);
    const dy = Math.sin(f.angle);
    for (let o = -60; o < 60; o += 2.6) {
      ctx.beginPath();
      ctx.moveTo(cx - dy * o - dx * 60, cy + dx * o - dy * 60);
      ctx.lineTo(cx - dy * o + dx * 60, cy + dx * o + dy * 60);
      stroke(ctx, 1, i % 2 ? "rgba(250,235,170,.22)" : "rgba(40,35,15,.22)");
    }
    ctx.restore();
    path(ctx, f.corners);
    stroke(ctx, 1, "rgba(52,66,28,.75)");
  });
}

function paintPlaza(ctx: CanvasRenderingContext2D, v: VillageMap) {
  const p = v.plaza;
  if (!p) return;
  disc(ctx, p.x, p.y, p.r);
  fill(ctx, "#b9ab8c");
  stroke(ctx, 0.8, "#8f8268");
  disc(ctx, p.x, p.y, p.r * 0.7);
  stroke(ctx, 0.6, "rgba(120,106,82,.6)");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * p.r * 0.34, p.y + Math.sin(a) * p.r * 0.34);
    ctx.lineTo(p.x + Math.cos(a) * p.r * 0.7, p.y + Math.sin(a) * p.r * 0.7);
    stroke(ctx, 0.4, "rgba(120,106,82,.5)");
  }
  disc(ctx, p.x, p.y, p.r * 0.24);
  fill(ctx, "#cfc6b0");
  disc(ctx, p.x, p.y, p.r * 0.17);
  fill(ctx, "#4a9ab5");
  disc(ctx, p.x, p.y, p.r * 0.05);
  fill(ctx, "#eef6f8");
}

/** Construção sem modelo: tenda, cabana, templo, armazém e casebre. */
function paintPlain(ctx: CanvasRenderingContext2D, b: Building, v: VillageMap) {
  const roofs = v.era
    ? ["#b4b6b4", "#96705e", "#c9c4b8", "#7f858a"]
    : ["#9c6450", "#86553f", "#a87a5c", "#7c6a58"];
  const color = b.kind === "templo" ? "#c3bdaf" : roofs[b.tone % roofs.length]!;
  const [cx, cy] = b.center;
  if (b.roof === "tenda" || b.roof === "redondo") {
    const [a, c] = [b.corners[0]!, b.corners[1]!];
    const r = Math.hypot(c[0] - a[0], c[1] - a[1]) / 2;
    disc(ctx, cx, cy, r);
    fill(
      ctx,
      b.roof === "tenda" ? ["#d8c7a0", "#c5ab7e", "#e2d5b5", "#b79c72"][b.tone % 4]! : color,
    );
    stroke(ctx, 0.4, "rgba(40,28,16,.6)");
    for (let i = 0; i < 7; i++) {
      const k = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(k) * r, cy + Math.sin(k) * r);
      stroke(ctx, 0.3, "rgba(40,28,16,.35)");
    }
    return;
  }
  path(ctx, b.corners);
  fill(ctx, color);
  stroke(ctx, 0.3, "rgba(20,14,10,.5)");
  // cumeeira no lado comprido; luz numa água, sombra na outra
  let q = b.corners;
  const len = (i: number, j: number) => Math.hypot(q[j]![0] - q[i]![0], q[j]![1] - q[i]![1]);
  if (len(0, 1) < len(1, 2)) q = [q[1]!, q[2]!, q[3]!, q[0]!];
  const m1: Pt = [(q[0]![0] + q[3]![0]) / 2, (q[0]![1] + q[3]![1]) / 2];
  const m2: Pt = [(q[1]![0] + q[2]![0]) / 2, (q[1]![1] + q[2]![1]) / 2];
  path(ctx, [q[0]!, q[1]!, m2, m1]);
  fill(ctx, "rgba(255,240,215,.2)");
  path(ctx, [m1, m2, q[2]!, q[3]!]);
  fill(ctx, "rgba(0,0,0,.22)");
  if (b.kind === "templo") {
    disc(ctx, cx, cy, 2.6);
    fill(ctx, "#d9b45a");
  }
}

function paintPlainShadow(ctx: CanvasRenderingContext2D, b: Building, era?: "atual") {
  const height = Math.min(7, 1 + b.floors * (era ? 0.8 : 0.7));
  for (let s = 1; s <= 3; s++) {
    path(ctx, shift(b.corners, (height * s) / 3, (height * s) / 3));
    fill(ctx, "rgba(8,14,20,.2)");
  }
}

/** A cidadela: pátio calçado, muro com torres e a torre de menagem no meio. */
export function paintCitadel(ctx: CanvasRenderingContext2D, v: VillageMap) {
  const c = v.citadel!;
  path(ctx, c);
  fill(ctx, "#a89c82");
  const mid: Pt = [(c[0]![0] + c[2]![0]) / 2, (c[0]![1] + c[2]![1]) / 2];
  const keep = (k: number) =>
    c.map(([x, y]) => [mid[0] + (x - mid[0]) * k, mid[1] + (y - mid[1]) * k] as Pt);
  const walls = keep(0.52);
  for (let s = 1; s <= 4; s++) {
    path(ctx, shift(walls, s * 2, s * 2));
    fill(ctx, "rgba(8,14,20,.18)");
  }
  path(ctx, walls);
  fill(ctx, "#b5ae9d");
  stroke(ctx, 0.6, "#5f594e");
  const roof = keep(0.38);
  roof.forEach((p, i) => {
    path(ctx, [p, roof[(i + 1) % 4]!, mid]);
    fill(ctx, ["#7a4432", "#8b4f39", "#a86a4c", "#965a41"][i]!);
  });
  for (const [x, y] of walls) {
    disc(ctx, x, y, 2.6);
    fill(ctx, "#8b4a36");
    stroke(ctx, 0.5, "#4a2a1c");
  }
  disc(ctx, mid[0], mid[1], 1.2);
  fill(ctx, "#e8c34a");
  paintWall(ctx, c, 3, v.gates);
}

/** Muralha com portões onde as vias passam. */
export function paintWall(
  ctx: CanvasRenderingContext2D,
  wall: Pt[],
  width: number,
  gates: VillageMap["gates"],
) {
  const open = (p: Pt) => gates.some((g) => Math.hypot(p[0] - g.x, p[1] - g.y) < g.width / 2 + 2);
  const { runs, towers } = wallRuns(wall, open);
  for (const run of runs) {
    if (run.length < 2) continue;
    path(ctx, shift(run, 2.5, 2.5), false);
    stroke(ctx, width + 0.5, "rgba(8,14,20,.3)");
    path(ctx, run, false);
    stroke(ctx, width, "#8f887a");
    stroke(ctx, width * 0.35, "#c2bbaa");
  }
  for (const [x, y] of towers) {
    disc(ctx, x + 1.5, y + 1.5, width);
    fill(ctx, "rgba(8,14,20,.3)");
    disc(ctx, x, y, width);
    fill(ctx, "#a9a292");
    stroke(ctx, 0.6, "#5f594e");
    disc(ctx, x, y, width * 0.45);
    fill(ctx, "#8b4a36");
  }
}

function paintDocks(ctx: CanvasRenderingContext2D, v: VillageMap, look: Look) {
  for (const d of v.docks) {
    path(ctx, d.pier);
    fill(ctx, look === "mapa" ? "#e8e6e0" : "#8a6a44");
    stroke(ctx, 0.5, look === "mapa" ? "#bfbbb1" : "#4a3520");
    for (const boat of d.boats) {
      const c = Math.cos(boat.angle);
      const s = Math.sin(boat.angle);
      const at = (x: number, y: number): Pt => [
        boat.x + x * c * boat.len - y * s * boat.len,
        boat.y + x * s * boat.len + y * c * boat.len,
      ];
      path(ctx, [at(-0.5, -0.17), at(0.22, -0.19), at(0.55, 0), at(0.22, 0.19), at(-0.5, 0.17)]);
      fill(ctx, look === "mapa" ? "#8fb8e0" : "#6f4a2c");
      stroke(ctx, 0.4, "#f0e6d0");
    }
  }
}

/** Visto de cima: cada construção virada para a via, com o caminho até a porta. */
function satellite(ctx: CanvasRenderingContext2D, v: VillageMap) {
  ctx.lineCap = ctx.lineJoin = "round";
  paintGround(ctx, v);
  paintFields(ctx, v);
  const dirt = v.style === "deserto" ? "#d2b887" : v.style === "neve" ? "#c9c9c6" : "#bca982";
  paintRoads(
    ctx,
    v.roads,
    (r) => [r.width + 1.4, r.kind === "caminho" ? "rgba(70,56,32,.35)" : "rgba(52,42,26,.6)"],
    (r) => [
      r.width,
      v.era && r.kind !== "caminho" ? "#6d7074" : r.kind === "caminho" ? "#a58e64" : dirt,
    ],
  );
  if (v.era)
    for (const r of v.roads) {
      if (!r.main) continue;
      path(ctx, r.points, false);
      ctx.setLineDash([4, 4]);
      stroke(ctx, 0.35, "#e3d58a");
      ctx.setLineDash([]);
    }
  paintBridges(ctx, v, {
    shadow: true,
    rail: v.era ? "#c9cbc8" : "#8d8474",
    deck: v.era ? "#74777b" : "#c2b08a",
  });
  for (const b of v.buildings) {
    if (!b.entry) continue;
    path(ctx, [b.entry.door, b.entry.street], false);
    ctx.lineCap = "butt";
    stroke(ctx, 1.8, v.era ? "#c7c5bd" : "#d9c9a2");
    ctx.lineCap = "round";
  }
  paintPlaza(ctx, v);
  paintDocks(ctx, v, "satelite");
  for (const b of v.buildings)
    if (b.model) paintShadow(ctx, b, v.era);
    else paintPlainShadow(ctx, b, v.era);
  for (const t of v.trees) tree(ctx, t.x, t.y, t.r * 0.9);
  for (const b of v.buildings) {
    if (b.model) paintModel(ctx, b, v.era, v.style);
    else paintPlain(ctx, b, v);
  }
  if (v.citadel) paintCitadel(ctx, v);
  if (v.wall) paintWall(ctx, v.wall, 4, v.gates);
}

/** Cores do chão por bairro no modo Mapa. */
const ZONES: Record<string, string> = {
  centro: "#fbf0cf",
  comercial: "#fbf0cf",
  industrial: "#e4e4ec",
  porto: "#dfe9f2",
  rural: "#e5f0d6",
  residencial: "#f1efe9",
};

function streets(ctx: CanvasRenderingContext2D, v: VillageMap, k: number) {
  ctx.lineCap = ctx.lineJoin = "round";
  // o chão de cada bairro, sem emendas (pintado à parte e aplicado de uma vez)
  const zones = document.createElement("canvas");
  zones.width = v.width * k;
  zones.height = v.height * k;
  const z = zones.getContext("2d")!;
  z.scale(k, k);
  for (const b of v.buildings) {
    disc(z, b.center[0], b.center[1], 13);
    fill(z, ZONES[v.districts[b.district ?? 0]?.kind ?? "residencial"]!);
  }
  ctx.save();
  ctx.globalAlpha = 0.85;
  ctx.drawImage(zones, 0, 0, v.width, v.height);
  ctx.restore();
  for (const f of v.fields) {
    path(ctx, f.corners);
    fill(ctx, "#d9ebc4");
    stroke(ctx, 0.6, "#c2d9a8");
  }
  for (const t of v.trees) {
    disc(ctx, t.x, t.y, t.r * 1.5);
    fill(ctx, "#c3e2b8");
  }
  if (v.plaza) {
    disc(ctx, v.plaza.x, v.plaza.y, v.plaza.r);
    fill(ctx, "#ece5d2");
    disc(ctx, v.plaza.x, v.plaza.y, v.plaza.r * 0.18);
    fill(ctx, "#aad3df");
  }
  const major = (r: Road) => r.main || r.kind === "estrada";
  paintRoads(
    ctx,
    v.roads,
    (r) => [r.width + 1.6, major(r) ? "#d9a441" : "#c4c1b8"],
    (r) => [r.width, major(r) ? "#fde293" : "#ffffff"],
  );
  paintBridges(ctx, v, { rail: "#8f8b82", deck: "#fff7d6" });
  for (const b of v.buildings) {
    if (!b.entry) continue;
    path(ctx, [b.entry.door, b.entry.street], false);
    ctx.lineCap = "butt";
    stroke(ctx, 1.2, "#b9b5aa");
    ctx.lineCap = "round";
  }
  paintDocks(ctx, v, "mapa");
  for (const b of v.buildings) {
    if (b.model && lookOf(b.model).flat) {
      paintModelFlat(ctx, b);
      continue;
    }
    const parts = b.model ? footprint(b.model, b.corners) : [b.corners];
    const h = Math.min(4, 0.5 + b.floors * (v.era ? 0.5 : 0.4));
    const special = b.kind === "templo" || (b.model && notable(b.model));
    for (const pts of parts) {
      const up = shift(pts, -h * 0.4, -h * 0.8);
      pts.forEach((p, i) => {
        const j = (i + 1) % pts.length;
        path(ctx, [p, pts[j]!, up[j]!, up[i]!]);
        fill(ctx, special ? "#d8c59a" : "#cfccc3");
      });
      path(ctx, up);
      fill(ctx, special ? "#efe0ba" : "#e6e3dc");
      stroke(ctx, 0.35, special ? "#c3a86c" : "#bdb9ae");
    }
  }
  if (v.citadel) {
    path(ctx, v.citadel);
    fill(ctx, "#efe6cc");
  }
  for (const wall of [v.citadel, v.wall]) if (wall) paintWall(ctx, wall, 2.5, v.gates);
}

/** Esmaece as quatro bordas da imagem. */
function feather(ctx: CanvasRenderingContext2D) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const m = 0.06 * h;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-out";
  for (const [x0, y0, x1, y1] of [
    [0, 0, m, 0],
    [w, 0, w - m, 0],
    [0, 0, 0, m],
    [0, h, 0, h - m],
  ] as const) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = "source-over";
}

/** Pinta a cidade sem fundo nenhum: o terreno é o do mapa. */
export function paintCity(v: VillageMap, look: Look, k = K): HTMLCanvasElement {
  const c = document.createElement("canvas");
  // a imagem de perto de uma metrópole não passa de um tamanho que a memória aguente
  if (k > 1) k = Math.min(k, MOST_PIXELS / v.width);
  c.width = Math.round(v.width * k);
  c.height = Math.round(v.height * k);
  const ctx = c.getContext("2d")!;
  ctx.scale(k, k);
  if (look === "mapa") streets(ctx, v, k);
  else satellite(ctx, v);
  feather(ctx);
  return c;
}

const notable = (model: BuildingModel) =>
  (WONDERS as readonly string[]).includes(model) || (PUBLIC as readonly string[]).includes(model);

/** Quanto cada lugar importa na disputa por espaço para o nome. */
function rankOf(b: Building): number {
  if (b.model && (WONDERS as readonly string[]).includes(b.model)) return 0;
  if (b.kind === "templo") return 1;
  if (b.model && (PUBLIC as readonly string[]).includes(b.model)) return 2;
  if (b.model && (SHOPS as readonly string[]).includes(b.model)) return 4;
  return 3;
}

/** Escreve nomes em pixels de tela, sem deixar um encostar no outro. */
export function labeller(ctx: CanvasRenderingContext2D, look: Look) {
  const dark = look === "satelite";
  const used: [number, number, number, number][] = [];
  const view = ctx.canvas.getBoundingClientRect();
  return (
    t: string,
    x: number,
    y: number,
    size: number,
    color: string,
    angle = 0,
    weight = 600,
  ) => {
    if (x < -100 || y < -40 || x > view.width + 100 || y > view.height + 40) return false;
    ctx.font = `${weight} ${size}px "Inter", "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(t).width + 6;
    const h = size + 4;
    const bw = Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * h;
    const bh = Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * h;
    const box: [number, number, number, number] = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
    if (used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1]))
      return false;
    used.push(box);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = dark ? "rgba(0,0,0,.72)" : "rgba(255,255,255,.95)";
    ctx.strokeText(t, 0, 0);
    ctx.fillStyle = dark ? "#ffffff" : color;
    ctx.fillText(t, 0, 0);
    ctx.restore();
    return true;
  };
}

/** Nomes da cidade, dos bairros, das ruas e dos lugares, em pixels de tela. */
export function drawCityLabels(
  ctx: CanvasRenderingContext2D,
  v: VillageMap,
  rect: { x: number; y: number; w: number; h: number },
  name: string,
  look: Look,
) {
  const k = rect.w / v.width;
  const write = labeller(ctx, look);
  const text = (
    t: string,
    ux: number,
    uy: number,
    size: number,
    color: string,
    angle = 0,
    weight = 600,
  ) => write(t, rect.x + ux * k, rect.y + uy * k, size, color, angle, weight);

  // o mapa-múndi deixa o ponto e o nome quando o desenho entra: passa a ser daqui
  if (townShown((k * MAP_W) / CITY_CELLS)) {
    // logo acima dos telhados (sem contar os poucos mais afastados)
    const tops = v.buildings
      .map((b) => Math.min(...b.corners.map((c) => c[1])))
      .sort((a, b) => a - b);
    const top = tops[Math.floor(tops.length * 0.05)] ?? v.center[1];
    const size = rect.w < 320 ? 13 : 17;
    text(name, v.center[0], top - (size / 2 + 6) / k, size, "#3c4043", 0, 700);
  }
  // bairros a meia distância, se a cidade na tela tiver lugar para os nomes
  const across = v.buildings
    .filter((b) => b.model !== "fazenda")
    .map((b) => b.center[0])
    .sort((a, b) => a - b);
  const wide = ((across[across.length - 1] ?? 0) - (across[0] ?? 0)) * k;
  if (k < 5 && wide > 240)
    for (const d of v.districts)
      text(d.name.toLocaleUpperCase("pt-BR"), d.at[0], d.at[1], 11, "#8a6d3b", 0, 700);
  if (k <= 1.2) return;

  const places = v.buildings
    .map((b) => ({
      b,
      label:
        b.kind === "templo"
          ? "Templo"
          : b.kind === "armazem"
            ? "Armazém"
            : b.model
              ? modelLabel(b.model, v.era)
              : null,
    }))
    .filter((p): p is { b: Building; label: string } => !!p.label)
    .sort((a, b) => rankOf(a.b) - rankOf(b.b));
  const count = new Map<string, number>();
  for (const { b, label } of places) {
    const rank = rankOf(b);
    if (rank === 4 && k <= 3) continue;
    if ((count.get(label) ?? 0) >= 2) continue;
    const size = rank === 0 ? 14 : 12;
    if (text(label, b.center[0], b.center[1], size, rank === 0 ? "#9a6b12" : "#4a5568"))
      count.set(label, (count.get(label) ?? 0) + 1);
  }
  if (v.plaza) text("Praça", v.plaza.x, v.plaza.y + v.plaza.r * 0.6, 12, "#5f6368");

  // ruas: o nome acompanha o traçado, quando o trecho comporta
  if (k <= 2.2) return;
  for (const r of v.roads) {
    if (!r.name) continue;
    ctx.font = '500 11px "Inter", "Segoe UI", system-ui, sans-serif';
    const need = (ctx.measureText(r.name).width + 16) / k;
    let done = false;
    for (let i = 1; i < r.points.length && !done; i++) {
      // um trecho quase reto, comprido o bastante, a partir deste vértice
      const a = r.points[i - 1]!;
      let j = i;
      while (
        j < r.points.length - 1 &&
        Math.hypot(r.points[j]![0] - a[0], r.points[j]![1] - a[1]) < need
      )
        j++;
      const b = r.points[j]!;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < need) continue;
      if (r.points.slice(i, j).some((p) => distToSegment(p, a, b) > r.width * 0.7)) continue;
      let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (angle > Math.PI / 2) angle -= Math.PI;
      if (angle < -Math.PI / 2) angle += Math.PI;
      done = text(r.name, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 11, "#5f6368", angle, 500);
    }
  }
}
