/*
 * Os modelos de construção de uma cidade: 10 casas, os comércios e os prédios
 * públicos. O desenho de cada um fica em `ui/map/city/models.ts`.
 */

import type { Sector } from "./economy";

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

export const FARMHOUSE = "fazenda";

/** Construções das fazendas, da indústria, do comércio, do turismo e da administração. */
export const OTHERS = [
  "fazenda",
  "celeiro",
  "silo",
  "estufa",
  "curral",
  "estabulo",
  "oficina",
  "galpao",
  "fabrica",
  "tanques",
  "fundicao",
  "mina",
  "rejeito",
  "serraria",
  "toras",
  "bazar",
  "banco",
  "estacao",
  "peixaria",
  "secadouro",
  "estaleiro",
  "monumento",
  "hotel",
  "termas",
  "anfiteatro",
  "museu",
  "parque",
  "catedral",
  "tribunal",
  "universidade",
] as const;

/** As cinco maravilhas do mundo. */
export const WONDERS = ["colosso", "piramide", "jardins", "farol", "arena"] as const;
export type Wonder = (typeof WONDERS)[number];

export type BuildingModel =
  | (typeof HOMES)[number]
  | (typeof SHOPS)[number]
  | (typeof PUBLIC)[number]
  | (typeof OTHERS)[number]
  | Wonder;

/** O que a vocação de cada cidade constrói (uma entrada por prédio; repete se forem vários). */
export const SPECIALS: Record<Sector, readonly BuildingModel[]> = {
  agricultura: ["silo", "celeiro", "estufa", "silo", "celeiro", "estufa", "silo"],
  pecuaria: ["curral", "estabulo", "curral", "estabulo", "curral"],
  pesca: ["peixaria", "estaleiro", "secadouro", "secadouro", "peixaria"],
  mineracao: ["mina", "fundicao", "rejeito", "rejeito", "fundicao", "rejeito"],
  madeira: ["serraria", "toras", "toras", "serraria", "toras", "toras"],
  industria: ["fabrica", "tanques", "fabrica", "fabrica", "tanques", "fabrica"],
  comercio: ["bazar", "banco", "estacao", "galpao", "galpao", "galpao"],
  turismo: ["hotel", "monumento", "termas", "anfiteatro", "museu", "parque", "hotel"],
  servicos: ["catedral", "tribunal", "universidade", "banco"],
};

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
    silo: "Silo",
    estufa: "Estufa",
    curral: "Curral",
    estabulo: "Estábulo",
    fabrica: "Fábrica",
    tanques: "Reservatórios",
    fundicao: "Fundição",
    mina: "Mina",
    serraria: "Serraria",
    bazar: era ? "Centro comercial" : "Grande bazar",
    banco: era ? "Banco" : "Casa de câmbio",
    estacao: era ? "Estação" : "Posto das caravanas",
    peixaria: "Peixaria",
    estaleiro: "Estaleiro",
    monumento: "Monumento",
    hotel: era ? "Hotel" : "Grande estalagem",
    termas: era ? "Parque aquático" : "Termas",
    anfiteatro: era ? "Arena de shows" : "Anfiteatro",
    museu: "Museu",
    parque: era ? "Parque" : "Jardim público",
    catedral: "Catedral",
    tribunal: "Tribunal",
    universidade: era ? "Universidade" : "Academia",
    colosso: "Colosso",
    piramide: "Grande Pirâmide",
    jardins: "Jardins Suspensos",
    farol: "Farol Eterno",
    arena: "Grande Arena",
  };
  return names[model] ?? null;
}
