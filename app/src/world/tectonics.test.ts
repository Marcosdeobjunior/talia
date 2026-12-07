import { describe, expect, it } from "vitest";
import { leadingEdge, makePlates, plateUplift, type Plate } from "./tectonics";
import { rng } from "./geom";

const at = (lat: number, lon: number): [number, number, number] => {
  const a = (lat * Math.PI) / 180;
  const o = (lon * Math.PI) / 180;
  return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)];
};

describe("placas tectônicas", () => {
  it("cria uma placa (ou duas) por continente e placas oceânicas no resto", () => {
    const plates = makePlates(rng(3), [
      { p: at(0, 0), r: 0.1 },
      { p: at(10, 120), r: 0.12 },
    ]);
    const cont = plates.filter((p) => p.continental).length;
    expect(cont).toBeGreaterThanOrEqual(2);
    expect(cont).toBeLessThanOrEqual(4);
    expect(plates.length - cont).toBeGreaterThanOrEqual(5);
  });

  it("dois continentes que se aproximam levantam uma cordilheira na fronteira", () => {
    // A placa oeste gira para leste e a leste para oeste (em torno do eixo norte).
    const plates: Plate[] = [
      { c: at(0, -20), w: 0, omega: [0, 0, 1], continental: true },
      { c: at(0, 20), w: 0, omega: [0, 0, -1], continental: true },
    ];
    expect(plateUplift(plates, at(0, 0))).toBeGreaterThan(0.8);
    expect(plateUplift(plates, at(0, -15))).toBeLessThan(0.05);
    // Se afastando: vale (rifte), não serra.
    const apart = plates.map((p) => ({ ...p, omega: [0, 0, -p.omega[2]] as const }));
    expect(plateUplift(apart, at(0, 0))).toBeLessThan(0);
  });

  it("a costa que fica na frente da placa em movimento é a da serra", () => {
    const plate: Plate = { c: at(0, 0), w: 0.1, omega: [0, 0, -1], continental: true };
    // Girando para oeste: a costa oeste (mar a oeste) é a frente; a leste, não.
    expect(leadingEdge(plate, at(0, 0), -1, 0)).toBeGreaterThan(0.9);
    expect(leadingEdge(plate, at(0, 0), 1, 0)).toBe(0);
  });
});
