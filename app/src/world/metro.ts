/*
 * A metrópole: uma cidade em escala real (13 milhões ≈ São Paulo), com bairros
 * de malhas próprias, avenidas e anéis. São centenas de milhares de construções,
 * então o plano guarda só o esqueleto e cada quarteirão é montado quando alguém
 * olha para ele, sempre igual pela semente. As coordenadas partem do centro, nas
 * unidades do desenho das cidades (2 m).
 */
import { bridgesOf, type Bridge } from "./bridges";
import type { BuildingModel, Wonder } from "./buildingModels";
import type { Sector } from "./economy";
import { distToSegment, rng, smooth, type Pt } from "./geom";
import { areaName, streetName, townNames, type DistrictKind } from "./townNames";
import { townRadius } from "./townPlan";
import type { ArchStyle, Building, Field, Road, Tree, VillageMap } from "./village";

/** A partir daqui a cidade é uma metrópole (o desenho comum já não cresce). */
export const METRO_FROM = 300_000;

/** Raio da área construída: emenda na cidade grande e chega ao real nos milhões. */
export const metroRadius = (population: number) =>
  townRadius(METRO_FROM) * (Math.min(40e6, population) / METRO_FROM) ** 0.82;

/** Metade do lado do quadrado que contém a metrópole inteira. */
export const metroHalf = (population: number) => metroRadius(population) * 1.45;

export interface MetroInput {
  seed: number;
  population: number;
  era?: "atual";
  style?: ArchStyle;
  /** Estradas do mapa que chegam, do centro para fora. */
  paths?: { points: Pt[]; width: number }[];
  /** Água do mapa. */
  wet?: (p: Pt) => boolean;
  walls?: boolean;
  citadel?: boolean;
  sector?: Sector;
  wonder?: Wonder;
}

export interface Borough {
  x: number;
  y: number;
  kind: DistrictKind;
  name: string;
  /** Giro da malha de ruas do bairro. */
  angle: number;
}

interface Landmark {
  at: Pt;
  model: BuildingModel;
}

export interface Metro {
  seed: number;
  population: number;
  era?: "atual";
  style: ArchStyle;
  radius: number;
  /** Metade do lado do quadrado que contém tudo. */
  half: number;
  districts: Borough[];
  avenues: Road[];
  bridges: Bridge[];
  parks: { x: number; y: number; r: number }[];
  landmarks: Landmark[];
  /** Muralha do centro antigo (fantasia). */
  wall: Pt[] | null;
  /** Pontos da muralha que caem na água (ali não há muro). */
  breaches: Pt[];
  citadel: Pt[] | null;
  wet: (p: Pt) => boolean;
  /** Distância ao centro em relação à borda da cidade naquela direção (1 = borda). */
  urban: (x: number, y: number) => number;
  /** O bairro mais perto de um ponto. */
  owner: (x: number, y: number) => number;
  /** 0 (periferia) a 1 (arranha-céus). */
  density: (x: number, y: number) => number;
  /** A menos de `margin` da borda de uma avenida. */
  nearAvenue: (x: number, y: number, margin: number) => boolean;
  /** Lado da quadrícula dos bairros. */
  spacing: number;
}

/** Quarteirão e rua, em unidades: 168 × 80 m, ruas de 16 m. */
export const BLOCK = { w: 84, h: 40, street: 8 };
const PITCH_X = BLOCK.w + BLOCK.street;
const PITCH_Y = BLOCK.h + BLOCK.street;

const hash = (...n: number[]) =>
  n.reduce((h, v) => Math.imul(h ^ (v | 0), 0x9e3779b1) >>> 0, 0x811c9dc5);

/** A maior travessia de água que uma via faz numa ponte. */
const CROSSING = 240;

/** A via partida onde a água é larga demais para uma ponte. */
function dryRuns(points: Pt[], wet: (p: Pt) => boolean): Pt[][] {
  const STEP = 20;
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  let water: Pt[] = [];
  /** O último ponto seco visto: a via chega até a margem. */
  let shore: Pt | null = null;
  const close = () => {
    if (run.length > 1) runs.push(run);
    run = [];
  };
  for (let i = 0; i < points.length; i++) {
    const b = points[i]!;
    const a = points[i - 1] ?? b;
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP));
    for (let k = i ? 1 : steps; k <= steps; k++) {
      // só os vértices originais e as margens ficam na via
      let keep = k === steps;
      const p: Pt = keep
        ? b
        : [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
      if (wet(p)) {
        if (!water.length && shore && run.length && run[run.length - 1] !== shore) run.push(shore);
        water.push(p);
        continue;
      }
      if (water.length) {
        // água estreita vira ponte; água larga interrompe a via
        if (water.length * STEP <= CROSSING && run.length) run.push(...water);
        else {
          close();
          keep = true;
        }
        water = [];
      }
      if (keep) run.push(p);
      shore = p;
    }
  }
  close();
  return runs;
}

export function planMetro(o: MetroInput): Metro {
  const rand = rng((o.seed ^ 0x3e7120) >>> 0);
  const between = (a: number, b: number) => a + rand() * (b - a);
  const R = metroRadius(o.population);
  const half = metroHalf(o.population);
  const wet = o.wet ?? (() => false);
  const names = townNames(rng((o.seed ^ 0x7a3e) >>> 0), o.era);
  const turn = between(0, Math.PI * 2);

  // a mancha é irregular e se estica ao longo das estradas
  const waves = [2, 3, 5].map((k) => ({ k, a: between(0.04, 0.1), p: between(0, 7) }));
  const arms = (o.paths ?? []).map((p) => {
    const far = p.points[p.points.length - 1]!;
    return Math.atan2(far[1], far[0]);
  });
  const limit = (angle: number) => {
    let k = 1;
    for (const w of waves) k += w.a * Math.sin(angle * w.k + w.p);
    for (const a of arms) {
      const d = Math.atan2(Math.sin(angle - a), Math.cos(angle - a));
      k += 0.16 * Math.exp(-((d / 0.3) ** 2));
    }
    return R * Math.min(1.28, k);
  };
  const urban = (x: number, y: number) => Math.hypot(x, y) / limit(Math.atan2(y, x));

  const subs: Pt[] = [];
  const count = Math.max(1, Math.min(8, Math.round(o.population / 1.6e6)));
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * Math.PI * 2 + between(-0.3, 0.3);
    const r = R * between(0.38, 0.7);
    subs.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const density = (x: number, y: number) => {
    let d = 1 - Math.hypot(x, y) / (R * 0.45);
    for (const [cx, cy] of subs)
      d = Math.max(d, 0.75 * (1 - Math.hypot(x - cx, y - cy) / (R * 0.14)));
    return Math.max(0, Math.min(1, d));
  };

  /* ---------- Bairros ---------- */
  const S = Math.max(240, Math.min(1700, R / 5));
  const industry = [turn + between(0.4, 1.2), turn + between(3, 4)];
  const districts: Borough[] = [];
  const cells = new Map<string, number[]>();
  const reach = Math.ceil((R * 1.3) / S);
  const base = between(-0.4, 0.4);
  const firstName = Math.floor(between(0, 4000));
  for (let gy = -reach; gy <= reach; gy++)
    for (let gx = -reach; gx <= reach; gx++) {
      const x = gx * S + (gx || gy ? between(-0.45, 0.45) * S : 0);
      const y = gy * S + (gx || gy ? between(-0.45, 0.45) * S : 0);
      if (urban(x, y) > 1.12) continue;
      const far = Math.hypot(x, y) / R;
      const angle = Math.atan2(y, x);
      const works = industry.some(
        (a) => Math.abs(Math.atan2(Math.sin(angle - a), Math.cos(angle - a))) < 0.28,
      );
      const kind: DistrictKind =
        !gx && !gy
          ? "centro"
          : far > 0.92
            ? "rural"
            : works && far > 0.4
              ? "industrial"
              : rand() < (far < 0.3 ? 0.55 : 0.1)
                ? "comercial"
                : "residencial";
      const i =
        districts.push({
          x,
          y,
          kind,
          name: kind === "centro" ? "Centro" : areaName(firstName + districts.length),
          angle: far < 0.2 ? base : between(-Math.PI / 4, Math.PI / 4),
        }) - 1;
      const key = `${Math.floor(x / S)},${Math.floor(y / S)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(i);
    }
  // os bairros candidatos de cada quadrícula, juntados uma vez só
  const around = new Map<number, number[]>();
  // as divisas serpenteiam, como as de bairros de verdade
  const bend = [between(0, 7), between(0, 7), between(0, 7), between(0, 7)];
  const wave = (v: number, a: number, b: number) =>
    S * (0.16 * Math.sin((v / S) * 2.3 + a) + 0.09 * Math.sin((v / S) * 4.9 + b));
  const owner = (px: number, py: number) => {
    const x = px + wave(py, bend[0]!, bend[1]!);
    const y = py + wave(px, bend[2]!, bend[3]!);
    const cx = Math.floor(x / S);
    const cy = Math.floor(y / S);
    const key = cx * 100003 + cy;
    let near = around.get(key);
    if (!near) {
      near = [];
      for (let i = cx - 2; i <= cx + 2; i++)
        for (let j = cy - 2; j <= cy + 2; j++) near.push(...(cells.get(`${i},${j}`) ?? []));
      around.set(key, near);
    }
    let best = 0;
    let d = Infinity;
    for (const k of near) {
      const e = (districts[k]!.x - x) ** 2 + (districts[k]!.y - y) ** 2;
      if (e < d) {
        d = e;
        best = k;
      }
    }
    return best;
  };

  /* ---------- Avenidas e anéis ---------- */
  const avenues: Road[] = [];
  const spoke = (from: Pt, angle: number, length: number): Pt[] => {
    const pts: Pt[] = [from];
    let [x, y] = from;
    let a = angle;
    for (let d = 0; d < length; d += 90) {
      a = angle + Math.max(-0.35, Math.min(0.35, a - angle + between(-0.2, 0.2)));
      x += Math.cos(a) * 90;
      y += Math.sin(a) * 90;
      pts.push([x, y]);
    }
    return smooth(pts, 2);
  };
  const road = (points: Pt[], width: number, main: boolean, name: string) => {
    if (points.length > 1) avenues.push({ points, width, main, name, kind: "estrada" });
  };
  /** Uma via da própria cidade: não atravessa lago nem baía. */
  const push = (points: Pt[], width: number, main: boolean, name: string) => {
    for (const run of dryRuns(points, wet)) road(run, width, main, name);
  };
  const hub = Math.min(R * 0.09, 380);
  const onHub = (a: number): Pt => [Math.cos(a) * hub, Math.sin(a) * hub];
  const winds = "Leste|Sudeste|Sul|Sudoeste|Oeste|Noroeste|Norte|Nordeste".split("|");
  const compass = (a: number) => winds[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]!;
  const spokes = Math.max(5, Math.min(16, Math.round(R / 900) + 5));
  const taken = [...arms];
  (o.paths ?? []).forEach((p, i) => {
    // o traçado do mapa continua até o centro
    const out = p.points.filter(([x, y]) => Math.hypot(x, y) > hub * 1.2);
    if (!out.length) return;
    const points = smooth([onHub(Math.atan2(out[0]![1], out[0]![0])), ...out], 2);
    road(points, Math.max(18, p.width * 2.5), i === 0, names.road(compass(arms[i]!)));
  });
  for (let i = 0; i < spokes; i++) {
    const a = turn + (i / spokes) * Math.PI * 2 + between(-0.15, 0.15);
    if (taken.some((t) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t))) < 0.25)) continue;
    let pts = spoke(onHub(a), a, limit(a) - hub);
    const stop = pts.findIndex(([x, y]) => wet([x, y]) && urban(x, y) > 0.3);
    if (stop > 0) pts = pts.slice(0, stop + 8);
    push(pts, 18, i === 0, i === 0 ? names.main() : names.road(compass(a)));
  }
  // o anel da praça central
  push(
    Array.from({ length: 41 }, (_, i) => onHub(((i % 40) / 40) * Math.PI * 2)),
    14,
    false,
    o.era ? "Anel da Sé" : "Volta da Praça",
  );
  const rings = R > 2400 ? [0.18, 0.42, 0.72] : R > 800 ? [0.3, 0.7] : [0.55];
  rings.forEach((k, n) => {
    const around = Math.max(24, Math.round((R * k) / 120));
    const phase = between(0, 7);
    const pts: Pt[] = [];
    for (let i = 0; i <= around; i++) {
      const a = ((i % around) / around) * Math.PI * 2;
      const r = limit(a) * k * (1 + 0.05 * Math.sin(a * 4 + phase));
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    const last = n === rings.length - 1 && R > 2400;
    const ring = o.era
      ? ["Anel Viário Interno", "Marginal", "Rodoanel"]
      : ["Via do Cinturão", "Via das Muralhas Velhas", "Estrada de Fora"];
    push(smooth(pts, 2), last ? 26 : 14, false, ring[last ? 2 : Math.min(n, 1)]!);
  });
  // segmentos por quadrícula, para não medir contra todas as avenidas
  const CELL = 256;
  const segments = new Map<number, { a: Pt; b: Pt; half: number }[]>();
  for (const road of avenues)
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]!;
      const b = road.points[i]!;
      const s = { a, b, half: road.width / 2 };
      const pad = s.half + 80;
      for (
        let x = Math.floor((Math.min(a[0], b[0]) - pad) / CELL);
        x <= Math.floor((Math.max(a[0], b[0]) + pad) / CELL);
        x++
      )
        for (
          let y = Math.floor((Math.min(a[1], b[1]) - pad) / CELL);
          y <= Math.floor((Math.max(a[1], b[1]) + pad) / CELL);
          y++
        ) {
          const key = x * 100003 + y;
          (segments.get(key) ?? segments.set(key, []).get(key)!).push(s);
        }
    }
  const nearAvenue = (x: number, y: number, margin: number) =>
    !!segments
      .get(Math.floor(x / CELL) * 100003 + Math.floor(y / CELL))
      ?.some((s) => distToSegment([x, y], s.a, s.b) < s.half + margin);

  /* ---------- Parques, marcos e centro antigo ---------- */
  // a praça central
  const parks: Metro["parks"] = [{ x: 0, y: 0, r: hub * 0.3 }];
  for (let i = 0; i < Math.round(R / 500) + 2; i++) {
    const a = between(0, Math.PI * 2);
    const r = limit(a) * between(0.15, 0.85);
    parks.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      r: between(0.02, 0.04) * R + between(30, 90),
    });
  }
  const near = (r: number, a: number): Pt => [Math.cos(turn + a) * r, Math.sin(turn + a) * r];
  const core = Math.min(R * 0.1, 500);
  const landmarks: Landmark[] = [
    { at: near(core * 0.3, 0), model: "prefeitura" },
    { at: near(core * 0.6, 1.3), model: "catedral" },
    { at: near(core * 0.7, 2.4), model: "banco" },
    { at: near(core * 0.8, 3.5), model: "tribunal" },
    { at: near(core, 4.4), model: "museu" },
    { at: near(core * 1.3, 5.4), model: "estacao" },
  ];
  if (o.wonder) landmarks.unshift({ at: near(core * 1.1, 0.7), model: o.wonder });
  const own: Record<Sector, BuildingModel[]> = {
    agricultura: ["mercado", "silo"],
    pecuaria: ["curral", "estabulo"],
    pesca: ["peixaria", "estaleiro"],
    mineracao: ["mina", "fundicao"],
    madeira: ["serraria", "toras"],
    industria: ["fabrica", "fundicao"],
    comercio: ["bazar", "banco"],
    turismo: ["monumento", "hotel"],
    servicos: ["tribunal", "biblioteca"],
  };
  const extra: BuildingModel[] = [
    "universidade",
    "anfiteatro",
    "hospital",
    "mercado",
    ...(o.sector ? own[o.sector] : []),
  ];
  // um estádio, um hospital e uma escola grande por região
  for (let i = 0; i < count + 2; i++)
    extra.forEach((model, k) => {
      const a = between(0, Math.PI * 2);
      const r = limit(a) * between(0.2, 0.8);
      if ((i + k) % 2 === 0) landmarks.push({ at: [Math.cos(a) * r, Math.sin(a) * r], model });
    });

  const oldTown = Math.min(R * 0.14, 620);
  const wall = o.walls
    ? Array.from({ length: 40 }, (_, i): Pt => {
        const a = (i / 40) * Math.PI * 2;
        const r = oldTown * (1 + 0.07 * Math.sin(a * 5 + turn));
        return [Math.cos(a) * r, Math.sin(a) * r];
      })
    : null;
  // a cidadela procura terra firme em volta da cidade velha
  const keep = (turns: number): Pt[] => {
    const [cx, cy] = near(oldTown * (0.5 + Math.floor(turns / 12) * 0.4), 2 + (turns % 12) * 0.52);
    return [
      [cx - 60, cy - 60],
      [cx + 60, cy - 60],
      [cx + 60, cy + 60],
      [cx - 60, cy + 60],
    ];
  };
  const citadel = o.citadel
    ? (Array.from({ length: 72 }, (_, i) => keep(i)).find((c) => !c.some(wet)) ?? null)
    : null;
  // onde a muralha daria na água ela se abre
  const breaches: Pt[] = [];
  wall?.forEach((a, i) => {
    const b = wall[(i + 1) % wall.length]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
    for (let k = 0; k < steps; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps];
      if (wet(p)) breaches.push(p);
    }
  });

  return {
    seed: o.seed >>> 0,
    population: o.population,
    era: o.era,
    style: o.style ?? "temperado",
    radius: R,
    half,
    districts,
    avenues,
    bridges: bridgesOf(avenues, wet),
    parks,
    landmarks: landmarks.filter((l) => !wet(l.at)),
    wall,
    breaches,
    citadel,
    wet,
    urban,
    owner,
    density,
    nearAvenue,
    spacing: S,
  };
}

/* ---------- Quarteirões ---------- */

export type Zone = "torres" | "medio" | "casas" | "industria" | "campo" | "parque" | "marco";

export interface Block {
  district: number;
  /** Posição na malha do bairro (colunas e linhas). */
  i: number;
  j: number;
  /** Origem e tamanho na malha do bairro (um quarteirão da borda pode ser meio). */
  x: number;
  y: number;
  w: number;
  corners: Pt[];
  center: Pt;
  zone: Zone;
  landmark?: BuildingModel;
}

const place = (d: Borough, x: number, y: number): Pt => {
  const c = Math.cos(d.angle);
  const s = Math.sin(d.angle);
  return [d.x + x * c - y * s, d.y + x * s + y * c];
};
const toLocal = (d: Borough, [x, y]: Pt): Pt => {
  const c = Math.cos(d.angle);
  const s = Math.sin(d.angle);
  return [(x - d.x) * c + (y - d.y) * s, -(x - d.x) * s + (y - d.y) * c];
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Chama `each` para cada quarteirão que toca o retângulo. */
export function metroBlocks(m: Metro, box: Box, each: (b: Block) => void) {
  const S = m.spacing;
  // até onde a malha de um bairro pode ir
  const span = S * 1.15;
  const marks = new Map<number, Landmark[]>();
  for (const l of m.landmarks) {
    const k = m.owner(l.at[0], l.at[1]);
    (marks.get(k) ?? marks.set(k, []).get(k)!).push(l);
  }
  m.districts.forEach((d, k) => {
    if (
      d.x + span < box.x ||
      d.x - span > box.x + box.w ||
      d.y + span < box.y ||
      d.y - span > box.y + box.h
    )
      return;
    const corners = [
      [box.x, box.y],
      [box.x + box.w, box.y],
      [box.x + box.w, box.y + box.h],
      [box.x, box.y + box.h],
    ].map((p) => toLocal(d, p as Pt));
    const range = (axis: 0 | 1, pitch: number) => {
      const v = corners.map((p) => p[axis]);
      return [
        Math.floor(Math.max(-span, Math.min(...v)) / pitch) - 1,
        Math.floor(Math.min(span, Math.max(...v)) / pitch) + 1,
      ] as const;
    };
    const [i0, i1] = range(0, PITCH_X);
    const [j0, j1] = range(1, PITCH_Y);
    const here = (marks.get(k) ?? []).map((l) => ({ ...l, local: toLocal(d, l.at) }));
    const mine = (x: number, y: number, w: number) =>
      (
        [
          [x + 1, y + 1],
          [x + w - 1, y + 1],
          [x + w - 1, y + BLOCK.h - 1],
          [x + 1, y + BLOCK.h - 1],
        ] as const
      ).every(([px, py]) => {
        const p = place(d, px, py);
        return m.owner(p[0], p[1]) === k && !m.wet(p);
      });
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * PITCH_X;
        const y = j * PITCH_Y;
        const center = place(d, x + BLOCK.w / 2, y + BLOCK.h / 2);
        if (
          center[0] < box.x - 60 ||
          center[0] > box.x + box.w + 60 ||
          center[1] < box.y - 60 ||
          center[1] > box.y + box.h + 60
        )
          continue;
        const u = m.urban(center[0], center[1]);
        if (u > 1.1) continue;
        // longe da divisa o quarteirão é do bairro sem precisar olhar os cantos
        const owned = m.owner(center[0], center[1]) === k;
        // na divisa dos bairros sobram metades e quartos de quarteirão
        const fits = (px: number, w: number): [number, number][] => {
          const mid = place(d, px + w / 2, y + BLOCK.h / 2);
          if (m.owner(mid[0], mid[1]) === k && mine(px, y, w)) return [[px, w]];
          return w > BLOCK.w / 4 ? [...fits(px, w / 2), ...fits(px + w / 2, w / 2)] : [];
        };
        const parts: [number, number][] =
          owned && mine(x, y, BLOCK.w) ? [[x, BLOCK.w]] : fits(x, BLOCK.w);
        for (const [px, w] of parts) {
          const c = place(d, px + w / 2, y + BLOCK.h / 2);
          const mark = here.find(
            (l) =>
              l.local[0] >= px - 4 &&
              l.local[0] < px + w + 4 &&
              l.local[1] >= y - 4 &&
              l.local[1] < y + BLOCK.h + 4,
          );
          const dense = m.density(c[0], c[1]);
          const pick = hash(m.seed, k, i, j) % 1000;
          const zone: Zone = mark
            ? "marco"
            : m.parks.some((p) => Math.hypot(c[0] - p.x, c[1] - p.y) < p.r) || pick < 18
              ? "parque"
              : u > 0.97 || (d.kind === "rural" && pick < 750)
                ? "campo"
                : d.kind === "industrial" && pick < 850
                  ? "industria"
                  : dense > 0.55 && pick < 900
                    ? "torres"
                    : dense > 0.18 || (d.kind === "comercial" && pick < 500)
                      ? "medio"
                      : "casas";
          each({
            district: k,
            i,
            j,
            x: px,
            y,
            w,
            center: c,
            zone,
            landmark: mark?.model,
            corners: [
              place(d, px, y),
              place(d, px + w, y),
              place(d, px + w, y + BLOCK.h),
              place(d, px, y + BLOCK.h),
            ],
          });
        }
      }
  });
}

/** Largura do lote em cada zona; são duas fileiras, uma para cada rua. */
const LOT: Partial<Record<Zone, number>> = { torres: 28, medio: 17, casas: 10.5, industria: 42 };

/** Um ponto em terra firme perto do centro, para chegar olhando ruas e não água. */
export function dryCenter(m: Metro): Pt {
  const around = [
    [0, 0],
    [150, 0],
    [-150, 0],
    [0, 150],
    [0, -150],
  ];
  for (let r = 0; r <= m.radius; r += 100) {
    const n = Math.max(1, Math.round(r / 60));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const p: Pt = [Math.cos(a) * r, Math.sin(a) * r];
      if (around.every(([dx, dy]) => !m.wet([p[0] + dx!, p[1] + dy!]))) return p;
    }
  }
  return [0, 0];
}

const whole = (m: Metro): Box => ({ x: -m.half, y: -m.half, w: m.half * 2, h: m.half * 2 });

/** Quantas construções a metrópole tem (sem montá-las). */
export function metroCount(m: Metro): number {
  let n = 0;
  metroBlocks(m, whole(m), (b) => {
    const lot = LOT[b.zone];
    if (lot) n += Math.floor(b.w / lot) * (b.zone === "industria" ? 1 : 2);
    else if (b.zone === "marco") n++;
  });
  return n;
}

/* ---------- Um trecho com tudo ---------- */

const SHOPFRONT: BuildingModel[] = ["loja", "padaria", "loja", "taverna", "loja"];

function lowHomes(style: ArchStyle, era?: "atual"): BuildingModel[] {
  if (era) return ["terrea", "geminada", "sobrado", "em-l", "quatro-aguas", "terrea", "geminada"];
  if (style === "deserto") return ["patio", "terrea", "geminada", "patio", "sobrado"];
  if (style === "frio" || style === "neve" || style === "montanha")
    return ["chale", "comprida", "sobrado", "geminada", "terrea"];
  return ["terrea", "geminada", "sobrado", "em-l", "quatro-aguas", "chale", "casarao"];
}

/**
 * O trecho da cidade dentro do retângulo, pronto para desenhar e clicar, com as
 * coordenadas a partir do canto dele.
 */
export function metroPiece(m: Metro, box: Box): VillageMap {
  const buildings: Building[] = [];
  const roads: Road[] = [];
  const trees: Tree[] = [];
  const fields: Field[] = [];
  const shift = ([x, y]: Pt): Pt => [x - box.x, y - box.y];
  const low = lowHomes(m.style, m.era);
  const tall: BuildingModel[] = m.era ? ["predio"] : ["predio", "casarao", "comprida", "sobrado"];
  const mid: BuildingModel[] = ["predio", "sobrado", "geminada", "quatro-aguas", "em-l", "sobrado"];
  metroBlocks(m, box, (block) => {
    const d = m.districts[block.district]!;
    const r = rng(hash(m.seed, block.district, block.i, block.j, block.x | 0));
    const between = (a: number, b: number) => a + r() * (b - a);
    const one = <T>(list: T[]) => list[Math.floor(r() * list.length)]!;
    const at = (x: number, y: number) => place(d, x, y);
    const { x, y, w } = block;
    const h = BLOCK.h;
    // as ruas do quarteirão: em cima e à esquerda (as outras são dos vizinhos)
    const lane = (from: Pt, to: Pt, name: string) =>
      roads.push({
        points: [shift(from), shift(to)],
        width: BLOCK.street,
        main: false,
        kind: "rua",
        name,
      });
    const half = BLOCK.street / 2;
    const across = (line: number) => streetName(hash(m.seed, block.district, 1, line), "Rua");
    const down = streetName(hash(m.seed, block.district, 2, block.i), "Travessa");
    lane(at(x - half, y - half), at(x + w + half, y - half), across(block.j));
    lane(at(x - half, y - half), at(x - half, y + h + half), down);

    const address = (cx: number, row: 0 | 1) => ({
      street: across(block.j + row),
      // ímpares de um lado da rua, pares do outro
      number: Math.floor((cx + m.spacing * 2) / 6) * 2 + (row ? 1 : 2),
      district: d.name,
    });
    const add = (
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      row: 0 | 1,
      model: BuildingModel,
      floors: number,
    ) => {
      const corners = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
      if (corners.some(([px, py]) => m.wet([px, py]) || m.nearAvenue(px, py, 1))) return;
      const cx = (x0 + x1) / 2;
      buildings.push({
        corners: corners.map(shift),
        center: shift(at(cx, (y0 + y1) / 2)),
        floors,
        tone: Math.floor(r() * 4),
        model,
        district: block.district,
        entry: {
          door: shift(at(cx, row ? y1 : y0)),
          street: shift(at(cx, row ? y + h + half : y - half)),
        },
        address: address(cx, row),
      });
    };

    if (block.zone === "parque") {
      for (let tx = x + 6; tx < x + w - 4; tx += 11)
        for (let ty = y + 6; ty < y + h - 4; ty += 11) {
          const p = shift(at(tx + between(-3, 3), ty + between(-3, 3)));
          if (!m.wet(at(tx, ty))) trees.push({ x: p[0], y: p[1], r: between(3.5, 6) });
        }
      return;
    }
    if (block.zone === "campo") {
      fields.push({ corners: block.corners.map(shift), angle: d.angle });
      if (r() < 0.18) add(x + 4, y + 4, x + 18, y + 15, 0, "fazenda", 1);
      return;
    }
    if (block.zone === "marco") {
      add(x + 3, y + 3, x + w - 3, y + h - 3, 0, block.landmark!, 3);
      return;
    }
    const lot = LOT[block.zone]!;
    const n = Math.floor(w / lot);
    const each = w / n;
    for (let k = 0; k < n; k++) {
      const x0 = x + k * each + 0.7;
      const x1 = x + (k + 1) * each - 0.7;
      if (block.zone === "industria") {
        add(
          x0 + 1,
          y + 3,
          x1 - 1,
          y + h - 3,
          0,
          one(["galpao", "galpao", "fabrica", "oficina", "tanques"]),
          2,
        );
        continue;
      }
      for (const row of [0, 1] as const) {
        const deep =
          block.zone === "casas" ? between(12, h / 2 - 2) : between(h / 2 - 5, h / 2 - 1.5);
        const y0 = row ? y + h - 1 - deep : y + 1;
        const corner = k === 0 || k === n - 1;
        let model: BuildingModel;
        let floors: number;
        if (block.zone === "torres") {
          model = one(tall);
          floors = m.era
            ? Math.round(between(8, 22) + 30 * m.density(...block.center) * r())
            : Math.round(between(3, 6));
        } else if (block.zone === "medio") {
          model = corner && r() < 0.4 ? one(SHOPFRONT) : one(mid);
          floors =
            model === "predio" ? Math.round(between(4, m.era ? 14 : 5)) : Math.round(between(2, 3));
        } else {
          model = r() < (corner ? 0.12 : 0.02) ? one(SHOPFRONT) : one(low);
          floors = r() < 0.7 ? 1 : 2;
        }
        add(x0, y0, x1, y0 + deep, row, model, floors);
        if (block.zone === "casas" && r() < 0.35) {
          const p = shift(at(x0 + each / 2, y + h / 2 + between(-2, 2)));
          trees.push({ x: p[0], y: p[1], r: between(1.8, 3.4) });
        }
      }
    }
  });
  const touches = (road: Road) => {
    const xs = road.points.map((p) => p[0]);
    const ys = road.points.map((p) => p[1]);
    return (
      Math.max(...xs) >= box.x - road.width &&
      Math.min(...xs) <= box.x + box.w + road.width &&
      Math.max(...ys) >= box.y - road.width &&
      Math.min(...ys) <= box.y + box.h + road.width
    );
  };
  // as avenidas por último: no clique elas valem mais que a rua do quarteirão
  roads.unshift(...m.avenues.filter(touches).map((a) => ({ ...a, points: a.points.map(shift) })));
  const local = (pts: Pt[] | null) => pts?.map(shift) ?? null;
  return {
    width: box.w,
    height: box.h,
    center: [-box.x, -box.y],
    roads,
    bridges: m.bridges.map((b) => ({ ...b, points: b.points.map(shift) })),
    river: null,
    buildings,
    fields,
    trees,
    wall: local(m.wall),
    citadel: local(m.citadel),
    plaza: null,
    sea: null,
    era: m.era,
    style: m.style,
    docks: [],
    districts: m.districts.map((d) => ({ kind: d.kind, name: d.name, at: shift([d.x, d.y]) })),
    gates: m.wall
      ? [
          ...m.breaches.map(([x, y]) => ({ x: x - box.x, y: y - box.y, width: 20 })),
          ...m.avenues.flatMap((a) =>
            a.points
              .filter((p, i) => {
                const q = a.points[i - 1];
                if (!q) return false;
                const r0 = Math.hypot(q[0], q[1]);
                const r1 = Math.hypot(p[0], p[1]);
                const edge = Math.hypot(...m.wall![0]!);
                return (r0 - edge) * (r1 - edge) <= 0;
              })
              .map((p) => ({ x: p[0] - box.x, y: p[1] - box.y, width: a.width + 10 })),
          ),
        ]
      : [],
  };
}
