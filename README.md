# Switch · Até amanhã

**[Baixe o capítulo jogável](Ate-amanha.html)** pelo botão de download do GitHub e abra o HTML no Chrome ou Edge. O arquivo inclui o SugarCube 2.30, os modelos e as texturas. A história começa no apartamento de Léo e Ryan. O resultado da corrida, a aposta e a primeira reação de Léo mudam a conversa da manhã.

A opção **Ver a transformação** abre diretamente o espelho. Arraste o rosto para mudar o ângulo e a linha do tempo para comparar os momentos. Com movimento reduzido, pressione **Ver transformação** para começar. Se o WebGL 2 falhar, o capítulo oferece os retratos do projeto para comparar antes e depois. Para gravar o vídeo com o navegador, abra a [cena 3D independente](Transformacao.html).

## Arquivos e versões

- [Ate-amanha.html](Ate-amanha.html) contém apenas a história do apartamento. Os salvamentos são separados dos de Último turno.
- [Switch.html](Switch.html) mantém a edição anterior compilada. O código-fonte atualizado reúne as histórias. `npm run build` gera essa versão completa com `Prologo.twee` e `Switch.twee`.
- `node tools/build-prologue.mjs` recria a edição independente a partir do roteiro e do motor já incluído em `Switch.html`. Execute na raiz do projeto com Node 24.
- `node tools/repack-preview.mjs` atualiza os dados de `Transformacao.html` a partir das malhas e texturas do jogo. Recompile o capítulo após alterar a prévia.

## Último turno

Uma história em português para Twine e SugarCube 2. Ana ou Léo assumem o plantão na estação onde o pai desapareceu. Antes do turno, o que acontece no salão, em casa, no café e na academia muda as cenas seguintes. A cabine preserva as três saídas da primeira versão.

## Personagens no jogo

O quarto, o salão e o espelho usam imagens preparadas para cada protagonista e cor de cabelo. Estas capturas do Chromium mostram o reflexo de perto e o resultado da visita ao salão.

| Ana | Léo | Ana após a tintura |
| --- | --- | --- |
| ![Ana no espelho](docs/ana.png) | ![Léo no espelho](docs/leo.png) | ![Ana loira](docs/ana-dyed.png) |

## Clínica e armário

Em **Visitar a clínica**, escolha o procedimento e confirme em **Agendar a cirurgia**. É possível desistir na consulta. Cada intervenção altera só o volume escolhido. Confira o resultado de frente, de perfil e de costas em **Ver de corpo inteiro**. O botão **Voltar** também desfaz uma cirurgia.

Em **Abrir o armário**, combine blusa ou cropped com jeans ou minissaia. **Roupa inicial** restaura as três peças e preserva a aparência e os procedimentos.

| Ana no provador | Léo no provador |
| --- | --- |
| ![Ana com cropped e minissaia](docs/ana-look.jpg) | ![Léo com cropped e minissaia](docs/leo-look.jpg) |

O jogo usa fotos geradas por IA e modelos articulados MakeHuman. A [integração com Genesis 9](tools/RENDERS.md#integração-com-genesis-9) aceita quadros e vídeos finalizados. Esta versão não inclui renders da Daz. Os ângulos e volumes sem fotos usam a cena 3D.

## Jogar

Baixe o arquivo **Switch.html** pelo botão de download do GitHub e abra-o em um navegador atual com WebGL 2 e WebP. O HTML inclui código, fontes, modelos e cenários. Se o navegador bloquear recursos ou salvamentos de arquivos locais, use `python -m http.server 8000 --bind 127.0.0.1` na pasta do jogo e abra [Switch](http://127.0.0.1:8000/Switch.html).

1. Escolha Ana ou Léo e confira o espelho.
2. Volte ao quarto, vá ao salão e peça um loiro dourado. Volte ao espelho para ver a mudança.
3. Experimente uma roupa ou faça um treino. O cabelo continua loiro. O botão **Voltar** desfaz a última escolha.
4. Abra **Partidas** para salvar, carregar ou exportar o progresso. Os seis espaços são locais ao navegador e ao endereço do jogo. Para mover a partida entre dispositivos, exporte e depois importe o arquivo.
5. Assuma o plantão. Ouvir a gravação libera uma opção na alavanca.

Em **Assumir o plantão → Ouvir a gravação da chamada**, um vídeo curto mostra o gravador em funcionamento. A preferência de movimento reduzido mantém a imagem parada. As imagens e o vídeo funcionam sem WebGL. Para as outras cenas e combinações de aparência sem foto compatível, o jogo mantém a animação 3D. Sem WebGL 2, essas cenas têm uma descrição textual e o cenário. Tudo fica no HTML e nenhuma imagem é gerada durante a partida.

Consulte o [guia de pré-renderização](tools/RENDERS.md) para conhecer as opções de modelos humanos, licenças, planos disponíveis e produção de novas imagens.

## Escrever cenas

Edite [Prologo.twee](Prologo.twee) ou [Switch.twee](Switch.twee) e compile novamente. Também é possível importar o HTML completo no Twine para trabalhar com as passagens. O JavaScript e o CSS nessa cópia estão compactados e contêm os recursos. Mantenha as mudanças de roteiro no arquivo Twee do repositório para que sobrevivam à próxima compilação.

O jogador escolhe ações da história. O autor decide quais efeitos cada ação produz. `$character` guarda o protagonista e a aparência, `$day` o dia e `$scene` a direção da cena. O histórico e os saves do SugarCube registram esses dados. A cena não guarda objetos Three.js no save.

```twee
:: Nova cor
<<setHairColor "blonde">>
<<scene "salon">><<pose "sitting">>
<<animation "touch_hair">><<expression "happy">>
<h1>Pronto!</h1>
<p>Rosa solta a capa e passa o espelho.</p>
[[Voltar ao quarto->Quarto]]

:: Reflexo
<<scene "bedroom_mirror">><<animation "look_mirror">>
<h1>Seu reflexo</h1>
<p><<reflection>>. A luz da janela bate no seu rosto.</p>
<<timed 3s>><<camera "portrait">><<animation "smile">><</timed>>
[[Continuar->Quarto]]
```

Use `<<scene>>` antes das instruções de direção. Ela exibe o protagonista e reinicia a pose, a câmera, a animação e a expressão. Alterações físicas e de roupa são mantidas. Para exibir a cena anterior sem reiniciar a direção, use `<<showCharacter>>`. Para aplicar uma mudança persistente, escreva-a na passagem de destino da escolha. Reserve `<<timed>>` para efeitos visuais, pois o jogador pode sair antes do fim da sequência. As passagens usam HTML para os parágrafos e títulos, com quebras automáticas desabilitadas.

### Macros do autor

| Exemplo | Valores disponíveis |
| --- | --- |
| `<<protagonist "ana">>` | Inicia uma nova ficha para `ana` ou `leo` |
| `<<scene "salon">>` | `bedroom`, `bedroom_mirror`, `salon`, `gym`, `cafe`, `cabin`, `platform` |
| `<<render "mirror">>` | Seleciona uma imagem ou vídeo depois da direção de cena. Aceita `room`, `mirror`, `detail`, `salon`, `finish`, `fitting`, `profile`, `rear` e `recorder`. |
| `<<camera "full_body">>` | `full_body`, `mirror`, `portrait`. Os dois últimos são planos de uma pessoa em pé. |
| `<<pose "sitting">>` | `standing`, `sitting`, `walking`, `arms_crossed`, `hands_hips`, `lying_down`, `back`, `side`, `leaning` |
| `<<animation "walk">>` | `idle`, `walk`, `sit_down`, `stand_up`, `look_mirror`, `touch_hair`, `cross_arms`, `smile`, `sleep`, `workout` |
| `<<expression "happy">>` | `neutral`, `happy`, `sad`, `surprised`, `angry` |
| `<<setHairColor "copper">>` | `brown`, `black`, `blonde`, `copper` |
| `<<setHairStyle "short">>` | `short` ou `long`, com comprimentos iniciais 20 e 80 |
| `<<changeHairLength 1>>` | Incremento ou redução na escala 0–100. A partir de 50, usa a malha comprida. |
| `<<setEyeColor "green">>` | `green`, `brown`, `blue`, `gray` |
| `<<setMakeup "rose">>` | `natural`, `rose` |
| `<<wear "shirt" "stripe">>` | `sage`, `blue`, `charcoal`, `stripe`, `blouse`, `crop` |
| `<<wear "pants" "cargo">>` | `jeans`, `black`, `cargo`, `mini` |
| `<<wear "shoes" "brown">>` | `white`, `brown`, `black` |
| `<<setBody "height" 168>>` | Define um valor absoluto. Altura em cm, de 135 a 210. |
| `<<surgery "bust" "increase">>` | Use `bust` ou `glutes` e `increase` ou `reduce`. Cada passo soma ou subtrai 25, limitado à escala 0–100. |
| `<<outfit>>` | Descreve as peças atuais. |
| `<<changeBody "muscle" 6>>` | Soma ou subtrai do valor atual. As medidas abaixo vão de 0 a 100, com 50 como base. |

As duas macros de corpo aceitam `height`, `weight` (volume, em escala relativa), `muscle`, `bust`, `waist`, `hips`, `glutes`, `thighs` e `shoulders`. Por exemplo, `<<changeBody "waist" -3>>` e `<<setBody "hips" 65>>`. Os valores do roteiro são ilustrativos e não simulam fisiologia. Verifique a aparência ao combinar várias mudanças extremas, sobretudo nas roupas, nos cabelos e nas mãos. Prefira uma ação de corpo inteiro por vez.

Para baixar um **PNG** da cena sem interface, aguarde a aparição do personagem e execute `await SugarCube.setup.captureScene()` no console do navegador. A captura inclui o enquadramento da foto, o quadro atual do vídeo ou a cena 3D. A moldura do espelho e os textos ficam fora da captura.

## Desenvolvimento

Com Node.js 24, npm e [Tweego 2.1.1](https://github.com/tmedwards/tweego/releases/tag/v2.1.1) disponível no PATH (ou variável `TWEEGO` apontando para o executável), use o SugarCube 2.30.0 incluído no pacote do Tweego.

```sh
npm ci
npm test
npm run build
python -m pip install playwright
python -m playwright install chromium
npm run playthrough
```

O teste de navegador inicia um servidor temporário local, usa o Chromium do sistema quando disponível e percorre os dois protagonistas, espelho, salão, histórico, roupa, treino, salvamento, captura e finais. Os testes de Node verificam os limites das medidas e exercitam as malhas e as poses.

- [src/state.js](src/state.js) contém os valores iniciais, as paletas, o catálogo de peças e os efeitos das escolhas.
- [src/story.js](src/story.js) registra as macros e liga o ciclo das passagens ao visual.
- [src/stage.js](src/stage.js) aplica materiais, deformações, luzes, câmera e captura. [src/motion.js](src/motion.js) movimenta o esqueleto e o rosto.
- [src/style.css](src/style.css) define a apresentação. A capa e o mosaico de seis cenários em `assets/` foram gerados por IA para o projeto. Cada célula do mosaico é quadrada.
- [tools/MODELS.md](tools/MODELS.md) explica a origem CC0 dos personagens, como regenerar os GLBs e como editar as malhas no Blender. A geração usa dados MakeHuman e HumanForge. O guia também cobre os materiais aplicados no navegador, os retratos gerados por IA, a calibração dos rostos e as mechas de cabelo. O Blender é opcional.
- [licenses/](licenses/) contém os avisos do Three.js, SugarCube, DM Sans e Fraunces.
