/*
 * Erosão fluvial na cubo-esfera: cada ponto de terra escoa para o mar
 * (inundação por prioridade), e a água que se junta cava o vale (lei de
 * potência da vazão, resolvida do mar para as nascentes). É o que dá às
 * montanhas os vales ramificados que se veem de satélite.
 */
import { hash } from "./noise";

export interface Drainage {
  /** Texels de terra, do litoral para as nascentes. */
  order: Int32Array;
  /** Para onde cada texel de terra escoa. */
  receiver: Int32Array;
  /** 1 quando o escoamento vai na diagonal (percurso mais longo). */
  diagonal: Uint8Array;
  count: number;
}

export function drainage(
  height: Float32Array,
  land: Uint8Array,
  nb: Int32Array,
  round: number,
): Drainage {
  const M = land.length;
  const order = new Int32Array(M);
  const receiver = new Int32Array(M);
  const diagonal = new Uint8Array(M);
  const level = new Float32Array(M);
  const seen = new Uint8Array(M);
  const heapCell = new Int32Array(M);
  const heapKey = new Float32Array(M);
  let size = 0;
  let count = 0;

  const push = (cell: number, key: number) => {
    let c = size++;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heapKey[p]! <= key) break;
      heapCell[c] = heapCell[p]!;
      heapKey[c] = heapKey[p]!;
      c = p;
    }
    heapCell[c] = cell;
    heapKey[c] = key;
  };
  const pop = () => {
    const top = heapCell[0]!;
    const cell = heapCell[--size]!;
    const key = heapKey[size]!;
    let c = 0;
    for (;;) {
      let m = c * 2 + 1;
      if (m >= size) break;
      if (m + 1 < size && heapKey[m + 1]! < heapKey[m]!) m++;
      if (heapKey[m]! >= key) break;
      heapCell[c] = heapCell[m]!;
      heapKey[c] = heapKey[m]!;
      c = m;
    }
    heapCell[c] = cell;
    heapKey[c] = key;
    return top;
  };

  // as saídas: o mar encostado na terra
  for (let k = 0; k < M; k++) {
    if (land[k]) continue;
    seen[k] = 1;
    for (let o = 0; o < 4; o++)
      if (land[nb[k * 8 + o]!]) {
        push(k, 0);
        break;
      }
  }
  while (size) {
    const k = pop();
    if (land[k]) order[count++] = k;
    for (let o = 0; o < 8; o++) {
      const j = nb[k * 8 + o]!;
      if (seen[j]) continue;
      seen[j] = 1;
      receiver[j] = k;
      diagonal[j] = o >= 4 ? 1 : 0;
      // um tiquinho de sorteio espalha os caminhos onde o chão é plano
      level[j] = Math.max(height[j]!, level[k]! + 1e-5 + hash(j, round, 7) * 2e-5);
      push(j, level[j]!);
    }
  }
  return { order, receiver, diagonal, count };
}

export interface ErosionInput {
  /** Soerguimento de cada texel: o quanto a montanha cresce ali. */
  uplift: Float32Array;
  land: Uint8Array;
  nb: Int32Array;
  /** Lado da face. */
  n: number;
  iterations: number;
  /** Relevo de partida (de uma resolução menor); sem ele, quase plano. */
  from?: Float32Array;
}

/** Altura (km) de cada texel depois de erodido; o mar fica em 0. */
export function erode({ uplift, land, nb, n, iterations, from }: ErosionInput): Float32Array {
  const M = land.length;
  const h = new Float32Array(M);
  for (let k = 0; k < M; k++)
    if (land[k])
      h[k] =
        (from ? Math.max(0.002, from[k]!) : 0.01 + uplift[k]!) + 0.004 * hash(k, n, 3) * (512 / n);
  const area = new Float32Array(M);
  const cell = (512 / n) ** 2;
  let d: Drainage | null = null;
  for (let it = 0; it < iterations; it++) {
    // o caminho da água muda devagar: refaz a cada três voltas
    if (it % 3 === 0 || !d) d = drainage(h, land, nb, it);
    const { order, receiver, diagonal, count } = d;
    for (let q = 0; q < count; q++) area[order[q]!] = cell;
    for (let q = count - 1; q >= 0; q--) {
      const k = order[q]!;
      const r = receiver[k]!;
      if (land[r]) area[r]! += area[k]!;
    }
    for (let q = 0; q < count; q++) {
      const k = order[q]!;
      const r = receiver[k]!;
      const step = diagonal[k] ? 1.41 : 1;
      const f = (0.55 * Math.sqrt(area[k]!) * (n / 512)) / step;
      const down = land[r] ? h[r]! : 0;
      const v = (h[k]! + uplift[k]! * 0.42 + f * down) / (1 + f);
      // encosta não passa do ângulo de repouso
      h[k] = Math.min(v, down + (0.55 + 0.5 * uplift[k]!) * (512 / n) * 0.16 * step);
    }
  }
  return h;
}
