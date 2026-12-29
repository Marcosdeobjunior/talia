/* Nomes das vias e dos bairros de uma cidade (fixos pela semente do lugar). */

const STREETS =
  "das Flores|do Mercado|dos Ferreiros|do Poço|da Fonte|das Oliveiras|do Moinho|dos Tecelões|da Torre|do Carvalho|dos Oleiros|do Sol|da Lua|das Pedras|dos Pescadores|das Amoreiras|do Sino|dos Ourives|do Arco|das Laranjeiras|do Orvalho|dos Cavaleiros|da Colina|do Vento|das Lanternas|dos Sapateiros|da Aurora|do Leão|dos Cedros|das Garças|do Salgueiro|dos Viajantes|da Neblina|do Cristal|das Abelhas|do Bosque|dos Lírios|das Parreiras|do Ferrolho|da Estrela".split(
    "|",
  );
const SUFFIXES = ["", " de Cima", " de Baixo", " Nova", " Velha", " do Alto"];

export type DistrictKind =
  "centro" | "comercial" | "residencial" | "industrial" | "porto" | "rural";

const DISTRICTS: Record<DistrictKind, [fantasy: string, modern: string]> = {
  centro: ["Centro", "Centro"],
  comercial: ["Mercado Velho|Bairro das Trocas|Feira Grande", "Zona Comercial|Distrito Financeiro"],
  residencial: [
    "Alto do Carvalho|Vila Nova|Jardim das Acácias|Boa Vista|Santa Luz|Cidade Baixa|Morro Alto|Bela Fonte|Cerejeiras|Três Poços|Recanto do Sol",
    "Jardim América|Vila Nova|Boa Vista|Parque das Acácias|Alto da Colina|Santa Luz|Bela Vista|Vila Operária|Jardim Europa|Primavera",
  ],
  industrial: ["Bairro dos Ofícios|Vila das Forjas|Fornalhas", "Distrito Industrial|Polo Norte"],
  porto: ["Porto Velho|Ribeira|Cais do Sal", "Zona Portuária|Cais"],
  rural: ["Várzea|Campos de Cima|Sítios Novos|Roçado", "Zona Rural|Chácaras"],
};

/** O nome de uma rua qualquer, sempre o mesmo para o mesmo número. */
export const streetName = (n: number, prefix: "Rua" | "Travessa") =>
  `${prefix} ${STREETS[n % STREETS.length]!}${SUFFIXES[(n >>> 9) % SUFFIXES.length]!}`;

const AREAS = "Vila|Jardim|Parque|Alto|Recanto|Chácara|Morro|Várzea".split("|");

/** Um nome de bairro para cada número, sem repetir antes de algumas centenas. */
export const areaName = (n: number) => {
  const all = AREAS.length * STREETS.length;
  // o passo é primo com o total: passa por todas as combinações antes de repetir
  const k = (((n * 77) % all) + all) % all;
  return `${AREAS[k % AREAS.length]!} ${STREETS[Math.floor(k / AREAS.length)]!}`;
};

export function townNames(rand: () => number, era?: "atual") {
  const shuffle = <T>(list: T[]) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  };
  const pool = shuffle([...STREETS]);
  const used = new Set<string>();
  let next = 0;
  const unique = (name: () => string) => {
    let n = name();
    for (let k = 2; used.has(n); k++) n = k < 20 ? name() : `${name()} ${k}`;
    used.add(n);
    return n;
  };
  const streetPart = () => {
    const i = next++;
    return pool[i % pool.length]! + SUFFIXES[Math.floor(i / pool.length) % SUFFIXES.length]!;
  };
  return {
    /** Via principal da cidade. */
    main: () => unique(() => (era ? "Avenida Central" : `Rua Real ${streetPart()}`)),
    road: (direction: string) => {
      let first = true;
      return unique(() => {
        const part = first ? `do ${direction}` : streetPart();
        first = false;
        return `${era ? "Avenida" : "Estrada"} ${part}`;
      });
    },
    street: (prefix: "Rua" | "Travessa" | "Caminho") => unique(() => `${prefix} ${streetPart()}`),
    district: (kind: DistrictKind) => {
      const list = shuffle(DISTRICTS[kind][era ? 1 : 0].split("|"));
      let k = 0;
      return unique(() => list[k++ % list.length]!);
    },
  };
}
