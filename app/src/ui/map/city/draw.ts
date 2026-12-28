/*
 * A cidade desenhada em canvas, nos dois estilos do mapa: "satélite" (telhados
 * com sombra, lavouras, árvores) e "mapa" (ruas claras e contorno dos prédios).
 * A imagem sai com as bordas esmaecidas, para assentar sobre o relevo.
 */
import type { Pt } from "../../../world/geom";
import { hash, noise } from "../../../world/planet/noise";
import { MAP_H, MAP_W, type VillageMap } from "../../../world/village";

/** Pixels da imagem por unidade do desenho (2400 × 1500). */
const K = 5;
/** Metros que uma unidade do desenho representa (para a escala). */
export const METRES_PER_UNIT = 2;

const rnd = (i: number, j: number) => hash(i, j, 7);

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

/** Granulado de foto, num ladrilho repetido. */
let grain: HTMLCanvasElement | null = null;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 256;
  const ctx = grain.getContext("2d")!;
  const img = ctx.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      // as manchas largas se repetem sem emenda a cada ladrilho
      const wrap = Math.min(x, 255 - x, y, 255 - y) / 40;
      const k = hash(x, y, 1) - 0.5 + noise(x / 38, y / 38, 0.5) * 0.7 * Math.min(1, wrap);
      const v = k > 0 ? 255 : 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.min(255, Math.abs(k) * 52);
    }
  ctx.putImageData(img, 0, 0);
  return grain;
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  disc(ctx, x + r * 0.7, y + r * 0.7, r);
  fill(ctx, "rgba(10,20,8,.45)");
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  g.addColorStop(0, "#6f8a3e");
  g.addColorStop(1, "#2c3f1c");
  disc(ctx, x, y, r);
  fill(ctx, g);
}

function satellite(ctx: CanvasRenderingContext2D, v: VillageMap) {
  ctx.fillStyle = "#56683a";
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  const tones = ["rgba(96,112,58,.55)", "rgba(62,82,42,.5)", "rgba(132,124,78,.45)"];
  for (let i = 0; i < 900; i++) {
    const x = rnd(i, 1) * MAP_W;
    const y = rnd(i, 2) * MAP_H;
    const r = 5 + rnd(i, 3) * 23;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, tones[i % 3]!);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  v.fields.forEach((f, i) => {
    path(ctx, f.corners);
    fill(ctx, ["#8a8a46", "#a89654", "#6f7f3c", "#9b7f55", "#7d9048"][i % 5]!);
    ctx.save();
    ctx.clip();
    const [cx, cy] = f.corners[0]!;
    const dx = Math.cos(f.angle);
    const dy = Math.sin(f.angle);
    for (let o = -90; o < 90; o += 2.2) {
      ctx.beginPath();
      ctx.moveTo(cx - dy * o - dx * 90, cy + dx * o - dy * 90);
      ctx.lineTo(cx - dy * o + dx * 90, cy + dx * o + dy * 90);
      stroke(ctx, 0.6, "rgba(40,35,15,.22)");
    }
    ctx.restore();
  });
  ctx.lineCap = ctx.lineJoin = "round";
  if (v.sea) {
    path(ctx, v.sea.poly);
    fill(ctx, "#16405c");
    path(ctx, v.sea.coast, false);
    stroke(ctx, 9, "rgba(70,140,140,.55)");
    stroke(ctx, 2.5, "#cbbf93");
  }
  if (v.river) {
    path(ctx, v.river.points, false);
    stroke(ctx, v.river.width + 5, "#4d5b35");
    stroke(ctx, v.river.width, "#1f4a5e");
    stroke(ctx, v.river.width * 0.45, "#27586d");
  }
  // chão batido do miolo da cidade
  for (const b of v.buildings) {
    const [x, y] = b.center;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 17);
    g.addColorStop(0, "rgba(150,136,108,.38)");
    g.addColorStop(1, "rgba(150,136,108,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 17, y - 17, 34, 34);
  }
  for (const r of v.roads) {
    path(ctx, r.points, false);
    stroke(ctx, r.width + 1.4, "rgba(60,48,30,.35)");
    stroke(ctx, r.width, v.era ? "#4f5256" : "#b4a07c");
    if (v.era && r.main) {
      ctx.setLineDash([4, 4]);
      stroke(ctx, 0.35, "#d9cf8c");
      ctx.setLineDash([]);
    }
  }
  for (const d of v.docks) {
    path(ctx, d.pier);
    fill(ctx, "#8a7350");
    for (const boat of d.boats) {
      ctx.save();
      ctx.translate(boat.x, boat.y);
      ctx.rotate(boat.angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, boat.len / 2, boat.len / 6, 0, 0, Math.PI * 2);
      fill(ctx, "#d8cfb8");
      ctx.restore();
    }
  }
  if (v.plaza) {
    disc(ctx, v.plaza.x, v.plaza.y, v.plaza.r);
    fill(ctx, "#a99d86");
    for (let r = 3; r < v.plaza.r; r += 3) {
      disc(ctx, v.plaza.x, v.plaza.y, r);
      stroke(ctx, 0.6, "#8a7f6a");
    }
  }
  for (const t of v.trees) tree(ctx, t.x, t.y, t.r * 0.9);
  // bosques em volta, fora da área construída e da água
  const sea = v.sea ? new Path2D() : null;
  v.sea?.poly.forEach(([x, y], i) => (i ? sea!.lineTo(x, y) : sea!.moveTo(x, y)));
  for (let i = 0; i < 2600; i++) {
    const x = rnd(i, 11) * MAP_W;
    const y = rnd(i, 12) * MAP_H;
    if (hash(x >> 6, y >> 6, 9) < 0.62) continue;
    if (sea && ctx.isPointInPath(sea, x * K, y * K)) continue;
    if (v.buildings.some((b) => Math.hypot(b.center[0] - x, b.center[1] - y) < 16)) continue;
    tree(ctx, x + (rnd(i, 13) - 0.5) * 6, y + (rnd(i, 14) - 0.5) * 6, 1.2 + rnd(i, 15) * 1.6);
  }
  const roofs = v.era
    ? ["#b9bcbd", "#9a6a55", "#d6d2c8", "#7d868e"]
    : ["#a5583a", "#8d4a34", "#b0704a", "#77604e"];
  for (const b of v.buildings) {
    const pts = b.corners;
    const height = Math.min(7, 1 + b.floors * (v.era ? 0.8 : 0.7));
    for (let s = 1; s <= 3; s++) {
      path(ctx, shift(pts, (height * s) / 3, (height * s) / 3));
      fill(ctx, "rgba(8,12,18,.45)");
    }
    path(ctx, pts);
    fill(ctx, b.kind === "templo" ? "#b9b4a8" : roofs[b.tone % roofs.length]!);
    stroke(ctx, 0.25, "rgba(20,14,10,.55)");
    const [cx, cy] = b.center;
    if (v.era && (b.roof === "plano" || !b.roof) && b.floors > 1) {
      path(
        ctx,
        pts.map(([x, y]) => [cx + (x - cx) * 0.78, cy + (y - cy) * 0.78] as Pt),
      );
      fill(ctx, "rgba(255,255,255,.14)");
      ctx.fillStyle = "#6b7077";
      ctx.fillRect(cx - 1, cy - 1, 2, 1.6);
    } else if (pts.length === 4) {
      // cumeeira no lado comprido; luz numa água, sombra na outra
      let q = pts;
      const len = (i: number, j: number) => Math.hypot(q[j]![0] - q[i]![0], q[j]![1] - q[i]![1]);
      if (len(0, 1) < len(1, 2)) q = [q[1]!, q[2]!, q[3]!, q[0]!];
      const m1: Pt = [(q[0]![0] + q[3]![0]) / 2, (q[0]![1] + q[3]![1]) / 2];
      const m2: Pt = [(q[1]![0] + q[2]![0]) / 2, (q[1]![1] + q[2]![1]) / 2];
      path(ctx, [q[0]!, q[1]!, m2, m1]);
      fill(ctx, "rgba(255,240,215,.20)");
      path(ctx, [m1, m2, q[2]!, q[3]!]);
      fill(ctx, "rgba(0,0,0,.24)");
      path(ctx, [m1, m2], false);
      stroke(ctx, 0.35, "rgba(255,235,210,.45)");
    }
  }
  for (const [wall, width] of [
    [v.wall, 4],
    [v.citadel, 3],
  ] as const) {
    if (!wall) continue;
    path(ctx, shift(wall, 2.5, 2.5));
    stroke(ctx, width + 0.5, "rgba(8,12,18,.45)");
    path(ctx, wall);
    stroke(ctx, width, "#8f887a");
    stroke(ctx, width * 0.35, "#b9b2a2");
    for (const [x, y] of wall) {
      disc(ctx, x, y, width);
      fill(ctx, "#a59e8f");
      stroke(ctx, 0.6, "#5f594e");
    }
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = ctx.createPattern(grainTile(), "repeat")!;
  ctx.fillRect(0, 0, MAP_W * K, MAP_H * K);
  ctx.restore();
}

function streets(ctx: CanvasRenderingContext2D, v: VillageMap) {
  ctx.fillStyle = "#f4f2ec";
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const f of v.fields) {
    path(ctx, f.corners);
    fill(ctx, "#e3efd6");
    stroke(ctx, 0.4, "#cfe0bd");
  }
  for (const t of v.trees) {
    disc(ctx, t.x, t.y, t.r * 1.7);
    fill(ctx, "#c9e6c1");
  }
  if (v.sea) {
    path(ctx, v.sea.poly);
    fill(ctx, "#a6cdf2");
  }
  if (v.river) {
    path(ctx, v.river.points, false);
    stroke(ctx, v.river.width, "#a6cdf2");
  }
  for (const d of v.docks) {
    path(ctx, d.pier);
    fill(ctx, "#e8e6e0");
  }
  if (v.plaza) {
    disc(ctx, v.plaza.x, v.plaza.y, v.plaza.r);
    fill(ctx, "#ece8dc");
  }
  const roads = [...v.roads].sort((a, b) => Number(a.main) - Number(b.main));
  for (const r of roads) {
    path(ctx, r.points, false);
    stroke(ctx, r.width + 1.6, r.main ? "#eab95c" : "#d5d3cd");
  }
  for (const r of roads) {
    path(ctx, r.points, false);
    stroke(ctx, r.width, r.main ? "#fde59b" : "#ffffff");
  }
  for (const b of v.buildings) {
    const pts = b.corners;
    const h = Math.min(5, 0.5 + b.floors * (v.era ? 0.6 : 0.5));
    const up = shift(pts, -h * 0.5, -h);
    path(ctx, shift(pts, 0.8, 0.8));
    fill(ctx, "rgba(90,86,76,.14)");
    pts.forEach((p, i) => {
      const j = (i + 1) % pts.length;
      path(ctx, [p, pts[j]!, up[j]!, up[i]!]);
      fill(ctx, "#d3d0c8");
      stroke(ctx, 0.2, "#bfbbb1");
    });
    path(ctx, up);
    fill(ctx, b.kind === "templo" ? "#e9dcc0" : "#e8e6e0");
    stroke(ctx, 0.3, "#c6c2b8");
  }
  for (const wall of [v.wall, v.citadel]) {
    if (!wall) continue;
    path(ctx, wall);
    stroke(ctx, 3, "#c9c2b2");
  }
}

/** Esmaece as quatro bordas da imagem. */
function feather(ctx: CanvasRenderingContext2D) {
  const w = MAP_W * K;
  const h = MAP_H * K;
  const m = 0.14 * h;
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

export function paintCity(v: VillageMap, look: "satelite" | "mapa"): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = MAP_W * K;
  c.height = MAP_H * K;
  const ctx = c.getContext("2d")!;
  ctx.scale(K, K);
  if (look === "mapa") streets(ctx, v);
  else satellite(ctx, v);
  feather(ctx);
  return c;
}

/** Nomes da cidade e dos lugares dela, em pixels de tela (nítidos em qualquer zoom). */
export function drawCityLabels(
  ctx: CanvasRenderingContext2D,
  v: VillageMap,
  rect: { x: number; y: number; w: number; h: number },
  name: string,
  look: "satelite" | "mapa",
) {
  const k = rect.w / MAP_W;
  const dark = look === "satelite";
  const text = (t: string, x: number, y: number, size: number, color: string) => {
    ctx.font = `600 ${size}px "Inter", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineJoin = "round";
    ctx.lineWidth = 4;
    ctx.strokeStyle = dark ? "rgba(0,0,0,.72)" : "rgba(255,255,255,.95)";
    ctx.strokeText(t, rect.x + x * k, rect.y + y * k);
    ctx.fillStyle = dark ? "#ffffff" : color;
    ctx.fillText(t, rect.x + x * k, rect.y + y * k);
  };
  // de longe só o nome da cidade; de perto, os lugares
  if (k > 1.6) {
    const temple = v.buildings.find((b) => b.kind === "templo");
    if (temple) text("Templo", temple.center[0], temple.center[1] - 9, 13, "#6b6357");
    const store = v.buildings.find((b) => b.kind === "armazem");
    if (store) text("Armazém", store.center[0], store.center[1] - 9, 13, "#8a5a1e");
    if (v.plaza) text("Praça", v.plaza.x, v.plaza.y + 2, 13, "#5f6368");
  }
  text(name, v.center[0], v.center[1] - v.height * 0.33, 17, "#3c4043");
}
