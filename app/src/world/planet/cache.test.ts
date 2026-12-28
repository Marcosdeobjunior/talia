import { describe, expect, it } from "vitest";
import { KeyValueFs, MemoryStore } from "../../platform/kvFs";
import { loadPlanet, savePlanet } from "./cache";
import type { PlanetTextures } from "./terrain";

const textures: PlanetTextures = {
  n: 2,
  height: Float32Array.from({ length: 24 }, (_, i) => (i - 12) * 0.4013),
  water: Uint8Array.from({ length: 96 }, (_, i) => i),
  climateN: 2,
  climate: Float32Array.from({ length: 96 }, (_, i) => (i % 4 === 1 ? i * 20 : i % 4 ? 0 : i - 40)),
  cloudN: 2,
  clouds: Uint8Array.from({ length: 48 }, (_, i) => 255 - i),
};

describe("cache do planeta", () => {
  it("devolve o planeta guardado, e só para a mesma chave", async () => {
    const fs = new KeyValueFs(new MemoryStore(), "p");
    await savePlanet(fs, "abc", textures);
    expect(await loadPlanet(fs, "outra")).toBeNull();
    const back = (await loadPlanet(fs, "abc"))!;
    expect([back.n, back.climateN, back.cloudN]).toEqual([2, 2, 2]);
    expect(back.water).toEqual(textures.water);
    expect(back.clouds).toEqual(textures.clouds);
    back.height.forEach((v, i) => expect(v).toBeCloseTo(textures.height[i]!, 3));
    back.climate.forEach((v, i) => expect(Math.abs(v - textures.climate[i]!)).toBeLessThan(0.2));
  });

  it("ignora um arquivo estragado", async () => {
    const fs = new KeyValueFs(new MemoryStore(), "p");
    await savePlanet(fs, "abc", textures);
    await fs.writeBytes(".talia/cache/planeta.bin", new Uint8Array([1, 2, 3]));
    expect(await loadPlanet(fs, "abc")).toBeNull();
  });
});
