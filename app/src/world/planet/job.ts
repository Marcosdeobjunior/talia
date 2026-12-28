/* Um pedido de planeta, do começo ao fim (o que o worker executa). */
import { faceDirs, neighbors } from "./cube";
import { bakeLights, type CityLight } from "./lights";
import { bakePlanet, keepCitiesDry, type PlanetInput, type PlanetTextures } from "./terrain";

export interface PlanetJob {
  input: PlanetInput;
  cities: CityLight[];
  /** Resoluções da erosão; as duas últimas são entregues. */
  levels: number[];
  /** O planeta já pronto (do cache ou da vez anterior): só as cidades mudam. */
  cached?: PlanetTextures;
}

export interface PlanetResult {
  /** O relevo e o céu, sem nada das cidades (é o que se guarda). */
  textures: PlanetTextures;
  /** Altura com as cidades em terra firme. */
  height: Float32Array;
  lights: Uint8Array;
  /** Não vem mais nada depois deste. */
  done: boolean;
}

export function runPlanetJob(job: PlanetJob, emit: (result: PlanetResult) => void): void {
  const { input, cities, levels, cached } = job;
  const deliver = (textures: PlanetTextures, done: boolean) => {
    const { n } = textures;
    const height = keepCitiesDry(
      textures.height,
      n,
      cities.map((c) => c.dir),
    );
    const lights = cities.length
      ? bakeLights(cities, height, faceDirs(n), neighbors(n), n)
      : new Uint8Array(6 * n * n);
    emit({ textures, height, lights, done });
  };
  if (cached) return deliver(cached, true);
  const last = levels[levels.length - 1]!;
  bakePlanet(input, levels, (t) => deliver(t, t.n === last));
}
