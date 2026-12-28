/* Calcula o planeta fora da linha da interface. */
import { runPlanetJob, type PlanetJob } from "./job";

self.onmessage = (e: MessageEvent<PlanetJob>) => {
  runPlanetJob(e.data, (result) => self.postMessage(result));
};
