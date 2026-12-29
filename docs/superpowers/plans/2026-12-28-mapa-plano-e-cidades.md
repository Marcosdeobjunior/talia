# Mapa plano realista e cidades no zoom — plano

**Meta:** o mapa plano com o mesmo relevo do globo, um alternador **Satélite / Mapa** e, ao
aproximar de uma cidade, as ruas e construções dela. Design aprovado pelo autor em maquetes.

**Arquitetura:** o mapa plano desenha o planeta já calculado para o globo (`world/planet/`) num
canvas WebGL2 por baixo das linhas e nomes de `drawWorld`. A cidade é a mesma da ficha
(`settlementInfo` + `generateVillage`), desenhada em canvas e posta sobre o mapa, ampliada
(0,6 célula de largura) para aparecer antes de o relevo virar um borrão. Sem WebGL2, ou em outros
estilos, vale o desenho anterior.

- [ ] `ui/map/city/zoom.ts` (+ teste): quando a cidade aparece, até onde se aproxima e onde ancora.
- [ ] `ui/map/planet/gl.ts`, `flat.ts`, `FLAT_FRAGMENT`: desenho plano do planeta e foto inteira.
- [ ] `ui/map/city/draw.ts`: cidade em Satélite e em Mapa, com nomes e escala em metros.
- [ ] `ui/map/worldDraw.ts`: linhas no jeito de mapa de ruas; não redesenhar rios da placa de vídeo.
- [ ] `ui/map/WorldMapView.tsx`: ligar tudo (alternador, zoom, exportação, "Ver ruas").
- [ ] Documentação, verificações, versão web de teste.
