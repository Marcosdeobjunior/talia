# Visual realista do mapa (estilo Satélite)

Aprovado pelo autor do projeto a partir de um protótipo (comparação antes × depois).

## Objetivo

O estilo **Satélite** fica com gráficos realistas nas duas épocas: em **Fantasia**, montanhas com
erosão, florestas, praias, água com profundidade, castelos e casas; em **Real**, aparência de
satélite com lavouras e quarteirões.

## Fora do escopo

Os outros estilos (Relevo, Altitude, Clima, Político…), o gerador do mundo (continentes, rios,
cidades, estados), o disco dos polos do globo e sprites/texturas externas.

## Abordagens consideradas

- **Síntese procedural por pixel, como em jogos (escolhida):** erosão por sulcos, sombras
  projetadas, árvores carimbadas; roda nos workers que já existem. Mais lenta que o desenho atual.
- Sprites prontos (CC0): rápido, porém ilustrado e repetitivo.
- Só refinar o desenho atual: ganho pequeno.
- Motor WebGL: mais rápido, mas duplica o caminho de desenho e exigiria um segundo desenho para a
  exportação e para máquinas sem WebGL.

## Regras

- Mapas salvos não mudam: o detalhe é gerado só na tela e na exportação.
- Blocos vizinhos têm de encaixar sem emenda, inclusive no meridiano de 180°.
- A interface nunca trava: a imagem rápida atual aparece primeiro e é trocada quando a nova fica
  pronta.
- Rios, estradas, fronteiras, nomes e marcadores continuam vetoriais (as camadas ligam e
  desligam); o relevo novo só abre o vale sob os rios e garante terra sob cidades e estradas.
