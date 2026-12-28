import { describe, expect, it } from "vitest";
import type { PlanetJob, PlanetResult } from "./job";
import { createPlanetStore, type PlanetRequest } from "./store";
import type { PlanetTextures } from "./terrain";

const textures = (n: number) => ({ n }) as PlanetTextures;

function setup(saved: PlanetTextures | null = null) {
  const jobs: { job: PlanetJob; emit(r: Partial<PlanetResult>): void; cancelled: boolean }[] = [];
  const stored: string[] = [];
  const store = createPlanetStore({
    levels: [4, 8],
    start(job, onResult) {
      const entry = {
        job,
        cancelled: false,
        emit: (r: Partial<PlanetResult>) =>
          onResult({ textures: textures(8), ...r } as PlanetResult),
      };
      jobs.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
    load: async () => saved,
    save: async (_fs, key) => void stored.push(key),
  });
  return { store, jobs, stored };
}

const request = (key: string, citiesKey = "a"): PlanetRequest => ({
  key,
  citiesKey,
  input: () => ({ seed: 1 }) as never,
  cities: [],
  fs: null,
});
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("planeta compartilhado entre as telas", () => {
  it("calcula uma vez, avisa a cada etapa e guarda o completo", async () => {
    const { store, jobs, stored } = setup();
    let told = 0;
    store.subscribe(() => told++);
    store.request(request("m1"));
    store.request(request("m1"));
    await tick();
    expect(jobs.length).toBe(1);
    jobs[0]!.emit({ done: false });
    expect(store.current("m1")?.done).toBe(false);
    expect(stored).toEqual([]);
    jobs[0]!.emit({ done: true });
    await tick();
    expect(store.current("m1")?.done).toBe(true);
    expect(stored).toEqual(["m1"]);
    expect(told).toBe(2);
    store.request(request("m1"));
    await tick();
    expect(jobs.length).toBe(1);
  });

  it("usa o que está guardado no projeto", async () => {
    const { store, jobs, stored } = setup(textures(8));
    store.request(request("m1"));
    await tick();
    expect(jobs[0]!.job.cached).toBeDefined();
    jobs[0]!.emit({ done: true });
    await tick();
    expect(stored).toEqual([]);
  });

  it("mapa novo: desiste do anterior e não mostra o planeta velho", async () => {
    const { store, jobs } = setup();
    store.request(request("m1"));
    await tick();
    jobs[0]!.emit({ done: false });
    store.request(request("m2"));
    await tick();
    expect(jobs[0]!.cancelled).toBe(true);
    expect(store.current("m2")).toBeNull();
    jobs[0]!.emit({ done: true });
    expect(store.current("m2")).toBeNull();
  });

  it("cidade nova durante o cálculo não recomeça o relevo", async () => {
    const { store, jobs } = setup();
    store.request(request("m1", "a"));
    await tick();
    store.request(request("m1", "b"));
    await tick();
    expect(jobs.length).toBe(1);
    jobs[0]!.emit({ done: true });
    await tick();
    expect(jobs.length).toBe(2);
    expect(jobs[1]!.job.cached).toBeDefined();
    jobs[1]!.emit({ done: true });
    store.request(request("m1", "b"));
    await tick();
    expect(jobs.length).toBe(2);
  });

  it("sem worker, desiste sem insistir", async () => {
    const store = createPlanetStore({
      levels: [4, 8],
      start: () => null,
      load: async () => null,
      save: async () => {},
    });
    store.request(request("m1"));
    await tick();
    expect(store.unavailable).toBe(true);
    expect(store.current("m1")).toBeNull();
  });

  it("se o cálculo falha, avisa e não insiste", async () => {
    let fail = () => {};
    let started = 0;
    const store = createPlanetStore({
      levels: [4, 8],
      start: (_job, _onResult, onError) => {
        started++;
        fail = onError;
        return () => {};
      },
      load: async () => null,
      save: async () => {},
    });
    let told = 0;
    store.subscribe(() => told++);
    store.request(request("m1"));
    await tick();
    expect(store.failed("m1")).toBe(false);
    fail();
    expect(store.failed("m1")).toBe(true);
    expect(told).toBe(1);
    store.request(request("m1", "b"));
    await tick();
    expect(started).toBe(1);
    store.request(request("m2"));
    await tick();
    expect(started).toBe(2);
    expect(store.failed("m2")).toBe(false);
  });
});
