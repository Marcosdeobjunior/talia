/*
 * Um planeta por vez, compartilhado entre as telas: sair do globo não
 * interrompe o cálculo, e voltar não o refaz.
 */
import type { VaultFs } from "../../platform/types";
import type { PlanetJob, PlanetResult } from "./job";
import type { CityLight } from "./lights";
import type { PlanetInput, PlanetTextures } from "./terrain";

export interface PlanetRequest {
  /** Do relevo (`planetKey`). */
  key: string;
  /** Das cidades. */
  citiesKey: string;
  input(): PlanetInput;
  cities: CityLight[];
  /** Onde guardar o planeta (o projeto aberto). */
  fs: VaultFs | null;
}

export interface PlanetStoreDeps {
  levels: number[];
  start(
    job: PlanetJob,
    onResult: (r: PlanetResult) => void,
    onError: () => void,
  ): (() => void) | null;
  load(fs: VaultFs | null, key: string): Promise<PlanetTextures | null>;
  save(fs: VaultFs | null, key: string, textures: PlanetTextures): Promise<void>;
}

export function createPlanetStore(deps: PlanetStoreDeps) {
  let wanted: PlanetRequest | null = null;
  let result: PlanetResult | null = null;
  let resultKey = "";
  let cancel: (() => void) | null = null;
  /** Muda a cada relevo pedido: respostas atrasadas são ignoradas. */
  let turn = 0;
  let busy = false;
  let builtCities = "";
  let unavailable = false;
  let failedKey = "";
  const listeners = new Set<() => void>();

  const run = (request: PlanetRequest, cached: PlanetTextures | undefined, mine: number) => {
    builtCities = request.citiesKey;
    const job: PlanetJob = {
      input: request.input(),
      cities: request.cities,
      levels: deps.levels,
      cached,
    };
    const onResult = (r: PlanetResult) => {
      if (mine !== turn) return;
      result = r;
      resultKey = request.key;
      if (r.done) {
        busy = false;
        // não guardar (disco cheio, pasta protegida) só custa refazer depois
        if (!cached) deps.save(request.fs, request.key, r.textures).catch(() => {});
      }
      for (const fn of listeners) fn();
      // cidades mudaram enquanto o relevo era feito: agora só as luzes
      const next = wanted;
      if (r.done && next && next.citiesKey !== builtCities) {
        busy = true;
        run(next, r.textures, mine);
      }
    };
    cancel = deps.start(job, onResult, () => {
      if (mine !== turn) return;
      busy = false;
      failedKey = request.key;
      for (const fn of listeners) fn();
    });
    if (!cancel) {
      unavailable = true;
      busy = false;
      for (const fn of listeners) fn();
    }
  };

  return {
    get unavailable() {
      return unavailable;
    },
    /** O planeta pronto (ou o rascunho) deste relevo. */
    current(key: string): PlanetResult | null {
      return result && resultKey === key ? result : null;
    },
    /** O cálculo deste relevo parou com erro (falta de memória, por exemplo). */
    failed(key: string) {
      return failedKey === key;
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    request(request: PlanetRequest) {
      const previous = wanted;
      wanted = request;
      if (unavailable) return;
      if (previous?.key === request.key) {
        if (busy || failedKey === request.key || request.citiesKey === builtCities) return;
        // relevo pronto, cidades novas
        if (result && resultKey === request.key) {
          busy = true;
          run(request, result.textures, turn);
        }
        return;
      }
      cancel?.();
      cancel = null;
      const mine = ++turn;
      busy = true;
      failedKey = "";
      void deps
        .load(request.fs, request.key)
        .catch(() => null)
        .then((saved) => {
          if (mine === turn) run(wanted!, saved ?? undefined, mine);
        });
    },
  };
}

export type PlanetStore = ReturnType<typeof createPlanetStore>;
