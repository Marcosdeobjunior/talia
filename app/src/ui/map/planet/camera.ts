/* A câmera do globo no sistema das texturas do planeta. */

type Vec3 = readonly [number, number, number];

/** Direção na esfera: y para o norte, z na longitude 0 (radianos). */
export const planetDir = (lon: number, lat: number): Vec3 => [
  Math.cos(lat) * Math.sin(lon),
  Math.sin(lat),
  Math.cos(lat) * Math.cos(lon),
];

/** Para quem olha (`f`), direita (`r`) e cima (`u`) da tela, como no globo comum. */
export function planetCamera(lon: number, lat: number): { f: Vec3; r: Vec3; u: Vec3 } {
  const f = planetDir(lon, lat);
  const r: Vec3 = [Math.cos(lon), 0, -Math.sin(lon)];
  const u: Vec3 = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  return { f, r, u };
}

/** Quanto de nuvem mostrar: cheio no globo inteiro, nada de perto (para ver o chão). */
export function cloudAmount(zoom: number): number {
  const t = Math.max(0, Math.min(1, (zoom - 0.5) / 0.65));
  return 1 - t * t * (3 - 2 * t);
}
