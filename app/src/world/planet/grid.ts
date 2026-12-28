/* Leitura contínua dos campos do mapa (grade em latitude e longitude). */

const spline = (t: number, k: number) => {
  if (k === 0) return (1 - t) ** 3 / 6;
  if (k === 1) return (3 * t * t * t - 6 * t * t + 4) / 6;
  if (k === 2) return (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6;
  return (t * t * t) / 6;
};

/** B-spline cúbica em (x, y) de células; dá a volta em 180° e para nos polos. */
export function cubic(a: ArrayLike<number>, cols: number, rows: number, x: number, y: number) {
  const gx = x - 0.5;
  const gy = y - 0.5;
  const xi = Math.floor(gx);
  const yi = Math.floor(gy);
  const fx = gx - xi;
  const fy = gy - yi;
  let s = 0;
  for (let j = 0; j < 4; j++) {
    const row = Math.min(rows - 1, Math.max(0, yi + j - 1)) * cols;
    const wy = spline(fy, j);
    for (let i = 0; i < 4; i++)
      s += wy * spline(fx, i) * a[row + ((xi + i - 1 + cols * 2) % cols)]!;
  }
  return s;
}

/** Direção na esfera (y para o norte) → células. */
export function dirToCell(
  x: number,
  y: number,
  z: number,
  cols: number,
  rows: number,
): [number, number] {
  return [
    ((Math.atan2(x, z) / Math.PI + 1) / 2) * cols,
    (0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI) * rows,
  ];
}

export function cellToDir(
  cx: number,
  cy: number,
  cols: number,
  rows: number,
): [number, number, number] {
  const lon = (cx / cols) * 2 * Math.PI - Math.PI;
  const lat = Math.PI / 2 - (cy / rows) * Math.PI;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}
