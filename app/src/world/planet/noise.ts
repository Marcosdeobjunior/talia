/* Ruído de gradiente 3D e somas fractais usados para detalhar o planeta. */

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Sorteio fixo em [0, 1) para uma trinca de inteiros. */
export function hash(a: number, b: number, c = 0): number {
  let n = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/* 256 direções ao acaso e uma permutação: o canto sorteia o gradiente por consulta (rápido). */
const PERM = new Uint8Array(512);
const GRAD = new Float32Array(256 * 3);
for (let i = 0; i < 256; i++) PERM[i] = i;
for (let i = 255; i > 0; i--) {
  const j = Math.floor(hash(i, 17, 3) * (i + 1));
  [PERM[i], PERM[j]] = [PERM[j]!, PERM[i]!];
}
PERM.copyWithin(256, 0, 256);
for (let i = 0; i < 256; i++) {
  const z = hash(i, 1, 9) * 2 - 1;
  const a = hash(i, 2, 9) * Math.PI * 2;
  const r = Math.sqrt(1 - z * z) * 1.4;
  GRAD.set([r * Math.cos(a), r * Math.sin(a), z * 1.4], i * 3);
}

function grad(corner: number, x: number, y: number, z: number): number {
  const g = corner * 3;
  return GRAD[g]! * x + GRAD[g + 1]! * y + GRAD[g + 2]! * z;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Aproximadamente −1..1. */
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const fx = x - i;
  const fy = y - j;
  const fz = z - k;
  const u = fade(fx);
  const v = fade(fy);
  const w = fade(fz);
  const px = i & 255;
  const py = j & 255;
  const pz = k & 255;
  const a0 = PERM[px]! + py;
  const a1 = PERM[px + 1]! + py;
  const b00 = PERM[a0]! + pz;
  const b01 = PERM[a0 + 1]! + pz;
  const b10 = PERM[a1]! + pz;
  const b11 = PERM[a1 + 1]! + pz;
  const a = grad(PERM[b00]!, fx, fy, fz);
  const b = grad(PERM[b10]!, fx - 1, fy, fz);
  const c = grad(PERM[b01]!, fx, fy - 1, fz);
  const d = grad(PERM[b11]!, fx - 1, fy - 1, fz);
  const e = grad(PERM[b00 + 1]!, fx, fy, fz - 1);
  const f = grad(PERM[b10 + 1]!, fx - 1, fy, fz - 1);
  const g = grad(PERM[b01 + 1]!, fx, fy - 1, fz - 1);
  const h = grad(PERM[b11 + 1]!, fx - 1, fy - 1, fz - 1);
  const near = a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v;
  const far = e + (f - e) * u + (g + (h - g) * u - e - (f - e) * u) * v;
  return near + (far - near) * w;
}

export function fbm(x: number, y: number, z: number, octaves: number, gain = 0.5): number {
  let s = 0;
  let a = 0.5;
  for (let o = 0; o < octaves; o++) {
    s += a * noise(x, y, z);
    const nx = (0.8 * x - 0.6 * y) * 2.03 + 17.31;
    const t = 0.6 * x + 0.8 * y;
    y = (0.8 * t - 0.6 * z) * 2.03 + 17.31;
    z = (0.6 * t + 0.8 * z) * 2.03 + 17.31;
    x = nx;
    a *= gain;
  }
  return s;
}

/** Cristas (0..1): picos onde o ruído cruza o zero. */
export function ridged(x: number, y: number, z: number, octaves: number): number {
  let s = 0;
  let a = 0.5;
  let weight = 1;
  for (let o = 0; o < octaves; o++) {
    let n = 1 - Math.min(1, Math.abs(noise(x, y, z)));
    n *= n;
    s += a * n * weight;
    weight = clamp(n * 1.6);
    const nx = (0.8 * x - 0.6 * y) * 2.05 + 9.17;
    const t = 0.6 * x + 0.8 * y;
    y = (0.8 * t - 0.6 * z) * 2.05 + 9.17;
    z = (0.6 * t + 0.8 * z) * 2.05 + 9.17;
    x = nx;
    a *= 0.5;
  }
  return s;
}
