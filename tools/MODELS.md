# Personagens em GLB

Os dois personagens adultos são derivados de dados [MakeHuman / MPFB2](https://github.com/makehumancommunity/mpfb2), distribuídos sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) no [pacote de dados do HumanForge](https://github.com/abdulrehman043/humanforge/blob/b629cbc9106f0565c909c4fa15cd91e5c98b38cf/LICENSE.ASSETS.md). O código do HumanForge (MIT) é usado apenas para produzir os modelos. O jogo carrega os arquivos locais já preparados.

- A malha, as deformações, os pesos, o esqueleto de 52 ossos e as expressões vêm do MPFB2. A máscara dos lábios usa o contorno interno da camada [lips_solid](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data/uv_layers).
- O [pacote de sistema CC0](https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) fornece pele, íris, sobrancelhas, cílios, cabelo short02, roupas female_casualsuit01 e male_casualsuit04 e calçados shoes03 e shoes05.
- Os cortes [Long sleek, por culturalibre](http://www.makehumancommunity.org/node/2893) e [Blunt bob, por MargaretToigo](http://www.makehumancommunity.org/node/1669) vêm do [pacote comunitário CC0](https://files2.makehumancommunity.org/asset_packs/hair01/hair01_cc0.zip).
- O gerador separa as roupas, cria estampas e variantes, ajusta os calçados e grava deformações de corpo, cabelo e expressão.

## Regenerar os modelos

Passo opcional para editar a geometria. No diretório do Switch, com Git, Node 24 e npm, use um diretório de trabalho temporário para isolar as dependências do gerador.

```sh
switch_dir="$PWD"
work=$(mktemp -d)
cd "$work"
git clone https://github.com/abdulrehman043/humanforge.git
git -C humanforge checkout --detach b629cbc9106f0565c909c4fa15cd91e5c98b38cf
npm init -y
npm install --save-exact tsx@4.20.5 three@0.182.0 fflate@0.8.2 sharp@0.33.5 \
  @gltf-transform/core@4.2.1 @gltf-transform/extensions@4.2.1 @gltf-transform/functions@4.2.1
cp "$switch_dir/tools/actors.mts" humanforge/
cd humanforge
../node_modules/.bin/tsx actors.mts "$switch_dir/assets"
cd "$switch_dir"
npm test
npm run build
```

## Editar no Blender

Importe o GLB em um projeto novo, mantenha a escala métrica e preserve os nomes dos ossos, das malhas e das chaves de forma. As malhas de cabelo, camiseta, calça e sapato vêm em pares. Oculte uma variante de cada par para trabalhar no editor e exporte ambas no GLB. As texturas usam WebP. O código de `src/stage.js` seleciona e colore as peças, e `src/motion.js` anima o esqueleto em tempo de execução.

A pele encoberta pelas roupas é omitida. Algumas medidas alteram somente o tecido visível. As deformações lineares aproximam mudanças anatômicas sem simulação de tecido. Ao trocar o figurino ou combinar medidas extremas, revise a silhueta e as interseções de roupas e cabelo em todas as poses. O formato dos arquivos privilegia a execução em navegador.
