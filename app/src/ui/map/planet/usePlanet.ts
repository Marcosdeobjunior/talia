/*
 * Liga o globo ao planeta realista: pede o cálculo quando o mundo muda e avisa
 * quando há o que desenhar.
 */
import { useEffect, useMemo, useReducer } from "react";
import { useApp } from "../../../state/store";
import { serial } from "../../../state/writes";
import { loadPlanet, packPlanet, writePlanet } from "../../../world/planet/cache";
import { planetCities, planetInput, planetKey } from "../../../world/planet/input";
import type { PlanetResult } from "../../../world/planet/job";
import { startPlanet } from "../../../world/planet/planetAsync";
import { createPlanetStore } from "../../../world/planet/store";
import type { Derived, WorldMap } from "../../../world/worldgen";

const store = createPlanetStore({
  levels: [256, 512, 1024],
  start: startPlanet,
  load: (fs, key) => (fs ? loadPlanet(fs, key) : Promise.resolve(null)),
  async save(fs, key, textures) {
    if (!fs) return;
    const packed = await packPlanet(key, textures);
    if (packed) await serial(() => writePlanet(fs, packed));
  },
});

export function usePlanet(
  map: WorldMap,
  derived: Derived,
  /** O estilo na tela usa o planeta realista. */
  enabled: boolean,
  /** O mundo ainda está sendo recalculado: esperar para pedir. */
  busy: boolean,
): { result: PlanetResult | null; preparing: boolean } {
  const fs = useApp((s) => s.session?.fs ?? null);
  const input = useMemo(
    () => (enabled ? planetInput(map, derived) : null),
    // do mapa, o relevo só usa a semente; cidades entram à parte
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, derived, map.options.seed],
  );
  const key = useMemo(() => (input ? planetKey(input) : ""), [input]);
  const cities = useMemo(
    () => planetCities(map),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map.burgs, map.states],
  );
  const citiesKey = useMemo(() => JSON.stringify(cities), [cities]);
  const [, refresh] = useReducer((v: number) => v + 1, 0);
  useEffect(() => store.subscribe(refresh), []);
  useEffect(() => {
    if (!input || busy) return;
    store.request({ key, citiesKey, input: () => input, cities, fs });
  }, [input, key, citiesKey, cities, fs, busy]);
  const result = enabled ? store.current(key) : null;
  const preparing = enabled && !result && !store.unavailable && !store.failed(key);
  return { result, preparing };
}
