# 🎨 Rubrica de Inspeção Visual & Usabilidade — TetPlayer (`sugestoes-auditor`)

Use esta rubrica durante a **Fase 4** ao examinar **cada screenshot** com `read_file`. Nunca faça análises genéricas: aponte elementos reais visíveis no print, localização exata na tela e componente correspondente no código-fonte.

---

## 🧭 1. As 8 Dimensões Obrigatórias de Auditoria

Para cada print capturado, avalie explicitamente:

### 1. Hierarquia Visual & Densidade de Informação
- Existe **1 ponto focal claro** na tela (ex.: capa/vídeo, lista de faixas ou letras), ou múltiplos blocos estão competindo por atenção?
- Há **espaço morto excessivo** desperdiçando área nobre (ex.: vídeo pequeno rodeado de vazio, margens aninhadas espremendo texto)?
- Há **duplicação visual** na mesma tela (ex.: mesmo título, contador, badge de conta ou ação repetidos em 2–3 lugares ao mesmo tempo)?
- A proporção entre painéis faz sentido para a tarefa atual (ex.: largura de Fila vs. Letras vs. Palco de Vídeo)?

### 2. Alinhamento, Ritmo Espacial & Consistência Geométrica
- Controles na mesma linha possuem **mesma altura, alinhamento vertical e espaçamento rítmico**?
- Os raios de borda (`rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-full`) seguem uma família coerente ou há mistura desconexa de formas?
- As bordas/divisórias (`border-white/[0.06]`, `#1f232e`) estão sutis e contínuas, sem "linhas duplas" ou caixas dentro de caixas?
- Ícones e badges estão centralizados opticamente (sem texto desalinhado 1–2px para cima/baixo)?

### 3. Tipografia, Legibilidade & Contraste (WCAG AA)
- **Títulos e letras:** há quebras de linha feias, truncamento precoce (`...`) onde havia espaço livre, ou linhas longas/curtas demais para leitura confortável?
- **Contraste dinâmico:** sobre o fundo **Aurora** ou sobre **capas muito claras/brancas**, os textos, ícones, barra de progresso e pílulas continuam 100% legíveis?
- **Caracteres CJK / Unicode (Japonês, Coreano, Emojis):** fontes renderizam limpas sem corte vertical (*line-height clipping*) ou overflow horizontal?
- A hierarquia de pesos (`extrabold` / `semibold` / `medium` / `mono` para durações e contadores) está consistente entre telas?

### 4. Usabilidade, Proximidade Espacial & Economia de Cliques/Toques
- **Lei de Fitts & Proximidade:** os controles de uma área ficam **próximos do conteúdo que eles controlam** (ex.: `[Música | Vídeo]` próximo da capa/vídeo; `[Fila | Letras]` acima da fila/letras) ou exigem atravessar a tela inteira?
- **Número de cliques/toques:** ações diárias (play/pause, curtir, tocar a seguir, buscar na playlist, alternar modo) exigem 1 clique/toque ou estão enterradas em menus?
- **Feedback de estado ativo:** está óbvio em < 0,5 segundo qual aba está ativa, qual música está tocando, se Shuffle/Repeat/Crossfade/Offline está ligado e qual rota de áudio (PC vs. Celular) está ativa?
- **Prevenção de erro & reversibilidade:** ações destrutivas (limpar fila, remover download, apagar playlist) têm proteção visual clara ou Undo?

### 5. Identidade Visual & Fidelidade ao Design System TetPlayer
- Os componentes respeitam o **tema de destaque ativo (`--accent` / `TetTheme`)** ou há cores hardcoded vazando de outro tema?
- O **glassmorphism** e o **Aurora glow** criam profundidade elegante sem parecer opaco, sujo (*color banding*) ou genérico?
- Ícones pertencem ao mesmo conjunto (`lucide-react` no Desktop; `Icons.Rounded` no Mobile) com espessura visual uniforme?

### 6. Responsividade, Corte & Overflow
- **No Desktop:** teste obrigatoriamente na janela normal/maximizada **E** na largura mínima (`1050x720`). Verifique se textos, botões do `TitleBar`, tabs da gaveta, modais ou cards quebram, somem ou geram scrollbar horizontal indesejada.
- **No Mobile:** verifique recorte em *status bar* / *punch-hole* / *navigation bar* (edge-to-edge insets), botões muito próximos da borda de gesto do Android, alcance do polegar na metade inferior da tela e comportamento com teclado aberto na Busca.

### 7. Cobertura dos 4 Estados Vitais de Interface
- **Loading:** esqueletos/shimmers suaves ou flashes pretos/saltos de layout?
- **Empty:** estados vazios úteis com ícone, mensagem humana e botão de ação (sem telas pretas vazias)?
- **Error / Offline:** avisos compreensíveis (sem stacktrace/erro cru) com ação de *Tentar novamente* ou rota de saída?
- **Success / Populated:** listas densas bem escaneáveis sem poluição visual?

### 8. Polimento & Oportunidades de "Capricho" (Sem Peso Extra)
- Onde micro-melhorias leves (GPU-only `transform`/`opacity` no PC; `graphicsLayer` 120 FPS no Android) fariam o app parecer um produto nativo de classe mundial (Apple Music / Plexamp / Cider 2)?
- Há alguma tela que hoje parece "funcional, mas sem acabamento" (ex.: espaçamentos crus, falta de transição de máscara/fade em listas roláveis, falta de atalho visual ou tooltip)?

---

## 📋 2. Checklist Específico por Tela

### 💻 Desktop (`desktop/`)
| Print / Tela | O Que Conferir Obrigatoriamente |
| :--- | :--- |
| **`01_biblioteca_home.png`** | Densidade da `Sidebar` (capas alinhadas, rodapé de conta, busca retrátil), `TitleBar` (área livre de arrasto, breadcrumbs), cards da Biblioteca e alinhamento da `PlayerBar`. |
| **`02_busca.png`** | Ergonomia do campo de busca, proporção das abas (`Tudo / Músicas / Álbuns`), contraste de resultados e estado vazio/sugestões. |
| **`03_estatisticas.png`** | Legibilidade dos gráficos/cards do TetStats, alinhamento dos rankings e hierarquia dos períodos. |
| **`04_drawer_fila.png`** | Proporção palco esquerdo vs. coluna direita, legibilidade da faixa "Tocando Agora", densidade dos cards da fila e posição dos controles no cabeçalho da coluna. |
| **`05_drawer_letras.png`** | Largura confortável de leitura, alinhamento das estrofes, contraste da linha ativa vs. inativas, fade no topo/base e zero ruído redundante. |
| **`06_drawer_video.png`** | Tamanho efetivo do vídeo, ausência de tarjas pretas (aspect ratio real), proximidade do alternador `[Música | Vídeo]`, clareza dos metadados e transição do Modo Teatro. |
| **`07_command_palette.png`** | Centralização, contraste do backdrop, legibilidade dos atalhos de teclado e densidade dos resultados. |
| **`08_configuracoes.png`** | Organização das abas, alinhamento de toggles/sliders, scroll sem cortes (`max-h-[90vh]`) e legibilidade dos temas/visualizadores. |
| **`09_mini_player.png`** | Clareza em tamanho compacto, contraste dos botões sobre a capa, área de arrasto e scrubber fino. |
| **`10_janela_minima.png`** | Zero sobreposição ou corte em `1050x720` (TitleBar, Sidebar, PlayerBar, Gaveta). |

### 📱 Mobile (`mobile/`)
| Print / Tela | O Que Conferir Obrigatoriamente |
| :--- | :--- |
| **`01_home.png`** | Alcance do polegar na navbar inferior, espaçamento dos cards rápidos, harmonia do MiniPlayer acima da navbar e ausência de poluição visual. |
| **`02_buscar.png`** | Posição da barra de busca, facilidade de uso com uma mão, filtros/categorias e espaçamento dos resultados com teclado. |
| **`03_biblioteca.png`** | Escaneabilidade de playlists/álbuns/downloads, badges offline discretos e contraste de contadores. |
| **`04_detalhe_playlist.png`** | Hierarquia da capa + botão Play principal + ações secundárias (sem muralha de botões), filtro interno rápido e densidade das linhas. |
| **`05_pc_sync.png`** | Clareza do status de pareamento, hierarquia das ações (QR / IP / Reconectar), visual limpo sem jargão técnico excessivo. |
| **`06_now_playing_musica.png`** | Protagonismo da capa, contraste sobre Aurora/capas claras, zona do polegar para Play/Next/Prev/Like/Scrubber e limpeza do topo. |
| **`07_now_playing_video.png`** | Proporção do vídeo, ausência de tarjas pretas, clareza do toggle `Música | Vídeo` e harmonia com os controles inferiores. |
| **`08_now_playing_fila.png`** | Fluidez visual do bottom sheet, destaque da faixa atual, facilidade de reordenar/remover e botão de desfazer/limpar. |
| **`09_now_playing_letras.png`** | Tamanho e ritmo da tipografia, contraste ativo/inativo, máscara de fade e posição do botão de ressincronizar. |
| **`10_configuracoes.png`** | Clareza dos grupos de opções, consistência de switches/pills, legibilidade e ausência de cortes nas bordas inferiores (navigation bar insets). |

---

## 🏷️ 3. Classificação de Cada Achado Visual

Todo achado visual deve ser classificado em exatamente uma categoria de foco:
- **🎨 Aparência & Consistência:** alinhamento, proporção, contraste, tipografia, bordas, espaçamento, hierarquia visual, identidade do tema.
- **🧭 Usabilidade & Ergonomia:** proximidade de controles, número de cliques/toques, clareza de estado, descoberta de ações, responsividade, acessibilidade.

E receber um nível de impacto:
- **`[Alto]`** — prejudica leitura, causa confusão/atrito direto no uso diário ou desequilibra claramente a tela;
- **`[Médio]`** — melhoria perceptível de polimento, consistência ou rapidez de uso;
- **`[Baixo]`** — detalhe fino de capricho estético ou micro-interação opcional.
