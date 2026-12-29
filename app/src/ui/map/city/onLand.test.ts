import { describe, expect, it } from "vitest";
import { generateVillage, defaultMapOptions, MAP_W } from "../../../world/village";
import { onLand } from "./onLand";

const village = generateVillage({ ...defaultMapOptions(7), size: "cidade", river: false });
/** Água na metade leste do desenho. */
const wet = (x: number) => x > MAP_W / 2;

describe("cidade sobre o mapa", () => {
  it("não constrói na água", () => {
    const dry = onLand(village, wet);
    expect(dry.buildings.length).toBeGreaterThan(0);
    expect(dry.buildings.length).toBeLessThan(village.buildings.length);
    expect(dry.buildings.every((b) => b.corners.every(([x]) => !wet(x)))).toBe(true);
    expect(dry.trees.every((t) => !wet(t.x))).toBe(true);
    expect(dry.fields.every((f) => f.corners.every(([x]) => !wet(x)))).toBe(true);
    expect(onLand(village, () => true).plaza).toBeNull();
  });
});
