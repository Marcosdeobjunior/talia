/*
 * Web Worker: assa os pixels do fundo do mapa (bakeTile) fora da linha da
 * interface. Recebe os dados do mundo uma vez por versão e depois só os trechos.
 */
import type { BakeInput } from "./bakeAsync";
import { bakeTile } from "./bakeTile";
import type { BaseRegion, PolarSpec } from "./worldRender";

const inputs = new Map<number, BakeInput>();

type Msg =
  | { type: "input"; key: number; input: BakeInput }
  | {
      type: "job";
      id: number;
      key: number;
      res: number;
      region: BaseRegion;
      polar?: PolarSpec;
    };

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  if (m.type === "input") {
    inputs.set(m.key, m.input);
    // Guarda só as versões mais novas (as antigas não voltam).
    for (const k of inputs.keys()) if (inputs.size > 3) inputs.delete(k);
    return;
  }
  const input = inputs.get(m.key);
  if (!input) {
    self.postMessage({ id: m.id, missing: true });
    return;
  }
  const { data, W, H } = bakeTile(input, m.res, m.region, m.polar);
  (self as unknown as Worker).postMessage({ id: m.id, data, W, H }, [data.buffer]);
};
