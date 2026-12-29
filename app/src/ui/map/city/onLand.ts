/* O que da cidade fica em terra firme. */
import type { VillageMap } from "../../../world/village";

export function onLand(v: VillageMap, wet: (x: number, y: number) => boolean): VillageMap {
  const dry = (pts: readonly (readonly [number, number])[]) => pts.every(([x, y]) => !wet(x, y));
  return {
    ...v,
    buildings: v.buildings.filter((b) => dry(b.corners)),
    fields: v.fields.filter((f) => dry(f.corners)),
    trees: v.trees.filter((t) => !wet(t.x, t.y)),
    plaza: v.plaza && !wet(v.plaza.x, v.plaza.y) ? v.plaza : null,
  };
}
