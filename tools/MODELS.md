# Personagens em GLB

Os dois personagens adultos são derivados de dados [MakeHuman / MPFB2](https://github.com/makehumancommunity/mpfb2), distribuídos sob [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) no [pacote de dados do HumanForge](https://github.com/abdulrehman043/humanforge/blob/b629cbc9106f0565c909c4fa15cd91e5c98b38cf/LICENSE.ASSETS.md). O código do HumanForge (MIT) é usado apenas para produzir os modelos. O jogo carrega os arquivos locais já preparados.

- A malha, as deformações, os pesos, o esqueleto de 52 ossos e as expressões vêm do MPFB2. A máscara dos lábios usa o contorno interno da camada [lips_solid](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc/src/mpfb/data/uv_layers).
- O [pacote de sistema CC0](https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip) fornece pele, íris, sobrancelhas, cílios, cabelo short02, roupas female_casualsuit01 e male_casualsuit04, vestido dress_knee01 e calçados shoes03 e shoes05.
- Os cortes [Long sleek, por culturalibre](http://www.makehumancommunity.org/node/2893) e [Blunt bob, por MargaretToigo](http://www.makehumancommunity.org/node/1669) vêm do [pacote comunitário CC0](https://files2.makehumancommunity.org/asset_packs/hair01/hair01_cc0.zip).
- O gerador separa as roupas, cria estampas e variantes, ajusta os calçados e grava deformações de corpo, cabelo e expressão.

## Onde ajustar a aparência

- `tools/actors.mts` define as proporções de cada rosto no campo `detail`. As expressões são deformações separadas, aplicadas em tempo real.
- `tools/textiles.mts` gera a textura e o relevo das camisetas nas coordenadas UV da malha. Usa os mapas de normais do traje original nas calças e calcula tangentes para ambos. As dobras acompanham a roupa durante o movimento.
- `assets/faces.png` contém dois retratos fictícios gerados por IA para o Switch. Em `src/portrait.js`, os pontos da malha em repouso definem uma segunda projeção de textura. Os traços da pele acompanham a deformação dos vértices. As pálpebras, os olhos e os cílios mantêm a geometria própria. A textura é aplicada pelo jogo e não aparece na importação direta do GLB no Blender.
- `src/hair.js` sobrepõe mechas com transparência ao corte que vem do GLB. Elas usam o mesmo esqueleto, a cor do cabelo e sua deformação de comprimento. As curvas e os detalhes finos são reproduzíveis e independem de serviços externos.
- `src/motion.js` movimenta as duas superfícies de cada olho em torno de um pivô comum. O movimento parte sempre da pose de repouso. A postura em pé distribui o peso entre os lados, mantendo os pés apoiados.
- `src/stage.js` controla a luz incidente, o reflexo, o enquadramento e a sombra no chão. A câmera de retrato pressupõe uma pessoa em pé.

Se trocar o rosto ou as proporções da cabeça, confira o alinhamento das pálpebras, do nariz e dos lábios. Ajuste as linhas de `calibration` em `src/portrait.js` para os pontos correspondentes do novo retrato. A calibração usa uma câmera ortográfica frontal de 20 cm em uma imagem de 900 × 900 pixels. Os retratos ocupam um arquivo de 1774 × 887 pixels. Alterar o tamanho ou o recorte exige atualizar essas medidas. Teste também o perfil, o sorriso e o piscar durante a animação.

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
cp "$switch_dir/tools/actors.mts" "$switch_dir/tools/textiles.mts" humanforge/
cd humanforge
../node_modules/.bin/tsx actors.mts "$switch_dir/assets"
cd "$switch_dir"
npm test
npm run build
```

## Editar no Blender

Importe o GLB em um projeto novo, mantenha a escala métrica e preserve os nomes dos ossos, das malhas e das chaves de forma. Mantenha uma variante visível por categoria no editor e exporte todas no GLB. O cropped usa também a faixa de abdômen `midriff`. A minissaia é um recorte ajustado de `dress_knee01` e usa a meia-calça `tights`. As projeções adicionais de busto e glúteos nas peças são calculadas na geração dos modelos. As texturas usam WebP. O código de `src/stage.js` seleciona e colore as peças, e `src/motion.js` anima o esqueleto em tempo de execução.

A pele encoberta pelas roupas é omitida. Algumas medidas alteram somente o tecido visível. As deformações lineares aproximam mudanças anatômicas sem simulação de tecido. Ao trocar o figurino ou combinar medidas extremas, revise a silhueta e as interseções de roupas e cabelo em todas as poses. O formato dos arquivos privilegia a execução em navegador.
