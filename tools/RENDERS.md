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

As seis folhas de variações de cabelo contêm quatro fotos cada, com grade 2 × 2. Em cima ficam castanho e loiro. Embaixo ficam ruivo e preto. O recorte descarta três pixels das bordas. As fotos cobrem a roupa, o cabelo, a maquiagem e as medidas iniciais que aparecem no plano. Há pequenas diferenças de rosto e de cenário entre as imagens geradas.

As duas folhas adicionais `ana-fashion.webp` e `leo-fashion.webp` servem aos planos `room` e `fitting`. A coluna esquerda contém a blusa e a direita contém o cropped. As linhas correspondem ao jeans e à minissaia. Os planos `profile` e `rear` usam o modelo 3D até receberem renders próprios.

Para substituir as imagens mantendo o mesmo esquema, troque os arquivos e rode `npm run build`. Para criar planos, registre o nome em `directions.render`, a seleção em [renders.js](../src/renders.js) e os arquivos em [media.js](../src/media.js). Para um clipe, associe o vídeo à sua imagem de espera e faça os dois terem a mesma proporção. Vídeos longos aumentam o tamanho do HTML incorporado.

## Gerar o vídeo do gravador

O cenário e os movimentos dos carretéis são originais. O Blender 4.3 usa Cycles para renderizar um terço de volta. Três raios idênticos permitem repetir os 24 quadros sem salto. Execute na raiz com Blender e FFmpeg instalados.

```sh
blender -b -P tools/recorder.py -a
ffmpeg -framerate 24 -start_number 1 -i /tmp/switch-recorder/take-%04d.png -vf "hqdn3d=4:3:2:2" -an -pix_fmt yuv420p -c:v libvpx-vp9 -threads 2 -crf 21 -b:v 0 -y assets/renders/recorder.webm
ffmpeg -i assets/renders/recorder.webm -frames:v 1 -quality 95 -y assets/renders/recorder.webp
npm run build
```

## Integração com Genesis 9

A integração usa arquivos finalizados. O jogo roda sem o Daz Studio. O gerador de fila escreve uma lista de trabalhos em JSON e a compilação incorpora os arquivos encontrados. É preciso produzir as cenas no Daz Studio separadamente. O protótipo usa as imagens e os GLBs do projeto até a entrega desses renders.

### Produzir um plano

1. Crie uma cena mestre no Daz Studio para cada protagonista adulto. Os perfis sugeridos para começar são Laura e Matt do Genesis 9 Starter Essentials. Configure rosto, cabelo, olhos, roupas, iluminação e câmera. Guarde as cenas originais fora do Git.
2. Abra uma cena no jogo e execute `SugarCube.setup.genesisJob()` no console. A função devolve os parâmetros exatos da partida e o nome de saída, ou `null` quando o plano não pede um render de personagem. No Chromium, use `copy(JSON.stringify(SugarCube.setup.genesisJob(), null, 2))` para copiar.
3. Aplique as proporções, o figurino e a pose indicados pelo plano. `profile` é de lado, `rear` é de costas e `fitting` é de frente. As metas de `dials` para Genesis 9 Body Shapes são relativas à base. Calibre os limites em cada figura. Se o controle de glúteos não aceitar valores negativos, use um preset de redução próprio. Confira se as peças acompanham as deformações.
4. Renderize um quadro quadrado completo, sem moldura e sem espelhar. Salve com o nome de `file` em `assets/genesis9/`. Aceitam-se PNG ou WebP. Um WebM opcional de mesmo nome usa a imagem como cartaz. Use apenas um formato de imagem por chave.
5. Execute `npm run build`. Para usar outra pasta, defina a variável de ambiente `SWITCH_G9` na compilação e na geração da fila. A pasta padrão é ignorada pelo Git, mas o HTML gerado contém os quadros e vídeos. Distribua apenas materiais licenciados para esse fim.

O arquivo exato tem prioridade sobre as fotos e sobre a cena em 3D. O compilador rejeita chaves inválidas, imagens duplicadas e clipes sem cartaz. Se uma foto incorporada não puder ser decodificada, o jogo tenta abrir a cena 3D. A ferramenta não baixa modelos e não altera a biblioteca do Daz.

### Gerar uma fila

```sh
npm run --silent genesis9 -- starter > fila.json
```

| Lote | Conteúdo com a pasta vazia |
| --- | --- |
| `starter` | 16 imagens, oito planos iniciais por protagonista |
| `body` | 200 imagens, cinco valores por região e quatro planos de corpo inteiro |
| `fashion` | 48 imagens, três partes de cima e duas de baixo nos quatro planos |
| `all` | 1.200 imagens ao combinar os lotes de corpo e roupa |

A fila pula chaves já entregues. Esses lotes usam cabelo, olhos e calçados iniciais. Para outras tinturas, roupas, poses ou medidas intermediárias após treino, prefira pedir o quadro específico no console. Evite incluir milhares de fotos no mesmo HTML.
