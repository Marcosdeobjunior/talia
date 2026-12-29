/*
 * O traçado da cidade: vias ligadas entre si e, nelas, as construções — toda
 * construção fica num lote de frente para uma via, com porta e caminho até ela.
 * Primeiro o que é grande (maravilha, prédios públicos, o que a vocação pede),
 * depois o comércio, a indústria, as casas e, afastadas, as fazendas.
 */
import { bridgesOf } from "./bridges";
import {
  FARMHOUSE,
  SPECIALS,
  SHOPS,
  PUBLIC,
  type BuildingModel,
  type HOMES,
} from "./buildingModels";
import { distToPolyline, insidePoly, lineNearPoly, overlaps, rect, rng, type Pt } from "./geom";
import { townNames, type DistrictKind } from "./townNames";
import type {
  ArchStyle,
  Building,
  District,
  Dock,
  Field,
  MapOptions,
  Road,
  Roof,
  Tree,
  VillageGeo,
  VillageMap,
} from "./village";

export interface PlanEnv {
  /** Água do mapa-múndi naquele ponto do desenho (nada se constrói nela). */
  wet?: (p: Pt) => boolean;
}

export interface PlanInput {
  o: MapOptions;
  g?: VillageGeo;
  env?: PlanEnv;
  rand: () => number;
  treeRand: () => number;
  width: number;
  height: number;
  center: Pt;
  roads: Road[];
  river: VillageMap["river"];
  sea: VillageMap["sea"];
}

const SIZE = {
  aldeia: { target: 40, radius: 70 },
  vila: { target: 110, radius: 105 },
  cidade: { target: 230, radius: 150 },
} as const;

/** Faixa junto às bordas do desenho em que nada é construído. */
const EDGE = 28;

type Home = (typeof HOMES)[number];
type Size = readonly [w: number, d: number];

const HOME_SIZE: Record<Home, Size> = {
  terrea: [9, 8],
  geminada: [12, 8],
  sobrado: [9, 8],
  "em-l": [11, 10],
  patio: [12, 12],
  "quatro-aguas": [9, 9],
  comprida: [14, 7],
  chale: [8, 9],
  casarao: [15, 11],
  predio: [11, 11],
};

/** Tamanho dos demais lotes e, para os especiais, onde ficam (distância do centro). */
const LOTS: Record<string, { size: Size; at: number; floors?: number }> = {
  loja: { size: [9, 9], at: 0 },
  padaria: { size: [9, 9], at: 0 },
  taverna: { size: [11, 10], at: 0 },
  ferraria: { size: [11, 9], at: 0 },
  silo: { size: [9, 9], at: 1.2, floors: 3 },
  celeiro: { size: [14, 11], at: 1.2 },
  estufa: { size: [18, 11], at: 1.2 },
  curral: { size: [22, 18], at: 1.2 },
  estabulo: { size: [18, 10], at: 1.2 },
  oficina: { size: [11, 9], at: 0.85 },
  galpao: { size: [20, 13], at: 0.85 },
  fabrica: { size: [30, 20], at: 0.95, floors: 2 },
  tanques: { size: [18, 13], at: 1 },
  fundicao: { size: [20, 15], at: 0.95 },
  mina: { size: [18, 16], at: 1.25 },
  rejeito: { size: [16, 14], at: 1.25 },
  serraria: { size: [22, 14], at: 0.95 },
  toras: { size: [18, 12], at: 1.1 },
  bazar: { size: [28, 22], at: 0.3 },
  banco: { size: [15, 14], at: 0.2, floors: 3 },
  estacao: { size: [34, 14], at: 0.85 },
  peixaria: { size: [13, 10], at: 0.6 },
  secadouro: { size: [14, 12], at: 0.9 },
  estaleiro: { size: [24, 18], at: 0.95 },
  monumento: { size: [18, 18], at: 0.25, floors: 4 },
  hotel: { size: [22, 14], at: 0.4, floors: 3 },
  termas: { size: [24, 18], at: 0.6 },
  anfiteatro: { size: [30, 28], at: 0.8 },
  museu: { size: [24, 16], at: 0.35, floors: 2 },
  parque: { size: [32, 26], at: 0.6 },
  catedral: { size: [22, 32], at: 0.25, floors: 5 },
  tribunal: { size: [24, 16], at: 0.2, floors: 3 },
  universidade: { size: [34, 26], at: 0.7, floors: 2 },
  colosso: { size: [42, 42], at: 0.7, floors: 8 },
  piramide: { size: [56, 56], at: 0.95, floors: 6 },
  jardins: { size: [52, 46], at: 0.7, floors: 4 },
  farol: { size: [30, 30], at: 0.85, floors: 9 },
  arena: { size: [58, 48], at: 0.85, floors: 3 },
};

/** Os prédios públicos: tamanho, a que distância do centro e desde que tamanho de cidade. */
const CIVIC: Record<
  (typeof PUBLIC)[number],
  { size: Size; at: number; from: number; floors: number }
> = {
  prefeitura: { size: [24, 17], at: 0.1, from: 60, floors: 3 },
  mercado: { size: [24, 20], at: 0.2, from: 40, floors: 1 },
  torre: { size: [8, 8], at: 0.1, from: 150, floors: 3 },
  escola: { size: [22, 17], at: 0.45, from: 90, floors: 2 },
  hospital: { size: [19, 19], at: 0.55, from: 150, floors: 2 },
  biblioteca: { size: [18, 13], at: 0.3, from: 180, floors: 2 },
  quartel: { size: [28, 19], at: 0.62, from: 150, floors: 1 },
  moinho: { size: [10, 10], at: 1.15, from: 20, floors: 2 },
};

const ON_WATER = new Set<BuildingModel>(["peixaria", "estaleiro", "secadouro", "farol"]);
const OUTSKIRTS = new Set<BuildingModel>([
  "silo",
  "celeiro",
  "estufa",
  "curral",
  "estabulo",
  "mina",
  "rejeito",
  "toras",
]);
const INDUSTRY = new Set<BuildingModel>([
  "fabrica",
  "tanques",
  "fundicao",
  "serraria",
  "galpao",
  "oficina",
]);

/** Forma e tamanho das casas pelo estilo do lugar. */
function houseShape(
  style: ArchStyle,
  near: number,
  r: () => number,
): { roof: Roof; sx: number; sy: number; square?: boolean } {
  const center = near < 0.45;
  switch (style) {
    case "moderno":
      if (near < 0.35) return { roof: "plano", sx: 1.2, sy: 1.15 };
      if (near < 0.7)
        return r() < 0.7
          ? { roof: "plano", sx: 1.15, sy: 1.1 }
          : { roof: "quatro-aguas", sx: 1, sy: 1 };
      return { roof: r() < 0.5 ? "quatro-aguas" : "duas-aguas", sx: 0.95, sy: 0.95 };
    case "deserto":
      if (center && r() < 0.45) return { roof: "patio", sx: 1.15, sy: 1.15, square: true };
      return { roof: "plano", sx: 1, sy: 1, square: r() < 0.5 };
    case "tropical":
      if (!center && r() < 0.7) return { roof: "redondo", sx: 0.95, sy: 0.95, square: true };
      return { roof: "duas-aguas", sx: 1.05, sy: 0.95 };
    case "nomade":
      return r() < 0.85
        ? { roof: "tenda", sx: 0.95, sy: 0.95, square: true }
        : { roof: "redondo", sx: 1.1, sy: 1.1, square: true };
    case "caca":
      if (r() < 0.3) return { roof: "duas-aguas", sx: 1.6, sy: 0.85 };
      return { roof: "redondo", sx: 0.9, sy: 0.9, square: true };
    case "montanha":
      return { roof: r() < 0.3 ? "quatro-aguas" : "duas-aguas", sx: 0.92, sy: 0.92 };
    default:
      return { roof: center && r() < 0.5 ? "quatro-aguas" : "duas-aguas", sx: 1, sy: 1 };
  }
}

/**
 * Andares pela época e pela distância ao centro (0 = centro, 1 = borda): sobrados
 * na fantasia e prédios de muitos andares no mundo real.
 */
function floorsFor(
  era: VillageGeo["era"],
  r: number,
  rand: () => number,
  /** Gente a mais do que cabe no mapa (1 = cabe): empilha andares no centro. */
  pressure = 1,
): number {
  const p = Math.max(1, pressure);
  if (era === "atual") {
    const tall = Math.min(70, Math.round((4 + rand() * 8) * Math.sqrt(p)));
    return r < 0.45
      ? tall
      : r < 0.75
        ? Math.min(20, Math.round((2 + rand() * 3) * Math.sqrt(Math.sqrt(p))))
        : 1 + Math.floor(rand() * 2);
  }
  if (p > 1.3 && r < 0.85) return Math.min(6, 2 + Math.floor(rand() * Math.min(5, p)));
  return r < 0.5 && rand() < 0.5 ? (rand() < 0.3 ? 3 : 2) : 1;
}

/** Mais que isto não se desenha (uma metrópole continua pela altura dos prédios). */
const MOST = 2400;

/**
 * Quantas construções e que área a cidade ocupa, pela população: os mesmos
 * habitantes dão o mesmo tamanho na fantasia e no mundo real. Cresce em toda a
 * faixa do mapa, mais devagar que a população (cidade grande é mais densa):
 * 200 habitantes ≈ 30 construções, 5 mil ≈ 200, 64 mil ≈ 950. Quem não cabe no
 * chão (`want`: ~6 pessoas por casa, ~40 por prédio atual) vai para os andares.
 */
export function townSize(population: number, era: VillageGeo["era"]) {
  const want = population / (era === "atual" ? 40 : 6);
  const target = Math.round(
    Math.max(5, Math.min(MOST, 30 * (Math.max(0, population) / 200) ** 0.6)),
  );
  const radius = fitRadius(8.4 * Math.sqrt(target));
  return { target, radius, want };
}

const fitRadius = (radius: number) => Math.max(30, radius);

/** O raio desenhado de uma cidade com essa população. */
export const townRadius = (population: number) => townSize(population, undefined).radius;

/** Ponto e direção a uma distância `s` ao longo da linha. */
export function along(line: Pt[], s: number): { p: Pt; angle: number } | null {
  let acc = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (acc + len >= s) {
      const t = len ? (s - acc) / len : 0;
      return {
        p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      };
    }
    acc += len;
  }
  return null;
}

export function lineLength(line: Pt[]): number {
  let l = 0;
  for (let i = 1; i < line.length; i++)
    l += Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]);
  return l;
}

/** O ponto da linha mais perto de `p`. */
function nearestOn(p: Pt, line: Pt[]): { p: Pt; d: number } {
  let best: { p: Pt; d: number } = { p: line[0]!, d: Infinity };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
    const q: Pt = [a[0] + dx * t, a[1] + dy * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best.d) best = { p: q, d };
  }
  return best;
}

/** Trechos secos da linha, com vértices a cada poucos passos. */
function dryRuns(line: Pt[], wet: (p: Pt) => boolean): { run: Pt[]; gap: number }[] {
  const out: { run: Pt[]; gap: number }[] = [];
  let run: Pt[] = [];
  let gap = 0;
  const len = lineLength(line);
  for (let s = 0; s <= len; s += 6) {
    const p = along(line, s)!.p;
    if (wet(p)) {
      if (run.length) out.push({ run, gap });
      if (run.length) gap = 0;
      run = [];
      gap += 6;
    } else run.push(p);
  }
  if (run.length) out.push({ run, gap });
  return out;
}

/** O centro, ou a terra firme mais próxima dele (com espaço para uma praça). */
function dryCenter(center: Pt, wet: (p: Pt) => boolean): Pt {
  let best = center;
  let fewest = Infinity;
  for (let t = 0; t <= 200; t += 10)
    for (let k = 0; k < (t ? 16 : 1); k++) {
      const a = (k / 16) * Math.PI * 2;
      const p: Pt = [center[0] + Math.cos(a) * t, center[1] + Math.sin(a) * t];
      let bad = wet(p) ? 8 : 0;
      for (let j = 0; j < 8; j++) {
        const b = (j / 8) * Math.PI * 2;
        if (wet([p[0] + Math.cos(b) * 36, p[1] + Math.sin(b) * 36])) bad++;
      }
      if (bad <= 1) return p;
      if (bad < fewest) {
        fewest = bad;
        best = p;
      }
    }
  return best;
}

/** Serviços que se repetem quando a cidade cresce. */
const REPEATED = new Set<string>(["mercado", "escola", "hospital", "quartel"]);
/** Largura do desenho comum (`MAP_W`), para as árvores dos desenhos maiores. */
const MAP_WIDTH = 640;

export function planTown(input: PlanInput): VillageMap {
  const { o, g, env, rand, treeRand, width: W, height: H, river, sea } = input;
  const center = env?.wet ? dryCenter(input.center, env.wet) : input.center;
  const moved: Pt = [center[0] - input.center[0], center[1] - input.center[1]];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const era = g?.era;
  const style: ArchStyle = g?.style ?? "temperado";
  const tents = style === "nomade" || style === "caca";
  const sized = g?.population ? townSize(g.population, era) : null;
  const cfg = sized ?? { ...SIZE[o.size], want: 0 };
  const R = fitRadius(cfg.radius);
  // Sorteios à parte, para uma parte do traçado não mexer na outra.
  const shapeRand = rng((o.seed ^ 0x2f6b9d) >>> 0);
  const extra = rng((o.seed ^ 0x51c0de) >>> 0);
  const placeSeed = (g?.seed ?? o.seed) >>> 0;
  const names = townNames(rng((placeSeed ^ 0x7a3e) >>> 0), era);

  /** Distância ao centro, em raios da área construída (um pouco mais larga que alta). */
  const rad = (p: Pt) => Math.hypot((p[0] - center[0]) / (R * 1.35), (p[1] - center[1]) / R);
  const inside = (p: Pt, m = EDGE) => p[0] >= m && p[1] >= m && p[0] <= W - m && p[1] <= H - m;
  const open = (p: Pt) => (!!sea && insidePoly(p, sea.poly)) || (!!env?.wet && env.wet(p));
  const water = (p: Pt) =>
    open(p) ||
    (!!sea && distToPolyline(p, sea.coast) < 3) ||
    (!!river && distToPolyline(p, river.points) < river.width / 2 + 2);

  /* ---------- Vias de chegada ---------- */
  const roads: Road[] = [];
  /** 0 a 1: quanto a cidade é apertada (ruas mais juntas, casas menores). */
  const dense = Math.max(0, Math.min(1, (cfg.target - 200) / 300));
  for (const from of input.roads) {
    // o centro pode ter saído da água: as estradas vão junto, mas as pontas das
    // que vêm do mapa ficam onde estão
    const follow = ([x, y]: Pt) =>
      from.fixed ? Math.max(0, 1 - Math.hypot(x - input.center[0], y - input.center[1]) / R) : 1;
    const r = {
      ...from,
      points: from.points.map((p) => {
        const k = follow(p);
        return [p[0] + moved[0] * k, p[1] + moved[1] * k] as Pt;
      }),
    };
    const kind = r.width >= 6 ? ("estrada" as const) : ("rua" as const);
    if (!env?.wet) {
      roads.push({ ...r, kind });
      continue;
    }
    // A estrada atravessa um rio; num mar ou lago largo ela para.
    const runs = dryRuns(r.points, open);
    if (!runs.length) continue;
    const nearest = runs.reduce((a, b) =>
      distToPolyline(center, a.run) <= distToPolyline(center, b.run) ? a : b,
    );
    let points = nearest.run;
    if (kind === "estrada")
      for (let i = runs.indexOf(nearest) + 1; i < runs.length && runs[i]!.gap <= 160; i++)
        points = [...points, ...runs[i]!.run];
    if (points.length > 1) roads.push({ ...r, kind, points });
  }
  if (!roads.length)
    roads.push({
      points: [
        [center[0] - 30, center[1]],
        [center[0] + 30, center[1]],
      ],
      width: 5,
      main: true,
      kind: "rua",
    });

  /* ---------- Praça, muralha e o que já está ocupado ---------- */
  const plaza = o.plaza
    ? { x: center[0], y: center[1], r: Math.max(8, Math.min(20, R * 0.13)) }
    : null;
  let wall: Pt[] | null = null;
  if (o.walls) {
    const n = Math.max(18, Math.round(R / 9));
    const a0 = rand() * Math.PI;
    wall = Array.from({ length: n }, (_, i) => {
      const a = a0 + (i / n) * Math.PI * 2;
      const r = R * 0.92 * between(0.94, 1.08);
      let q: Pt = [center[0] + Math.cos(a) * r * 1.3, center[1] + Math.sin(a) * r];
      // o vértice que cairia na água recua até a margem
      for (let k = 0; k < 24 && (water(q) || !inside(q)); k++)
        q = [q[0] + (center[0] - q[0]) * 0.08, q[1] + (center[1] - q[1]) * 0.08];
      return q;
    });
  }
  const wallLine = wall ? [...wall, wall[0]!] : null;
  let citadel: Pt[] | null = null;

  const buildings: Building[] = [];
  const fields: Field[] = [];
  /** Cada lote com o pátio da frente (o caminho da porta fica livre). */
  const taken: Pt[][] = [];
  const grid = new Map<string, number[]>();
  const cellsOf = (poly: Pt[]) => {
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const out: string[] = [];
    for (let x = Math.floor((Math.min(...xs) - 2) / 40); x * 40 <= Math.max(...xs) + 2; x++)
      for (let y = Math.floor((Math.min(...ys) - 2) / 40); y * 40 <= Math.max(...ys) + 2; y++)
        out.push(`${x},${y}`);
    return out;
  };
  const occupy = (poly: Pt[]) => {
    const i = taken.push(poly) - 1;
    for (const key of cellsOf(poly)) (grid.get(key) ?? grid.set(key, []).get(key)!).push(i);
  };
  const crowded = (poly: Pt[], margin: number) =>
    cellsOf(poly).some((key) =>
      (grid.get(key) ?? []).some((i) => overlaps(taken[i]!, poly, margin)),
    );
  /** A linha passa a menos de `margin` de algum lote já ocupado. */
  const crosses = (line: Pt[], margin: number) =>
    squares(line, margin + 2).some((key) =>
      (grid.get(key) ?? []).some((i) => lineNearPoly(taken[i]!, line, margin)),
    );
  /** Trechos de via por quadrícula, para não medir contra a cidade inteira. */
  interface Stretch {
    road: number;
    ends: [Pt, Pt];
    half: number;
  }
  const stretches = new Map<string, Stretch[]>();
  let indexed = 0;
  const squares = (poly: Pt[], reach: number) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const out: string[] = [];
    for (let x = Math.floor((x0 - reach) / 40); x * 40 <= x1 + reach; x++)
      for (let y = Math.floor((y0 - reach) / 40); y * 40 <= y1 + reach; y++) out.push(`${x},${y}`);
    return out;
  };
  /** Os trechos a até `reach` do polígono (podem vir alguns de um pouco mais longe). */
  const roadsNear = (poly: Pt[], reach: number) => {
    for (; indexed < roads.length; indexed++) {
      const r = roads[indexed]!;
      for (let i = 1; i < r.points.length; i++) {
        const stretch: Stretch = {
          road: indexed,
          ends: [r.points[i - 1]!, r.points[i]!],
          half: r.width / 2,
        };
        for (const key of squares(stretch.ends, 0))
          (stretches.get(key) ?? stretches.set(key, []).get(key)!).push(stretch);
      }
    }
    return squares(poly, reach).flatMap((key) => stretches.get(key) ?? []);
  };
  const onRoad = (poly: Pt[], margin: number) =>
    roadsNear(poly, margin + 6).some((s) => lineNearPoly(poly, s.ends, s.half + margin));
  const clearOfPlaza = (poly: Pt[], margin: number) =>
    !plaza ||
    (!insidePoly([plaza.x, plaza.y], poly) &&
      distToPolyline([plaza.x, plaza.y], [...poly, poly[0]!]) > plaza.r + margin);
  /** O terreno está livre: seco, dentro do desenho, sem via, muro, praça ou outro lote. */
  const free = (poly: Pt[], margin = 0.9) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      if (!inside(a)) return false;
      for (let t = 0; t < 1; t += 0.25)
        if (water([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])) return false;
    }
    if (water([(poly[0]![0] + poly[2]![0]) / 2, (poly[0]![1] + poly[2]![1]) / 2])) return false;
    if (!clearOfPlaza(poly, 1.5)) return false;
    if (citadel && overlaps(citadel, poly, 3)) return false;
    if (wallLine && lineNearPoly(poly, wallLine, 3)) return false;
    if (onRoad(poly, 0.6)) return false;
    return !crowded(poly, margin);
  };

  /* ---------- Lotes à beira das vias ---------- */
  interface Slot {
    road: number;
    s: number;
    side: 1 | -1;
    p: Pt;
    angle: number;
    rad: number;
  }
  const slots: Slot[] = [];
  const addSlots = (road: number) => {
    const line = roads[road]!.points;
    const len = lineLength(line);
    for (let s = 3; s < len - 2; s += 3) {
      const at = along(line, s)!;
      if (!inside(at.p, EDGE - 8)) continue;
      for (const side of [-1, 1] as const)
        slots.push({ road, s, side, p: at.p, angle: at.angle, rad: rad(at.p) });
    }
  };
  roads.forEach((_, i) => addSlots(i));

  /** O lote de `w` × `d` neste ponto da via, ou null se não couber. */
  const lotAt = (slot: Slot, [w, d]: Size) => {
    const road = roads[slot.road]!;
    const nx = -Math.sin(slot.angle) * slot.side;
    const ny = Math.cos(slot.angle) * slot.side;
    const gap = 1.8 + rand() * 0.6;
    const back = road.width / 2 + gap + d / 2;
    const c: Pt = [slot.p[0] + nx * back, slot.p[1] + ny * back];
    // os cantos 2 e 3 são a frente, virada para a via
    const turn = slot.side < 0 ? slot.angle : slot.angle + Math.PI;
    const corners = rect(c[0], c[1], w, d, turn);
    const yard = rect(c[0] - (nx * gap) / 2, c[1] - (ny * gap) / 2, w, d + gap, turn);
    if (!free(corners) || crowded(yard, 0.4)) return null;
    const door: Pt = [(corners[2]![0] + corners[3]![0]) / 2, (corners[2]![1] + corners[3]![1]) / 2];
    const q = nearestOn(door, road.points);
    const reach = Math.max(0, q.d - road.width / 2 + 0.2) / (q.d || 1);
    const street: Pt = [door[0] + (q.p[0] - door[0]) * reach, door[1] + (q.p[1] - door[1]) * reach];
    return { corners, center: c, yard, entry: { door, street } };
  };

  const build = (
    lot: NonNullable<ReturnType<typeof lotAt>>,
    extraFields: Omit<Building, "corners" | "center" | "entry">,
  ) => {
    const { yard, ...shape } = lot;
    const b: Building = { ...shape, ...extraFields };
    buildings.push(b);
    occupy(yard);
    return b;
  };

  /** Constrói no melhor lote que couber (encolhendo se for preciso). */
  const place = (
    size: Size,
    score: (s: Slot) => number,
    fields_: Omit<Building, "corners" | "center" | "entry">,
  ): Building | null => {
    const order = slots
      .map((s) => ({ s, k: score(s) }))
      .filter((x) => Number.isFinite(x.k))
      .sort((a, b) => a.k - b.k);
    for (const scale of [1, 0.8, 0.65, 0.5]) {
      for (const { s } of order) {
        const lot = lotAt(s, [size[0] * scale, size[1] * scale]);
        if (lot) return build(lot, fields_);
      }
    }
    return null;
  };

  /* ---------- Ruas: brotam das vias que já existem ---------- */
  interface Sprout {
    road: number;
    s: number;
    side: 1 | -1;
    k: number;
  }
  const sprouts: Sprout[] = [];
  const addSprouts = (road: number) => {
    const line = roads[road]!.points;
    const len = lineLength(line);
    for (let s = between(10, 24); s < len - 6; s += between(31, 37) - 6 * dense) {
      const r = rad(along(line, s)!.p);
      if (r > 0.95) continue;
      for (const side of [-1, 1] as const) sprouts.push({ road, s, side, k: r + rand() * 0.18 });
    }
  };
  roads.forEach((_, i) => addSprouts(i));
  let measured = 0;
  let built = 0;
  /** Quantos lotes cabem à beira das ruas que existem. */
  const capacity = () => {
    for (; measured < roads.length; measured++) {
      const { points } = roads[measured]!;
      const len = lineLength(points);
      for (let s = 0; s < len; s += 8) if (rad(along(points, s)!.p) <= 1) built += 8;
    }
    return (built * 2) / 13;
  };

  let again = dense > 0;
  const grow = (want: number) => {
    while (capacity() < want) {
      if (!sprouts.length) {
        // cidade grande ainda com vazios: tenta ruas a partir de outros pontos
        if (!again) break;
        again = false;
        roads.forEach((_, i) => addSprouts(i));
        continue;
      }
      let best = 0;
      for (let i = 1; i < sprouts.length; i++) if (sprouts[i]!.k < sprouts[best]!.k) best = i;
      const [sprout] = sprouts.splice(best, 1) as [Sprout];
      const at = along(roads[sprout.road]!.points, sprout.s)!;
      let a = at.angle + sprout.side * (Math.PI / 2 + (era ? 0 : between(-0.2, 0.2)));
      const pts: Pt[] = [at.p];
      for (let k = 0; k < 17; k++) {
        if (!era) a += between(-0.09, 0.09);
        const last = pts[pts.length - 1]!;
        const next: Pt = [last[0] + Math.cos(a) * 7, last[1] + Math.sin(a) * 7];
        if (!inside(next) || rad(next) > 1.06 || water(next)) break;
        const tip: Pt[] = [last, next];
        if (citadel && lineNearPoly(citadel, tip, 5)) break;
        if (crosses(tip, 3.6)) break;
        // chegando perto de outra via, liga nela
        let join: { p: Pt; d: number } | null = null;
        for (const stretch of roadsNear([next], 12)) {
          if (stretch.road === sprout.road && k < 3) continue;
          const q = nearestOn(next, stretch.ends);
          if (q.d < 12 && (!join || q.d < join.d)) join = q;
        }
        if (join) {
          if (!crosses([last, join.p], 3.2)) pts.push(join.p);
          break;
        }
        pts.push(next);
      }
      const len = lineLength(pts);
      if (len < 24) continue;
      // rua colada e paralela a outra não serve para nada
      let close = 0;
      let samples = 0;
      for (let s = 16; s < len - 6; s += 6) {
        samples++;
        const p = along(pts, s)!.p;
        const near = 21 - 3 * dense;
        if (roadsNear([p], near).some((r) => distToPolyline(p, r.ends) < near)) close++;
      }
      if (samples && close / samples > 0.4) continue;
      roads.push({ points: pts, width: 5, main: false, kind: "rua" });
      addSlots(roads.length - 1);
      addSprouts(roads.length - 1);
    }
  };

  /* ---------- Cais (antes de tudo, com o caminho até ele) ---------- */
  const docks: Dock[] = [];
  const sector = tents ? undefined : g?.sector;
  if ((sea || env?.wet) && (g?.port || sector === "pesca" || sector === "comercio")) {
    const shores: { p: Pt; a: number; d: number }[] = [];
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      for (let t = 4; t < R * 1.8; t += 2) {
        const p: Pt = [center[0] + Math.cos(a) * t, center[1] + Math.sin(a) * t];
        if (!inside(p, EDGE)) break;
        if (!open(p)) continue;
        shores.push({ p, a, d: t });
        break;
      }
    }
    shores.sort((a, b) => a.d - b.d);
    const want = cfg.target > 180 ? 3 : cfg.target > 60 ? 2 : 1;
    const used: Pt[] = [];
    for (const { p, a } of shores) {
      if (docks.length >= want) break;
      if (used.some((u) => Math.hypot(u[0] - p[0], u[1] - p[1]) < 34)) continue;
      const len = between(16, 26);
      const at = (t: number): Pt => [p[0] + Math.cos(a) * t, p[1] + Math.sin(a) * t];
      const tip = at(len - 4);
      if (!open(tip)) continue;
      const mid = at(len / 2 - 3);
      const boats: Dock["boats"] = [];
      for (const side of [-1, 1]) {
        const t = between(0.35, 0.85) * len;
        const q: Pt = [at(t)[0] - Math.sin(a) * side * 6, at(t)[1] + Math.cos(a) * side * 6];
        if (rand() < 0.35 || !open(q)) continue;
        boats.push({ x: q[0], y: q[1], angle: a + between(-0.15, 0.15), len: between(7, 11) });
      }
      docks.push({ pier: rect(mid[0], mid[1], len, 4.5, a), boats });
      used.push(p);
      const root = at(-3);
      const from = roads
        .map((r) => nearestOn(root, r.points))
        .reduce((x, y) => (x.d <= y.d ? x : y));
      const dry = [0.25, 0.5, 0.75, 1].every(
        (t) =>
          !open([from.p[0] + (root[0] - from.p[0]) * t, from.p[1] + (root[1] - from.p[1]) * t]),
      );
      if (from.d > 6 && from.d < 110 && dry) {
        roads.push({ points: [from.p, root], width: 3.5, main: false, kind: "caminho" });
        addSlots(roads.length - 1);
      }
    }
  }
  const shore = docks[0]?.pier[0];
  const nearShore = (s: Slot, fallback: number) =>
    shore ? Math.hypot(s.p[0] - shore[0], s.p[1] - shore[1]) : Math.abs(s.rad - fallback) * R;

  /* ---------- Cidadela e as primeiras ruas ---------- */
  if (o.citadel) {
    const options = slots.filter((s) => s.rad < 0.7).sort((a, b) => a.rad - b.rad);
    for (const size of [30, 26, 22]) {
      for (const s of options) {
        const lot = lotAt(s, [size, size]);
        if (!lot) continue;
        citadel = lot.corners;
        break;
      }
      if (citadel) break;
    }
  }
  grow(cfg.target * 0.45);

  /* ---------- O que é grande ou único ---------- */
  const scoreFor = (model: BuildingModel, at: number) => (s: Slot) => {
    if (ON_WATER.has(model) && shore) return nearShore(s, at) + extra() * 4;
    return Math.abs(s.rad - at) + extra() * 0.08;
  };
  if (g?.wonder) {
    const spec = LOTS[g.wonder]!;
    place(spec.size, scoreFor(g.wonder, spec.at), {
      floors: spec.floors!,
      tone: 0,
      model: g.wonder,
    });
  }
  for (let i = 0; o.temple && i <= Math.floor(cfg.target / 500); i++) {
    const round = tents || style === "tropical";
    const roof: Roof = style === "deserto" ? "plano" : round ? "redondo" : "duas-aguas";
    const a = i * 2.4 + placeSeed * 0.7;
    const spot: Pt = [center[0] + Math.cos(a) * R * 0.75, center[1] + Math.sin(a) * R * 0.55];
    const score = i
      ? (s: Slot) => Math.hypot(s.p[0] - spot[0], s.p[1] - spot[1])
      : (s: Slot) => s.rad;
    place(round ? [17, 17] : [13, 20], score, {
      floors: 3,
      tone: 2,
      kind: "templo",
      roof,
    });
  }
  if (!tents) {
    for (const model of PUBLIC) {
      const spec = CIVIC[model];
      if (cfg.target < spec.from) continue;
      // moinho é coisa de vila com roças, no mundo de fantasia
      if (model === "moinho" && (era || !o.fields || cfg.target > 250)) continue;
      // cidade grande tem um de cada serviço de bairro a cada tantas construções
      const copies = REPEATED.has(model) ? 1 + Math.floor(cfg.target / 400) : 1;
      for (let i = 0; i < copies; i++) {
        // o primeiro fica no lugar de sempre; os outros, um em cada lado da cidade
        const a = i * 2.4 + placeSeed;
        const spot: Pt = [
          center[0] + Math.cos(a) * R * 1.35 * 0.6,
          center[1] + Math.sin(a) * R * 0.6,
        ];
        const score = i
          ? (s: Slot) => Math.hypot(s.p[0] - spot[0], s.p[1] - spot[1]) + extra() * 6
          : scoreFor(model, spec.at);
        place(spec.size, score, { floors: spec.floors, tone: Math.floor(extra() * 4), model });
      }
    }
  }
  // O que a vocação pede; vilas pequenas constroem só uma parte.
  let industrial = false;
  const away = (() => {
    const start = rng(placeSeed ^ 0x1d05)() * Math.PI * 2;
    let best = start;
    let score = Infinity;
    for (let k = 0; k < 8; k++) {
      const a = start + (k / 8) * Math.PI * 2;
      let bad = 0;
      for (let t = 0.5; t <= 1.2; t += 0.1) {
        const p: Pt = [center[0] + Math.cos(a) * R * 1.35 * t, center[1] + Math.sin(a) * R * t];
        if (!inside(p) || water(p)) bad++;
      }
      if (bad < score) {
        score = bad;
        best = a;
      }
    }
    return best;
  })();
  const industry: Pt = [
    center[0] + Math.cos(away) * R * 1.1,
    center[1] + Math.sin(away) * R * 0.82,
  ];
  const nearIndustry = (s: Slot) =>
    Math.hypot(s.p[0] - industry[0], s.p[1] - industry[1]) + extra() * 6;

  const special = (model: BuildingModel) => {
    const spec = LOTS[model]!;
    const score = INDUSTRY.has(model)
      ? nearIndustry
      : OUTSKIRTS.has(model)
        ? (s: Slot) => (s.rad < 0.9 ? 10 - s.rad : Math.abs(s.rad - spec.at)) + extra() * 0.2
        : scoreFor(model, spec.at);
    const made = place(spec.size, score, {
      floors: spec.floors ?? 1,
      tone: Math.floor(extra() * 4),
      model,
    });
    if (made && INDUSTRY.has(model)) industrial = true;
  };
  const wanted = (() => {
    if (!sector) return [];
    let list = [...SPECIALS[sector]];
    // turismo não é sempre monumento: a cidade tem estalagem e algumas atrações
    if (sector === "turismo") {
      const sights: BuildingModel[] = ["monumento", "termas", "anfiteatro", "museu", "parque"];
      const first = placeSeed % sights.length;
      list = ["hotel", ...[0, 2, 4].map((k) => sights[(first + k) % sights.length]!), "hotel"];
    }
    const some = list.slice(0, cfg.target < 40 ? 2 : cfg.target < 120 ? 4 : list.length);
    // cidade grande tem mais de um de cada
    return Array.from({ length: 1 + Math.floor(cfg.target / 600) }, () => some).flat();
  })();
  grow(cfg.target * 0.8);
  wanted.forEach(special);
  grow(cfg.target * 1.4);

  /* ---------- Comércio e indústria ---------- */
  if (!tents) {
    const shops = Math.max(2, Math.round(cfg.target * 0.1));
    const order = slots
      .filter((s) => s.rad < 0.8)
      .map((s) => ({
        s,
        k: s.rad - (roads[s.road]!.main ? 0.25 : 0) + extra() * 0.12,
      }))
      .sort((a, b) => a.k - b.k);
    let made = 0;
    for (const { s } of order) {
      if (made >= shops) break;
      const model = SHOPS[made % SHOPS.length]!;
      const lot = lotAt(s, LOTS[model]!.size);
      if (!lot) continue;
      build(lot, {
        floors: floorsFor(era, s.rad, extra),
        tone: Math.floor(extra() * 4),
        roof: model === "loja" ? "plano" : "duas-aguas",
        model,
      });
      made++;
    }
    const plants = Math.max(2, Math.round(cfg.target * 0.03));
    for (let i = 0; i < plants; i++) special(i % 2 ? "galpao" : "oficina");
  }

  /* ---------- Casas ---------- */
  const rings: Home[][] = [
    era ? ["predio", "sobrado", "predio", "patio"] : ["sobrado", "geminada", "predio", "patio"],
    ["terrea", "em-l", "predio", "quatro-aguas", "geminada", "patio", "sobrado"],
    ["terrea", "chale", "comprida", "casarao", "em-l"],
  ];
  const next = rings.map(() => Math.floor(extra() * 6));
  const houseSlots = slots
    .filter((s) => s.rad <= 1.08)
    .map((s) => ({ s, k: s.rad + rand() * 0.16 }))
    .sort((a, b) => a.k - b.k);
  for (const { s } of houseSlots) {
    if (buildings.length >= cfg.target) break;
    // na beira as casas rareiam, e fora da muralha há poucas
    if (rand() < Math.max(0, s.rad - 0.75)) continue;
    if (wall && !insidePoly(s.p, wall) && rand() < 0.7) continue;
    const shape = houseShape(style, s.rad, shapeRand);
    const ring = s.rad < 0.42 ? 0 : s.rad < 0.75 ? 1 : 2;
    const model = tents ? undefined : rings[ring]![next[ring]! % rings[ring]!.length]!;
    const [bw, bd] = model ? HOME_SIZE[model] : ([9, 9] as const);
    const k = model ? 1 : shape.sx;
    let w = bw * k * between(0.92, 1.08) * (1 - 0.16 * dense);
    let d = bd * (model ? 1 : shape.sy) * between(0.92, 1.08) * (1 - 0.12 * dense);
    if (!model && shape.square) d = w = (w + d) / 2;
    const lot = lotAt(s, [w, d]) ?? lotAt(s, [w * 0.75, d * 0.75]);
    if (!lot) continue;
    build(lot, {
      floors: shape.roof === "tenda" || shape.roof === "redondo" ? 1 : floorsFor(era, s.rad, rand),
      tone: Math.floor(rand() * 4),
      roof: model === "predio" ? "plano" : shape.roof,
      model,
    });
    if (model) next[ring]!++;
  }

  // Favela: casinhas apertadas na beira.
  if (o.shanty) {
    const limit = buildings.length + Math.round(cfg.target * 0.25);
    for (const s of slots.filter((x) => x.rad > 0.95 && x.rad < 1.3)) {
      if (buildings.length >= limit) break;
      const lot = lotAt(s, [between(4.5, 6), between(4.5, 5.5)]);
      if (lot)
        build(lot, {
          floors: 1,
          tone: 3,
          roof: style === "nomade" ? "tenda" : style === "deserto" ? "plano" : "duas-aguas",
        });
    }
  }

  // Armazém junto do cais.
  if (shore) {
    const made = place([16, 11], (s) => nearShore(s, 1), {
      floors: 2,
      tone: 1,
      kind: "armazem",
      roof: style === "deserto" ? "plano" : "duas-aguas",
    });
    if (made) industrial = true;
  }

  /* ---------- Fazendas, afastadas ---------- */
  const farms: Pt[] = [];
  if (o.fields && !tents && g?.farmland !== false) {
    const goal =
      (sector === "agricultura" ? 12 : sector === "pecuaria" ? 9 : cfg.target < 30 ? 2 : 3) +
      Math.floor(cfg.target / 200);
    const tried = new Set<Slot>();
    const sow = () => {
      const order = slots
        .filter((s) => s.rad > 1.18 && !tried.has(s))
        .map((s) => ({ s, k: s.rad + extra() * 0.5 }))
        .sort((a, b) => a.k - b.k);
      for (const { s } of order) {
        if (farms.length >= goal) return;
        tried.add(s);
        if (farms.some((f) => Math.hypot(f[0] - s.p[0], f[1] - s.p[1]) < 30)) continue;
        const lot = lotAt(s, [12, 10]);
        if (!lot) continue;
        build(lot, { floors: 1, tone: Math.floor(extra() * 4), model: FARMHOUSE });
        farms.push(lot.center);
        // a roça fica atrás da casa
        const nx = -Math.sin(s.angle) * s.side;
        const ny = Math.cos(s.angle) * s.side;
        for (const [w, d] of [
          [36, 30],
          [28, 22],
          [20, 16],
        ] as const) {
          const back = 5 + d / 2 + 2;
          const field = rect(lot.center[0] + nx * back, lot.center[1] + ny * back, w, d, s.angle);
          if (!free(field, 1.5)) continue;
          fields.push({ corners: field, angle: s.angle + (extra() < 0.5 ? 0 : Math.PI / 2) });
          occupy(field);
          break;
        }
      }
    };
    sow();
    // Caminhos de terra saem da cidade até onde houver campo.
    const start = extra() * Math.PI * 2;
    for (let k = 0; k < 10 && farms.length < goal; k++) {
      const a = start + k * 2.4;
      const edge: Pt = [center[0] + Math.cos(a) * R * 1.35, center[1] + Math.sin(a) * R];
      const from = roads
        .map((r) => nearestOn(edge, r.points))
        .reduce((x, y) => (x.d <= y.d ? x : y));
      const pts: Pt[] = [from.p];
      let dir = a + (extra() - 0.5) * 0.3;
      for (let step = 0; step < 24; step++) {
        const last = pts[pts.length - 1]!;
        const p: Pt = [last[0] + Math.cos(dir) * 8, last[1] + Math.sin(dir) * 8];
        const tip: Pt[] = [last, p];
        if (!inside(p, EDGE - 6) || water(p) || crosses(tip, 3)) break;
        if (citadel && lineNearPoly(citadel, tip, 4)) break;
        pts.push(p);
        dir += (extra() - 0.5) * 0.25;
      }
      const last = pts[pts.length - 1]!;
      if (lineLength(pts) < 24 || rad(last) < 1.2) continue;
      roads.push({ points: pts, width: 3.5, main: false, kind: "caminho" });
      addSlots(roads.length - 1);
      sow();
    }
  }

  // Gente que não coube no chão sobe: andares a mais no centro, até fechar a população.
  if (cfg.want > buildings.length * 1.15 && buildings.length) {
    const pressure = cfg.want / buildings.length;
    for (const b of buildings) {
      if (b.roof === "tenda" || b.roof === "redondo" || b.kind) continue;
      if (b.model && (LOTS[b.model] || b.model in CIVIC)) continue;
      b.floors = Math.max(b.floors, floorsFor(era, rad(b.center), rand, pressure));
    }
  }

  /* ---------- Árvores ---------- */
  const trees: Tree[] = [];
  const clearForTree = (x: number, y: number, r: number) => {
    const box = rect(x, y, r * 2, r * 2, 0);
    return (
      inside([x, y], EDGE - 14) &&
      !water([x, y]) &&
      clearOfPlaza(box, 0.5) &&
      !(citadel && overlaps(citadel, box, 1)) &&
      !(wallLine && lineNearPoly(box, wallLine, 2)) &&
      !onRoad(box, 0.4) &&
      !crowded(box, 0.3)
    );
  };
  const plant = (x: number, y: number, r: number) => {
    if (rad([x, y]) < 1.45 && clearForTree(x, y, r)) trees.push({ x, y, r });
  };
  if (plaza)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      plant(plaza.x + Math.cos(a) * (plaza.r + 3), plaza.y + Math.sin(a) * (plaza.r + 3), 2);
    }
  const leafy = g?.trees ?? 1;
  // quintais, nos fundos das casas
  for (const b of buildings) {
    if (treeRand() > 0.3 * leafy) continue;
    const [a, c] = [b.corners[0]!, b.corners[1]!];
    const back: Pt = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2];
    const out = Math.hypot(back[0] - b.center[0], back[1] - b.center[1]) || 1;
    const k = 1 + 3.2 / out;
    plant(
      b.center[0] + (back[0] - b.center[0]) * k,
      b.center[1] + (back[1] - b.center[1]) * k,
      1.8 + treeRand(),
    );
  }
  const goal = trees.length + Math.round(320 * leafy * (W / MAP_WIDTH) ** 2);
  for (let tries = 0; tries < goal * 5 && trees.length < goal; tries++) {
    const x = treeRand() * W;
    const y = treeRand() * H;
    if (treeRand() > Math.min(1, rad([x, y]) ** 2 * 0.45)) continue;
    plant(x, y, 2.4 + treeRand() * 2);
  }

  /* ---------- Bairros e nomes ---------- */
  const districts = makeDistricts();

  function makeDistricts(): District[] {
    const list: { kind: DistrictKind; at: Pt }[] = [{ kind: "centro", at: center }];
    const polar = (a: number, t: number): Pt => [
      center[0] + Math.cos(a) * R * 1.35 * t,
      center[1] + Math.sin(a) * R * t,
    ];
    if (industrial) list.push({ kind: "industrial", at: industry });
    if (cfg.target > 40 && !tents) {
      const main = roads[0]!.points;
      const len = lineLength(main);
      let spot: Pt | null = null;
      for (let s = 0; s < len; s += 6) {
        const p = along(main, s)!.p;
        if (Math.abs(rad(p) - 0.5) < 0.08) {
          spot = p;
          break;
        }
      }
      if (spot) list.push({ kind: "comercial", at: spot });
    }
    const homes = Math.max(1, Math.min(8, Math.round(cfg.target / 110) + 1));
    for (let i = 0; i < homes; i++)
      list.push({
        kind: "residencial",
        at: polar(away + ((i + 0.75) / (homes + 0.5)) * Math.PI * 2, 0.66),
      });
    if (docks.length) list.push({ kind: "porto", at: shore! });
    if (farms.length) list.push({ kind: "rural", at: farms[0]! });

    const rural = list.findIndex((d) => d.kind === "rural");
    const of = buildings.map((b) => {
      if (rural >= 0 && rad(b.center) > 1.12) return rural;
      let best = 0;
      let distance = Infinity;
      list.forEach((d, i) => {
        if (d.kind === "rural") return;
        const bias = d.kind === "centro" ? R * 0.22 : 0;
        const k = Math.hypot(b.center[0] - d.at[0], b.center[1] - d.at[1]) - bias;
        if (k < distance) {
          distance = k;
          best = i;
        }
      });
      return best;
    });
    const kept: number[] = list
      .map((_, i) => i)
      .filter((i) => i === 0 || of.filter((x) => x === i).length >= 3);
    buildings.forEach((b, i) => {
      b.district = Math.max(0, kept.indexOf(of[i]!));
    });
    return kept.map((i, n) => {
      const d = list[i]!;
      const members = buildings.filter((b) => b.district === n);
      // o nome fica no meio do bairro (o do centro, acima da praça)
      const at: Pt =
        d.kind === "centro" || d.kind === "rural" || !members.length
          ? d.kind === "centro"
            ? [center[0], center[1] - (plaza?.r ?? 8) - 16]
            : d.at
          : [
              members.reduce((s, b) => s + b.center[0], 0) / members.length,
              members.reduce((s, b) => s + b.center[1], 0) / members.length,
            ];
      // nunca sobre a água: vai para cima da construção do bairro mais próxima
      if (env?.wet?.(at) && members.length) {
        const far = (p: Pt) => Math.hypot(p[0] - at[0], p[1] - at[1]);
        const near = members.reduce((a, b) => (far(b.center) < far(a.center) ? b : a));
        return { kind: d.kind, name: names.district(d.kind), at: near.center };
      }
      return { kind: d.kind, name: names.district(d.kind), at };
    });
  }

  let firstMain = true;
  for (const r of roads) {
    const end = r.points[r.points.length - 1]!;
    if (firstMain) r.name = names.main();
    else if (r.kind === "estrada") {
      const dx = end[0] - center[0];
      const dy = end[1] - center[1];
      r.name = names.road(
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "Leste" : "Oeste") : dy > 0 ? "Sul" : "Norte",
      );
    } else
      r.name = names.street(
        r.kind === "caminho" ? "Caminho" : lineLength(r.points) < 45 ? "Travessa" : "Rua",
      );
    firstMain = false;
  }

  // Portões: onde as vias cruzam a muralha.
  const gates: VillageMap["gates"] = [];
  if (wall)
    for (const r of roads)
      for (let i = 1; i < r.points.length; i++)
        for (let k = 0; k < wall.length; k++) {
          const a = r.points[i - 1]!;
          const b = r.points[i]!;
          const c = wall[k]!;
          const d = wall[(k + 1) % wall.length]!;
          const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
          if (!den) continue;
          const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
          const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          gates.push({
            x: a[0] + (b[0] - a[0]) * t,
            y: a[1] + (b[1] - a[1]) * t,
            width: r.width,
          });
        }

  // Pontes: onde uma via passa sobre o mar, um lago ou o rio.
  const bridges = bridgesOf(
    roads,
    (at) => open(at) || (!!river && distToPolyline(at, river.points) < river.width / 2),
  );

  // Onde a muralha daria na água, ela fica aberta.
  if (wallLine)
    for (let s = 0, len = lineLength(wallLine); s <= len; s += 3) {
      const { p } = along(wallLine, s) ?? { p: wallLine[0]! };
      if (open(p)) gates.push({ x: p[0], y: p[1], width: 4 });
    }

  return {
    width: W,
    height: H,
    center,
    roads,
    bridges,
    river,
    buildings,
    fields,
    trees,
    wall,
    citadel,
    plaza,
    sea,
    ground: g?.ground,
    ...(era ? { era } : {}),
    style,
    docks,
    districts,
    gates,
  };
}
