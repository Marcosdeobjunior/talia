/*
 * Cubo-esfera: seis faces N × N (na ordem e orientação dos cubemaps do WebGL),
 * sem o repuxamento dos polos de um mapa em latitude e longitude. O texel
 * (x, y) da face f tem índice (f * N + y) * N + x.
 */

/* eixo s, eixo t e normal de cada face: +X, −X, +Y, −Y, +Z, −Z */
const SA = [0, 0, -1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0];
const TA = [0, -1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, -1, 0, 0, -1, 0];
const NA = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];

const clampCell = (v: number, N: number) => Math.min(N - 1, Math.max(0, v));

/** Direção (unitária) do centro de cada texel, três números por texel. */
export function faceDirs(N: number): Float32Array {
  const d = new Float32Array(6 * N * N * 3);
  let k = 0;
  for (let f = 0; f < 6; f++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++, k += 3) {
        const s = ((x + 0.5) / N) * 2 - 1;
        const t = ((y + 0.5) / N) * 2 - 1;
        const vx = NA[f * 3]! + SA[f * 3]! * s + TA[f * 3]! * t;
        const vy = NA[f * 3 + 1]! + SA[f * 3 + 1]! * s + TA[f * 3 + 1]! * t;
        const vz = NA[f * 3 + 2]! + SA[f * 3 + 2]! * s + TA[f * 3 + 2]! * t;
        const l = Math.hypot(vx, vy, vz);
        d[k] = vx / l;
        d[k + 1] = vy / l;
        d[k + 2] = vz / l;
      }
  return d;
}

const faceOf = (x: number, y: number, z: number) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax >= ay && ax >= az) return x > 0 ? 0 : 1;
  if (ay >= az) return y > 0 ? 2 : 3;
  return z > 0 ? 4 : 5;
};

/** Texel na direção dada. */
export function cellOfDir(x: number, y: number, z: number, N: number): number {
  const f = faceOf(x, y, z);
  const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
  const s = (x * SA[f * 3]! + y * SA[f * 3 + 1]! + z * SA[f * 3 + 2]!) / m;
  const t = (x * TA[f * 3]! + y * TA[f * 3 + 1]! + z * TA[f * 3 + 2]!) / m;
  const i = clampCell(Math.floor((s * 0.5 + 0.5) * N), N);
  const j = clampCell(Math.floor((t * 0.5 + 0.5) * N), N);
  return (f * N + j) * N + i;
}

const OFFSETS = [-1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, -1, -1, 1, 1, 1];

/** Oito vizinhos de cada texel (os quatro primeiros são os de lado). */
export function neighbors(N: number): Int32Array {
  const nb = new Int32Array(6 * N * N * 8);
  let k = 0;
  for (let f = 0; f < 6; f++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++, k++)
        for (let o = 0; o < 8; o++) {
          const qx = x + OFFSETS[o * 2]!;
          const qy = y + OFFSETS[o * 2 + 1]!;
          const outX = qx < 0 || qx >= N;
          const outY = qy < 0 || qy >= N;
          if (!outX && !outY) {
            nb[k * 8 + o] = (f * N + qy) * N + qx;
            continue;
          }
          // passou da borda: acha na face ao lado o texel encostado na mesma aresta
          let s = ((qx + 0.5) / N) * 2 - 1;
          let t = ((qy + 0.5) / N) * 2 - 1;
          if (outX) s = qx < 0 ? -1 : 1;
          if (outY) t = qy < 0 ? -1 : 1;
          const v = [0, 1, 2].map((c) => NA[f * 3 + c]! + SA[f * 3 + c]! * s + TA[f * 3 + c]! * t);
          // a face vizinha é a da aresta atravessada (no canto, a do eixo x)
          const axis = [0, 1, 2].map((c) => (outX ? SA[f * 3 + c]! * s : TA[f * 3 + c]! * t));
          const g = faceOf(axis[0]!, axis[1]!, axis[2]!);
          const s2 = v[0]! * SA[g * 3]! + v[1]! * SA[g * 3 + 1]! + v[2]! * SA[g * 3 + 2]!;
          const t2 = v[0]! * TA[g * 3]! + v[1]! * TA[g * 3 + 1]! + v[2]! * TA[g * 3 + 2]!;
          const i = clampCell(Math.floor((s2 * 0.5 + 0.5) * N), N);
          const j = clampCell(Math.floor((t2 * 0.5 + 0.5) * N), N);
          nb[k * 8 + o] = (g * N + j) * N + i;
        }
  return nb;
}

/** Leva um campo de faces n × n para faces N × N (bilinear, sem emendas). */
export function resample(
  src: Float32Array,
  n: number,
  dirs: Float32Array,
  N: number,
): Float32Array {
  const out = new Float32Array(6 * N * N);
  let k = 0;
  for (let f = 0; f < 6; f++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++, k++) {
        const gx = ((x + 0.5) * n) / N - 0.5;
        const gy = ((y + 0.5) * n) / N - 0.5;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        let s = 0;
        for (let j = 0; j < 2; j++)
          for (let i = 0; i < 2; i++) {
            const xx = x0 + i;
            const yy = y0 + j;
            const inside = xx >= 0 && xx < n && yy >= 0 && yy < n;
            const from = inside
              ? (f * n + yy) * n + xx
              : cellOfDir(dirs[k * 3]!, dirs[k * 3 + 1]!, dirs[k * 3 + 2]!, n);
            s += src[from]! * (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
          }
        out[k] = s;
      }
  return out;
}
