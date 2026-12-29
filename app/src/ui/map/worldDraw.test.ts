import { beforeAll, describe, expect, it, vi } from "vitest";
import { buildVectors } from "../../world/worldRender";
import { DEFAULT_OPTIONS, deriveWorld, generateWorld } from "../../world/worldgen";
import { drawCityDot, drawMarkerGlyph, drawWonder } from "./mapIcons";
import { drawWorld, type DrawOptions } from "./worldDraw";

vi.mock("./mapIcons", async (original) => ({
  ...(await original<typeof import("./mapIcons")>()),
  drawCityDot: vi.fn(),
  drawMarkerGlyph: vi.fn(),
  drawWonder: vi.fn(),
}));

/** Um canvas de mentira que só anota os textos escritos. */
function paper() {
  const texts: string[] = [];
  const ctx: unknown = new Proxy(
    {},
    {
      get: (_, key) => {
        if (key === "measureText") return (t: string) => ({ width: t.length * 6 });
        if (key === "fillText") return (t: string) => texts.push(t);
        return () => ctx;
      },
      set: () => true,
    },
  );
  return { ctx: ctx as CanvasRenderingContext2D, texts };
}

let options: Omit<DrawOptions, "zoomLevel">;

beforeAll(() => {
  vi.stubGlobal(
    "Path2D",
    class {
      moveTo() {}
      lineTo() {}
      quadraticCurveTo() {}
      addPath() {}
      closePath() {}
    },
  );
  const map = generateWorld({ ...DEFAULT_OPTIONS, seed: 7 });
  const derived = deriveWorld(map);
  const marker = (key: string, type: string) => ({
    key,
    id: key,
    type,
    name: `Marcador ${key}`,
    legend: "",
    x: map.burgs[0]!.x + 3,
    y: map.burgs[0]!.y + 3,
  });
  options = {
    map,
    derived,
    base: {} as HTMLCanvasElement,
    vectors: buildVectors(map, derived),
    view: { s: 4, x: 0, y: 0 },
    size: { w: 2880, h: 1440 },
    layers: {
      rios: true,
      estradas: true,
      fronteiras: true,
      estados: true,
      cidades: true,
      rotulos: true,
      marcadores: true,
      provincias: true,
      geografia: true,
      grade: false,
    } as unknown as DrawOptions["layers"],
    society: {
      markers: [marker("a", "ruinas"), marker("b", "maravilha")],
      geography: { features: [], riverNames: [] },
    } as unknown as DrawOptions["society"],
    capitals: new Set(map.states.map((s) => s.capital)),
    meta: new Map(),
    style: "satelite",
  } as Omit<DrawOptions, "zoomLevel">;
}, 120_000);

const icons = () =>
  [drawCityDot, drawMarkerGlyph, drawWonder].map((f) => vi.mocked(f).mock.calls.length);

function draw(zoomLevel: number, extra: Partial<DrawOptions> = {}) {
  vi.clearAllMocks();
  const { ctx, texts } = paper();
  drawWorld(ctx, { ...options, ...extra, zoomLevel });
  return texts;
}

describe("o mapa de longe", () => {
  // o planeta com sobra em cima e embaixo, como o mapa abre na tela
  const margin = { single: true, view: { s: 4, x: 0, y: 100 }, size: { w: 2880, h: 1640 } };

  it("não mostra nome nenhum nem ícone, nem os dos reinos e os dos polos", () => {
    expect(draw(1.5, margin)).toEqual([]);
    expect(icons()).toEqual([0, 0, 0]);
  });

  it("aproximando, traz os nomes dos reinos e a legenda dos polos", () => {
    const squash = (t: string) => t.replace(/\s/g, "").toLocaleUpperCase("pt-BR");
    const texts = draw(2.2, margin).map(squash);
    for (const s of options.map.states) expect(texts).toContain(squash(s.name));
    expect(texts.filter((t) => t.startsWith("POLO"))).toHaveLength(2);
  });

  it("aproximando, traz as cidades e as maravilhas, e depois os marcadores", () => {
    draw(2.2);
    expect(icons()[0]).toBeGreaterThan(0);
    expect(icons()[2]).toBe(1);
    expect(icons()[1]).toBe(0);
    draw(3);
    expect(icons()[1]).toBeGreaterThan(0);
  });

  it("a cidade escolhida continua marcada", () => {
    draw(1.5, { selectedBurg: options.map.burgs[2]!.id });
    expect(icons()[0]).toBe(1);
  });
});
