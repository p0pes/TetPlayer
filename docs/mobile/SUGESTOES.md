# 🚀 TetPlayer Mobile — Roadmap de Experiência, Diferenciais & Sugestões

> **Escopo do Documento:** Catálogo de funcionalidades futuras, diferenciais de ergonomia móvel, recursos audiófilos no Android e integrações inteligentes com o **TetPlayer Desktop Hub**, preservando a leveza e a identidade visual dark do ecossistema.

---

## 📑 Índice Navegável

1. [Visão de Produto Mobile](#1-visão-de-produto-mobile)
2. [Panorama de Mercado: Inspirações de UI/UX & Reclamações Comuns](#2-panorama-de-mercado-inspirações-de-uiux--reclamações-comuns)
3. [Eixo 1: Conexão Inteligente & Automação Wi-Fi / Bluetooth](#eixo-1-conexão-inteligente--automação-wi-fi--bluetooth)
4. [Eixo 2: Experiência Visual, Identidade & Capricho Artesanal](#eixo-2-experiência-visual-identidade--capricho-artesanal)
5. [Eixo 3: Áudio Avançado no Android (Media3 + DSP)](#eixo-3-áudio-avançado-no-android-media3--dsp)
6. [Eixo 4: Ergonomia, Lockscreen, Widgets & Controle Remoto](#eixo-4-ergonomia-lockscreen-widgets--controle-remoto)
7. [Eixo 5: Modo Offline, Catálogo Standalone & Ecossistema](#eixo-5-modo-offline-catálogo-standalone--ecossistema)

---

## 1. Visão de Produto Mobile

O **TetPlayer Mobile** opera de forma **híbrida**: tanto como um **player Android 100% independente** (catálogo YouTube Music, Login Google cifrado, Rádio Contínua e Downloads Offline locais) quanto como o **receptor Bluetooth definitivo de alta fidelidade** para o Desktop Hub via Wi-Fi, mantendo sempre a filosofia *clean, simples e leve* — agora evoluída para uma estética **artesanal, viva e com identidade própria** que evita o visual genérico de "template Material 3".

---

## 2. Panorama de Mercado: Inspirações de UI/UX & Reclamações Comuns

Síntese de pesquisas em comunidades de usuários (`r/truespotify`, `r/YoutubeMusic`, `r/AppleMusic`, `r/androidapps`, fóruns audiófilos e repositórios FOSS) para guiar cada decisão de produto e interface do TetPlayer Mobile:

### 2.1 O Que os Usuários Amam (Referências de UI/UX & Capricho)

| Categoria | App Referência | Principais Pontos Fortes a Absorver |
| :--- | :--- | :--- |
| **Mainstream** | **Apple Music (iOS 18 / 26 Liquid Glass)** | Reverência absoluta à capa do álbum, física **Play ↔ Pause** (capa encolhe ao pausar e expande ao tocar), vidro refrativo com *rim highlight* especular, inversão/ajuste inteligente de contraste sobre capas claras, letras com *fall-away blur* e karaokê palavra-por-palavra. |
| **Mainstream** | **Tidal** | Dark mode cinematográfico e luxuoso, tipografia editorial de alto contraste, badges discretos de qualidade de áudio, transições rápidas e utilitárias sem distrações sociais. |
| **Mainstream** | **Spotify** | Grade rápida 2×3 no topo da Home (memória muscular excelente), continuidade entre dispositivos (Connect) e descoberta rápida sem excesso de menus na barra inferior. |
| **Alternativo / Audiófilo** | **Plexamp** | Referência absoluta em **personalidade e capricho**: fundo *UltraBlur* hipnótico, **scrubber com forma de onda (Waveform)** mostrando picos/silêncios da música, *Sweet Fades* (crossfade musical inteligente), visualizadores retrô-modernos e escurecimento inteligente garantindo 100% de legibilidade. |
| **Alternativo / Local** | **Oto Music** | Um dos players Android mais elogiados pela elegância limpa: espaçamento impecável, carrossel suave na tela `Now Playing`, micro-animações leves e sensação de aplicativo 100% nativo e caprichado. |
| **Alternativo / Local** | **Poweramp** | Fluidez tátil lendária a 120 FPS: gestos contínuos 1:1 com o polegar (arrastar capa para trocar faixa, puxar listas/menus com física), equalizador paramétrico com perfis automáticos por fone Bluetooth e engine de áudio exemplar. |
| **Alternativo / Local** | **Musicolet** | Padrão-ouro de utilidade UX sem bloat: **múltiplas filas simultâneas**, distinção cristalina entre *"Tocar a seguir"* e *"Adicionar ao fim"*, editor de tags e navegação super rápida por pastas/listas. |
| **Alternativo / Servidor** | **Symfonium** | Melhor gestão de biblioteca, playlists inteligentes, cache configurável e densidade de informação bem organizada para quem ouve coleções grandes. |
| **Open-Source (FOSS)** | **Namida** | Destaque FOSS em Material 3 moderno com Jetpack Compose: animações fluidas de expansão de cards, bottom sheets polidos, tema dinâmico e resposta tátil muito elogiada. |
| **Open-Source (FOSS)** | **Metrolist / SimpMusic / OuterTune / Salt Player / Convx** | **Metrolist:** offline + *Listen Together* + Android Auto; **SimpMusic:** estatísticas locais (*Wrapped*), múltiplos layouts de player e tradução/romanização de letras; **OuterTune:** normalização `loudnessDb`, pitch/velocidade e arquivos locais mesclados; **Salt Player:** minimalismo extremo focado na biblioteca; **Convx:** estética *Liquid Glass* em Jetpack Compose. |

### 2.2 O Que os Usuários Mais Odeiam (Dores Comuns que o TetPlayer Deve Resolver)

1. **Bloat Social, Vídeos Curtos e Podcasts Forçados (Spotify & YTM):** Home poluída por reels/canvas em loop de baixa resolução, comunidades, comentários e podcasts empurrados na frente das músicas salvas.
2. **Shuffle Viciado e "Lazy Queue" (Spotify & YTM):** Ao clicar em *Aleatório* numa playlist de 500 músicas, o app só carrega/embaralha as primeiras 25–50 faixas ou repete sempre o mesmo grupo de 30 músicas.
3. **Destruição Acidental da Fila sem "Desfazer" (Spotify, Apple Music, YTM):** Tocar por engano em uma música fora da fila apaga toda a fila montada manualmente, sem aviso nem botão **Desfazer (Undo)**; confusão constante entre *"Tocar a seguir"* e *"Adicionar ao fim da fila"*.
4. **Contraste Quebrado em Capas Claras (YouTube Music):** Quando a capa do álbum é branca ou muito clara, texto branco e ícones ficam ilegíveis por falta de *scrim* / adaptação de luminância.
5. **Busca Escondida Dentro de Playlists Longas (Spotify & YTM):** Ter que rolar até o topo ou descobrir um gesto secreto (*pull-to-reveal*) apenas para filtrar uma música em uma playlist de 300 faixas.
6. **"Ilhas" de Rolagem Horizontal Excessiva & Discografia Bagunçada (YTM & Spotify):** Ações básicas escondidas em carrosséis horizontais desconfortáveis para usar com uma mão e página de artista misturando álbuns completos com singles aleatórios e "participações".
7. **Quebra de Memória Muscular & Animações Pesadas/Travadas (Spotify & Apple Music Android):** Botões mudando de lugar a cada update ou painéis de fila/letras engasgando ao abrir.
8. **Gapless / Crossfade Quebrados (YTM & Deezer):** Silêncios de 1–2 segundos estragando álbuns conceituais, shows ao vivo e sets contínuos.
9. **Dores Específicas de Clientes Open-Source (Metrolist / InnerTune / OuterTune / RiMusic):** Perda da biblioteca/downloads ao reinstalar por falta de backup portátil, sincronização frágil de playlists grandes da conta Google, paradas súbitas por expiração de URL do YouTube sem renovação transparente e letras dessincronizadas ou faltando.

---

## Eixo 1: Conexão Inteligente & Automação Wi-Fi / Bluetooth

### 1.1 Auto-Conexão ao Detectar o Fone Bluetooth em Casa
* **Prioridade:** `[Alta]` | **Esforço:** `[Médio]`
* **Descrição:** Quando o smartphone conectar a um fone Bluetooth cadastrado pelo usuário e estiver no Wi-Fi residencial onde o Desktop Hub responde via mDNS, exibir uma notificação rápida *"Conectar ao TetPlayer PC?"* ou reconectar automaticamente em segundo plano.

### 1.2 Handover Instantâneo (`PC ↔ Celular` sem Corte) *(Concluído na Base v0.1.0)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Descrição:** Botão de 1 toque (tanto no `MobileHubModal` do PC quanto no controle segmentado da `NowPlayingScreen` no celular) que transfere a faixa em andamento entre `LOCAL_PC` e `MOBILE_PHONE` preservando `positionMs` e a fila completa.

### 1.3 Modo "Apenas Controle Remoto" (Sem Áudio no Celular) *(Concluído na Base v0.1.0)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Descrição:** Quando a rota está em `Áudio no PC` (`LOCAL_PC`), o celular exibe capa, Aurora, fila e progresso sincronizados e controla Play/Pause/Next/Previous/Seek/Volume remotamente sem abrir stream de áudio local.

### 1.4 Leitor de QR Code Integrado no App (`CameraX` + `MLKit Barcode`)
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo / Médio]`
* **Descrição:** Hoje o QR Code do Desktop Hub já abre o app via deep-link nativo (`tetplayer://connect`) pela câmera do sistema Android; adicionar um botão com scanner embutido na `ConnectScreen` agiliza o pareamento em aparelhos cuja câmera padrão não dispara links customizados.

### 1.5 Assistente Automático de Regra no Firewall do Windows (Desktop Hub)
* **Prioridade:** `[Alta]` | **Esforço:** `[Baixo]`
* **Descrição:** Caso a rede Wi-Fi no Windows esteja classificada como "Pública", o Windows Firewall pode bloquear conexões de entrada nas portas `45825` (TCP) e `45826` (UDP). Adicionar diagnóstico/botão no `MobileHubModal` para orientar ou registrar a regra de firewall para o binário do TetPlayer.

---

## Eixo 2: Experiência Visual, Identidade & Capricho Artesanal

### 2.1 Motion Cover 3D Reativa ao Giroscópio (`SensorManager`) *(Concluído na v0.5.2-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Descrição:** Entregue em `MotionCoverCard.kt`: inclinação 3D suave (`±6.5°`) via `Sensor.TYPE_GRAVITY` (com fallback `TYPE_ACCELEROMETER`), auto-centralização dinâmica para qualquer postura da mão, brilho especular acompanhando o ângulo em GPU (`graphicsLayer`) e pausa automática do sensor em `ON_PAUSE`/`onDispose`.

### 2.2 Sincronização Automática dos Temas + Modo Camaleão + OLED Abyss *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Descrição:** Sincronização em tempo real do tema do Desktop via `SYNC_STATE`, Modo Camaleão dinâmico via `Palette` e toggle **OLED Abyss (`#000000` puro)** entregues em `Theme.kt`, `AuroraBackground.kt` e `SettingsBottomSheet`.

### 2.3 Visualizador Harmônico Nativo na Tela Now Playing
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Replicar os estilos `bars`, `blocks`, `gradient`, `pulse` e `wave` em `Canvas` do Jetpack Compose usando `Visualizer` do Android ou dados leves de envelope.

### 2.4 Seletor de Layouts do Player (`TetPlayer Clean` / `Apple Music Imersivo` / `Compacto`)
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **SimpMusic**: permitir alternar nas configurações entre o layout padrão do TetPlayer, o modo imersivo estilo Apple Music (capa + blur `RenderEffect` + letras integradas em tela cheia) e um layout compacto minimalista.

### 2.5 Modo Híbrido Áudio ↔ Videoclipe em 1 Toque
* **Prioridade:** `[Baixa]` | **Esforço:** `[Alto]`
* **Descrição:** Inspirado no **YouTube Music**: chave discreta no topo do `NowPlayingScreen` para alternar entre áudio puro (economia máxima de dados/bateria) e videoclipe oficial da faixa no ExoPlayer sem perder o timestamp atual.

### 2.6 Estética "Liquid Glass" / Borda Especular & Profundidade Real *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Inspiração:** **Apple Music (iOS 26 Liquid Glass)** & **Convx**
* **Descrição:** Entregue via modificador `tetGlassSurface` em `TetPremiumComponents.kt`: `FloatingGlassNavBar`, `MiniPlayerBar`, `UndoGlassToast`, chips de ação, top bar flutuante e cartões de destaque agora exibem borda especular iluminada no topo (`1dp` gradiente vertical), sombra projetada real e pílula elástica ativa na navbar.

### 2.7 Fundo Vivo por Shader AGSL (`RuntimeShader` Mesh Gradient) & Contraste Adaptativo *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Inspiração:** **Plexamp (UltraBlur)** & **Apple Music (Mesh Gradient)**
* **Descrição:** Entregue em `AuroraBackground.kt` (`PlayerBackdrop` + `AgslMeshGradientLayer` + `AdaptiveScrimCalculator`): shader AGSL com 4 núcleos orgânicos + micro-dither anti-banding AMOLED no Android 13+ (pausando automaticamente quando `!isPlaying`), fallback inteligente para Blur/Aurora e cálculo de luminância média real do bitmap para proteger contraste em capas brancas/claras.

### 2.8 "Cover Breathing" (Escala Play ↔ Pause) + Sombra Colorida Projetada + Carrossel Parallax *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo / Médio]`
* **Inspiração:** **Apple Music**, **Oto Music** & **Poweramp**
* **Descrição:** Entregue em `MotionCoverCard.kt`: escala orgânica `0.88f` (pausado) ↔ `1.0f` (tocando com `Spring`), sombra difusa tingida pela cor dominante da capa, *peek* com parallax da capa anterior/próxima ao arrastar horizontalmente e transição direcional sincronizada.

### 2.9 Scrubber Elástico + Onda Orgânica (*Squiggly*) *(Concluído)* + Waveform Offline *(Em Aberto)*
* **Prioridade:** `[Baixa (Waveform)]` | **Esforço:** `[Médio]`
* **Inspiração:** **Android Pixel Media (Squiggly)**, **Plexamp (Waveform)** & **Tidal**
* **Descrição:** Entregue na `v0.6.0-r8` em `PlaybackScrubber.kt`: trilha elástica que engrossa ao arrastar, tooltip flutuante de tempo acima do dedo, *detents* hápticos nas extremidades e modo **Onda Orgânica (*Squiggly*)** selecionável em Ajustes. Fica como evolução futura a renderização de micro-waveform real para arquivos baixados offline.

### 2.10 Tipografia Editorial & Contraste Adaptativo *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Inspiração:** **Apple Music**, **Tidal** & **Salt Player**
* **Descrição:** Entregue em `Type.kt` e `AuroraBackground.kt`: tracking negativo editorial em títulos (`headlineMedium`/`headlineSmall`/`titleLarge`), alto contraste hierárquico, `fontFeatureSettings = "tnum"` consistente e contraste adaptativo sobre capas claras.

### 2.11 Coreografia Háptica Mecânica ("Detents" & Micro-Clicks) *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Inspiração:** **Apple Music (iOS Taptic)** & **Poweramp**
* **Descrição:** Entregue em `TetHaptics.kt`: respostas táteis diferenciadas para Play/Pause (`playPauseClick`), Curtir (`likePulse`), extremidades do scrubber/fast-scroller (`scrubDetent`), swipes/encaixe do player (`gestureSnap`) e abas/chips (`subtleTick`).

### 2.12 Estados Vazios com Personalidade & Transições Shared-Axis *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Inspiração:** **Oto Music** & **Namida**
* **Descrição:** Entregue via `TetEmptyState` em `TetPremiumComponents.kt` (aplicado em Busca, Offline, Biblioteca, Fila e Letras) e transições *Shared-Axis* GPU entre abas e `CollectionDetailScreen` em `MainActivity.kt`.

---

## Eixo 3: Áudio Avançado no Android (Media3 + DSP)

### 3.1 Equalizador Nativo (`DynamicsProcessing` API 28+)
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Equalizador de 10 bandas ligado ao `audioSessionId` do ExoPlayer, com perfis salvos por modelo de fone Bluetooth conectado!

### 3.2 Sleep Timer (Desligar Sozinho) *(Concluído na Fase 7 — v0.4.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Descrição:** Temporizador de 15, 30, 45, 60 min ou *"Ao fim desta faixa"* com fade-out suave de volume nos últimos 10 segundos e badge isolado (`SleepTimerTopBadge`) no `NowPlayingScreen`.

### 3.3 Pré-Aquecimento no Hub *(Concluído)* + Pré-Buffer de Bytes Locais (`Media3 Preload`) *(Em Aberto)*
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** O pré-aquecimento automático da URL InnerTube da próxima faixa no Hub (`HEAD /stream/{nextId}?warm=1`) já foi entregue na Fase 5. Como evolução futura, o `PlaybackService` pode usar `DefaultPreloadManager` do Media3 para baixar previamente os primeiros ~256 KB de áudio em RAM no próprio celular.

### 3.4 Normalização de Volume (`loudnessDb`) & Controle de Velocidade / Pitch
* **Prioridade:** `[Alta]` | **Esforço:** `[Baixo / Médio]`
* **Descrição:** Inspirado em **OuterTune** e **InnerTune**: aproveitar o campo `loudnessDb` que já extraímos em `MobileStreamInfo` para equalizar automaticamente o volume entre faixas altas e baixas, além de oferecer ajuste de velocidade (`0.5x`–`2.0x`) e pitch no ExoPlayer (`PlaybackParameters`).

### 3.5 Gapless Playback Verdadeiro & Crossfade Equal-Power Configurável *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Inspiração:** **Plexamp (Sweet Fades)** & **Poweramp**
* **Descrição:** Entregue em `PlaybackService.kt` e `MobileSessionCoordinator.kt`: pré-enfileiramento nativo do próximo `MediaItem` no `ExoPlayer` para **Gapless 0ms real** quando Crossfade está em `0s`, e **Crossfade sobreposto equal-power (`cos`/`sin`, `2s`–`12s`)** com promoção limpa de `MediaSession.setPlayer()` selecionável nos Ajustes.

### 3.6 Auto-Skip de Silêncios & Perfis de EQ Automáticos por Dispositivo Bluetooth
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo / Médio]`
* **Inspiração:** **InnerTune** & **Poweramp**
* **Descrição:** Ativar `exoPlayer.skipSilenceEnabled` como toggle opcional (ótimo para faixas com intros/outros mudos longos) e salvar automaticamente o perfil de equalizador/ganho associado ao nome/endereço MAC do fone Bluetooth ou som automotivo conectado.

---

## Eixo 4: Ergonomia, Lockscreen, Widgets & Controle Remoto

### 4.1 Letras Sincronizadas & Seek por Estrofe no Celular *(Concluído na Fase 4.5)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Descrição:** Entregue via endpoint `/lyrics/{videoId}` no Hub + `LyricsSheet.kt` com auto-scroll suave, destaque em GPU (`graphicsLayer`) e toque em qualquer verso para seek remoto.

### 4.2 Widget de Tela Inicial (Glance / Jetpack Compose)
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Widget minimalista `4x1` / `4x2` com capa arredondada, título, artista, botão Play/Pause e badge de status da conexão com o PC.

### 4.3 Navegação por Gestos na Capa *(Concluído na Fase 4.5)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Descrição:** Entregue em `MotionCoverCard.kt`: inclinação 3D tátil em GPU com retorno elástico (`Spring`) e gesto de deslizar horizontalmente a capa para avançar/voltar faixa.

### 4.4 Letras Palavra-por-Palavra (Karaokê), Romanização & Tradução Paralela (J-Pop / Vocaloid / Global)
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **Apple Music** e **SimpMusic**: além do *fall-away blur* (Fase 8), exibir linha auxiliar de romanização (Romaji/Pinyin) e tradução abaixo dos versos em `LyricsSheet.kt`, com suporte futuro a sincronização silábica/palavra-por-palavra.

### 4.5 Integração Nativa com Android Auto
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **InnerTune** e **Metrolist**: expor a árvore navegável da biblioteca (`Curtidas`, `Offline`, `Playlists`) via `MediaLibraryService` do Media3 para uso seguro no painel multimídia do carro.

### 4.6 Aba "Relacionados" no Player (Artistas Similares & Descoberta Contínua)
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **YouTube Music**: adicionar uma terceira aba/seção ao lado de *Fila* e *Letras* no `NowPlayingScreen` exibindo faixas similares, versões alternativas e artistas relacionados à música atual.

### 4.7 MiniPlayer Expansível por Arrasto Contínuo 1:1 & Botão Rápido Configurável *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Médio]`
* **Inspiração:** **Apple Music**, **Poweramp** & **Oto Music**
* **Descrição:** Entregue em `MainActivity.kt` e `TrackListItem.kt`: arrasto contínuo 1:1 no polegar subindo do `MiniPlayerBar` ou descendo do `NowPlayingScreen` (com escala progressiva `1.0 → 0.935` e cantos arredondados na tela de fundo) e seletor da ação rápida no MiniPlayer (`Próxima faixa` ou `Curtir música`).

### 4.8 Toast Universal de "Desfazer (Undo)" para Ações Destrutivas *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Inspiração:** *Reclamação #1 de UX em apps minimalistas (Reddit r/spotify & r/YoutubeMusic)*
* **Descrição:** Entregue via `UndoGlassToast` + `UndoableAction` em `MobileSessionCoordinator.kt` e `MainActivity.kt`: exibe pill flutuante em vidro especular por `4.2s` com botão **Desfazer** ao sobrescrever fila ativa, remover item da fila, limpar fila, inserir na fila ou descurtir faixa.

### 4.9 Gestão Segura de Fila *(Base Concluída na v0.6.0-r8)* + Múltiplas Filas / Salvar Fila *(Em Aberto)*
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Inspiração:** **Musicolet** & **Poweramp**
* **Descrição:** Separação clara entre **"Tocar a seguir"** e **"Adicionar ao fim da fila"** (com subtítulos), persistência da fila Standalone entre reinicializações, remoção individual e limpeza segura com **Undo** já entregues na `v0.6.0-r8`. Ficam como evolução futura **"Salvar fila como playlist"** e suporte a múltiplas filas simultâneas.

---

## Eixo 5: Modo Offline, Catálogo Standalone & Ecossistema

### 5.1 Player Standalone Completo & Downloads Offline Nativos no Celular *(Concluído na Fase 6 — v0.3.0)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Alto]`
* **Descrição:** Entregue com `InnerTubeClient.kt`, `MobileAuthManager.kt` (Keystore `AES-256-GCM`) e `OfflineDownloadsManager.kt`: download individual ou em lote de playlists/álbuns para armazenamento interno (`filesDir/music/`) com reprodução `0ms` offline e pulo inteligente de faixas não baixadas quando sem internet.

### 5.2 Sincronização Seletiva de Playlists Offline via LAN (PC → Celular)
* **Prioridade:** `[Futuro / v1.2+]` | **Esforço:** `[Médio]`
* **Descrição:** Transferir diretamente via Wi-Fi local (gigabit, sem regastar franquia de internet) as faixas já baixadas no cache offline do Desktop Hub para o `OfflineDownloadsManager` do celular.

### 5.3 Reordenação Drag-and-Drop na Fila Mobile
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo / Médio]`
* **Descrição:** Permitir reordenar manualmente as próximas músicas e remover itens individuais com gesto swipe na folha de fila do `NowPlayingScreen` quando em modo Standalone.

### 5.4 Histórico & Resumo Musical Local ("Retrospectiva Mobile" em SQLite)
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Registrar localmente minutos ouvidos, faixas e artistas favoritos no modo Standalone para exibir um painel de estatísticas no celular equivalente à `StatsView` do Desktop (inspirado no **SimpMusic** Wrapped).

### 5.5 Reprodução de Arquivos Locais do Celular (`MediaStore` MP3/FLAC/Opus) Mesclados à Biblioteca
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **OuterTune** e **Gramophone**: indexar músicas já armazenadas na memória interna/SD do Android via `MediaStore`, permitindo montar filas misturando faixas locais FLAC/MP3 com o catálogo online do YouTube Music.

### 5.6 Scrobbling (Last.fm / ListenBrainz), Reconhecimento Musical & Salas "Ouvir Juntos"
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio / Alto]`
* **Descrição:** Inspirado no **Metrolist** e **Spotify Jam**: envio automático de scrobbles para Last.fm/ListenBrainz, reconhecimento de músicas ambiente e salas sincronizadas para ouvir playlists em tempo real com amigos.

### 5.7 Importação de Playlists Externas (Spotify / M3U / CSV)
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Inspirado no **Metrolist**: importar playlists de outros serviços ou arquivos `.m3u` fazendo correspondência automática das faixas no catálogo InnerTube.

### 5.8 Shuffle Verdadeiro (Fisher-Yates + Anti-Repetição de Artista) sem "Lazy Queue" *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo]`
* **Inspiração:** *Reclamação recorrente contra o shuffle viciado do Spotify e a "Lazy Queue" do YouTube Music*
* **Descrição:** Entregue em `SmartShuffle.kt` (com cobertura JUnit) e integrado em `MobileSessionCoordinator.kt`: Fisher-Yates sobre a playlist inteira, espaçamento anti-repetição de artista consecutivo e rebaixamento automático das faixas tocadas recentemente na sessão.

### 5.9 Busca Instantânea Dentro de Playlists, Ordenação/Filtros na Biblioteca & Fast-Scroller *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo / Médio]`
* **Inspiração:** **Symfonium**, **Oto Music** & **Musicolet**
* **Descrição:** Entregue em `TrackFilterAndSort.kt`, `TetFastScroller` (`TetPremiumComponents.kt`) e `StandaloneCatalogScreens.kt`: campo de busca sempre visível + barra superior flutuante ao rolar playlists longas, 5 modos de ordenação (*Padrão, A–Z, Artista, Duração, Offline*), filtro instantâneo na Biblioteca e *fast-scroller* lateral com bolha indicadora.

### 5.10 Discografia Cronológica Limpa em Telas de Artista (Álbuns vs EPs & Singles) *(Concluído na v0.6.0-r8)*
* **Status:** `[Concluído]` ✅ | **Esforço:** `[Baixo / Médio]`
* **Inspiração:** **Apple Music** & **Tidal**
* **Descrição:** Entregue em `CollectionDetailScreen` (`ArtistDiscographyRow`): separa automaticamente **Álbuns** completos de **EPs & Singles** nas páginas de Artista.

### 5.11 Backup & Restauração Portátil (JSON/ZIP) de Biblioteca, Playlists e Configurações
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo / Médio]`
* **Inspiração:** **Metrolist**, **OuterTune** & **Musicolet** *(resolve a maior dor de usuários de apps FOSS)*
* **Descrição:** Permitir exportar/importar um arquivo local (`.tetbackup.json`) contendo configurações de tema/aparência, histórico recente, fila salva, lista de faixas baixadas (para re-download automático em lote) e playlists locais, protegendo o usuário contra perda de dados ao trocar de celular ou reinstalar o APK.

### 5.12 Proteção Contra Duplicatas em Playlists & Histórico Recente em 1 Toque
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo]`
* **Inspiração:** **Spotify** & **SimpMusic**
* **Descrição:** Ao adicionar uma música a uma playlist onde ela já existe, avisar com diálogo compacto (*"Já está na playlist — Adicionar mesmo assim?"*) e oferecer um atalho limpo de **Histórico de Reprodução** acessível em 1 toque no topo da Home ou Biblioteca para reencontrar aquela música ouvida ontem.
