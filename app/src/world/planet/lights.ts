/* As luzes do lado da noite: um clarão em cada cidade e povoados em volta. */
import { cellOfDir } from "./cube";
import { clamp, hash, noise, smooth } from "./noise";

export interface CityLight {
  dir: readonly [number, number, number];
  /** 0 (vila) a 1 (capital). */
  size: number;
}

export function bakeLights(
  cities: CityLight[],
  height: Float32Array,
  dirs: Float32Array,
  nb: Int32Array,
  n: number,
): Uint8Array {
  const M = 6 * n * n;
  const core = new Float32Array(M);
  const sprawl = new Float32Array(M);
  const seen = new Int32Array(M);
  const queue = new Int32Array(M);
  cities.forEach((city, i) => {
    const [cx, cy, cz] = city.dir;
    // em faces pequenas o clarão cobre ao menos um texel
    const radius = Math.max(2.6 / n, 0.0022 + 0.0045 * city.size);
    const reach = radius * 24;
    // espalha a partir do texel da cidade, só até onde os povoados chegam
    let head = 0;
    let tail = 0;
    const visit = (k: number) => {
      if (seen[k] === i + 1) return;
      seen[k] = i + 1;
      const dx = dirs[k * 3]! - cx;
      const dy = dirs[k * 3 + 1]! - cy;
      const dz = dirs[k * 3 + 2]! - cz;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > reach && tail > 0) return;
      queue[tail++] = k;
      core[k]! += Math.exp(-((dist / radius) ** 2)) * (0.5 + 0.8 * city.size);
      sprawl[k]! += Math.exp(-dist / (radius * 11)) * city.size;
    };
    visit(cellOfDir(cx, cy, cz, n));
    while (head < tail) {
      const k = queue[head++]!;
      for (let o = 0; o < 4; o++) visit(nb[k * 8 + o]!);
    }
  });
  const out = new Uint8Array(M);
  for (let k = 0; k < M; k++) {
    if (height[k]! <= 0 || (core[k] === 0 && sprawl[k] === 0)) continue;
    let s = core[k]!;
    if (sprawl[k]! > 0.001 && hash(k, 1, 2) > 0.9) {
      const x = dirs[k * 3]!;
      const y = dirs[k * 3 + 1]!;
      const z = dirs[k * 3 + 2]!;
      s += sprawl[k]! * 0.85 * smooth(-0.2, 0.4, noise(x * 90, y * 90, z * 90));
    }
    out[k] = Math.round(clamp(s) * 255);
  }
  return out;
}
