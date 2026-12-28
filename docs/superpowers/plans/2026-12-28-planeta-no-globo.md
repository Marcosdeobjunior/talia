# Planeta realista no globo — plano

**Spec:** `docs/superpowers/specs/2026-12-28-planeta-no-globo-design.md`

- [ ] 1. `world/planet/noise.ts` e `cube.ts`: ruído determinístico e cubo-esfera com vizinhos entre faces.
- [ ] 2. `world/planet/erosion.ts`: erosão fluvial; todo ponto de terra escoa até o mar.
- [ ] 3. `world/planet/terrain.ts`: altura, água, clima e nuvens a partir do mundo; a costa segue a do mapa.
- [ ] 4. `world/planet/lights.ts`: luzes em volta das cidades, só em terra.
- [ ] 5. `world/planet/key.ts`, `planet.worker.ts`, `planetAsync.ts`, cache em `.talia/cache/`.
- [ ] 6. `ui/map/planet/`: shader e renderizador WebGL2; câmera igual à do globo.
- [ ] 7. `GlobeView`: trocar o desenho no Satélite, com o globo antigo como reserva.
- [ ] 8. Conferência no navegador, desempenho, documentação e checagens.

**Review focus:** mundo sem cidades ou sem rios; mundo quase sem terra; pintar terreno com o
planeta na tela; trocar de estilo durante o cálculo; placa sem WebGL2.
