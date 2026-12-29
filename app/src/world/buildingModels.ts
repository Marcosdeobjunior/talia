/*
 * Os modelos de construção de uma cidade: 10 casas, os comércios e os prédios
 * públicos. O desenho de cada um fica em `ui/map/city/models.ts`.
 */

export const HOMES = [
  "terrea",
  "geminada",
  "sobrado",
  "em-l",
  "patio",
  "quatro-aguas",
  "comprida",
  "chale",
  "casarao",
  "predio",
] as const;

export const SHOPS = ["loja", "padaria", "taverna", "ferraria"] as const;

/** Prédios que há um de cada, a partir de um tamanho de cidade. */
export const PUBLIC = [
  "prefeitura",
  "mercado",
  "escola",
  "hospital",
  "biblioteca",
  "quartel",
  "torre",
  "moinho",
] as const;

export type BuildingModel =
  (typeof HOMES)[number] | (typeof SHOPS)[number] | (typeof PUBLIC)[number];

/** Nome para o mapa, só dos prédios que o mostram. */
export function modelLabel(model: BuildingModel, era?: "atual"): string | null {
  const names: Partial<Record<BuildingModel, string>> = {
    prefeitura: "Prefeitura",
    mercado: "Mercado",
    escola: "Escola",
    hospital: era ? "Hospital" : "Casa de cura",
    biblioteca: "Biblioteca",
    quartel: "Quartel",
    torre: era ? "Torre do relógio" : "Torre",
    moinho: "Moinho",
  };
  return names[model] ?? null;
}
