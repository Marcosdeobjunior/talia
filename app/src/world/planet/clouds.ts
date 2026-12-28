/*
 * Nuvens do planeta: ruído deformado, mais cobertura onde chove, frentes e
 * ciclones (a mesma receita do gerador Cormar).
 */
import { faceDirs } from "./cube";
import { dirToCell } from "./grid";
import { clamp, fbm, hash, noise, smooth } from "./noise";

const band = (v: number, middle: number, width: number) => Math.exp(-(((v - middle) / width) ** 2));

/** Ciclones: centro (x, y, z) e raio (o sinal é o sentido do giro). */
function cyclones(seed: number) {
  return Array.from({ length: 15 }, (_, k) => {
    const tropical = k < 5;
    const r = (salt: number) => hash(seed, k, salt);
    const lat =
      ((tropical ? 11 + 13 * r(1) : 38 + 28 * r(2)) * (r(3) < 0.5 ? -1 : 1) * Math.PI) / 180;
    const lon = (r(4) * 2 - 1) * Math.PI;
    const radius = tropical ? 0.035 + 0.035 * r(5) : 0.1 + 0.1 * r(6);
    return [
      Math.cos(lat) * Math.sin(lon),
      Math.sin(lat),
      Math.cos(lat) * Math.cos(lon),
      radius * Math.sign(lat),
    ] as const;
  });
}

export function bakeClouds(
  input: { cols: number; rows: number; seed: number; moist: Float32Array },
  n: number,
): Uint8Array {
  const { cols, rows, moist } = input;
  const dirs = faceDirs(n);
  const out = new Uint8Array(6 * n * n * 2);
  const storms = cyclones(input.seed);
  const sx = hash(input.seed, 101) * 40;
  const sy = hash(input.seed, 102) * 40;
  const sz = hash(input.seed, 103) * 40;
  const wrap = (x: number, y: number, z: number) =>
    [
      fbm(x, y, z, 4),
      fbm(x + 41.7, y + 41.7, z + 41.7, 4),
      fbm(x + 83.1, y + 83.1, z + 83.1, 4),
    ] as const;
  for (let k = 0; k < 6 * n * n; k++) {
    const px = dirs[k * 3]!;
    const py = dirs[k * 3 + 1]!;
    const pz = dirs[k * 3 + 2]!;
    let qx = px;
    let qy = py;
    let qz = pz;
    let eye = 0;
    let storm = 0;
    for (const [cx, cy, cz, radius] of storms) {
      const dist = Math.hypot(px - cx, py - cy, pz - cz) / Math.abs(radius);
      if (dist > 3.5) continue;
      // gira o ponto em volta do centro do ciclone (espiral)
      const a = Math.sign(radius) * 3.6 * Math.exp(-dist * 1.25);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const dot = cx * qx + cy * qy + cz * qz;
      [qx, qy, qz] = [
        qx * ca + (cy * qz - cz * qy) * sa + cx * dot * (1 - ca),
        qy * ca + (cz * qx - cx * qz) * sa + cy * dot * (1 - ca),
        qz * ca + (cx * qy - cy * qx) * sa + cz * dot * (1 - ca),
      ];
      storm += Math.exp(-dist * dist * 0.9) * smooth(0, 0.1, dist);
      eye += Math.exp(-dist * dist * 300);
    }
    const a = wrap(qx * 2.4 + sx, qy * 2.4 + sy, qz * 2.4 + sz);
    let wx = qx + a[0] * 0.42;
    let wy = qy + a[1] * 0.42;
    let wz = qz + a[2] * 0.42;
    const b = wrap(wx * 6 + sy, wy * 6 + sz, wz * 6 + sx);
    wx += b[0] * 0.13;
    wy += b[1] * 0.13;
    wz += b[2] * 0.13;
    const base0 = fbm(wx * 3 + sx, wy * 5.7 + sy, wz * 3 + sz, 8, 0.57);
    const cells = 1 - Math.abs(noise(wx * 34 + sx, wy * 34, wz * 34)) * 1.6;
    const fine = fbm(wx * 60 + sz, wy * 60 + sx, wz * 60 + sy, 5, 0.6);
    const lat = Math.asin(clamp(py, -1, 1));
    const [gx, gy] = dirToCell(px, py, pz, cols, rows);
    const wet = moist[Math.min(rows - 1, Math.floor(gy)) * cols + (Math.floor(gx) % cols)]!;
    const rain = 60 + clamp((wet - 0.12) / 0.8) ** 1.5 * 1900;
    const cover =
      -0.2 +
      0.15 * smooth(200, 2200, rain) +
      0.12 * band(lat, 0, 0.13) +
      0.17 * band(Math.abs(lat), 0.98, 0.28) -
      0.17 * band(Math.abs(lat), 0.42, 0.17) +
      storm * 0.3 -
      eye * 0.8;
    const base = base0 + cover;
    let puffs = smooth(-0.03, 0.42, base + fine * 0.16);
    puffs = Math.max(
      puffs,
      smooth(0, 0.7, base + 0.12) * smooth(0.25, 0.9, cells + fine * 0.8) * 0.75,
    );
    out[k * 2] = Math.round(clamp(puffs * (0.82 + 0.5 * fine)) * 255);
    const swirl = fbm(px * 3, py * 3, pz * 3, 3);
    const cs = Math.cos(swirl);
    const sn = Math.sin(swirl);
    const streaks = fbm(
      (wx * cs + wz * sn) * 3 + sy,
      wy * 13 + sz,
      (wz * cs - wx * sn) * 3 + sx,
      7,
      0.6,
    );
    out[k * 2 + 1] = Math.round(smooth(0.02, 0.5, streaks + cover * 0.6) * 0.55 * 255);
  }
  return out;
}
