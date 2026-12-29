/*
 * A metrópole desenhada. De longe, uma imagem da cidade inteira, quarteirão por
 * quarteirão; aproximando, trechos cada vez mais detalhados, feitos só onde se
 * olha, alguns por quadro, e guardados.
 */
import { modelLabel } from "../../../world/buildingModels";
import type { Pt } from "../../../world/geom";
import {
  BLOCK,
  metroBlocks,
  metroPiece,
  type Block,
  type Box,
  type Metro,
} from "../../../world/metro";
import type { VillageMap } from "../../../world/village";
import {
  labeller,
  paintBridges,
  paintCitadel,
  paintRoads,
  paintWall,
  tree,
  type Look,
} from "./draw";
import { lookOf, paintModel, paintShadow } from "./models";

/** Leva das unidades da cidade (a partir do centro) para a tela, como no canvas. */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export interface MetroEntry {
  /** Muda quando a cidade muda (chave dos trechos guardados). */
  id: string;
  plan: Metro;
  overview: Partial<Record<Look, HTMLCanvasElement>>;
}

const OVERVIEW = 2048;

type Palette = ReturnType<typeof palette>;

function palette(look: Look, era: Metro["era"]) {
  if (look === "mapa")
    return {
      street: "#ffffff",
      yard: { torres: "#d9d4c7", medio: "#e0ddd3", casas: "#e5e2d9", industria: "#d9d9e4" },
      marco: "#efe6c6",
      parque: "#c3e2b8",
      campo: ["#e5f0d6", "#eaf2da"],
      roof: ["#cbc6b9", "#d2cec3"],
      avenue: "#fde293",
      casing: "#d9a441",
    };
  return {
    street: era ? "#85827c" : "#9d8b69",
    yard: era
      ? { torres: "#a8a7a2", medio: "#9b988c", casas: "#958f7f", industria: "#a9aaa6" }
      : { torres: "#a2947a", medio: "#96885f", casas: "#8c8a5c", industria: "#99907a" },
    marco: "#cbbd97",
    parque: "#42622f",
    campo: ["#7d8c48", "#9c9152", "#6b7f3c"],
    roof: era
      ? ["#bfc1c3", "#a5806c", "#d6d2c8", "#8e9296", "#b79a86"]
      : ["#9c6450", "#8a5a41", "#a87a5c", "#7c6a58", "#b08a62"],
    avenue: era ? "#63666b" : "#c2ab7e",
    casing: era ? "#b9b6ad" : "rgba(60,48,30,.7)",
  };
}

const quad = (path: Path2D, pts: readonly Pt[]) => {
  path.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i]![0], pts[i]![1]);
  path.closePath();
};

/** O quarteirão mais metade da rua em volta. */
function withStreet(b: Block): Pt[] {
  const [p, q, , s] = b.corners as [Pt, Pt, Pt, Pt];
  // um pedaço de quarteirão fica na divisa: o chão dele avança sobre a sobra
  const pad = BLOCK.street / 2 + (b.w < BLOCK.w ? 14 : 0.6);
  const ux: Pt = [((q[0] - p[0]) / b.w) * pad, ((q[1] - p[1]) / b.w) * pad];
  const uy: Pt = [((s[0] - p[0]) / BLOCK.h) * pad, ((s[1] - p[1]) / BLOCK.h) * pad];
  return b.corners.map(([x, y], i) => {
    const kx = i === 0 || i === 3 ? -1 : 1;
    const ky = i < 2 ? -1 : 1;
    return [x + kx * ux[0] + ky * uy[0], y + kx * ux[1] + ky * uy[1]];
  });
}

/** O chão dos quarteirões (ruas em volta, quintais, parques e lavouras). */
function paintBlocks(
  ctx: CanvasRenderingContext2D,
  m: Metro,
  box: Box,
  colors: Palette,
  /** A cidade inteira de uma vez: cada quarteirão é uma mancha. */
  far: boolean,
) {
  const layers = new Map<string, Path2D>();
  const layer = (color: string) => {
    let p = layers.get(color);
    if (!p) layers.set(color, (p = new Path2D()));
    return p;
  };
  // a rua primeiro: a ordem de entrada das cores é a ordem de pintura
  const streets = layer(colors.street);
  metroBlocks(m, box, (b) => {
    const seed = Math.abs(b.i * 7 + b.j * 13 + b.district * 3);
    const built = b.zone !== "campo" && b.zone !== "parque" && b.zone !== "marco";
    if (b.zone !== "campo" && b.zone !== "parque") quad(streets, withStreet(b));
    const yard =
      b.zone === "campo"
        ? colors.campo[seed % colors.campo.length]!
        : b.zone === "parque"
          ? colors.parque
          : b.zone === "marco"
            ? colors.marco
            : colors.yard[b.zone];
    // visto de longe, o tom que varia de um quarteirão a outro faz a textura
    quad(
      layer(far && built && seed % 3 ? colors.roof[seed % colors.roof.length]! : yard),
      b.corners,
    );
  });
  for (const [color, path] of layers) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
}

function paintAvenues(
  ctx: CanvasRenderingContext2D,
  m: Metro,
  v: Pick<VillageMap, "roads" | "bridges">,
  look: Look,
  /** Largura mínima, para a avenida não sumir vista de longe. */
  least = 0,
) {
  const colors = palette(look, m.era);
  ctx.lineCap = ctx.lineJoin = "round";
  paintRoads(
    ctx,
    v.roads,
    (r) => [Math.max(least, r.width) + 3, colors.casing],
    (r) => [Math.max(least, r.width), colors.avenue],
  );
  paintBridges(ctx, v, {
    shadow: look === "satelite",
    rail: m.era ? "#c9cbc8" : "#8d8474",
    deck: colors.avenue,
  });
}

/** A cidade inteira numa imagem. */
function paintOverview(m: Metro, look: Look): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = OVERVIEW;
  const ctx = c.getContext("2d")!;
  const k = OVERVIEW / (m.half * 2);
  ctx.scale(k, k);
  ctx.translate(m.half, m.half);
  const all = { x: -m.half, y: -m.half, w: m.half * 2, h: m.half * 2 };
  paintBlocks(ctx, m, all, palette(look, m.era), true);
  paintAvenues(ctx, m, { roads: m.avenues, bridges: m.bridges }, look, 1 / k);
  if (m.wall)
    paintWall(
      ctx,
      m.wall,
      Math.max(8, 2 / k),
      m.breaches.map(([x, y]) => ({ x, y, width: 20 })),
    );
  return c;
}

/** Os níveis de detalhe: lado do trecho (unidades), pixels por unidade e desde quando. */
const LEVELS = [
  { size: 2560, k: 0.4, from: 0.3 },
  { size: 640, k: 1.6, from: 0.75 },
  { size: 320, k: 4, from: 2.4 },
];

function paintTile(m: Metro, look: Look, box: Box, k: number, rich: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(box.w * k);
  c.height = Math.round(box.h * k);
  const ctx = c.getContext("2d")!;
  const colors = palette(look, m.era);
  ctx.scale(k, k);
  ctx.save();
  ctx.translate(-box.x, -box.y);
  paintBlocks(ctx, m, box, colors, false);
  ctx.restore();
  const v = metroPiece(m, box);
  paintAvenues(
    ctx,
    m,
    { roads: v.roads.filter((r) => r.kind === "estrada"), bridges: v.bridges },
    look,
  );
  if (m.era) {
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = look === "mapa" ? "#ffffff" : "#e3d58a";
    ctx.lineWidth = 0.6;
    for (const r of v.roads)
      if (r.kind === "estrada") {
        ctx.beginPath();
        r.points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
    ctx.setLineDash([]);
  }
  if (look === "satelite") {
    if (rich) for (const b of v.buildings) paintShadow(ctx, b, m.era);
    for (const t of v.trees)
      if (rich) tree(ctx, t.x, t.y, t.r);
      else {
        ctx.fillStyle = "#3d5c2b";
        ctx.fillRect(t.x - t.r, t.y - t.r, t.r * 2, t.r * 2);
      }
  }
  if (rich && look === "satelite") for (const b of v.buildings) paintModel(ctx, b, m.era, m.style);
  else {
    const byColor = new Map<string, Path2D>();
    for (const b of v.buildings) {
      const color =
        look === "mapa" ? colors.roof[b.tone % 2]! : lookOf(b.model!).color[m.era ? 1 : 0];
      let p = byColor.get(color);
      if (!p) byColor.set(color, (p = new Path2D()));
      quad(p, b.corners);
    }
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = look === "mapa" ? "#bdb9ae" : "rgba(20,14,10,.45)";
    for (const [color, p] of byColor) {
      ctx.fillStyle = color;
      ctx.fill(p);
      ctx.stroke(p);
    }
  }
  if (v.citadel) paintCitadel(ctx, v);
  if (v.wall) paintWall(ctx, v.wall, 6, v.gates);
  return c;
}

/** Trechos prontos, do mais antigo ao mais usado. */
const tiles = new Map<string, HTMLCanvasElement>();
let pixels = 0;
const MOST_PIXELS = 64e6;

function keep(key: string, tile: HTMLCanvasElement) {
  tiles.delete(key);
  tiles.set(key, tile);
  pixels += tile.width * tile.height;
  for (const [old, c] of tiles) {
    if (pixels <= MOST_PIXELS || old === key) break;
    tiles.delete(old);
    pixels -= c.width * c.height;
  }
}

/** O retângulo (unidades da cidade) que a tela mostra. */
function seen(t: Affine, view: { w: number; h: number }): Box {
  const det = t.a * t.d - t.b * t.c;
  const back = (sx: number, sy: number): Pt => [
    (t.d * (sx - t.e) - t.c * (sy - t.f)) / det,
    (-t.b * (sx - t.e) + t.a * (sy - t.f)) / det,
  ];
  const corners = [back(0, 0), back(view.w, 0), back(view.w, view.h), back(0, view.h)];
  const xs = corners.map((p) => p[0]);
  const ys = corners.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Desenha a metrópole. Devolve `true` se ainda falta detalhe (desenhe de novo no
 * próximo quadro).
 */
export function drawMetro(
  ctx: CanvasRenderingContext2D,
  entry: MetroEntry,
  look: Look,
  t: Affine,
  view: { w: number; h: number },
): boolean {
  const m = entry.plan;
  const overview = (entry.overview[look] ??= paintOverview(m, look));
  ctx.save();
  ctx.transform(t.a, t.b, t.c, t.d, t.e, t.f);
  ctx.drawImage(overview, -m.half, -m.half, m.half * 2, m.half * 2);
  // pixels do aparelho por unidade decidem o nível de detalhe
  const px = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)) * (window.devicePixelRatio || 1);
  let top = -1;
  LEVELS.forEach((l, i) => {
    if (px >= l.from) top = i;
  });
  let pending = false;
  const box = top >= 0 ? seen(t, view) : null;
  // os trechos à vista precisam caber juntos na memória, senão nunca terminam
  while (box && top >= 0) {
    const { size, k } = LEVELS[top]!;
    const many = (Math.ceil(box.w / size) + 1) * (Math.ceil(box.h / size) + 1);
    if (many * (size * k) ** 2 <= MOST_PIXELS * 0.7) break;
    top--;
  }
  if (box && top >= 0) {
    // cada quadro redesenha o mapa todo: vale fazer vários trechos de uma vez
    const until = performance.now() + 90;
    let made = 0;
    // o nível anterior, se já pronto, fica por baixo do que ainda se faz
    for (let level = Math.max(0, top - 1); level <= top; level++) {
      const { size, k } = LEVELS[level]!;
      const x0 = Math.floor(Math.max(box.x, -m.half) / size);
      const x1 = Math.floor(Math.min(box.x + box.w, m.half) / size);
      const y0 = Math.floor(Math.max(box.y, -m.half) / size);
      const y1 = Math.floor(Math.min(box.y + box.h, m.half) / size);
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          // longe da mancha urbana não há o que desenhar
          if (m.urban((i + 0.5) * size, (j + 0.5) * size) > 1.15 + size / m.radius) continue;
          const key = `${entry.id}|${look}|${level}|${i}|${j}`;
          const pad = 2 / k;
          let tile = tiles.get(key);
          if (tile) {
            tiles.delete(key);
            tiles.set(key, tile);
          } else if (level === top && (!made || performance.now() < until)) {
            const at = {
              x: i * size - pad,
              y: j * size - pad,
              w: size + pad * 2,
              h: size + pad * 2,
            };
            tile = paintTile(m, look, at, k, level > 0);
            keep(key, tile);
            made++;
          } else if (level === top) pending = true;
          if (tile)
            ctx.drawImage(tile, i * size - pad, j * size - pad, size + pad * 2, size + pad * 2);
        }
    }
  }
  ctx.restore();
  return pending;
}

/** A metrópole inteira numa imagem, para as fichas. */
export function metroPortrait(plan: Metro): HTMLCanvasElement {
  return paintOverview(plan, "satelite");
}

/** Nomes da metrópole: cidade, bairros, avenidas, lugares e ruas. */
export function drawMetroLabels(
  ctx: CanvasRenderingContext2D,
  m: Metro,
  look: Look,
  t: Affine,
  view: { w: number; h: number },
  name: string | null,
  /** Cidades vizinhas engolidas pela mancha urbana (unidades). */
  near: { name: string; at: Pt }[],
) {
  const write = labeller(ctx, look);
  const px = Math.sqrt(Math.abs(t.a * t.d - t.b * t.c));
  const at = ([x, y]: Pt): Pt => [t.a * x + t.c * y + t.e, t.b * x + t.d * y + t.f];
  const put = (text: string, p: Pt, size: number, color: string, angle = 0, weight = 600) => {
    const [x, y] = at(p);
    if (x < 0 || y < 0 || x > view.w || y > view.h) return false;
    return write(text, x, y, size, color, angle, weight);
  };
  if (name) put(name, [0, -m.radius * 0.75], 18, "#3c4043", 0, 700);
  for (const n of near) put(n.name, n.at, 12, "#3c4043", 0, 600);
  if (px >= 1) {
    for (const l of m.landmarks) {
      const label = modelLabel(l.model, m.era);
      if (label) put(label, l.at, 13, "#9a6b12", 0, 700);
    }
  }
  // bairros a meia distância
  if (m.spacing * px > 110 && px < 1.8)
    for (const d of m.districts)
      if (!m.wet([d.x, d.y]))
        put(d.name.toLocaleUpperCase("pt-BR"), [d.x, d.y], 11, "#8a6d3b", 0, 700);
  if (px >= 0.1)
    for (const road of m.avenues) {
      if (!road.name) continue;
      const every = 700 / px;
      let walked = every / 2;
      for (let i = 1; i < road.points.length; i++) {
        const [ax, ay] = road.points[i - 1]!;
        const [bx, by] = road.points[i]!;
        walked += Math.hypot(bx - ax, by - ay);
        if (walked < every) continue;
        const [sx, sy] = at([ax, ay]);
        const [ex, ey] = at([bx, by]);
        let angle = Math.atan2(ey - sy, ex - sx);
        if (angle > Math.PI / 2) angle -= Math.PI;
        if (angle < -Math.PI / 2) angle += Math.PI;
        if (put(road.name, [(ax + bx) / 2, (ay + by) / 2], 11, "#5f6368", angle, 500)) walked = 0;
      }
    }
  if (px < 2.4) return;
  // as ruas dos quarteirões, só bem de perto
  const box = seen(t, view);
  const done = new Set<string>();
  const piece = metroPiece(m, box);
  for (const road of piece.roads) {
    if (road.kind !== "rua" || !road.name || done.has(road.name)) continue;
    const [a, b] = [road.points[0]!, road.points[road.points.length - 1]!];
    const mid: Pt = [(a[0] + b[0]) / 2 + box.x, (a[1] + b[1]) / 2 + box.y];
    // o caminho que corta um parque não leva placa
    if (m.parks.some((p) => Math.hypot(mid[0] - p.x, mid[1] - p.y) < p.r)) continue;
    const [sx, sy] = at([a[0] + box.x, a[1] + box.y]);
    const [ex, ey] = at([b[0] + box.x, b[1] + box.y]);
    let angle = Math.atan2(ey - sy, ex - sx);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    if (put(road.name, mid, 10, "#5f6368", angle, 500)) done.add(road.name);
  }
}
