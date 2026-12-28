# Visual realista do mapa — plano

> Execução direta na sessão (superpowers:executing-plans).

**Goal:** o estilo Satélite desenhado com o gerador realista do protótipo aprovado.

**Architecture:** `world/realistic.ts` é uma função pura por blocos; `world/bakeAsync.ts` e o worker a
usam no modo `satelite`. A prévia rápida (`bakeBase`) fica como está.

**Tech Stack:** TypeScript, Web Workers, Vitest. Sem dependências novas.

**Spec:** `docs/superpowers/specs/2026-12-28-mapa-realista-design.md`

## Global Constraints

Sem dependências novas nem arquivos de arte externos; textos em pt-BR; commits em inglês.

## Review Focus

- Vista cruzando o meridiano de 180°: sem emenda.
- Blocos vizinhos: sem linha visível entre eles.
- Cidade no litoral: não pode ficar na água.
- Editar o terreno: a área pintada é refeita sem voltar o resto ao desenho antigo.
- Mapa antigo salvo: abre e o cache velho é ignorado.

### Task 1: Gerador realista

**Files:** create `app/src/world/realistic.ts`, `app/src/world/realistic.test.ts`; modify
`app/src/world/worldRender.ts` (exporta `riverLine(r, d)` e `roadLine(r, d)`).

**Produces:** `renderRealistic(map: RealisticMap, d: Derived, region: BaseRegion, res: number,
texture?: number): { data: Uint8ClampedArray<ArrayBuffer>; W: number; H: number }`, com
`RealisticMap = { burgs: {x, y, id}[]; states: {capital}[] }`.

- [ ] Testes: tamanho e alfa; blocos juntos ≈ imagem inteira; `x` e `x + COLS` iguais; cidade em terra
- [ ] Ver falhar; implementar a partir do protótipo com ruído periódico; ver passar; commit

### Task 2: Workers em blocos e cache

**Files:** modify `bakeAsync.ts`, `bake.worker.ts`, `hiCache.ts`, `hiCache.test.ts`.

**Produces:** `bakeTile(input, res, region, polar)` (realista só em `satelite` sem `polar`);
`BakeInput.map` com `burgs` e `capital`; chave do cache cobre cidades, rios e estradas.

- [ ] Teste: mover cidade muda a chave no satélite; ver falhar; implementar; ver passar; commit

### Task 3: Tela

**Files:** modify `ui/map/WorldMapView.tsx`, `ui/map/worldDraw.ts`.

- [ ] Rascunho de 3 px/célula antes do fundo de `PX_HI`; fundo anterior fica na tela ao refazer
- [ ] Trecho de perto limitado a 3,5 MP no satélite; sem contorno de costa; atlas usa o fundo nítido
- [ ] Conferir no navegador (Fantasia, Real, globo, edição de terreno); commit

### Task 4: Documentação

- [ ] `docs/arquitetura.md`, `docs/guia-do-usuario.md`; verificação completa; commit e push
