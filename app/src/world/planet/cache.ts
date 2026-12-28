/*
 * O planeta já calculado, guardado em `.talia/cache/` (só neste computador: não
 * vai para o Drive e pode ser apagado sem perder nada).
 */
import type { VaultFs } from "../../platform/types";
import { CACHE_DIR } from "../../vault/paths";
import type { PlanetTextures } from "./terrain";

const META = `${CACHE_DIR}/planeta.json`;
const DATA = `${CACHE_DIR}/planeta.bin`;

/* inteiros de 16 bits bastam: altura a cada 0,5 m, temperatura 0,01 °C, chuva 0,25 mm */
const HEIGHT = 2000;
const TEMPERATURE = 100;
const RAIN = 4;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export interface PackedPlanet {
  data: Uint8Array;
  meta: string;
}

/** Comprime o planeta (demorado: fora da fila de escrita). */
export async function packPlanet(key: string, t: PlanetTextures): Promise<PackedPlanet | null> {
  // navegador sem compressão (Safari antigo): o planeta é refeito a cada abertura
  if (typeof CompressionStream === "undefined") return null;
  const height = Int16Array.from(t.height, (v) => Math.round(v * HEIGHT));
  const climate = new Int16Array(t.climate.length / 2);
  for (let k = 0; k < climate.length / 2; k++) {
    climate[k * 2] = Math.round(t.climate[k * 4]! * TEMPERATURE);
    climate[k * 2 + 1] = Math.round(t.climate[k * 4 + 1]! * RAIN);
  }
  const parts = [new Uint8Array(height.buffer), t.water, new Uint8Array(climate.buffer), t.clouds];
  const all = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  const meta = { key, n: t.n, climateN: t.climateN, cloudN: t.cloudN };
  return {
    data: await pipe(all, new CompressionStream("gzip")),
    meta: JSON.stringify(meta) + "\n",
  };
}

/** Grava o planeta comprimido (chamar dentro da fila de escrita). */
export async function writePlanet(fs: VaultFs, packed: PackedPlanet): Promise<void> {
  await fs.writeBytes(DATA, packed.data);
  await fs.writeText(META, packed.meta);
}

export async function savePlanet(fs: VaultFs, key: string, t: PlanetTextures): Promise<void> {
  const packed = await packPlanet(key, t);
  if (packed) await writePlanet(fs, packed);
}

export async function loadPlanet(fs: VaultFs, key: string): Promise<PlanetTextures | null> {
  try {
    const text = await fs.readText(META);
    if (!text) return null;
    const meta = JSON.parse(text) as { key: string; n: number; climateN: number; cloudN: number };
    if (meta.key !== key) return null;
    const packed = await fs.readBytes(DATA);
    if (!packed) return null;
    const all = await pipe(packed, new DecompressionStream("gzip"));
    const { n, climateN, cloudN } = meta;
    const M = 6 * n * n;
    const C = 6 * climateN * climateN;
    const sizes = [M * 2, M * 4, C * 4, 6 * cloudN * cloudN * 2];
    if (all.length !== sizes.reduce((a, v) => a + v, 0)) return null;
    let at = 0;
    const [h, water, c, clouds] = sizes.map((s) => all.slice(at, (at += s))) as [
      Uint8Array,
      Uint8Array,
      Uint8Array,
      Uint8Array,
    ];
    const heightInt = new Int16Array(h.buffer);
    const climateInt = new Int16Array(c.buffer);
    const climate = new Float32Array(C * 4);
    for (let k = 0; k < C; k++) {
      climate[k * 4] = climateInt[k * 2]! / TEMPERATURE;
      climate[k * 4 + 1] = climateInt[k * 2 + 1]! / RAIN;
    }
    return {
      n,
      height: Float32Array.from(heightInt, (v) => v / HEIGHT),
      water,
      climateN,
      climate,
      cloudN,
      clouds,
    };
  } catch {
    return null;
  }
}
