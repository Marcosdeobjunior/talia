/*
 * A cidade desenhada em canvas, nos dois estilos do mapa: "satélite" (telhados
 * com sombra, lavouras, árvores) e "mapa" (ruas claras e contorno dos prédios).
 * Só o que se constrói é pintado: o terreno e a água são os do mapa.
 */
import { modelLabel } from "../../../world/buildingModels";
import type { Pt } from "../../../world/geom";
import { hash, noise } from "../../../world/planet/noise";
import { MAP_H, MAP_W, type VillageMap } from "../../../world/village";
import { footprint, lookOf, paintModel, paintModelFlat } from "./models";
import { onLand } from "./onLand";

/** Pixels da imagem por unidade do desenho (2400 × 1500). */
const K = 5;
/** Metros que uma unidade do desenho representa (para a escala). */
export const METRES_PER_UNIT = 2;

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

/** Sombra, telhado e cumeeira de cada construção, com a luz do noroeste. */
function satellite(ctx: CanvasRenderingContext2D, v: VillageMap) {
  ctx.lineCap = ctx.lineJoin = "round";
  // roças: um tom por cima do chão, que continua aparecendo
  v.fields.forEach((f, i) => {
    path(ctx, f.corners);
    fill(ctx, `rgba(${["140,142,74", "176,154,88", "96,116,54", "158,128,84"][i % 4]},.42)`);
    ctx.save();
    ctx.clip();
    const [cx, cy] = f.corners[0]!;
    const dx = Math.cos(f.angle);
    const dy = Math.sin(f.angle);
    for (let o = -90; o < 90; o += 2.2) {
      ctx.beginPath();
      ctx.moveTo(cx - dy * o - dx * 90, cy + dx * o - dy * 90);
      ctx.lineTo(cx - dy * o + dx * 90, cy + dx * o + dy * 90);
      stroke(ctx, 0.6, "rgba(40,35,15,.18)");
    }
    ctx.restore();
  });
  // chão pisado em volta das casas, que se perde no terreno
  for (const b of v.buildings) {
    const [x, y] = b.center;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 16);
    g.addColorStop(0, "rgba(148,136,114,.3)");
    g.addColorStop(1, "rgba(148,136,114,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - 16, y - 16, 32, 32);
  }
  for (const r of v.roads) {
    path(ctx, r.points, false);
    stroke(ctx, r.width + 1, "rgba(52,42,26,.22)");
    stroke(ctx, r.width * 0.8, v.era ? "rgba(92,94,96,.85)" : "rgba(186,168,134,.78)");
    if (v.era && r.main) {
      ctx.setLineDash([4, 4]);
      stroke(ctx, 0.35, "rgba(217,207,140,.8)");
      ctx.setLineDash([]);
    }
  }
  if (v.plaza) {
    disc(ctx, v.plaza.x, v.plaza.y, v.plaza.r);
    fill(ctx, "rgba(176,164,140,.7)");
  }
  for (const t of v.trees) tree(ctx, t.x, t.y, t.r * 0.9);
  const roofs = v.era
    ? ["#b4b6b4", "#96705e", "#c9c4b8", "#7f858a"]
    : ["#9c6450", "#86553f", "#a87a5c", "#7c6a58"];
  for (const b of v.buildings) {
    if (b.model) {
      paintModel(ctx, b, v.era);
      continue;
    }
    const pts = b.corners;
    const height = Math.min(7, 1 + b.floors * (v.era ? 0.8 : 0.7));
    for (let s = 1; s <= 3; s++) {
      path(ctx, shift(pts, (height * s) / 3, (height * s) / 3));
      fill(ctx, "rgba(8,14,20,.3)");
    }
    path(ctx, pts);
    fill(ctx, b.kind === "templo" ? "#b9b4a8" : roofs[b.tone % roofs.length]!);
    stroke(ctx, 0.25, "rgba(20,14,10,.45)");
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
      fill(ctx, "rgba(255,240,215,.18)");
      path(ctx, [m1, m2, q[2]!, q[3]!]);
      fill(ctx, "rgba(0,0,0,.22)");
      path(ctx, [m1, m2], false);
      stroke(ctx, 0.35, "rgba(255,235,210,.35)");
    }
  }
  for (const [wall, width] of [
    [v.wall, 4],
    [v.citadel, 3],
  ] as const) {
    if (!wall) continue;
    path(ctx, shift(wall, 2.5, 2.5));
    stroke(ctx, width + 0.5, "rgba(8,14,20,.3)");
    path(ctx, wall);
    stroke(ctx, width, "#8f887a");
    stroke(ctx, width * 0.35, "#b9b2a2");
    for (const [x, y] of wall) {
      disc(ctx, x, y, width);
      fill(ctx, "#a59e8f");
      stroke(ctx, 0.6, "#5f594e");
    }
  }
  // granulado de foto, só sobre o que foi pintado
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = ctx.createPattern(grainTile(), "repeat")!;
  ctx.fillRect(0, 0, MAP_W * K, MAP_H * K);
  ctx.restore();
}

function streets(ctx: CanvasRenderingContext2D, v: VillageMap) {
  ctx.lineCap = ctx.lineJoin = "round";
  for (const f of v.fields) {
    path(ctx, f.corners);
    fill(ctx, "rgba(227,239,214,.75)");
    stroke(ctx, 0.4, "rgba(207,224,189,.9)");
  }
  for (const t of v.trees) {
    disc(ctx, t.x, t.y, t.r * 1.7);
    fill(ctx, "rgba(190,224,182,.8)");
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
    if (b.model && lookOf(b.model).flat) {
      paintModelFlat(ctx, b);
      continue;
    }
    const parts = b.model ? footprint(b.model, b.corners) : [b.corners];
    const h = Math.min(5, 0.5 + b.floors * (v.era ? 0.6 : 0.5));
    for (const pts of parts) {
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

/**
 * Pinta a cidade sem fundo nenhum: o terreno é o do mapa. `water` é a máscara da
 * água ali (branco = água); nada se constrói nela.
 */
export function paintCity(
  v: VillageMap,
  look: "satelite" | "mapa",
  water: HTMLCanvasElement | null,
): { image: HTMLCanvasElement; village: VillageMap } {
  const c = document.createElement("canvas");
  c.width = MAP_W * K;
  c.height = MAP_H * K;
  const ctx = c.getContext("2d")!;
  ctx.scale(K, K);
  const mask = water && waterMask(water);
  const town = mask ? onLand(v, mask.wet) : v;
  if (look === "mapa") streets(ctx, town);
  else satellite(ctx, town);
  if (mask) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(mask.image, 0, 0, MAP_W, MAP_H);
    ctx.globalCompositeOperation = "source-over";
  }
  feather(ctx);
  return { image: c, village: town };
}

/** A máscara lida: onde é água, e a imagem (opaca só na água) para apagá-la. */
function waterMask(source: HTMLCanvasElement) {
  const image = document.createElement("canvas");
  image.width = source.width;
  image.height = source.height;
  const ctx = image.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const data = ctx.getImageData(0, 0, image.width, image.height);
  for (let i = 0; i < data.data.length; i += 4) data.data[i + 3] = data.data[i]!;
  ctx.putImageData(data, 0, 0);
  const wet = (x: number, y: number) => {
    const px = Math.round((x / MAP_W) * (image.width - 1));
    const py = Math.round((y / MAP_H) * (image.height - 1));
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) return false;
    return data.data[(py * image.width + px) * 4 + 3]! > 127;
  };
  return { image, wet };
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
    for (const b of v.buildings) {
      const label = b.model && modelLabel(b.model, v.era);
      if (label) text(label, b.center[0], b.center[1] - 11, 12, "#4a5568");
    }
  }
  text(name, v.center[0], v.center[1] - v.height * 0.33, 17, "#3c4043");
}
