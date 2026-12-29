import { describe, expect, it, vi } from "vitest";
import { WONDERS } from "./buildingModels";
import { deriveSociety } from "./society";
import { COLS, DEFAULT_OPTIONS, deriveWorld, generateWorld } from "./worldgen";

// Gerar um planeta inteiro (720 × 360 células) leva alguns segundos.
vi.setConfig({ testTimeout: 60000 });

describe("maravilhas do mundo", () => {
  it("são cinco, cada uma numa cidade e espalhadas pelo mapa", () => {
    const m = generateWorld({ ...DEFAULT_OPTIONS, seed: 21 });
    const d = deriveWorld(m);
    const s = deriveSociety(m, d);
    const found = s.markers.filter((x) => x.type === "maravilha");
    expect(found.map((x) => x.wonder).sort()).toEqual([...WONDERS].sort());
    expect(new Set(found.map((x) => x.burg)).size).toBe(5);
    for (const w of found) {
      const b = m.burgs.find((x) => x.id === w.burg)!;
      expect(Math.hypot(w.x - b.x, w.y - b.y)).toBeLessThan(2);
      expect(w.name).toContain(b.name);
      expect(w.legend).toBeTruthy();
    }
    for (const a of found)
      for (const b of found) {
        if (a === b) continue;
        const dx = Math.abs(a.x - b.x);
        expect(Math.hypot(Math.min(dx, COLS - dx), a.y - b.y)).toBeGreaterThan(30);
      }
    // ocultada pelo autor, some; as outras ficam como estão
    const hidden = deriveSociety({ ...m, hiddenMarkers: [found[0]!.key] }, d);
    expect(hidden.markers.filter((x) => x.type === "maravilha").map((x) => x.name)).toEqual(
      found.slice(1).map((x) => x.name),
    );
  });
});
