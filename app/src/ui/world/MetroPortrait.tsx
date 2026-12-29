/*
 * A prévia de uma metrópole nas fichas: a cidade inteira vista de cima (as ruas
 * de perto ficam no mapa, onde só o trecho à vista é montado).
 */
import { useEffect, useMemo, useRef } from "react";
import { metroCount, planMetro } from "../../world/metro";
import type { MapOptions } from "../../world/village";
import { metroPortrait } from "../map/city/metroDraw";

export function MetroPortrait({ options, name }: { options: MapOptions; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const plan = useMemo(() => {
    const geo = options.geo!;
    return planMetro({
      seed: options.seed,
      population: geo.population!,
      era: geo.era,
      style: geo.style,
      sector: geo.sector,
      wonder: geo.wonder,
      walls: options.walls,
      citadel: options.citadel,
    });
  }, [options]);
  /** Em milhares, arredondado: o número exato muda com a água em volta. */
  const count = useMemo(() => Math.round(metroCount(plan) / 1000) * 1000, [plan]);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const image = metroPortrait(plan);
    c.width = 640;
    c.height = 400;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = options.geo!.ground ?? "#5f7040";
    ctx.fillRect(0, 0, 640, 400);
    // a mancha urbana ocupa o meio do quadro da cidade
    ctx.drawImage(image, 70, -50, 500, 500);
  }, [plan, options]);
  return (
    <>
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Vista aérea de ${name}`}
        style={{
          // o mapa estende os canvas dele; este fica no fluxo da janela
          position: "static",
          display: "block",
          width: "100%",
          aspectRatio: "16 / 10",
          flexShrink: 0,
          borderRadius: 12,
        }}
      />
      <p className="burg-preview-style">
        Metrópole de{" "}
        {((plan.radius * 4) / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} km de
        largura · cerca de {count.toLocaleString("pt-BR")} construções
      </p>
    </>
  );
}
