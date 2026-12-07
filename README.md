# Tália

App desktop para escritores: projetos guardados localmente em um vault (pasta) e sincronização opcional pela nuvem do próprio usuário (Google Drive). Venda única via lojas (Microsoft Store / Mac App Store).

Feito com **Tauri 2** (Rust) + **React 19** + **TypeScript**; editor **TipTap + Yjs**.

## Funções

- **Manuscrito:** capítulos e cenas em Markdown, editor com destaque, alinhamento, anexos, `[[links]]`, menções e comentários.
- **Mundo:** fichas de personagens, lugares e organizações; linha do tempo e calendários próprios; idiomas inventados com escrita gerada; metas de escrita.
- **Mapa-múndi** procedural e editável (relevo, clima, rios, estados, cidades, globo 3D).
- **Enredo:** quadro de mapa mental com cartões e ligações.
- **Elo** (grafo de conexões), busca, histórico de versões, lixeira, música ambiente.
- **Exportar** (Word, PDF, EPUB, Markdown, texto) e **Diagramação** (capa, lombada, miolo, verificação para gráfica).
- **Sincronização** opcional com o Google Drive, com mescla de edições.

## Estrutura

- `app/` — o aplicativo. Veja [`app/README.md`](app/README.md) para rodar.
- `site/` — landing page estática (um único `index.html`, sem build).
- `docs/` — documentação completa ([índice](docs/README.md)):
  [guia do usuário](docs/guia-do-usuario.md), [arquitetura](docs/arquitetura.md) e
  [formato do projeto](docs/formato-do-projeto.md).
- [`CONTEXTO.txt`](CONTEXTO.txt) — resumo do projeto para retomar o trabalho (ou dar contexto a uma IA).
- [`CLAUDE.md`](CLAUDE.md) — regras de código para o Claude Code.

## Começo rápido

```bash
cd app
pnpm install
pnpm dev          # interface no navegador, sem Rust
pnpm tauri dev    # app desktop completo
pnpm test
```
