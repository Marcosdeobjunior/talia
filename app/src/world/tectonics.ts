/**
 * Placas tectônicas simplificadas para o gerador de relevo.
 *
 * O planeta é dividido em placas (um diagrama de Voronoi com pesos sobre a
 * esfera): cada continente fica numa placa continental (o peso a faz grande o
 * bastante para caber o continente inteiro) e o resto do globo em placas
 * oceânicas. Cada placa gira em torno de um eixo próprio, então em cada ponto
 * da fronteira as duas placas se aproximam (convergência) ou se afastam.
 *
 * - Continental × continental, se aproximando: cordilheira larga dos dois lados
 *   (como o Himalaia).
 * - Continental × oceânica: serra do lado do continente, perto da costa (como os
 *   Andes), e fossa do lado do oceano.
 * - Oceânica × oceânica: arco de ilhas numa das placas (como o Japão).
 * - Placas se afastando: vale de rifte no continente, dorsal no fundo do mar.
 *
 * Distâncias em "meias voltas" (0 = mesmo ponto, 1 = lado oposto do planeta),
 * como no resto do gerador.
 */

export type V3 = readonly [number, number, number];

export interface Plate {
  /** Centro (vetor unitário). */
  c: V3;
  /** Peso: quanto a placa "cresce" além da distância pura (meias voltas). */
  w: number;
  /** Eixo de rotação × velocidade angular. */
  omega: V3;
  continental: boolean;
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const arc = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / Math.PI;
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const randomUnit = (rand: () => number): V3 => {
  const z = rand() * 2 - 1;
  const t = rand() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(t), r * Math.sin(t), z];
};

/** Ponto a `ang` meias voltas de `c`, na direção sorteada `t` (radianos). */
function offset(c: V3, ang: number, t: number): V3 {
  // Base do plano tangente em c.
  const up: V3 = Math.abs(c[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = norm([
    up[1] * c[2] - up[2] * c[1],
    up[2] * c[0] - up[0] * c[2],
    up[0] * c[1] - up[1] * c[0],
  ]);
  const e2: V3 = [
    c[1] * e1[2] - c[2] * e1[1],
    c[2] * e1[0] - c[0] * e1[2],
    c[0] * e1[1] - c[1] * e1[0],
  ];
  const a = ang * Math.PI;
  const d = Math.cos(t);
  const s = Math.sin(t);
  return norm([
    c[0] * Math.cos(a) + (e1[0] * d + e2[0] * s) * Math.sin(a),
    c[1] * Math.cos(a) + (e1[1] * d + e2[1] * s) * Math.sin(a),
    c[2] * Math.cos(a) + (e1[2] * d + e2[2] * s) * Math.sin(a),
  ]);
}

/**
 * Sorteia as placas: uma por continente (as grandes às vezes partidas em duas,
 * com uma cordilheira no meio) e placas oceânicas no resto.
 */
export function makePlates(rand: () => number, continents: { p: V3; r: number }[]): Plate[] {
  const spin = (): V3 => {
    const axis = randomUnit(rand);
    const speed = 0.4 + rand() * 0.6;
    return [axis[0] * speed, axis[1] * speed, axis[2] * speed];
  };
  const plates: Plate[] = [];
  // O peso deixa a fronteira um pouco além da costa (o continente cabe inteiro
  // na placa, mas a borda fica perto dela: serras costeiras como os Andes).
  for (const k of continents) {
    if (k.r > 0.15 && rand() < 0.6) {
      // Continente grande feito de duas placas que se chocaram.
      const t = rand() * Math.PI * 2;
      for (const side of [0, Math.PI])
        plates.push({
          c: offset(k.p, k.r * 0.4, t + side),
          w: k.r * 0.5,
          omega: spin(),
          continental: true,
        });
    } else plates.push({ c: k.p, w: k.r * 0.75, omega: spin(), continental: true });
  }
  const free = (c: V3) =>
    continents.every((k) => arc(k.p, c) > k.r + 0.03) &&
    plates.every((p) => p.continental || arc(p.c, c) > 0.12);
  // Placas oceânicas encostadas em cada continente, depois as do mar aberto.
  for (const k of continents)
    for (let n = 0; n < 3; n++) {
      const c = offset(k.p, k.r + 0.04 + rand() * 0.08, rand() * Math.PI * 2);
      if (free(c)) plates.push({ c, w: 0, omega: spin(), continental: false });
    }
  const want = plates.length + 5 + Math.floor(rand() * 4);
  for (let tries = 0; plates.length < want && tries < 400; tries++) {
    const c = randomUnit(rand);
    if (free(c)) plates.push({ c, w: 0, omega: spin(), continental: false });
  }
  return plates;
}

const bell = (d: number, at: number, width: number) => Math.exp(-(((d - at) / width) ** 2));

/**
 * Elevação causada pelas placas num ponto da esfera (vetor unitário): positiva
 * nas cordilheiras e arcos de ilhas, negativa nas fossas e riftes. Fica em
 * torno de −0,4 a 1.
 */
export function plateUplift(plates: Plate[], p: V3, out?: { plate: number }): number {
  let i1 = -1;
  let i2 = -1;
  let d1 = Infinity;
  let d2 = Infinity;
  for (let k = 0; k < plates.length; k++) {
    const pl = plates[k]!;
    const d = arc(pl.c, p) - pl.w;
    if (d < d1) {
      d2 = d1;
      i2 = i1;
      d1 = d;
      i1 = k;
    } else if (d < d2) {
      d2 = d;
      i2 = k;
    }
  }
  if (out) out.plate = i1;
  if (i2 < 0) return 0;
  const a = plates[i1]!;
  const b = plates[i2]!;
  // Distância até a fronteira (aproximada: metade da diferença entre as duas).
  const bd = (d2 - d1) / 2;
  if (bd > 0.12) return 0;
  // Normal da fronteira no plano tangente, apontando de a para b.
  const dx: V3 = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]];
  const pr = dot(dx, p);
  const n = norm([dx[0] - p[0] * pr, dx[1] - p[1] * pr, dx[2] - p[2] * pr]);
  // Velocidade de cada placa no ponto: ω × p.
  const vel = (w: V3): V3 => [
    w[1] * p[2] - w[2] * p[1],
    w[2] * p[0] - w[0] * p[2],
    w[0] * p[1] - w[1] * p[0],
  ];
  const va = vel(a.omega);
  const vb = vel(b.omega);
  const conv = Math.max(
    -1,
    Math.min(1, ((va[0] - vb[0]) * n[0] + (va[1] - vb[1]) * n[1] + (va[2] - vb[2]) * n[2]) / 1.2),
  );
  if (conv < 0) {
    // Placas se afastando: rifte no continente, dorsal no fundo do mar.
    return a.continental && b.continental
      ? conv * 0.25 * bell(bd, 0, 0.015)
      : -conv * 0.18 * bell(bd, 0, 0.02);
  }
  // Choque de continentes: cordilheira larga e alta dos dois lados.
  if (a.continental && b.continental) return conv * bell(bd, 0, 0.022);
  // Continente × oceano: a serra costeira vem de `leadingEdge` (segue a costa de
  // verdade); aqui fica só a fossa do lado do oceano.
  if (a.continental) return 0;
  if (b.continental) return -conv * 0.4 * bell(bd, 0, 0.012);
  // Oceânica × oceânica: a placa de índice menor passa por cima (arco de ilhas).
  return i1 < i2 ? conv * 0.85 * bell(bd, 0.014, 0.009) : -conv * 0.35 * bell(bd, 0, 0.01);
}

/**
 * Quanto a costa num ponto é a "frente" da placa (0 a 1): a placa avança na
 * direção de `out` (normal da costa para o mar, em leste/sul), então ali o
 * fundo do oceano mergulha por baixo e sobe uma serra (como os Andes).
 */
export function leadingEdge(plate: Plate, p: V3, outEast: number, outSouth: number): number {
  const w = plate.omega;
  const v: V3 = [w[1] * p[2] - w[2] * p[1], w[2] * p[0] - w[0] * p[2], w[0] * p[1] - w[1] * p[0]];
  const lon = Math.atan2(p[1], p[0]);
  const lat = Math.asin(Math.max(-1, Math.min(1, p[2])));
  const east = -Math.sin(lon) * v[0] + Math.cos(lon) * v[1];
  const north =
    -Math.sin(lat) * Math.cos(lon) * v[0] -
    Math.sin(lat) * Math.sin(lon) * v[1] +
    Math.cos(lat) * v[2];
  const along = east * outEast - north * outSouth;
  const t = Math.max(0, Math.min(1, (along - 0.1) / 0.5));
  return t * t * (3 - 2 * t);
}
