import type { Bridge } from "./bridges";
import { insidePoly, rng, smooth, type Pt } from "./geom";
import type { BuildingModel, Wonder } from "./buildingModels";
import type { Sector } from "./economy";
import { along, lineLength, planTown, type PlanEnv, townRadius } from "./townPlan";
import type { DistrictKind } from "./townNames";

/*
 * Gerador procedural do mini mapa de um lugar: estrada, rio, casas ao longo das
 * ruas, campos cultivados e árvores. É determinístico: as mesmas opções (com a
 * mesma semente) geram sempre o mesmo mapa, então só as opções são gravadas
 * (no campo `mapa` da nota, como JSON).
 */

export type MapSize = "aldeia" | "vila" | "cidade";

export interface MapOptions {
  seed: number;
  size: MapSize;
  /** Estrada principal atravessando o mapa (senão, só ruas locais). */
  road: boolean;
  river: boolean;
  /** Campos cultivados em volta. */
  fields: boolean;
  /** Elementos do povoado (opcionais): muralha, cidadela, praça, templo e favela. */
  walls?: boolean;
  citadel?: boolean;
  plaza?: boolean;
  temple?: boolean;
  shanty?: boolean;
  /**
   * Geografia local tirada do mapa-múndi (não é gravada: é recalculada do mapa).
   * Com ela, a prévia é fiel ao lugar e "gerar outra" só redistribui casas e ruas.
   */
  geo?: VillageGeo;
}

/** O que o mapa-múndi diz sobre o lugar da cidade. Ângulos em radianos (y para baixo). */
export interface VillageGeo {
  /** Mundo real (prédios modernos); sem ela, fantasia. */
  era?: "atual";
  /** Semente da geografia (fixa por cidade: costa, rio, estradas, árvores). */
  seed: number;
  /** Direção em que fica o mar ou lago (se a cidade está na margem). */
  coast?: number | null;
  /** Direção em que o rio corre (se passa pela cidade). */
  river?: number | null;
  /** Direções em que as estradas da região saem da cidade. */
  roads?: number[];
  /** Traçado das estradas do mapa que chegam, do centro para fora (unidades do desenho). */
  paths?: { points: Pt[]; width: number }[];
  /** Cor do chão (bioma) e quantidade de árvores (0 a 2). */
  ground?: string;
  trees?: number;
  /** Bioma permite lavouras? */
  farmland?: boolean;
  /** Estilo das construções (pelo bioma e pelo tipo de povoado). */
  style?: ArchStyle;
  /** Povoado com porto: cais e barcos na margem da água. */
  port?: boolean;
  /**
   * Habitantes: decide quantas construções cabem e quantos andares elas têm
   * (sem ela, vale o tamanho aldeia/vila/cidade das opções).
   */
  population?: number;
  /** Vocação da cidade: decide as construções próprias dela. */
  sector?: Sector;
  /** Maravilha do mundo que fica nesta cidade. */
  wonder?: Wonder;
}

/** Jeito de construir de cada lugar: muda forma, tamanho e cor das casas. */
export type ArchStyle =
  | "moderno"
  | "temperado"
  | "deserto"
  | "tropical"
  | "frio"
  | "neve"
  | "montanha"
  | "nomade"
  | "caca";

export const ARCH_STYLES: Record<ArchStyle, string> = {
  moderno: "Cidade moderna: ruas em grade, prédios de concreto e casas nos bairros",
  temperado: "Casas de telha, sobrados no centro",
  deserto: "Adobe, terraços e casas de pátio",
  tropical: "Palha, cabanas redondas e varandas",
  frio: "Madeira escura, telhados íngremes e casas compridas",
  neve: "Telhados cobertos de neve",
  montanha: "Pedra e ardósia",
  nomade: "Tendas e iurtas",
  caca: "Cabanas e casas compridas de casca",
};

/** Forma do telhado vista de cima. */
export type Roof = "duas-aguas" | "quatro-aguas" | "plano" | "patio" | "redondo" | "tenda";

export const MAP_SIZES: { value: MapSize; label: string }[] = [
  { value: "aldeia", label: "Aldeia" },
  { value: "vila", label: "Vila" },
  { value: "cidade", label: "Cidade" },
];

export function defaultMapOptions(seed: number): MapOptions {
  return { seed: seed >>> 0, size: "vila", road: true, river: true, fields: true };
}

/** Opções para gravar: sem a geografia (ela é recalculada do mapa-múndi). */
export function serializeMapOptions(o: MapOptions): string {
  const { geo: _geo, ...rest } = o;
  void _geo;
  return JSON.stringify(rest);
}

/** Lê as opções gravadas (texto JSON); qualquer coisa estranha vira null. */
export function parseMapOptions(raw: string | undefined): MapOptions | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<MapOptions>;
    if (typeof o.seed !== "number" || !Number.isFinite(o.seed)) return null;
    return {
      seed: o.seed >>> 0,
      size: MAP_SIZES.some((s) => s.value === o.size) ? o.size! : "vila",
      road: o.road !== false,
      river: o.river !== false,
      fields: o.fields !== false,
      walls: o.walls === true,
      citadel: o.citadel === true,
      plaza: o.plaza === true,
      temple: o.temple === true,
      shanty: o.shanty === true,
    };
  } catch {
    return null;
  }
}

export interface Road {
  points: Pt[];
  width: number;
  main: boolean;
  kind?: "estrada" | "rua" | "caminho";
  name?: string;
  /** Estrada do mapa: as pontas não se mexem quando o centro muda de lugar. */
  fixed?: boolean;
}

export interface Building {
  corners: Pt[];
  center: Pt;
  /** Andares (1 a 3), para a vista de rua. */
  floors: number;
  /** Índice de tom da parede/telhado (0 a 3). */
  tone: number;
  /** Prédio especial (desenhado diferente). */
  kind?: "templo" | "armazem";
  /** Forma do telhado (sem ela, duas águas). */
  roof?: Roof;
  /** Modelo desenhado no mapa (tendas e cabanas redondas não têm). */
  model?: BuildingModel;
  /** A porta e onde o caminho dela chega na via. */
  entry?: { door: Pt; street: Pt };
  /** Bairro (índice em `districts`). */
  district?: number;
  /** Endereço já definido (nas metrópoles; nas outras ele sai das ruas). */
  address?: { street: string; number: number; district: string };
}

export interface District {
  kind: DistrictKind;
  name: string;
  /** Onde o nome é escrito. */
  at: Pt;
}

export interface Dock {
  /** O cais: retângulo da margem para dentro da água. */
  pier: Pt[];
  boats: { x: number; y: number; angle: number; len: number }[];
}

export interface Field {
  corners: Pt[];
  angle: number;
}

export interface Tree {
  x: number;
  y: number;
  r: number;
}

export interface VillageMap {
  width: number;
  height: number;
  center: Pt;
  roads: Road[];
  /** Trechos de via sobre a água. */
  bridges: Bridge[];
  river: { points: Pt[]; width: number } | null;
  buildings: Building[];
  fields: Field[];
  trees: Tree[];
  /** Muralha: polígono fechado em volta do centro (torres nos vértices). */
  wall: Pt[] | null;
  /** Cidadela: quadrado murado perto do centro. */
  citadel: Pt[] | null;
  /** Praça: círculo livre no centro. */
  plaza: { x: number; y: number; r: number } | null;
  /** Mar ou lago (polígono) e a linha da costa. */
  sea: { poly: Pt[]; coast: Pt[] } | null;
  /** Cor do chão (pelo bioma). */
  ground?: string;
  /** Época dos prédios (para as cores e a vista de rua). */
  era?: "atual";
  /** Estilo das construções. */
  style: ArchStyle;
  /** Cais do porto. */
  docks: Dock[];
  districts: District[];
  /** Portões da muralha (onde as vias passam). */
  gates: { x: number; y: number; width: number }[];
}

export const MAP_W = 640;
export const MAP_H = 400;

/** Cidade grande pede um desenho maior que o de sempre (`MAP_W` × `MAP_H`). */
export function townFrame(population?: number) {
  const scale = population ? Math.max(1, townRadius(population) / 115) : 1;
  return { scale, width: Math.round(MAP_W * scale), height: Math.round(MAP_H * scale) };
}

/** Uma linha que avança em `dir` com pequenas curvas, por `length`. */
function wander(rand: () => number, start: Pt, dir: number, length: number, step = 22): Pt[] {
  const pts: Pt[] = [start];
  let [x, y] = start;
  let a = dir;
  for (let d = 0; d < length; d += step) {
    a += (rand() - 0.5) * 0.45;
    // Puxa de volta para a direção original (a rua não dá meia-volta).
    a = dir + Math.max(-0.55, Math.min(0.55, a - dir));
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    pts.push([x, y]);
  }
  return smooth(pts, 2);
}

export function generateVillage(o: MapOptions, env?: PlanEnv): VillageMap {
  if (o.geo) return generateFromGeo(o, o.geo, env);
  const rand = rng(o.seed);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const W = MAP_W;
  const H = MAP_H;

  // Estrada principal: atravessa o mapa de um lado ao outro (ou é só uma rua no meio).
  const roads: Road[] = [];
  const mainY = between(H * 0.38, H * 0.62);
  const raw = o.road
    ? wander(rand, [-160, mainY], between(-0.12, 0.12), W + 320)
    : wander(rand, [W * 0.24, mainY], between(-0.15, 0.15), W * 0.52);
  // O centro do povoado fica no meio do mapa (a estrada é deslocada até ele).
  const c0 = along(raw, lineLength(raw) * between(0.45, 0.55))!.p;
  const shift: Pt = [
    W / 2 + between(-W * 0.06, W * 0.06) - c0[0],
    H / 2 + between(-H * 0.05, H * 0.05) - c0[1],
  ];
  const main = raw.map(([x, y]) => [x + shift[0], y + shift[1]] as Pt);
  roads.push({ points: main, width: o.road ? 8 : 5, main: true });
  const center: Pt = [c0[0] + shift[0], c0[1] + shift[1]];

  // Rio: de cima a baixo, passando perto do centro.
  let river: VillageMap["river"] = null;
  if (o.river) {
    const x0 = center[0] + between(-W * 0.3, W * 0.3);
    river = {
      points: wander(rand, [x0, -30], Math.PI / 2 + between(-0.25, 0.25), H + 60, 26),
      width: between(9, 14),
    };
  }

  return planTown({
    o,
    env,
    rand,
    treeRand: rand,
    width: W,
    height: H,
    center,
    roads,
    river,
    sea: null,
  });
}

/**
 * Mapa fiel ao mapa-múndi: o mar/lago fica do lado certo, o rio corre na direção
 * certa e as estradas saem para onde vão as da região. A geografia usa a semente
 * do lugar (fixa); casas, ruas e lavouras usam a semente das opções (sorteável).
 */
function generateFromGeo(o: MapOptions, g: VillageGeo, env?: PlanEnv): VillageMap {
  const geo = rng(g.seed);
  const lay = rng(o.seed);
  const gb = (a: number, b: number) => a + geo() * (b - a);
  // o mar, o rio e as estradas acompanham o tamanho do desenho
  const { scale: f, width: W, height: H } = townFrame(g.population);
  const center: Pt = [W / 2, H / 2];

  // Mar ou lago: a costa é uma linha ondulada perpendicular à direção da água.
  let sea: VillageMap["sea"] = null;
  if (g.coast !== null && g.coast !== undefined) {
    const a = g.coast;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const base = gb(42, 62) * f;
    const coast: Pt[] = [];
    let off = 0;
    for (let s = -520 * f; s <= 520 * f; s += 20) {
      off = Math.max(-18, Math.min(18, off + gb(-7, 7)));
      const d = base + off;
      coast.push([center[0] + dx * d - dy * s, center[1] + dy * d + dx * s]);
    }
    const smoothCoast = smooth(coast, 2);
    const far = 900 * f;
    const poly: Pt[] = [
      ...smoothCoast,
      [
        smoothCoast[smoothCoast.length - 1]![0] + dx * far,
        smoothCoast[smoothCoast.length - 1]![1] + dy * far,
      ],
      [smoothCoast[0]![0] + dx * far, smoothCoast[0]![1] + dy * far],
    ];
    sea = { poly, coast: smoothCoast };
  }
  const inSea = (p: Pt) => !!sea && insidePoly(p, sea.poly);

  // Rio: atravessa o mapa na direção em que corre, passando junto da cidade; termina no mar.
  let river: VillageMap["river"] = null;
  if (o.river && g.river !== null && g.river !== undefined) {
    // Passa junto da cidade: desce de um ponto ao lado do centro nos dois sentidos.
    // Se o mar fica para o lado em que o rio corre, ele vira para desaguar nele.
    let a = g.river;
    const c = g.coast;
    if (sea && c !== null && c !== undefined && Math.cos(a - c) > -0.2)
      a = Math.atan2(Math.sin(a) + Math.sin(c) * 1.5, Math.cos(a) + Math.cos(c) * 1.5);
    const lateral = gb(14, 30) * (geo() < 0.5 ? -1 : 1);
    const mid: Pt = [center[0] - Math.sin(a) * lateral, center[1] + Math.cos(a) * lateral];
    const down = wander(geo, mid, a, 480 * f, 26);
    const up = wander(geo, mid, a + Math.PI, 480 * f, 26).reverse();
    let pts = [...up.slice(0, -1), ...down];
    if (sea) {
      // Nasce em terra e termina um pouco dentro da água (a foz se funde a ela).
      const s = pts.findIndex((p) => !inSea(p));
      pts = s > 0 ? pts.slice(s) : pts;
      const k = pts.findIndex((p) => inSea(p));
      if (k > 0) pts = pts.slice(0, k + 1);
    }
    river = { points: pts, width: gb(9, 14) };
  }

  // Estradas da região: saem do centro na direção real de cada uma (nunca para o mar).
  const roads: Road[] = [];
  const dirs = (o.road ? (g.roads ?? []) : []).filter((a) => {
    if (!sea) return true;
    const p: Pt = [center[0] + Math.cos(a) * 60, center[1] + Math.sin(a) * 60];
    return !inSea(p);
  });
  // as estradas do mapa-múndi, pelo traçado delas; sem traçado, pela direção
  const paths = o.road ? (g.paths ?? []) : [];
  paths.forEach(({ points: path, width }, k) => {
    // até um pouco além das bordas do desenho
    const cut = path.findIndex((p) => Math.hypot(p[0] - center[0], p[1] - center[1]) > W * 0.8);
    // um vértice a cada poucos passos, como o das ruas traçadas aqui
    const line = smooth(cut > 0 ? path.slice(0, cut + 1) : path, 2);
    const long = lineLength(line);
    let pts: Pt[] = [];
    for (let at = 0; at < long; at += 22) pts.push(along(line, at)!.p);
    pts.push(line[line.length - 1]!);
    if (sea) {
      const wet = pts.findIndex((p) => inSea(p));
      if (wet > 0) pts = pts.slice(0, wet);
    }
    if (pts.length > 1) roads.push({ points: pts, width, main: k === 0, fixed: true });
  });
  // no fim de uma estrada, a rua principal segue um pouco para o outro lado
  if (roads.length === 1 && roads[0]!.fixed) {
    const [bx, by] = roads[0]!.points[Math.min(3, roads[0]!.points.length - 1)]!;
    const back = Math.atan2(center[1] - by, center[0] - bx);
    let pts = wander(geo, center, back, 200 * f, 22);
    if (sea) {
      const cut = pts.findIndex((p) => inSea(p));
      if (cut > 0) pts = pts.slice(0, cut);
    }
    if (pts.length > 1) roads.push({ points: pts, width: 6, main: false });
  }
  dirs.forEach((a, k) => {
    if (paths.length) return;
    let pts = wander(geo, center, a, 420 * f, 22);
    if (sea) {
      const cut = pts.findIndex((p) => inSea(p));
      if (cut > 0) pts = pts.slice(0, cut);
    }
    roads.push({ points: pts, width: k === 0 ? 8 : 6, main: k === 0 });
  });
  // Sem estrada regional: uma rua local cruzando o centro (sorteada a cada geração).
  const lb = (x: number, y: number) => x + lay() * (y - x);
  if (!roads.length) {
    const a =
      sea && g.coast !== null && g.coast !== undefined ? g.coast + Math.PI / 2 : lb(-0.5, 0.5);
    const start: Pt = [center[0] - Math.cos(a) * 130 * f, center[1] - Math.sin(a) * 130 * f];
    let pts = wander(lay, start, a, 260 * f, 20);
    if (sea) pts = pts.filter((p) => !inSea(p));
    if (pts.length > 1) roads.push({ points: pts, width: 5, main: true });
  }
  return planTown({
    o,
    g,
    env,
    rand: lay,
    treeRand: geo,
    width: W,
    height: H,
    center,
    roads,
    river,
    sea,
  });
}
