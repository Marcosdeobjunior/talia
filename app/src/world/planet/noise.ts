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

/** Produto do gradiente sorteado no canto (i, j, k) pelo deslocamento até o ponto. */
function grad(i: number, j: number, k: number, x: number, y: number, z: number): number {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  // três bytes do mesmo sorteio viram as três componentes (−1..1)
  return (
    (((n & 255) - 127.5) * x + (((n >>> 8) & 255) - 127.5) * y + (((n >>> 16) & 255) - 127.5) * z) /
    127.5
  );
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
  const a = grad(i, j, k, fx, fy, fz);
  const b = grad(i + 1, j, k, fx - 1, fy, fz);
  const c = grad(i, j + 1, k, fx, fy - 1, fz);
  const d = grad(i + 1, j + 1, k, fx - 1, fy - 1, fz);
  const e = grad(i, j, k + 1, fx, fy, fz - 1);
  const f = grad(i + 1, j, k + 1, fx - 1, fy, fz - 1);
  const g = grad(i, j + 1, k + 1, fx, fy - 1, fz - 1);
  const h = grad(i + 1, j + 1, k + 1, fx - 1, fy - 1, fz - 1);
  const near = a + (b - a) * u + (c + (d - c) * u - a - (b - a) * u) * v;
  const far = e + (f - e) * u + (g + (h - g) * u - e - (f - e) * u) * v;
  return (near + (far - near) * w) * 1.05;
}

export function fbm(x: number, y: number, z: number, octaves: number, gain = 0.5): number {
  let s = 0;
  let a = 0.5;
  for (let o = 0; o < octaves; o++) {
    s += a * noise(x, y, z);
    x = x * 2.03 + 17.31;
    y = y * 2.03 + 17.31;
    z = z * 2.03 + 17.31;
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
    x = x * 2.05 + 9.17;
    y = y * 2.05 + 9.17;
    z = z * 2.05 + 9.17;
    a *= 0.5;
  }
  return s;
}
