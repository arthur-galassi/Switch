# Imagens e animações pré-renderizadas

## Escolha de modelos humanos

Para manter a mesma identidade em ângulos diferentes, produza as cenas em um arquivo mestre por protagonista, com câmera, iluminação e roupa salvas. O Switch recebe apenas os quadros e filmes finais. Os modelos comerciais abaixo são candidatos para produção. As imagens deste protótipo foram geradas por IA para o projeto e não contêm os modelos da Daz ou da Epic.

| Opção | Uso no Switch |
| --- | --- |
| [Genesis 9 Starter Essentials](https://www.daz3d.com/genesis-9-starter-essentials) | Incluído gratuitamente com a conta e o Daz Studio. Para validar a câmera e as poses sem comprar os modelos HD, teste Laura e Matt. Inclui materiais de cabelo curto em várias cores. |
| [Victoria 9 HD](https://www.daz3d.com/victoria-9-hd) e [Michael 9 HD](https://www.daz3d.com/michael-9-hd) | Recomendação para as cenas de Ana e Léo com Daz Studio e Iray. Os dois têm materiais 8K e ajustes separados de rosto e corpo. Victoria inclui pele com sardas. Confira a lista de itens incluídos antes de escolher cabelos e roupas das imagens de divulgação. |
| [Genesis 9 Body Shapes](https://www.daz3d.com/genesis-9-body-shapes), [Head Shapes](https://www.daz3d.com/genesis-9-head-shapes) e [Expressions](https://www.daz3d.com/genesis-9-expressions) | Complementos para ajustar silhueta, rosto e atuação. Body Shapes inclui ajustes de cintura, quadris, busto, glúteos e coxas. |
| [MetaHuman](https://www.metahuman.com/) | Alternativa para sequências com captura de atuação facial no Unreal Engine. Exporte a sequência do Movie Render Queue para quadros e converta em vídeo. |

A [licença padrão da Daz](https://www.daz3d.com/interactive-license-info) cobre, em geral, imagens, vídeos e sequências de sprites renderizados. Verifique as condições de cada item e o [EULA](https://www.daz3d.com/eula). Distribuir conteúdo 3D exige outros direitos. Para MetaHuman, consulte a [licença](https://www.metahuman.com/license) e a seção 4(a)(i) do [EULA do Unreal](https://www.unrealengine.com/eula/unreal). Mantenha arquivos de trabalho, malhas, texturas de origem e instaladores licenciados fora do repositório.

## Fluxo de produção

1. Fixe o rosto, a pele, os olhos, o cabelo e as proporções de cada protagonista. Renderize um retrato frontal, um perfil e uma imagem de corpo inteiro antes de produzir as sequências.
2. Para o salão, fixe a pose e a câmera e varie só o material do cabelo. No espelho, renderize a câmera normal. O jogo inverte a imagem na horizontal.
3. Produza apenas estados visíveis e alcançáveis pelo roteiro. Uma bota não exige outro retrato. Se um corte altera o contorno, produza outro quadro. Para variações graduais de corpo, defina faixas visuais e confira a roupa em cada limite antes de usar uma mesma imagem em toda a faixa.
4. Exporte o quadro em WebP ou uma sequência curta em WebM sem áudio, com um WebP do primeiro quadro para quem prefere movimento reduzido. Para animações humanas, use o esqueleto do modelo e renderize todos os quadros. O protótipo já reproduz um filme do gravador. Os retratos são estáticos.

## Planos no SugarCube

```twee
:: Tintura
<<setHairColor "copper">>
<<scene "salon">><<pose "sitting">><<animation "touch_hair">><<expression "happy">>
<<render "finish">>
[[Olhar no espelho->Reflexo]]

:: Reflexo
<<scene "bedroom_mirror">><<animation "look_mirror">><<render "mirror">>
```

Use `<<render>>` depois da direção. Uma nova cena, pose, câmera, animação ou expressão desfaz essa seleção. O histórico conserva o identificador do plano e a ficha. [renders.js](../src/renders.js) compara os atributos visíveis com os valores de origem em [state.js](../src/state.js). Se a foto não corresponde, o personagem volta ao 3D com as mudanças feitas.

| Plano | Arquivo em [assets/renders](../assets/renders) | Enquadramento |
| --- | --- | --- |
| `room` | `ana-room.webp` ou `leo-room.webp` | Corpo inteiro, crachá na mão |
| `mirror` e `detail` | `ana-mirror.webp` ou `leo-mirror.webp` | Reflexo e aproximação |
| `salon` e `finish` | `ana-salon.webp` ou `leo-salon.webp` | Cadeira e detalhe do cabelo |
| `recorder` | `recorder.webm` e `recorder.webp` | Gravador na cabine, independente do protagonista |

As seis folhas quadradas contêm quatro fotos cada, com grade 2 × 2. Em cima ficam castanho e loiro. Embaixo ficam ruivo e preto. O recorte descarta três pixels das bordas. As fotos cobrem a roupa, o cabelo, a maquiagem e as medidas iniciais que aparecem no plano. Há pequenas diferenças de rosto e de cenário entre as imagens geradas.

Para substituir as imagens mantendo o mesmo esquema, troque os arquivos e rode `npm run build`. Para criar planos, registre o nome em `directions.render`, a seleção em [renders.js](../src/renders.js) e os arquivos em [media.js](../src/media.js). Para um clipe, associe o vídeo à sua imagem de espera e faça os dois terem a mesma proporção. Vídeos longos aumentam o tamanho do HTML incorporado.

## Gerar o vídeo do gravador

O cenário e os movimentos dos carretéis são originais. O Blender 4.3 usa Cycles para renderizar um terço de volta. Três raios idênticos permitem repetir os 24 quadros sem salto. Execute na raiz com Blender e FFmpeg instalados.

```sh
blender -b -P tools/recorder.py -a
ffmpeg -framerate 24 -start_number 1 -i /tmp/switch-recorder/take-%04d.png -vf "hqdn3d=4:3:2:2" -an -pix_fmt yuv420p -c:v libvpx-vp9 -threads 2 -crf 21 -b:v 0 -y assets/renders/recorder.webm
ffmpeg -i assets/renders/recorder.webm -frames:v 1 -quality 95 -y assets/renders/recorder.webp
npm run build
```
