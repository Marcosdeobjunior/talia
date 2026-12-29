import type { MarkerType } from "../../world/society";

/*
 * Ícones dos marcadores do mapa: traços simples (24×24, como os ícones de
 * interface), brancos sobre um disco colorido pela categoria. Os mesmos
 * caminhos servem para o canvas (Path2D) e para a interface (SVG).
 */

export const MARKER_GLYPHS: Record<MarkerType, { d: string; color: string }> = {
  vulcao: {
    d: "M3 20h18l-6-11-2 3-2-2zM11 6c0-1.5 1-2.5 2.5-2.5M14.5 7c1 0 1.8-.8 1.8-1.8",
    color: "#e0533d",
  },
  termas: {
    d: "M8 3c-1 2 1 3 0 5M12 3c-1 2 1 3 0 5M16 3c-1 2 1 3 0 5M4 12h16v1a8 7 0 0 1-16 0z",
    color: "#e8883a",
  },
  estancia: {
    d: "M8 3c-1 2 1 3 0 5M12 3c-1 2 1 3 0 5M16 3c-1 2 1 3 0 5M4 12h16v1a8 7 0 0 1-16 0z",
    color: "#e8883a",
  },
  cachoeira: {
    d: "M5 4h14M8 4v9M12 4v12M16 4v9M4 20c2.5-1.5 5 1.5 8 0s5.5 1.5 8 0",
    color: "#3b8ed8",
  },
  mina: { d: "M5 20l9-9M13 4c3 0 6 3 7 6M13 4c-3 1-5 3-6 6", color: "#8a6a4a" },
  mineradora: { d: "M5 20l9-9M13 4c3 0 6 3 7 6M13 4c-3 1-5 3-6 6", color: "#8a6a4a" },
  ruinas: { d: "M4 20h16M4 9l8-5 8 5M6 9v11M10 9v11M14 9v5M18 9v11", color: "#b48a4a" },
  arqueologico: { d: "M4 20h16M4 9l8-5 8 5M6 9v11M10 9v11M14 9v5M18 9v11", color: "#b48a4a" },
  farol: { d: "M10 21l1-12h2l1 12zM9 9h6M12 5V3M6 6l-3-1M18 6l3-1M8 21h8", color: "#d9a53a" },
  estalagem: { d: "M6 8h9v11H6zM15 11h2a2 2 0 0 1 0 4h-2M6 5h9M9 11v5M12 11v5", color: "#c2793a" },
  caverna: { d: "M3 20c2-8 5-14 9-14s7 6 9 14zM9 20c0-3 1.3-6 3-6s3 3 3 6", color: "#7a808b" },
  gruta: { d: "M3 20c2-8 5-14 9-14s7 6 9 14zM9 20c0-3 1.3-6 3-6s3 3 3 6", color: "#7a808b" },
  bosque: { d: "M12 3l6 8h-3.5l4.5 6H5l4.5-6H6zM12 17v4", color: "#3f9a5c" },
  reserva: { d: "M12 3l6 8h-3.5l4.5 6H5l4.5-6H6zM12 17v4", color: "#3f9a5c" },
  parque: { d: "M3 20l6-10 4 6 2-3 6 7zM16 7a2 2 0 1 0 0-.1", color: "#3f9a5c" },
  batalha: { d: "M5 5l14 14M19 5L5 19M15 19h4v-4M9 19H5v-4", color: "#a33f4f" },
  memorial: {
    d: "M12 3l2.6 5.6 6 .7-4.5 4 1.3 6L12 16.4 6.6 19.3l1.3-6-4.5-4 6-.7z",
    color: "#a33f4f",
  },
  hidreletrica: { d: "M13 3L5 14h6l-1 7 8-11h-6z", color: "#2a9d9a" },
  porto: {
    d: "M12 7v13M8 10h8M5 14a7 7 0 0 0 14 0M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    color: "#2f5f9a",
  },
  posto: { d: "M5 20V5h9v15M5 11h9M14 8l3 3v6a1.5 1.5 0 0 0 3 0V9l-3-3M4 20h11", color: "#6a7380" },
  aeroporto: {
    d: "M2 13l8-2V5a2 2 0 0 1 4 0v6l8 2v2l-8-1v4l2 2v1l-4-1-4 1v-1l2-2v-4l-8 1z",
    color: "#4a5fc1",
  },
  universidade: { d: "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6", color: "#7a4fb0" },
  maravilha: {
    d: "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6-5.9-3.3-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z",
    color: "#c8901a",
  },
};

const pathCache = new Map<string, Path2D>();
export function glyphPath(type: MarkerType): Path2D {
  const d = MARKER_GLYPHS[type].d;
  let p = pathCache.get(d);
  if (!p) pathCache.set(d, (p = new Path2D(d)));
  return p;
}

/** O ícone do marcador para a interface (um disco com o traço branco). */
export function MarkerGlyph({ type, size = 18 }: { type: MarkerType; size?: number }) {
  const g = MARKER_GLYPHS[type];
  return (
    <svg width={size} height={size} viewBox="-6 -6 36 36" aria-hidden className="marker-glyph">
      <circle cx="12" cy="12" r="17" fill={g.color} />
      <path
        d={g.d}
        fill="none"
        stroke="#fff"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Desenha um marcador (disco + ícone, ou o emoji próprio) centrado em (sx, sy), raio r. */
export function drawMarkerGlyph(
  ctx: CanvasRenderingContext2D,
  m: { type: MarkerType; icon?: string },
  sx: number,
  sy: number,
  r: number,
  defaultIcon: string,
  bg = "rgba(255,250,238,0.92)",
) {
  const g = MARKER_GLYPHS[m.type];
  const custom = m.icon && m.icon !== defaultIcon;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = custom ? bg : g.color;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (custom) {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${r * 1.25}px system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
    ctx.fillStyle = "#2b2a26";
    ctx.fillText(m.icon!, sx, sy + 0.5);
    ctx.restore();
    return;
  }
  const k = (r * 1.25) / 24;
  ctx.save();
  ctx.translate(sx - 12 * k, sy - 12 * k);
  ctx.scale(k, k);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(glyphPath(m.type));
  ctx.restore();
}

/** Raio do marcador de cidade na tela, pelo tamanho dela. */
export const cityDotRadius = (population: number, capital: boolean) =>
  Math.min(6.5, 2.8 + 1.8 * Math.log10(Math.max(200, population) / 200)) + (capital ? 1.4 : 0);

/**
 * Marcador de cidade visto de longe: capital é um disco dourado com estrela,
 * cidade grande um alvo, as demais um ponto claro; todos com sombra.
 */
export function drawCityDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  o: { capital: boolean; population: number; selected?: boolean; scale?: number },
) {
  const r = cityDotRadius(o.population, o.capital) * (o.scale ?? 1);
  const circle = (radius: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1;
  circle(r);
  ctx.fillStyle = o.capital ? "#f2b93b" : "#ffffff";
  ctx.fill();
  ctx.restore();
  circle(r);
  ctx.lineWidth = o.capital ? 1.6 : 1.3;
  ctx.strokeStyle = o.capital ? "#ffffff" : "#23211c";
  ctx.stroke();
  if (o.capital) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 ? r * 0.3 : r * 0.7;
      ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
    }
    ctx.closePath();
    ctx.fillStyle = "#3a2606";
    ctx.fill();
  } else if (o.population >= 5000) {
    circle(r * 0.42);
    ctx.fillStyle = "#23211c";
    ctx.fill();
  }
  if (o.selected) {
    circle(r + 6);
    ctx.strokeStyle = "#e0a52c";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

/** Quanto o selo da maravilha fica acima da cidade (pixels), para não se cobrirem. */
export const WONDER_LIFT = 17;

/** Selo dourado de uma maravilha, com brilho, acima do ponto (x, y). */
export function drawWonder(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  selected?: boolean,
) {
  const top = y - WONDER_LIFT;
  const glow = ctx.createRadialGradient(x, top, 4, x, top, 19);
  glow.addColorStop(0, "rgba(255,214,110,0.75)");
  glow.addColorStop(1, "rgba(255,214,110,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - 19, top - 19, 38, 38);
  ctx.beginPath();
  ctx.moveTo(x - 4, top + 6);
  ctx.lineTo(x, y - 4);
  ctx.lineTo(x + 4, top + 6);
  ctx.closePath();
  ctx.fillStyle = "#c8901a";
  ctx.fill();
  drawMarkerGlyph(ctx, { type: "maravilha" }, x, top, 9.5, "");
  if (selected) {
    ctx.beginPath();
    ctx.arc(x, top, 14, 0, Math.PI * 2);
    ctx.strokeStyle = "#e0a52c";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}
