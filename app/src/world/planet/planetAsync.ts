/*
 * Um worker por planeta: desistir de um cálculo (o mapa mudou) é encerrar o
 * worker. Sem worker (testes, CSP, navegador antigo) não há planeta realista, e
 * o globo segue com o desenho comum.
 */
import type { PlanetJob, PlanetResult } from "./job";
import PlanetWorker from "./planet.worker?worker&inline";

/** Devolve como desistir, ou null quando não há como calcular. */
export function startPlanet(
  job: PlanetJob,
  onResult: (result: PlanetResult) => void,
  onError: () => void,
): (() => void) | null {
  let worker: Worker;
  try {
    worker = new PlanetWorker();
  } catch {
    return null;
  }
  worker.onmessage = (e: MessageEvent<PlanetResult>) => {
    onResult(e.data);
    if (e.data.done) worker.terminate();
  };
  worker.onerror = (e) => {
    console.warn("planeta:", e.message);
    worker.terminate();
    onError();
  };
  worker.postMessage(job);
  return () => worker.terminate();
}
