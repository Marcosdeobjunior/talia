# Planeta realista no globo

Aprovado pelo autor em cima de uma prévia (fotos do globo com o mundo dele): "Aprovar e integrar".

## O que muda

- No **Globo**, estilo **Satélite**, o planeta é desenhado como no gerador "Cormar" (projeto
  Godot do autor): relevo com vales escavados por erosão, água com profundidade, atmosfera,
  estrelas, nuvens com sombra e luzes das cidades no lado da noite.
- Vale para Fantasia e Real.

## O que não muda

- Menus, botões, nomes, cidades, marcadores, zoom, clique e edição.
- O mundo (heights, cidades, reinos): os mapas salvos continuam os mesmos.
- Plano, Polos, Atlas, os outros estilos e o gerador de mundos.
- Sem relevo 3D nem vista inclinada (pedido do autor).

## Como

- Os dados do mundo viram texturas de cubo (`world/planet/`), calculadas num Web Worker: primeiro
  um rascunho (faces de 512), depois o completo (1024). Ficam guardadas em `.talia/cache/`.
- Um renderizador WebGL2 próprio (`ui/map/planet/`) desenha a esfera; fronteiras, províncias,
  estradas e rotas vêm do mesmo desenho vetorial de sempre, por cima.
- Enquanto o planeta não está pronto (ou durante a pintura de terreno, ou sem WebGL2), o globo
  antigo continua na tela.

## Abordagens consideradas

- **Portar o gerador inteiro do Cormar** (compute shaders): visual idêntico, mas troca os mundos.
  Recusada pelo autor.
- **Gerar as texturas na placa de vídeo**: mais rápido, bem mais complexo e sem teste
  automatizado. Fica para depois se o tempo de preparo incomodar.
- **Gerar em TypeScript num worker** (escolhida): é o que produziu a prévia aprovada.

## Decisões minhas

- Nuvens ligadas por padrão no Satélite (a prévia aprovada tem nuvens); quem já clicou no botão
  mantém a escolha.
- O botão ☾ põe o Sol de modo que a noite apareça de imediato.
