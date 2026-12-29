/*
 * O desenho de cada modelo de construção, visto de cima. A planta é feita de
 * partes retangulares dentro do lote (assim casas em L, com pátio etc. ficam com
 * silhueta própria), cada uma com seu telhado, e alguns detalhes por cima.
 */
import { HOMES, SHOPS, type BuildingModel } from "../../../world/buildingModels";
import type { Pt } from "../../../world/geom";
import type { ArchStyle, Building } from "../../../world/village";

/** Retângulo dentro do lote: início e tamanho, de 0 a 1 (y = 1 é a frente, na rua). */
type Part = readonly [x: number, y: number, w: number, d: number];
type Roof = "duas" | "quatro" | "plano" | "piramide" | "redondo";

interface Look {
  parts: readonly Part[];
  roof: Roof;
  /** Cores do telhado: no mundo de fantasia e no atual. */
  color: readonly [string, string];
  /** Detalhes por cima, em coordenadas do lote. */
  detail?: (p: Pen) => void;
  /** No modo Mapa, o lote inteiro é desenhado assim em vez de prédio. */
  flat?: boolean;
}

interface Pen {
  era?: "atual";
  rect(part: Part, color: string): void;
  /** Círculo com o raio medido no menor lado do lote. */
  dot(x: number, y: number, r: number, color: string): void;
  poly(points: readonly (readonly [number, number])[], color: string): void;
  line(from: [number, number], to: [number, number], width: number, color: string): void;
  ring(x: number, y: number, r: number, width: number, color: string): void;
}

const FULL: readonly Part[] = [[0, 0, 1, 1]];

const chimney = (x: number, y: number) => (p: Pen) => {
  p.rect([x, y, 0.1, 0.18], "#5b534c");
  p.rect([x + 0.02, y + 0.04, 0.06, 0.1], "#2b2724");
};

/** Fileira de colunas na frente. */
const colonnade = (y: number) => (p: Pen) => {
  p.rect([0.08, y, 0.84, 1 - y], "#ded6c2");
  for (let i = 0; i < 6; i++) p.dot(0.14 + i * 0.144, y + (1 - y) / 2, 0.04, "#9c9280");
};

/** Toldo listrado na frente da loja. */
const awning = (color: string) => (p: Pen) => {
  for (let i = 0; i < 6; i++) p.rect([i / 6, 0.84, 1 / 6, 0.22], i % 2 ? "#efe7d5" : color);
};

const LOOKS: Record<BuildingModel, Look> = {
  // 10 residências
  terrea: { parts: FULL, roof: "duas", color: ["#a2614a", "#b06a52"], detail: chimney(0.72, 0.18) },
  geminada: {
    parts: [
      [0, 0, 0.49, 1],
      [0.51, 0.08, 0.49, 0.92],
    ],
    roof: "duas",
    color: ["#8f5640", "#8c7a6c"],
  },
  sobrado: {
    parts: FULL,
    roof: "duas",
    color: ["#7c4734", "#9aa0a3"],
    detail: (p) => {
      p.rect([0.18, 0.62, 0.16, 0.24], "#d8c8a6");
      p.rect([0.62, 0.62, 0.16, 0.24], "#d8c8a6");
    },
  },
  "em-l": {
    parts: [
      [0, 0, 1, 0.52],
      [0, 0.52, 0.46, 0.48],
    ],
    roof: "duas",
    color: ["#ad7355", "#bd7d5e"],
    detail: (p) => p.dot(0.72, 0.76, 0.12, "#4f6b34"),
  },
  patio: {
    parts: [
      [0, 0, 1, 0.32],
      [0, 0.68, 1, 0.32],
      [0, 0.32, 0.28, 0.36],
      [0.72, 0.32, 0.28, 0.36],
    ],
    roof: "quatro",
    color: ["#b4805a", "#c9c2b4"],
    detail: (p) => p.dot(0.5, 0.5, 0.11, "#557038"),
  },
  "quatro-aguas": { parts: FULL, roof: "quatro", color: ["#8d6b55", "#7f858a"] },
  comprida: {
    parts: [[0, 0.18, 1, 0.64]],
    roof: "duas",
    color: ["#8a7248", "#a8866c"],
    detail: chimney(0.12, 0.34),
  },
  chale: {
    parts: [[0.14, 0, 0.72, 1]],
    roof: "piramide",
    color: ["#5f6f55", "#6f7d86"],
    detail: chimney(0.62, 0.16),
  },
  casarao: {
    parts: [
      [0.12, 0, 0.76, 0.82],
      [0, 0.14, 0.14, 0.54],
      [0.86, 0.14, 0.14, 0.54],
      [0.36, 0.82, 0.28, 0.18],
    ],
    roof: "quatro",
    color: ["#6d4a52", "#8d7f78"],
    detail: (p) => {
      chimney(0.22, 0.14)(p);
      chimney(0.68, 0.14)(p);
    },
  },
  predio: {
    parts: FULL,
    roof: "plano",
    color: ["#8c8377", "#b6b9b8"],
    detail: (p) => {
      p.rect([0.14, 0.18, 0.2, 0.3], "#6b6f73");
      p.rect([0.55, 0.5, 0.28, 0.24], "#7d8287");
    },
  },
  // comércios
  loja: {
    parts: [[0, 0, 1, 0.84]],
    roof: "plano",
    color: ["#96705a", "#bdb6a8"],
    detail: awning("#b03a2e"),
  },
  padaria: {
    parts: [[0, 0, 1, 0.84]],
    roof: "duas",
    color: ["#b98250", "#c08a58"],
    detail: (p) => {
      awning("#c9892c")(p);
      chimney(0.76, 0.12)(p);
    },
  },
  taverna: {
    parts: [
      [0, 0, 1, 0.66],
      [0.5, 0.66, 0.5, 0.34],
    ],
    roof: "duas",
    color: ["#5a3f34", "#6d5a50"],
    detail: (p) => {
      p.dot(0.14, 0.84, 0.09, "#d9b26a");
      p.dot(0.34, 0.86, 0.09, "#d9b26a");
    },
  },
  ferraria: {
    parts: [[0, 0, 0.64, 1]],
    roof: "duas",
    color: ["#4a4a4e", "#585d63"],
    detail: (p) => {
      p.rect([0.66, 0.2, 0.34, 0.66], "#3a332c");
      p.dot(0.82, 0.52, 0.11, "#e07a2c");
      p.dot(0.82, 0.52, 0.05, "#ffd27a");
    },
  },
  // prédios públicos
  prefeitura: {
    parts: [
      [0, 0, 1, 0.62],
      [0, 0.62, 0.22, 0.38],
      [0.78, 0.62, 0.22, 0.38],
      [0.38, 0.36, 0.24, 0.46],
    ],
    roof: "quatro",
    color: ["#4f6272", "#5a6f80"],
    detail: (p) => {
      p.dot(0.5, 0.6, 0.11, "#ece3cc");
      p.dot(0.5, 0.6, 0.03, "#33302b");
      p.rect([0.49, 0.86, 0.015, 0.14], "#3a2c1e");
      p.rect([0.505, 0.86, 0.11, 0.07], "#c0392b");
    },
  },
  mercado: {
    parts: [[0, 0, 1, 1]],
    roof: "plano",
    color: ["#b3a58a", "#c3bcae"],
    flat: true,
    detail: (p) => {
      const tents = ["#b03a2e", "#2e6f9e", "#c9892c", "#4c7a3f"];
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 4; col++) {
          const x = 0.05 + col * 0.24;
          const y = 0.07 + row * 0.31;
          p.rect([x + 0.02, y + 0.04, 0.18, 0.22], "rgba(10,10,10,.28)");
          p.rect([x, y, 0.18, 0.22], tents[(row + col) % 4]!);
          p.rect([x + 0.06, y, 0.06, 0.22], "rgba(255,255,255,.55)");
        }
    },
  },
  escola: {
    parts: [
      [0, 0, 1, 0.38],
      [0, 0.38, 0.24, 0.62],
      [0.76, 0.38, 0.24, 0.62],
    ],
    roof: "duas",
    color: ["#a8552f", "#c4733f"],
    detail: (p) => {
      p.rect([0.27, 0.42, 0.46, 0.55], "rgba(196,168,120,.85)");
      p.dot(0.5, 0.69, 0.1, "rgba(120,96,60,.8)");
    },
  },
  hospital: {
    parts: [
      [0.3, 0, 0.4, 1],
      [0, 0.3, 0.3, 0.4],
      [0.7, 0.3, 0.3, 0.4],
    ],
    roof: "plano",
    color: ["#d9d3c4", "#e6e8e8"],
    detail: (p) => {
      p.rect([0.45, 0.34, 0.1, 0.32], "#c0392b");
      p.rect([0.34, 0.45, 0.32, 0.1], "#c0392b");
    },
  },
  biblioteca: {
    parts: [[0, 0, 1, 0.82]],
    roof: "quatro",
    color: ["#53705c", "#6d8a80"],
    detail: (p) => {
      p.rect([0.08, 0.82, 0.84, 0.18], "#d8d0bc");
      for (let i = 0; i < 6; i++) p.dot(0.14 + i * 0.145, 0.91, 0.045, "#8f877a");
    },
  },
  quartel: {
    parts: [
      [0, 0, 1, 0.3],
      [0, 0.3, 0.18, 0.7],
      [0.82, 0.3, 0.18, 0.7],
    ],
    roof: "duas",
    color: ["#6a6258", "#77806a"],
    detail: (p) => {
      p.rect([0.2, 0.34, 0.6, 0.66], "rgba(150,128,92,.8)");
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 5; col++)
          p.dot(0.3 + col * 0.1, 0.55 + row * 0.2, 0.025, "#3c3a30");
    },
  },
  torre: {
    parts: [[0, 0, 1, 1]],
    roof: "piramide",
    color: ["#3f4c63", "#55606e"],
    detail: (p) => p.dot(0.5, 0.5, 0.12, "#e2c46a"),
  },
  moinho: {
    parts: [[0.18, 0.18, 0.64, 0.64]],
    roof: "redondo",
    color: ["#9a7b56", "#a58b66"],
    detail: (p) => {
      // as quatro pás, em cruz
      for (let i = -7; i <= 7; i++) {
        const t = i / 14;
        p.dot(0.5 + t, 0.5 + t, 0.05, "#e8dfc8");
        p.dot(0.5 + t, 0.5 - t, 0.05, "#e8dfc8");
      }
      p.dot(0.5, 0.5, 0.09, "#4a3a28");
    },
  },

  // fazendas
  fazenda: {
    parts: [
      [0, 0.1, 0.68, 0.72],
      [0.68, 0.3, 0.32, 0.52],
    ],
    roof: "duas",
    color: ["#a04a36", "#a86450"],
    detail: chimney(0.12, 0.22),
  },
  celeiro: {
    parts: FULL,
    roof: "duas",
    color: ["#8e3426", "#8d9296"],
    detail: (p) => {
      p.rect([0.36, 0.86, 0.28, 0.14], "#efe6d2");
      p.line([0.36, 0.86], [0.64, 1], 0.03, "#8e3426");
      p.line([0.64, 0.86], [0.36, 1], 0.03, "#8e3426");
    },
  },
  silo: {
    parts: [
      [0, 0.24, 0.5, 0.5],
      [0.5, 0.24, 0.5, 0.5],
    ],
    roof: "redondo",
    color: ["#8d9296", "#aeb4b8"],
  },
  estufa: {
    parts: [
      [0, 0, 0.31, 1],
      [0.345, 0, 0.31, 1],
      [0.69, 0, 0.31, 1],
    ],
    roof: "duas",
    color: ["#a9cfc6", "#c3e3dc"],
    detail: (p) => {
      for (let i = 1; i < 8; i++) p.line([0, i / 8], [1, i / 8], 0.015, "rgba(255,255,255,.6)");
    },
  },
  curral: {
    parts: FULL,
    roof: "plano",
    color: ["#9a7d54", "#9a7d54"],
    flat: true,
    detail: (p) => {
      p.rect([0, 0, 1, 1], "rgba(150,118,76,.9)");
      for (let i = 0; i <= 1.001; i += 0.5) {
        p.line([0, i], [1, i], 0.035, "#5b4128");
        p.line([i, 0], [i, 1], 0.035, "#5b4128");
      }
      const herd = [
        [0.14, 0.18],
        [0.3, 0.32],
        [0.2, 0.7],
        [0.36, 0.82],
        [0.62, 0.2],
        [0.78, 0.36],
        [0.68, 0.74],
        [0.86, 0.66],
      ];
      herd.forEach(([x, y], i) => {
        p.dot(x! + 0.02, y! + 0.03, 0.055, "rgba(0,0,0,.35)");
        p.dot(x!, y!, 0.055, i % 3 ? "#e9e2d4" : "#6b4a34");
        p.dot(x! + 0.05, y!, 0.028, i % 3 ? "#3c332a" : "#4a3020");
      });
    },
  },
  estabulo: {
    parts: [[0, 0, 1, 0.6]],
    roof: "duas",
    color: ["#7a5436", "#8c8478"],
    detail: (p) => {
      for (let i = 0; i <= 8; i++) p.line([i / 8, 0.62], [i / 8, 0.96], 0.03, "#5b4128");
      p.line([0, 0.96], [1, 0.96], 0.03, "#5b4128");
      p.dot(0.3, 0.8, 0.09, "#6b4a34");
      p.dot(0.66, 0.78, 0.09, "#3c2c20");
    },
  },
  // indústria
  oficina: {
    parts: [[0, 0, 1, 0.82]],
    roof: "duas",
    color: ["#7d6a58", "#858b90"],
    detail: (p) => {
      chimney(0.74, 0.12)(p);
      p.rect([0.08, 0.86, 0.18, 0.14], "#8a6a3e");
      p.rect([0.3, 0.88, 0.12, 0.1], "#6f5230");
    },
  },
  galpao: {
    parts: [[0, 0, 1, 0.9]],
    roof: "duas",
    color: ["#8c8176", "#a4abb1"],
    detail: (p) => {
      for (let i = 1; i < 9; i++) p.line([i / 9, 0], [i / 9, 0.9], 0.02, "rgba(0,0,0,.22)");
      p.rect([0.4, 0.82, 0.2, 0.08], "#3f3a34");
    },
  },
  fabrica: {
    parts: [
      [0, 0, 0.76, 0.78],
      [0, 0.78, 0.46, 0.22],
    ],
    roof: "plano",
    color: ["#8a7062", "#a6aaae"],
    detail: (p) => {
      for (let i = 0; i < 5; i++) {
        p.rect([0.03 + i * 0.145, 0.05, 0.07, 0.68], "rgba(190,215,225,.55)");
        p.rect([0.1 + i * 0.145, 0.05, 0.05, 0.68], "rgba(0,0,0,.22)");
      }
      for (const y of [0.2, 0.55]) {
        p.line([0.88, y], [1.04, y + 0.16], 0.09, "rgba(8,14,20,.3)");
        p.dot(0.88, y, 0.1, "#8d4a38");
        p.dot(0.88, y, 0.055, "#2b2320");
        p.dot(0.8, y - 0.09, 0.09, "rgba(225,225,225,.5)");
        p.dot(0.71, y - 0.14, 0.11, "rgba(225,225,225,.3)");
      }
    },
  },
  tanques: {
    parts: [
      [0, 0, 0.46, 0.46],
      [0.54, 0, 0.46, 0.46],
      [0.27, 0.54, 0.46, 0.46],
    ],
    roof: "redondo",
    color: ["#8f8d84", "#c3c8cc"],
    detail: (p) => p.line([0.23, 0.23], [0.77, 0.23], 0.04, "#5f5a50"),
  },
  fundicao: {
    parts: [[0, 0, 0.66, 0.84]],
    roof: "duas",
    color: ["#4c4440", "#5c6066"],
    detail: (p) => {
      p.rect([0.68, 0.14, 0.28, 0.5], "#4a3d34");
      p.dot(0.82, 0.3, 0.13, "#8d4a38");
      p.dot(0.82, 0.3, 0.07, "#ff8a2a");
      p.dot(0.8, 0.8, 0.12, "#3b3835");
      p.dot(0.9, 0.72, 0.08, "#4a4642");
    },
  },
  mina: {
    parts: FULL,
    roof: "plano",
    color: ["#6f6257", "#6f6257"],
    flat: true,
    detail: (p) => {
      p.dot(0.5, 0.36, 0.44, "rgba(116,102,88,.95)");
      p.dot(0.42, 0.3, 0.26, "rgba(142,128,112,.9)");
      p.dot(0.5, 0.46, 0.14, "#161210");
      p.line([0.46, 0.48], [0.46, 1], 0.02, "#4a3a2a");
      p.line([0.56, 0.48], [0.56, 1], 0.02, "#4a3a2a");
      for (let y = 0.56; y < 1; y += 0.07) p.line([0.43, y], [0.59, y], 0.015, "#6b5238");
      p.rect([0.45, 0.68, 0.12, 0.1], "#57524c");
      p.line([0.36, 0.5], [0.5, 0.3], 0.04, "#7a5a34");
      p.line([0.66, 0.5], [0.5, 0.3], 0.04, "#7a5a34");
    },
  },
  rejeito: {
    parts: FULL,
    roof: "plano",
    color: ["#8a8178", "#8a8178"],
    flat: true,
    detail: (p) => {
      for (const [x, y, r] of [
        [0.36, 0.42, 0.36],
        [0.66, 0.6, 0.3],
      ] as const) {
        p.dot(x + 0.06, y + 0.07, r, "rgba(8,14,20,.3)");
        p.dot(x, y, r, "#857a6e");
        p.dot(x - 0.04, y - 0.05, r * 0.66, "#9a8f82");
        p.dot(x - 0.08, y - 0.09, r * 0.3, "#b0a596");
      }
    },
  },
  serraria: {
    parts: [[0, 0, 0.6, 0.72]],
    roof: "duas",
    color: ["#7c5a38", "#7f8488"],
    detail: (p) => {
      chimney(0.08, 0.12)(p);
      for (let i = 0; i < 5; i++) {
        const y = 0.08 + i * 0.13;
        p.line([0.66, y], [0.97, y], 0.07, "#8b6236");
        p.dot(0.97, y, 0.035, "#d9b380");
      }
      p.rect([0.1, 0.8, 0.5, 0.16], "#c9a26c");
    },
  },
  toras: {
    parts: FULL,
    roof: "plano",
    color: ["#8b6236", "#8b6236"],
    flat: true,
    detail: (p) => {
      for (const x of [0.04, 0.54])
        for (let i = 0; i < 7; i++) {
          const y = 0.08 + i * 0.13;
          p.line([x + 0.02, y + 0.03], [x + 0.44, y + 0.03], 0.09, "rgba(8,14,20,.3)");
          p.line([x, y], [x + 0.42, y], 0.09, i % 2 ? "#8b6236" : "#9c7140");
          p.dot(x + 0.42, y, 0.045, "#dcb884");
        }
    },
  },
  // comércio e logística
  bazar: {
    parts: [
      [0, 0, 1, 0.24],
      [0, 0.76, 0.38, 0.24],
      [0.62, 0.76, 0.38, 0.24],
      [0, 0.24, 0.18, 0.52],
      [0.82, 0.24, 0.18, 0.52],
    ],
    roof: "quatro",
    color: ["#b5693a", "#b9b2a4"],
    detail: (p) => {
      p.rect([0.18, 0.24, 0.64, 0.52], "#cbb489");
      const tents = ["#b03a2e", "#2e6f9e", "#c9892c", "#4c7a3f", "#7a4a8a"];
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 4; col++)
          p.rect([0.22 + col * 0.15, 0.3 + row * 0.24, 0.1, 0.16], tents[(row * 4 + col) % 5]!);
      p.dot(0.5, 0.12, 0.09, "#d9b45a");
    },
  },
  banco: {
    parts: [[0, 0, 1, 0.82]],
    roof: "quatro",
    color: ["#b9ab8c", "#8f9cab"],
    detail: (p) => {
      colonnade(0.82)(p);
      p.dot(0.5, 0.41, 0.14, "#d9b45a");
      p.dot(0.5, 0.41, 0.07, "#f4dc8a");
    },
  },
  estacao: {
    parts: [[0.1, 0.2, 0.8, 0.5]],
    roof: "duas",
    color: ["#9a5a42", "#7f8a94"],
    detail: (p) => {
      p.rect([0, 0.72, 1, 0.1], "#b9ae98");
      if (p.era) {
        for (const y of [0.04, 0.12]) p.line([0, y], [1, y], 0.03, "#4a4742");
        for (let x = 0.03; x < 1; x += 0.05) p.line([x, 0.01], [x, 0.15], 0.02, "#6b5a46");
      } else
        for (let i = 0; i < 4; i++) {
          p.rect([0.08 + i * 0.23, 0.86, 0.14, 0.12], "#e4d8bd");
          p.dot(0.24 + i * 0.23, 0.92, 0.04, "#6b4a34");
        }
    },
  },
  peixaria: {
    parts: [[0, 0, 1, 0.78]],
    roof: "duas",
    color: ["#3f6f86", "#54839a"],
    detail: awning("#2e6f9e"),
  },
  secadouro: {
    parts: FULL,
    roof: "plano",
    color: ["#8a6a3e", "#8a6a3e"],
    flat: true,
    detail: (p) => {
      for (let row = 0; row < 4; row++) {
        const y = 0.14 + row * 0.24;
        p.line([0.04, y], [0.96, y], 0.04, "#6b4f30");
        for (let i = 0; i < 10; i++)
          p.line([0.1 + i * 0.09, y], [0.12 + i * 0.09, y + 0.1], 0.035, "#c4ccd0");
      }
    },
  },
  estaleiro: {
    parts: [[0, 0, 0.42, 1]],
    roof: "duas",
    color: ["#6f5236", "#80878c"],
    detail: (p) => {
      p.poly(
        [
          [0.72, 0.04],
          [0.9, 0.3],
          [0.88, 0.86],
          [0.56, 0.86],
          [0.54, 0.3],
        ],
        "#9a7346",
      );
      p.line([0.72, 0.08], [0.72, 0.86], 0.04, "#4a331e");
      for (let y = 0.28; y < 0.86; y += 0.11) p.line([0.56, y], [0.88, y], 0.025, "#5f4326");
    },
  },
  // turismo
  monumento: {
    parts: FULL,
    roof: "plano",
    color: ["#cfc6b0", "#cfc6b0"],
    flat: true,
    detail: (p) => {
      p.dot(0.5, 0.5, 0.5, "#c9bfa6");
      p.ring(0.5, 0.5, 0.42, 0.03, "#a89d82");
      p.rect([0.3, 0.3, 0.4, 0.4], "#d8d0bb");
      p.rect([0.37, 0.37, 0.26, 0.26], "#e6dfcc");
      p.poly(
        [
          [0.5, 0.45],
          [0.96, 0.9],
          [0.9, 0.96],
          [0.45, 0.55],
        ],
        "rgba(8,14,20,.34)",
      );
      p.poly(
        [
          [0.43, 0.43],
          [0.57, 0.43],
          [0.5, 0.5],
        ],
        "#f4efdf",
      );
      p.poly(
        [
          [0.57, 0.43],
          [0.57, 0.57],
          [0.5, 0.5],
        ],
        "#b9ad8f",
      );
      p.poly(
        [
          [0.57, 0.57],
          [0.43, 0.57],
          [0.5, 0.5],
        ],
        "#a3977a",
      );
      p.poly(
        [
          [0.43, 0.57],
          [0.43, 0.43],
          [0.5, 0.5],
        ],
        "#dcd4bd",
      );
      p.dot(0.5, 0.5, 0.035, "#e8c34a");
    },
  },
  hotel: {
    parts: [
      [0, 0, 1, 0.38],
      [0, 0.38, 0.24, 0.5],
      [0.76, 0.38, 0.24, 0.5],
    ],
    roof: "quatro",
    color: ["#8a4f63", "#c4beb2"],
    detail: (p) => {
      p.rect([0.28, 0.44, 0.44, 0.42], "#d8cfb8");
      p.rect([0.33, 0.5, 0.34, 0.28], "#3fa9c9");
      p.rect([0.33, 0.5, 0.34, 0.07], "rgba(255,255,255,.35)");
      p.dot(0.34, 0.83, 0.035, "#c0392b");
      p.dot(0.66, 0.83, 0.035, "#2e6f9e");
    },
  },
  termas: {
    parts: FULL,
    roof: "plano",
    color: ["#cfc3a6", "#cfc3a6"],
    flat: true,
    detail: (p) => {
      p.rect([0, 0, 1, 1], "#cdc2a8");
      p.rect([0.06, 0.08, 0.52, 0.4], "#2f8fae");
      p.rect([0.08, 0.1, 0.48, 0.12], "rgba(255,255,255,.3)");
      p.dot(0.78, 0.3, 0.2, "#57b7cc");
      p.dot(0.3, 0.74, 0.18, "#7fcad6");
      p.dot(0.3, 0.74, 0.08, "rgba(255,255,255,.55)");
      p.rect([0.58, 0.6, 0.36, 0.3], "#a2614a");
      p.line([0.58, 0.75], [0.94, 0.75], 0.02, "rgba(255,235,210,.6)");
    },
  },
  anfiteatro: {
    parts: FULL,
    roof: "plano",
    color: ["#b8ad93", "#b8ad93"],
    flat: true,
    detail: (p) => {
      for (let i = 0; i < 6; i++) p.dot(0.5, 0.55, 0.5 - i * 0.055, i % 2 ? "#a99d83" : "#cfc5ab");
      p.dot(0.5, 0.55, 0.17, "#c6a878");
      p.rect([0.28, 0.72, 0.44, 0.2], "#8a6a4a");
      p.line([0.5, 0.06], [0.5, 0.4], 0.035, "#8f846c");
      p.line([0.1, 0.55], [0.34, 0.55], 0.035, "#8f846c");
      p.line([0.66, 0.55], [0.9, 0.55], 0.035, "#8f846c");
    },
  },
  museu: {
    parts: [[0, 0, 1, 0.8]],
    roof: "quatro",
    color: ["#b8a985", "#c6c8c6"],
    detail: (p) => {
      p.dot(0.5, 0.4, 0.26, "#6f9a8a");
      p.dot(0.46, 0.36, 0.14, "#8fbcab");
      p.dot(0.5, 0.4, 0.04, "#e8c34a");
      colonnade(0.8)(p);
    },
  },
  parque: {
    parts: FULL,
    roof: "plano",
    color: ["#5f7f3a", "#5f7f3a"],
    flat: true,
    detail: (p) => {
      p.rect([0, 0, 1, 1], "#6b8a42");
      p.line([0.5, 0], [0.5, 1], 0.06, "#cdbb94");
      p.line([0, 0.5], [1, 0.5], 0.06, "#cdbb94");
      p.dot(0.5, 0.5, 0.15, "#cdbb94");
      p.dot(0.5, 0.5, 0.09, "#3f93ad");
      p.dot(0.76, 0.24, 0.13, "#3f93ad");
      const trees = [
        [0.12, 0.14],
        [0.28, 0.22],
        [0.14, 0.32],
        [0.2, 0.78],
        [0.34, 0.68],
        [0.12, 0.9],
        [0.7, 0.72],
        [0.86, 0.82],
        [0.88, 0.62],
        [0.9, 0.1],
      ];
      for (const [x, y] of trees) {
        p.dot(x! + 0.03, y! + 0.03, 0.08, "rgba(10,20,8,.4)");
        p.dot(x!, y!, 0.08, "#38521f");
        p.dot(x! - 0.02, y! - 0.02, 0.04, "#6f8a3e");
      }
      for (let i = 0; i < 9; i++)
        p.dot(0.64 + (i % 3) * 0.06, 0.36 + Math.floor(i / 3) * 0.04, 0.015, "#e58aa8");
    },
  },
  // administração e fé
  catedral: {
    parts: [
      [0.28, 0, 0.44, 1],
      [0.04, 0.24, 0.92, 0.22],
    ],
    roof: "duas",
    color: ["#4f5f70", "#6a7683"],
    detail: (p) => {
      for (const x of [0.34, 0.66]) {
        p.line([x, 0.9], [x + 0.3, 1.04], 0.08, "rgba(8,14,20,.3)");
        p.rect([x - 0.1, 0.82, 0.2, 0.15], "#c6bda5");
        p.dot(x, 0.895, 0.085, "#3d4a58");
        p.dot(x, 0.895, 0.025, "#e8c34a");
      }
      p.dot(0.5, 0.35, 0.13, "#d9d0b6");
      p.dot(0.5, 0.35, 0.08, "#7a5aa0");
      p.dot(0.5, 0.35, 0.03, "#e8c34a");
    },
  },
  tribunal: {
    parts: [[0, 0, 1, 0.76]],
    roof: "quatro",
    color: ["#857e70", "#a9adac"],
    detail: (p) => {
      p.rect([0.34, 0.6, 0.32, 0.2], "#e2dbc8");
      colonnade(0.78)(p);
      p.rect([0.3, 0.95, 0.4, 0.05], "#cfc7b2");
    },
  },
  universidade: {
    parts: [
      [0, 0, 1, 0.2],
      [0, 0.2, 0.16, 0.8],
      [0.84, 0.2, 0.16, 0.8],
      [0.16, 0.8, 0.22, 0.2],
      [0.62, 0.8, 0.22, 0.2],
    ],
    roof: "quatro",
    color: ["#9c5b3f", "#b3aea4"],
    detail: (p) => {
      p.rect([0.16, 0.2, 0.68, 0.6], "#6e8c45");
      p.line([0.16, 0.2], [0.84, 0.8], 0.035, "#d8c9a2");
      p.line([0.84, 0.2], [0.16, 0.8], 0.035, "#d8c9a2");
      p.dot(0.5, 0.5, 0.09, "#d8c9a2");
      p.dot(0.5, 0.5, 0.05, "#3f93ad");
      p.dot(0.5, 0.1, 0.085, "#6f9a8a");
      p.dot(0.48, 0.08, 0.04, "#9fc8b8");
    },
  },
  // as cinco maravilhas
  colosso: {
    parts: FULL,
    roof: "plano",
    color: ["#b8a47c", "#b8a47c"],
    flat: true,
    detail: (p) => {
      p.dot(0.5, 0.5, 0.5, "#cbbd98");
      p.ring(0.5, 0.5, 0.45, 0.025, "#9c8c66");
      p.rect([0.22, 0.22, 0.56, 0.56], "#b7a781");
      p.rect([0.28, 0.28, 0.44, 0.44], "#d5c8a4");
      // a sombra comprida do gigante
      p.poly(
        [
          [0.36, 0.56],
          [0.6, 0.38],
          [1.05, 0.86],
          [0.9, 1.05],
        ],
        "rgba(8,14,20,.36)",
      );
      p.dot(0.42, 0.6, 0.06, "#7a5a24");
      p.dot(0.58, 0.6, 0.06, "#7a5a24");
      p.line([0.28, 0.48], [0.72, 0.48], 0.17, "#a57c2e");
      p.line([0.28, 0.48], [0.2, 0.3], 0.07, "#a57c2e");
      p.line([0.72, 0.48], [0.8, 0.62], 0.07, "#a57c2e");
      p.line([0.19, 0.08], [0.22, 0.56], 0.025, "#e8c96a");
      p.dot(0.5, 0.48, 0.13, "#c79a3c");
      p.dot(0.5, 0.46, 0.085, "#e3bd58");
      p.dot(0.47, 0.43, 0.035, "#fbe59a");
      p.dot(0.2, 0.3, 0.035, "#ffd86a");
    },
  },
  piramide: {
    parts: FULL,
    roof: "plano",
    color: ["#d3b374", "#d3b374"],
    flat: true,
    detail: (p) => {
      p.poly(
        [
          [1, 0],
          [1.16, 0.62],
          [1.02, 1.12],
          [0, 1],
          [1, 1],
        ],
        "rgba(8,14,20,.34)",
      );
      const face = (points: [number, number][], color: string) => p.poly(points, color);
      face(
        [
          [0, 0],
          [1, 0],
          [0.5, 0.5],
        ],
        "#e8cd8e",
      );
      face(
        [
          [0, 0],
          [0.5, 0.5],
          [0, 1],
        ],
        "#f2dca2",
      );
      face(
        [
          [1, 0],
          [1, 1],
          [0.5, 0.5],
        ],
        "#b8955a",
      );
      face(
        [
          [0, 1],
          [0.5, 0.5],
          [1, 1],
        ],
        "#9f7f4a",
      );
      for (let i = 1; i < 9; i++) {
        const k = i / 18;
        for (const [a, b] of [
          [
            [k, k],
            [1 - k, k],
          ],
          [
            [1 - k, k],
            [1 - k, 1 - k],
          ],
          [
            [1 - k, 1 - k],
            [k, 1 - k],
          ],
          [
            [k, 1 - k],
            [k, k],
          ],
        ] as [[number, number], [number, number]][])
          p.line(a, b, 0.008, "rgba(90,66,30,.4)");
      }
      p.poly(
        [
          [0.45, 0.45],
          [0.55, 0.45],
          [0.5, 0.5],
        ],
        "#fff0b4",
      );
      p.poly(
        [
          [0.45, 0.45],
          [0.5, 0.5],
          [0.45, 0.55],
        ],
        "#ffe27a",
      );
      p.poly(
        [
          [0.55, 0.45],
          [0.55, 0.55],
          [0.5, 0.5],
        ],
        "#d9a82e",
      );
      p.poly(
        [
          [0.45, 0.55],
          [0.5, 0.5],
          [0.55, 0.55],
        ],
        "#b98a20",
      );
      p.rect([0.46, 0.94, 0.08, 0.06], "#4a361c");
    },
  },
  jardins: {
    parts: FULL,
    roof: "plano",
    color: ["#c9b48a", "#c9b48a"],
    flat: true,
    detail: (p) => {
      for (let level = 0; level < 4; level++) {
        const k = level * 0.11;
        p.rect([k + 0.025, k + 0.03, 1 - 2 * k, 1 - 2 * k], "rgba(8,14,20,.3)");
        p.rect([k, k, 1 - 2 * k, 1 - 2 * k], "#cdb98f");
        p.rect([k + 0.025, k + 0.025, 1 - 2 * k - 0.05, 1 - 2 * k - 0.05], "#58803a");
        const n = 9 - level * 2;
        for (let i = 0; i < n; i++) {
          const t = k + 0.07 + (i / Math.max(1, n - 1)) * (0.86 - 2 * k);
          for (const [x, y] of [
            [t, k + 0.065],
            [t, 1 - k - 0.065],
            [k + 0.065, t],
            [1 - k - 0.065, t],
          ] as const) {
            p.dot(x, y, 0.028, i % 2 ? "#2f5a22" : "#79a244");
            if (i % 3 === level % 3) p.dot(x, y, 0.012, "#f0a0bc");
          }
        }
      }
      p.line([0.5, 0.56], [0.5, 1], 0.05, "#4fb3d0");
      p.line([0.5, 0.56], [0.5, 1], 0.015, "rgba(255,255,255,.7)");
      p.dot(0.5, 0.5, 0.075, "#e6dcc0");
      p.dot(0.5, 0.5, 0.05, "#4fb3d0");
    },
  },
  farol: {
    parts: FULL,
    roof: "plano",
    color: ["#d8d2c2", "#d8d2c2"],
    flat: true,
    detail: (p) => {
      p.rect([0.06, 0.06, 0.88, 0.88], "#b9b09a");
      p.rect([0.14, 0.14, 0.72, 0.72], "#cfc7b2");
      p.line([0.55, 0.55], [1.25, 1.25], 0.2, "rgba(8,14,20,.3)");
      for (const [a, b] of [
        [-0.35, 0.3],
        [1.35, 0.7],
      ] as const)
        p.poly(
          [
            [0.5, 0.5],
            [a, b - 0.14],
            [a, b + 0.14],
          ],
          "rgba(255,230,140,.28)",
        );
      p.dot(0.5, 0.5, 0.29, "#e8e2d2");
      p.dot(0.5, 0.5, 0.22, "#b9473a");
      p.dot(0.5, 0.5, 0.16, "#efeadc");
      p.dot(0.5, 0.5, 0.1, "#ffd24a");
      p.dot(0.48, 0.48, 0.05, "#fff6c8");
    },
  },
  arena: {
    parts: FULL,
    roof: "plano",
    color: ["#c7b28a", "#c7b28a"],
    flat: true,
    detail: (p) => {
      const oval = (k: number, color: string) =>
        p.poly(
          Array.from({ length: 40 }, (_, i) => {
            const a = (i / 40) * Math.PI * 2;
            return [0.5 + Math.cos(a) * 0.5 * k, 0.5 + Math.sin(a) * 0.5 * k] as const;
          }),
          color,
        );
      p.poly(
        Array.from({ length: 40 }, (_, i) => {
          const a = (i / 40) * Math.PI * 2;
          return [0.56 + Math.cos(a) * 0.5, 0.57 + Math.sin(a) * 0.5] as const;
        }),
        "rgba(8,14,20,.32)",
      );
      oval(1, "#d9c49a");
      oval(0.9, "#a98f66");
      oval(0.82, "#cdb68c");
      oval(0.72, "#b39a70");
      oval(0.62, "#c4ad82");
      oval(0.5, "#e0c58c");
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        p.dot(0.5 + Math.cos(a) * 0.475, 0.5 + Math.sin(a) * 0.475, 0.018, "#6b5436");
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.line(
          [0.5 + Math.cos(a) * 0.25, 0.5 + Math.sin(a) * 0.25],
          [0.5 + Math.cos(a) * 0.45, 0.5 + Math.sin(a) * 0.45],
          0.014,
          "#8a7250",
        );
      }
      p.ring(0.5, 0.5, 0.12, 0.012, "#fff3d0");
      for (const x of [0.02, 0.98]) p.dot(x, 0.5, 0.035, "#b03a2e");
    },
  },
};

export const lookOf = (model: BuildingModel): Look => LOOKS[model];

/** O lote como origem e dois lados: x ao longo da rua, y do fundo (0) à frente (1). */
function frame(corners: readonly Pt[]) {
  const [o, a, , b] = corners as readonly [Pt, Pt, Pt, Pt];
  const ux: Pt = [a[0] - o[0], a[1] - o[1]];
  const uy: Pt = [b[0] - o[0], b[1] - o[1]];
  return (x: number, y: number): Pt => [o[0] + ux[0] * x + uy[0] * y, o[1] + ux[1] * x + uy[1] * y];
}

const quad = (at: (x: number, y: number) => Pt, [x, y, w, d]: Part): Pt[] => [
  at(x, y),
  at(x + w, y),
  at(x + w, y + d),
  at(x, y + d),
];

/** As partes do prédio no chão. */
export function footprint(model: BuildingModel, corners: readonly Pt[]): Pt[][] {
  const at = frame(corners);
  return LOOKS[model].parts.map((part) => quad(at, part));
}

function poly(ctx: CanvasRenderingContext2D, pts: readonly Pt[], color: string) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const mid = (a: Pt, b: Pt, t = 0.5): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const LIT = "rgba(255,240,215,.2)";
const DIM = "rgba(0,0,0,.24)";

/** Sombreado das águas do telhado, com a luz do noroeste. */
function roofShade(ctx: CanvasRenderingContext2D, q: Pt[], roof: Roof) {
  if (roof === "redondo") return;
  let k = q;
  const len = (i: number, j: number) => Math.hypot(k[j]![0] - k[i]![0], k[j]![1] - k[i]![1]);
  if (len(0, 1) < len(1, 2)) k = [k[1]!, k[2]!, k[3]!, k[0]!];
  const [a, b, c, d] = k as [Pt, Pt, Pt, Pt];
  if (roof === "plano") {
    const center = mid(a, c);
    poly(
      ctx,
      k.map((p) => mid(center, p, 0.8)),
      "rgba(255,255,255,.14)",
    );
    return;
  }
  const inset = roof === "duas" ? 0 : roof === "quatro" ? 0.25 : 0.5;
  const left = mid(a, d);
  const right = mid(b, c);
  const m1 = mid(left, right, inset);
  const m2 = mid(left, right, 1 - inset);
  poly(ctx, [a, b, m2, m1], LIT);
  poly(ctx, [m1, m2, c, d], DIM);
  if (inset) {
    poly(ctx, [a, m1, d], "rgba(255,240,215,.08)");
    poly(ctx, [b, c, m2], "rgba(0,0,0,.34)");
  }
  ctx.beginPath();
  ctx.moveTo(m1[0], m1[1]);
  ctx.lineTo(m2[0], m2[1]);
  ctx.lineWidth = 0.35;
  ctx.strokeStyle = "rgba(255,235,210,.4)";
  ctx.stroke();
}

function pen(ctx: CanvasRenderingContext2D, corners: readonly Pt[], era?: "atual"): Pen {
  const at = frame(corners);
  const size = Math.min(
    Math.hypot(corners[1]![0] - corners[0]![0], corners[1]![1] - corners[0]![1]),
    Math.hypot(corners[2]![0] - corners[1]![0], corners[2]![1] - corners[1]![1]),
  );
  const circle = (x: number, y: number, r: number) => {
    const p = at(x, y);
    ctx.beginPath();
    ctx.arc(p[0], p[1], r * size, 0, Math.PI * 2);
  };
  return {
    era,
    rect: (part, color) => poly(ctx, quad(at, part), color),
    poly: (points, color) =>
      poly(
        ctx,
        points.map(([x, y]) => at(x, y)),
        color,
      ),
    line: (from, to, width, color) => {
      const a = at(...from);
      const b = at(...to);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.lineWidth = width * size;
      ctx.strokeStyle = color;
      ctx.stroke();
    },
    dot: (x, y, r, color) => {
      circle(x, y, r);
      ctx.fillStyle = color;
      ctx.fill();
    },
    ring: (x, y, r, width, color) => {
      circle(x, y, r);
      ctx.lineWidth = width * size;
      ctx.strokeStyle = color;
      ctx.stroke();
    },
  };
}

/** Telhados das casas e lojas conforme o lugar. */
const STYLE_ROOFS: Partial<Record<ArchStyle, readonly string[]>> = {
  deserto: ["#c79f68", "#d6b47e", "#b98c58", "#ddc295"],
  neve: ["#e6ebf0", "#d4dce4", "#eef1f4", "#c5cfd9"],
  frio: ["#5d4334", "#4e3a30", "#6a4d3a", "#54443c"],
  montanha: ["#6c727a", "#7d8187", "#5e636a", "#8a857c"],
  tropical: ["#b08c4e", "#9c7a44", "#bd9a5c", "#a0603f"],
};

const ORDINARY = new Set<BuildingModel>([...HOMES, ...SHOPS]);

/** Onde a porta fica: no meio da frente, na parede mais à frente. */
export function doorOf(model: BuildingModel, corners: readonly Pt[]): Pt {
  const front = LOOKS[model].parts
    .filter(([x, , w]) => x <= 0.5 && x + w >= 0.5)
    .reduce((y, [, py, , d]) => Math.max(y, py + d), 0);
  return frame(corners)(0.5, front || 1);
}

function paintDoor(ctx: CanvasRenderingContext2D, b: Building) {
  const [a, c] = [b.corners[0]!, b.corners[1]!];
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
  const along: Pt = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const p = doorOf(b.model!, b.corners);
  const half = Math.min(1.3, len * 0.14);
  ctx.beginPath();
  ctx.moveTo(p[0] - along[0] * half, p[1] - along[1] * half);
  ctx.lineTo(p[0] + along[0] * half, p[1] + along[1] * half);
  ctx.lineCap = "butt";
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#f0e4c8";
  ctx.stroke();
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = "#3b2416";
  ctx.stroke();
  ctx.lineCap = "round";
}

/** A sombra de cada prédio (todas antes dos telhados, para não cobrir o vizinho). */
export function paintShadow(ctx: CanvasRenderingContext2D, b: Building, era?: "atual") {
  const look = LOOKS[b.model!];
  if (look.flat) return;
  const height = Math.min(9, 1 + b.floors * (era ? 0.8 : 0.7) + (b.model === "torre" ? 5 : 0));
  for (const q of footprint(b.model!, b.corners))
    for (let s = 1; s <= 3; s++) {
      const o = (height * s) / 3;
      const moved = q.map(([x, y]) => [x + o, y + o] as Pt);
      poly(ctx, moved, "rgba(8,14,20,.2)");
    }
}

/** Visto de satélite: telhados, detalhes e porta. */
export function paintModel(
  ctx: CanvasRenderingContext2D,
  b: Building,
  era?: "atual",
  style?: ArchStyle,
) {
  const look = LOOKS[b.model!];
  const parts = footprint(b.model!, b.corners);
  const local = !era && style && ORDINARY.has(b.model!) ? STYLE_ROOFS[style] : undefined;
  const color = local ? local[b.tone % local.length]! : look.color[era ? 1 : 0];
  for (const q of parts) {
    if (look.roof === "redondo") {
      const c = mid(q[0]!, q[2]!);
      const r = Math.hypot(q[1]![0] - q[0]![0], q[1]![1] - q[0]![1]) / 2;
      const g = ctx.createRadialGradient(c[0] - r * 0.4, c[1] - r * 0.4, 0, c[0], c[1], r);
      g.addColorStop(0, "#e6dccb");
      g.addColorStop(1, color);
      ctx.beginPath();
      ctx.arc(c[0], c[1], r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      continue;
    }
    if (look.flat) continue;
    poly(ctx, q, color);
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = "rgba(20,14,10,.5)";
    ctx.stroke();
    roofShade(ctx, q, look.roof);
  }
  look.detail?.(pen(ctx, b.corners, era));
  if (!look.flat) paintDoor(ctx, b);
}

/** Modo Mapa, para os lotes que não são só prédio (feira, jardim, maravilhas…). */
export function paintModelFlat(ctx: CanvasRenderingContext2D, b: Building, era?: "atual") {
  poly(ctx, b.corners, "#f3ead6");
  LOOKS[b.model!].detail?.(pen(ctx, b.corners, era));
}
