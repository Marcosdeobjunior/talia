/*
 * O que há num ponto da cidade desenhada: uma construção ou uma rua, com o
 * nome que a ficha dela leva no Mundo.
 */
import { modelLabel, type BuildingModel } from "./buildingModels";
import { distToPolyline, insidePoly, type Pt } from "./geom";
import type { Building, VillageMap } from "./village";

export interface Place {
  kind: "construcao" | "rua";
  /** Nome da ficha (único dentro da cidade). */
  title: string;
  tipo: string;
  description: string;
}

/** Os modelos que o mapa não nomeia. */
const NAMES: Partial<Record<BuildingModel, string>> = {
  terrea: "Casa térrea",
  geminada: "Casa geminada",
  sobrado: "Sobrado",
  "em-l": "Casa em L",
  patio: "Casa de pátio",
  "quatro-aguas": "Casa de quatro águas",
  comprida: "Casa comprida",
  chale: "Chalé",
  casarao: "Casarão",
  predio: "Prédio",
  loja: "Loja",
  padaria: "Padaria",
  taverna: "Taverna",
  ferraria: "Ferraria",
  fazenda: "Casa de fazenda",
  celeiro: "Celeiro",
  oficina: "Oficina",
  galpao: "Galpão",
  rejeito: "Depósito de rejeitos",
  toras: "Pátio de toras",
  secadouro: "Secadouro",
};

function typeOf(b: Building, era: VillageMap["era"]): string {
  if (b.model) return modelLabel(b.model, era) ?? NAMES[b.model] ?? "Construção";
  return b.kind === "templo" ? "Templo" : b.kind === "armazem" ? "Armazém" : "Moradia";
}

/** A rua de cada porta e o número dela: pares de um lado, ímpares do outro. */
function addresses(v: VillageMap): Map<Building, { street: string; number: number }> {
  const sides = new Map<string, { b: Building; at: number; street: string }[]>();
  for (const b of v.buildings) {
    const spot = b.entry?.street ?? b.center;
    let best = { d: Infinity, street: "", at: 0, side: 0 };
    for (const r of v.roads) {
      if (!r.name) continue;
      let walked = 0;
      for (let i = 1; i < r.points.length; i++) {
        const [ax, ay] = r.points[i - 1]!;
        const [bx, by] = r.points[i]!;
        const long = Math.hypot(bx - ax, by - ay);
        const t = long
          ? Math.max(
              0,
              Math.min(1, ((spot[0] - ax) * (bx - ax) + (spot[1] - ay) * (by - ay)) / long ** 2),
            )
          : 0;
        const d = Math.hypot(spot[0] - ax - (bx - ax) * t, spot[1] - ay - (by - ay) * t);
        if (d < best.d) {
          const left = (bx - ax) * (b.center[1] - ay) - (by - ay) * (b.center[0] - ax) < 0;
          best = { d, street: r.name, at: walked + t * long, side: left ? 1 : 0 };
        }
        walked += long;
      }
    }
    const key = `${best.street}|${best.side}`;
    const list = sides.get(key) ?? sides.set(key, []).get(key)!;
    list.push({ b, at: best.at, street: best.street });
  }
  const out = new Map<Building, { street: string; number: number }>();
  for (const [key, list] of sides) {
    const first = key.endsWith("|1") ? 1 : 2;
    list
      .sort((a, b) => a.at - b.at)
      .forEach((e, i) => out.set(e.b, { street: e.street, number: first + 2 * i }));
  }
  return out;
}

const found = new WeakMap<VillageMap, ReturnType<typeof addresses>>();

export function placeAt(v: VillageMap, at: Pt, city: string): Place | null {
  const building = v.buildings.find((b) => insidePoly(at, b.corners));
  if (building) {
    let all = found.get(v);
    if (!all && !building.address) found.set(v, (all = addresses(v)));
    const { street, number } = building.address ?? all!.get(building)!;
    const tipo = typeOf(building, v.era);
    const address = street ? `${street} ${number}` : `nº ${number}`;
    const district = v.districts[building.district ?? 0]?.name;
    // numa metrópole o nome da rua se repete: o bairro entra no título
    const where = building.address ? `${building.address.district}, ${city}` : city;
    return {
      kind: "construcao",
      title: `${tipo}, ${address} (${where})`,
      tipo,
      description: [address, district, city].filter(Boolean).join(" · "),
    };
  }
  const road = v.roads.find((r) => r.name && distToPolyline(at, r.points) <= r.width / 2 + 1.5);
  if (!road) return null;
  return {
    kind: "rua",
    title: `${road.name} (${city})`,
    tipo: "Rua",
    description: `${road.name} · ${city}`,
  };
}
