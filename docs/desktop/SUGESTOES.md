# 🚀 TetPlayer Desktop — Guia Mestre de Evolução, Diferenciais de Mercado, UI/UX & Roadmap (v2.6.0)

> **Escopo do Documento:** Planejamento estratégico de produto, pesquisa comparativa de mercado (Plexamp, Cider 2, Roon, Namida, Foobar2000, Pear Desktop / `th-ch/youtube-music`, Spotify e Apple Music), propostas de identidade visual exclusiva, inovações de áudio DSP via Web Audio API e histórico consolidado de engenharia do **TetPlayer Desktop** (Tauri v2 + Rust + React 19 + TypeScript + Tailwind CSS).

---

## 📑 Índice Navegável

1. [Visão Geral da Arquitetura Atual (Estado da Arte v2.4.0)](#1-visão-geral-da-arquitetura-atual-estado-da-arte-v240)
2. [Pesquisa de Mercado Comparativa & Benchmarking](#2-pesquisa-de-mercado-comparativa--benchmarking)
3. [Catálogo de Sugestões Ativas em Destaque (Organizado por 6 Eixos Estratégicos)](#3-catálogo-de-sugestões-ativas-em-destaque-organizado-por-6-eixos-estratégicos)
   - [Eixo 1: Motor de Áudio, DSP & Qualidade Sonora Audiófila](#eixo-1-motor-de-áudio-dsp--qualidade-sonora-audiófila)
   - [Eixo 2: Identidade Visual Única, Temas & Estética Imersiva](#eixo-2-identidade-visual-única-temas--estética-imersiva)
   - [Eixo 3: Experiência de Letras, Karaokê & Diferenciais Culturais (J-Pop / Vocaloid / Global)](#eixo-3-experiência-de-letras-karaokê--diferenciais-culturais-j-pop--vocaloid--global)
   - [Eixo 4: Navegação, Descoberta, Busca & Ergonomia Desktop](#eixo-4-navegação-descoberta-busca--ergonomia-desktop)
   - [Eixo 5: Curadoria, Biblioteca & Playlists Inteligentes](#eixo-5-curadoria-biblioteca--playlists-inteligentes)
   - [Eixo 6: Ecossistema, Integrações Sociais & Modo Offline](#eixo-6-ecossistema-integrações-sociais--modo-offline)
4. [Matriz de Priorização (Impacto × Esforço) & Roadmap Visual](#4-matriz-de-priorização-impacto--esforço--roadmap-visual)
5. [Histórico Consolidado: 93 Funcionalidades e Otimizações Concluídas](#5-histórico-consolidado-93-funcionalidades-e-otimizações-concluídas)
6. [Plano Diretor de Minimalismo, Despoluição Visual & Redução de Cliques (*Clean UI/UX Overhaul*)](#6-plano-diretor-de-minimalismo-despoluição-visual--redução-de-cliques-clean-uiux-overhaul)

---

## 1. Visão Geral da Arquitetura Atual (Estado da Arte v2.6.0)

O TetPlayer Desktop evoluiu de um cliente leve para uma plataforma multimídia desktop madura, combinando a leveza nativa do **Tauri v2 + Rust** com uma interface **React 19** otimizada para monitores de alta taxa de atualização (**144 FPS**).

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                        ARQUITETURA ATUAL — TETPLAYER                         │
├──────────────────────────────────────┬───────────────────────────────────────┤
│          FRONTEND (React 19)         │          BACKEND NATIVO (Rust)        │
├──────────────────────────────────────┼───────────────────────────────────────┤
│ • Contextos Desacoplados:            │ • InnerTube Client (ytm.rs):          │
│   PlayerContext + PlaybackProgress   │   HTTP_CLIENT global com pool TLS,    │
│ • Motor de Áudio Dual-Deck + Vídeo:  │   SAPISIDHASH 1P, paginação de até    │
│   AudioEngine (Deck A/B Crossfade +  │   2.500 faixas, CRUD de playlists,    │
│   ReplayGain + AnalyserNode FFT) +   │   reordenação determinística, busca   │
│   NowPlayingVideo (ATV↔OMV + PLL)    │   de álbuns/artistas e StreamInfo     │
│ • UI Virtualizada a 144 FPS:         │ • Persistência & Offline (stats.rs):  │
│   @tanstack/react-virtual, Command   │   SQLite WAL + Compressão flate2 +    │
│   Palette (Ctrl+K) e Session Restore │   Downloads Offline em data/music/    │
│ • Efeitos Visuais Acelerados (GPU):  │ • Autenticação & Hub (auth/server.rs):│
│   Aurora Boreal (@property CSS),     │   Webview Google Login DPAPI +        │
│   Motion Cover 3D, 9 Temas (incl.    │   Servidor HTTP/WS Mobile Hub QR Code │
│   Tema Camaleão Dinâmico)            │ • Integração OS (lib.rs):             │
│ • Mini Player PiP & Docking Lateral  │   System Tray, Global Media Keys,     │
│   com snap magnético Win32           │   Auto-Updater assinado (Minisign)    │
└──────────────────────────────────────┴───────────────────────────────────────┘
```

---

## 2. Pesquisa de Mercado Comparativa & Benchmarking

Para definir o que tornará o TetPlayer **inconfundível e superior** às alternativas existentes, analisamos os recursos mais elogiados pelas comunidades de audiófilos e entusiastas nos principais players modernos:

| Player de Referência | Seus Maiores Diferenciais no Mercado | Como o TetPlayer Pode Absorver e Superar |
| :--- | :--- | :--- |
| **Plexamp** | *Waveform Seekbar* (barra de progresso em onda sonora real), *Sweet Fades* (crossfade inteligente), *Sonic Sage / Time Travel Mixes* e *Visualizer Overlays*. | Já absorvemos a **Waveform Seekbar** e o **Dual-Deck True Crossfade**. O próximo passo é criar **Smart Mixes locais** baseados no banco SQLite (`playback_history`). |
| **Cider 2 (Apple Music)** | Estética *Acrylic Glass*, **Modo Camaleão** (cor de destaque do app muda dinamicamente com a capa do álbum), *Sing Mode* (letras com vocal/tradução) e *Turntable Vinyl Mode*. | Já absorvemos o **Tema Camaleão Dinâmico** (`chameleon` + `colorWorker.ts`) ✅. Os próximos passos são **Modo Vitrola (Vinil 33⅓ RPM)** na gaveta e **Romanização/Tradução de Letras**. |
| **Roon** | *Signal Path Badge* (mostra com transparência a cadeia de áudio: fonte → codec → DSP → saída) e *Digital Booklet* (páginas ricas de artistas, créditos e discografia). | Já criamos a **Página de Artista Nativa** (`ArtistDetailView`). O próximo passo é o **Signal Path Badge** na `PlayerBar` (`Opus 160kbps • Dual-Deck Engine • ReplayGain`). |
| **Namida / NetEase / Musicolet** | **Desktop Floating Lyrics Overlay** (letras transparentes *click-through* sobre jogos/editores), sincronia palavra-por-palavra e múltiplos perfis de equalização. | Implementar uma segunda janela Tauri transparente e *click-through* (**Karaoke Desktop Overlay**) para exibir a linha atual da letra enquanto o usuário joga ou programa. |
| **Pear Desktop (`th-ch/youtube-music`)** | Plugins de **Discord Rich Presence**, **SponsorBlock** (`music_offtopic`), **Last.fm Scrobbler**, **Downloader MP3/Opus** e servidor de **Controle Remoto**. | Já temos **Downloads Offline** e **Mobile Hub QR Code** nativos em Rust ✅; os próximos passos nativos (sem o peso de 350 MB do Electron) são **Discord RPC**, **SponsorBlock** e **Last.fm**. |
| **Foobar2000 / DeaDBeeF** | Foco em zero desperdício de CPU, DSP modular (Equalizador de 10+ bandas, Compressor Noturno, Pitch/Tempo Shift) e busca instantânea por atalhos. | Expandir o grafo Web Audio API do `AudioEngine` com **EQ de 10 Bandas**, **Efeitos DSP (Slowed + Reverb / Nightcore)** e **Atalhos Customizáveis**. |
| **MusicBee / Feishin / Spicetify *(Pesquisa 2025/2026)*** | **Seletor rápido de saída de áudio (WASAPI/DAC)**, **Queue Undo** contra perda acidental da fila, extensões *Beautiful Lyrics* / *Trash Bin*, navegação por teclado estilo Vim e estabilidade sem os travamentos de sessão/scrubbing relatados na Microsoft Store (*Apple Music Windows*) e no Electron (*Spotify / Pear Desktop*). | Aproveitar o núcleo Tauri v2 + Rust do TetPlayer para entregar **Audio Output Switcher**, **Queue Undo**, **indicador "Já na Playlist"** na busca e **Auto-Cache LRU + Backup Portátil**. |

---

## 3. Catálogo de Sugestões Ativas em Destaque (Organizado por 6 Eixos Estratégicos)

> [!NOTE]
> Esta seção organiza as propostas estratégicas do TetPlayer Desktop por eixo técnico, enriquecidas pela rodada de auditoria de mercado e inspeção visual de **2026-12-19** (Reddit `r/YoutubeMusic`, `r/truespotify`, `r/audiophile`, `r/musichoarder`, GitHub `th-ch/youtube-music`/Spicetify, Microsoft Store e Hacker News). Funcionalidades já concluídas também estão consolidadas na [Seção 5 (Histórico Consolidado)](#5-histórico-consolidado-62-funcionalidades-e-otimizações-concluídas).

---

### Eixo 1: Motor de Áudio, DSP & Qualidade Sonora Audiófila

#### 1.1 Equalizador Paramétrico/Gráfico de 10 Bandas + Efeitos Criativos (*Slowed + Reverb* & *Nightcore*)
* **Status:** `[Em Aberto / Alta Prioridade]` 💡
* **Impacto:** `[Alto para Audiófilos e Comunidade]` | **Esforço:** `[Médio]`
* **Arquitetura no `AudioEngine`:**
  - Inserir uma cadeia de 10 filtros `BiquadFilterNode` (`peaking` em `32Hz, 64Hz, 125Hz, 250Hz, 500Hz, 1kHz, 2kHz, 4kHz, 8kHz, 16kHz`) entre o `MediaElementAudioSourceNode` e o `GainNode` em [`audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts).
  - **Predefinições com 1 Clique:** *Flat*, *Bass Boost*, *Vocaloid / J-Pop Clarity* (realce sutil em 2kHz–6kHz e sub-grave limpo), *Rock*, *Acústico*, *Lo-Fi Warmth* e *Night Listening* (com `DynamicsCompressorNode` para ouvir de madrugada sem picos de volume).
  - **Modo Criativo DSP em Tempo Real (Diferencial Único):**
    - **Slowed + Reverb:** Controle de `playbackRate` (`0.85x`–`0.95x` com `preservesPitch = false`) combinado a um `ConvolverNode` sintético leve para ambiência espacial instantânea.
    - **Nightcore / Speed Up:** `playbackRate` (`1.15x`–`1.25x`) ajustável em tempo real sem alterar o arquivo original.
  - **Conector com o Visualizador *(Já Integrado ✅)*:** O `AnalyserNode` (`getSpectrumData()`) já está conectado ao `AudioEngine` alimentando o [`SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx); basta encadear os `BiquadFilterNode` do EQ antes da saída para refletir a curva de equalização em tempo real.

---

#### 1.2 Insígnia de Caminho de Sinal Audiófilo (*Signal Path Badge* estilo Roon)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio / Charme Técnico]` | **Esforço:** `[Baixo]`
* **Descrição Conceitual:**
  Um pequeno indicador luminoso na `PlayerBar` ou no cabeçalho do `NowPlayingDrawer` (ex: ponto verde-esmeralda/ciano `OPUS 160k` ou âmbar `IFRAME`). Ao passar o mouse ou clicar, exibe o card de diagnóstico em tempo real:
  - **Fonte:** YouTube Music InnerTube Stream (`itag 251`)
  - **Codec & Bitrate:** `audio/webm; codecs="opus" (~160 kbps)`
  - **Motor Ativo:** `TetPlayer Native Dual-Deck Engine (RAM Pre-buffered)`
  - **Processamento DSP:** `ReplayGain Normalization (-2.4 dB) • Equal-Power Crossfade (3s)`

---

#### 1.3 Seletor Rápido de Dispositivo de Saída de Áudio no App (*Audio Output Switcher*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo via `AudioOutputControl.tsx`, `AudioEngine.setOutputDevice` e `SettingsService.audioOutputDeviceId`)*
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto para Usuários com Fone/DAC + Caixas]` | **Esforço:** `[Baixo / Médio]`
* **Origem / Evidência:** Pedidos recorrentes em `r/YoutubeMusic`, `r/audiophile` e diferencial clássico do *MusicBee* e *Foobar2000*.
* **Arquivos Relacionados:** [`audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts), [`AudioOutputControl.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/AudioOutputControl.tsx), [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) e [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts)
* **Descrição:**
  Popover discreto na `PlayerBar` listando dinamicamente dispositivos `audiooutput` (com escuta de `devicechange` para DACs/fones USB/Bluetooth), aplicando `setSinkId()` em ambos os decks do `AudioEngine` e persistindo a preferência em `SettingsService`.

---

#### 1.4 *True Unbiased Smart Shuffle* (Fisher-Yates + Espalhamento Anti-Cluster de Artista)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `playerReducer.ts`, `PlayerContext.tsx`, `settings.ts` e `SettingsModal.tsx`; validado em `playerReducer.test.ts` e `settings.test.ts`)*
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto para Playlists Grandes]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Extensão *Shuffle+* do *Spicetify Marketplace* e queixa recorrente em `r/YoutubeMusic` e `r/truespotify` (2025/2026) contra algoritmos de embaralhamento repetitivos que agrupam o mesmo artista em sequência.
* **Arquivos Relacionados:** [`playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts), [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição:**
  Implementado `smartShuffleTracks` + `normalizeArtistKey` em [`playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts) combinando permutação Fisher-Yates imparcial, posicionamento estratificado com passe anti-adjacência por artista principal (incluindo normalização de `feat./part.`) e penalidade em janela móvel de 60 minutos em memória para faixas recém-ouvidas, controlado pelo toggle **Smart Shuffle** em *Configurações > Áudio & Reprodução*.

---

### Eixo 2: Identidade Visual Única, Temas & Estética Imersiva

#### 2.1 Tema "Camaleão Dinâmico" (*Chameleon Dynamic Accent*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `settings.ts`, `useAuroraColor.ts`, `SettingsModal.tsx` e validado em `settings.test.ts`)*
* **Impacto:** `[Muito Alto / Estética Viva]` | **Esforço:** `[Baixo / Médio]`
* **Descrição Conceitual:**
  Implementado como opção `"chameleon"` dentre os 9 temas de destaque em [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts), integrado ao Web Worker [`colorWorker.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/workers/colorWorker.ts) e [`useAuroraColor.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useAuroraColor.ts) (`colorRgbToThemeTokens` + `SettingsService.applyChameleonTokens`), atualizando dinamicamente `--accent`, `--accent-hover`, `--accent-glow` e `--accent-border` a partir da capa da faixa atual com contraste garantido.

---

#### 2.2 Modo "OLED Abyss" (`#000000` Puro) & Textura Analógica ("Vinyl / Acrylic Grain")
* **Status:** `[Pausado / Em Espera — Não Sugerir]` ⏸️
* **Impacto:** `[Baixo para o Setup Atual]` | **Esforço:** `[Baixo]`
> [!NOTE]
> **Decisão do Desenvolvedor (2026-12-25):** Item colocado em espera permanente porque o PC principal não utiliza monitor OLED, tornando o modo preto absoluto `#000000` irrelevante no momento. **Não priorizar nem sugerir novamente** nas próximas rodadas de planejamento, a menos que solicitado explicitamente.
* **Descrição Conceitual:**
  - **OLED Abyss Mode:** Opção em *Aparência* que substitui a base `#0b0c10` / `#0e1017` por preto absoluto `#000000` com bordas translúcidas `white/[0.06]`, desligando fisicamente os pixels em monitores OLED/QD-OLED e criando contraste infinito com o glow Aurora.
  - **Textura Sutil de Encarte (*Film / Acrylic Noise*):** Opção de overlay SVG fractal noise ultra-leve (opacidade `1.8%`, `pointer-events-none`) sobre o fundo Aurora da gaveta, eliminando qualquer *color banding* em gradientes escuros e conferindo um acabamento tátil de equipamento de áudio hi-fi.

---

#### 2.3 Modo Vinil Imersivo em Tela Inteira (*Minimalist 2D Turntable Stage*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `VinylStage.tsx`, `NowPlayingDrawer.tsx`, `MotionCover.tsx`, `App.tsx` e `lib.rs`)*
* **Impacto:** `[Muito Alto / Modo Ambiente & Charme Visual]` | **Esforço:** `[Médio]`
* **Descrição Conceitual:**
  Promovido para 3ª opção de topo em [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx): **`[ Música | Vídeo | Vinil ]`** (mantendo a capa do modo Música 100% limpa em [`MotionCover.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx)).
  - Ocupa **100% da janela** sem painel de letras/fila e sem `PlayerBar` inferior, com estética neo-esqueumórfica minimalista 2D (inspirada em Dieter Rams / Braun SK4 e Teenage Engineering Dark, zero 3D/WebGL).
  - Em [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx): disco LP com inércia física *spin-up/spin-down* em `rAF` (0% CPU quando parado), clique no disco para Play/Pause, arrasto angular para *scrub* tátil, braço vetorial `VinylTonearm` avançando gradualmente pelos sulcos conforme o progresso real da faixa (isolado de re-renders de 80ms), visor OLED recuado + teclas mecânicas táteis embutidas no gabinete, Tela Cheia nativa (`F11` / `set_window_fullscreen`) e *auto-hide HUD* após 4s de inatividade.

---

#### 2.4 Modo Tela Cheia Imersivo / "Modo TV & Karaokê" (`F11`)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Alto / Visual]` | **Esforço:** `[Baixo / Médio]`
* **Descrição Conceitual:**
  Inspirado no *Apple Music Sing* e *Spotify Fullscreen Mode*:
  - Pressionar `F11` (ou clicar no botão `Maximize2` na gaveta) oculta a `Sidebar`, a `TitleBar` e as bordas secundárias, expandindo o `NowPlayingDrawer` para 100% do monitor.
  - À esquerda, a capa do álbum (em modo *Motion 3D* ou *Vinil*) em grande escala com o nome da faixa e artista; à direita, as letras sincronizadas em tipografia ampliada para leitura à distância.
  - O cursor do mouse e os controles inferiores desaparecem automaticamente após 3 segundos de inatividade (*auto-hide HUD*).

---

#### 2.5 Evolução da Experiência de Vídeo na Gaveta (Seletor de Qualidade, Picture-in-Picture & Tela Cheia)
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo / Médio]`
* **Status:** `[Em Aberto]` 💡
* **Descrição:**
  Expandir o reprodutor de vídeo cinema já entregue em [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx) e [`NowPlayingVideo.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingVideo.tsx) *(que já conta com largura total sobre a `Sidebar`, proporção YouTube Music Web, Modo Teatro, Aspect Ratio Dinâmico sem tarjas pretas e vínculo automático Música ATV ↔ Videoclipe Oficial OMV)* com:
  - **Seletor de Qualidade de Vídeo:** Permitir escolher resolução máxima (480p / 720p / 1080p) em `SettingsModal`.
  - **Picture-in-Picture & Tela Cheia Dedicada:** Acionar Picture-in-Picture nativo (`requestPictureInPicture()`) para continuar assistindo fora da gaveta e botão de tela cheia com auto-hide HUD no hover.

---

#### 2.6 *Ambient Sidebar & Edge Glow* (Banho de Luz Dinâmico nas Bordas do App)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `index.css`, `Sidebar.tsx`, `PlayerBar.tsx` e `settings.ts`; validado em `Sidebar.test.tsx` e `settings.test.ts`)*
* **Prioridade:** `[Média]` | **Impacto:** `[Alto / Coesão Visual]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Tendência visual mais elogiada nos temas *Starry Night*, *Bloom* e *Dribbblish Dynamic* do *Spicetify Marketplace* e no *Plexamp* (2025/2026).
* **Arquivos Relacionados:** [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx), [`index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css) e [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts)
* **Descrição:**
  Implementado 100% em CSS puro (`ambient-sidebar-glow`, `ambient-sidebar-edge`, `ambient-playerbar-glow`, `ambient-playerbar-edge`) escalado por `--aurora-glow-multiplier` (0% CPU extra, sem `overflow-hidden` na `<footer>` para não clipar popovers e com `display: none` automático via `data-aurora-zero="true"` quando a intensidade está em 0%).

---

#### 2.7 Modos de Densidade de Interface (*Compact Audiophile* vs. *Cozy Lounge*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `settings.ts`, `useUiDensity.ts`, `SettingsModal.tsx`, `VirtualizedTrackList.tsx`, `TrackRow.tsx`, `AlbumDetailView.tsx`, `ArtistDetailView.tsx`, `QueueView.tsx` e `Sidebar.tsx`; validado em `AuditBatchAndWrapped.test.tsx`)*
* **Prioridade:** `[Média]` | **Impacto:** `[Médio / Alto para Coleções Grandes]` | **Esforço:** `[Baixo / Médio]`
* **Origem / Evidência:** Diferencial central do *Fooyin* (sucessor moderno do Foobar2000), *Tauon Music Box* e temas *Sleek* / *Comfy* do *Spicetify*.
* **Arquivos Relacionados:** [`useUiDensity.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useUiDensity.ts), [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`VirtualizedTrackList.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/VirtualizedTrackList.tsx), [`TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx) e [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx)
* **Descrição:**
  Seletor persistente em *Configurações > Aparência* (`uiDensity` + atributo `data-density` no DOM) alternando instantaneamente entre **Compacto** (`42px` de altura de linha), **Padrão** e **Confortável**, recalculando dinamicamente as alturas de todos os virtualizadores (`VirtualizedTrackList`, `AlbumDetailView`, `ArtistDetailView` e `QueueView`) e o espaçamento da `Sidebar`.

---

#### 2.8 Modo Vinil — Troca Animada de Disco & Prévia "A Seguir" (*Vinyl Sleeve Swap & Up-Next Peek*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `VinylStage.tsx` e `index.css`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto / Imersão & Fluidez]` | **Esforço:** `[Baixo / Médio]`
* **Arquivos Relacionados:** [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx), [`index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css) e [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx)
* **Descrição:**
  - **Troca Física de LP (100% GPU `translate3d` + `opacity`):** Ao trocar de música, o braço mecânico recolhe brevemente (`isSwapping`) e o prato executa a animação `.animate-vinyl-swap` direto em `platterRef` (preservando a geometria de scrub circular).
  - **Linha Discreta "A Seguir" no Chassis:** Faixa clicável `NEXT // Nome da Faixa — Artista` abaixo do visor OLED para pular imediatamente sem sair do Modo Vinil.

---

#### 2.9 Modo Vinil — Redesign Conceito A Hi-Fi & Estúdio Completo de Cores/Materiais
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `vinylThemes.ts`, `VinylStage.tsx`, `settings.ts` e `SettingsModal.tsx`; validado em `DiscordAndVinyl.test.tsx` e `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Média / Alta]` | **Impacto:** `[Muito Alto / Identidade Visual Hi-Fi, 0% CPU extra]` | **Esforço:** `[Médio]`
* **Arquivos Relacionados:** [`vinylThemes.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/vinylThemes.ts), [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx), [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição:**
  - **Layout Hi-Fi Widescreen (`Conceito A`, 100% em Português):** Gabinete ampliado (`max-w-[1440px..1560px]`) dividido por costura usinada em módulo do prato LP à esquerda (com serigrafia `TETPLAYER // MODELO TP-01` e escala `33 — || — 45`) e console de hardware à direita com **visor de vidro escuro LED** (integrando VU estéreo segmentado E/D e rodapé `A SEGUIR //`), **potenciômetro giratório serrilhado de volume (`VinylRotaryVolumeKnob`)** com rotação circular real para os lados (`atan2`) + arco LED, **chaves circulares usinadas `ALEAT` / `REPET` / `CURTIR` com lente LED**, e teclas mecânicas esculpidas **`ANTERIOR` / `TOCAR · PAUSAR` / `PRÓXIMA`** com ícones e barra LED superior.
  - **Estúdio da Vitrola no HUD Superior Direito (com Prévia Ao Vivo no Hover):**
    - **12 Prensagens de Disco (`vinylDiscFinish`):** *Preto 180g*, *Camaleão Dinâmico*, *Marmorizado Colecionador*, *Capa Estampada*, *Ouro 24k*, *Platina*, *Rubi*, *Azul Cobalto*, *Verde Esmeralda*, *Ametista Roxo*, *Âmbar Fumê* e *Cristal Fosco*.
    - **9 Acabamentos de Vitrola (`vinylChassisFinish`):** *Alumínio Escuro*, *Preto Piano*, *Titânio Escovado*, *Prata de Estúdio*, *Marfim Clássico*, *Nogueira Clássica*, *Mogno Real*, *Azul Noturno* e *Verde Britânico*.
    - **9 Cores Independentes de LED & Visor (`vinylLedColor`)** + **4 Metais de Braço & Volume (`vinylTonearmFinish`):** *Grafite Fosco*, *Alumínio Polido*, *Ouro Escovado* e *Anodizado LED*.

---

#### 2.10 Modo Vinil — Som Analógico / Vinil Imersivo (*Needle Drop, Crackle & Pitch Physics*)
* **Status:** `[Descartado por Decisão do Desenvolvedor]` 🚫
> [!NOTE]
> **Decisão do Desenvolvedor (2026-12-26):** Recurso de síntese de chiado/freio/scratch removido a pedido do desenvolvedor por não entregar a naturalidade desejada via síntese artificial sobre o áudio. **Não sugerir novamente.**

---

#### 2.11 Modo Vinil — Sussurro de Letra Sincronizada (*Ambient 1-Line Lyric Whisper*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `VinylStage.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Média / Alta]` | **Impacto:** `[Alto / Usabilidade em Tela Cheia]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) e [`useLyrics.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useLyrics.ts)
* **Descrição:**
  Toggle (`Mic2`) no HUD superior do Modo Vinil montando o subcomponente isolado `VinylLyricWhisper` (sem re-renderizar o deck a cada 80ms), que exibe apenas a estrofe sincronizada atual em 1 linha translúcida na base da tela + sub-linha Romaji opcional.

---

#### 2.12 Modo Vinil — Relógio Ambiente Minimalista & Micro VU Analógico no Visor OLED
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `VinylStage.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Média]` | **Impacto:** `[Alto para Uso como Tela Ambiente]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) e [`audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts)
* **Descrição:**
  - **Relógio Ambiente (`HH:MM`):** Subcomponente isolado `VinylAmbientClock` no canto superior direito, permanecendo sutilmente visível mesmo quando o HUD superior faz *auto-hide*.
  - **Micro VU Meter Estéreo L/R no Visor OLED:** Subcomponente `VinylOledVuMeter` atualizando barras `L`/`R` via `transform: scaleX(...)` direto em `ref` a partir de `nativeAudioEngine.getSpectrumData` (0 re-renders React e pausado quando `document.hidden` ou pausado).

---

#### 2.13 UI Polish — Cabeçalho *Sticky* Compacto ao Rolar Playlists, Álbuns e Artistas
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `StickyCollectionHeader.tsx`, `PlaylistDetailView.tsx`, `AlbumDetailView.tsx` e `ArtistDetailView.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto / Navegação em Listas Longas]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`StickyCollectionHeader.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/StickyCollectionHeader.tsx), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx) e [`ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx)
* **Descrição:**
  Componente reutilizável `StickyCollectionHeader` com âncora de altura zero (`sticky -top-6 z-30 h-0 overflow-visible`, preservando intacto o `scrollMargin` de `VirtualizedTrackList`) que monta e revela suavemente a barra compacta de `52px` (mini-capa `32px`, título, Play/Pause, Shuffle e busca rápida) ao rolar além de `160px`.

---

#### 2.14 UI Polish — Barra Lateral Redimensionável & Modo Trilho Compacto (*Collapsible Rail Sidebar*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `Sidebar.tsx`, `TitleBar.tsx`, `useKeyboardShortcuts.ts` e `settings.ts`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Média / Alta]` | **Impacto:** `[Alto em Split-Screen / Monitores Menores]` | **Esforço:** `[Médio]`
* **Arquivos Relacionados:** [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx) e [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts)
* **Descrição:**
  Alça lateral de redimensionamento contínuo (`200px–320px`, duplo clique restaura `256px`) e Modo Trilho Compacto de `72px` acionável por botão ou `Ctrl+B`, sincronizado dinamicamente à largura do bloco esquerdo da `TitleBar`.

---

#### 2.15 UI Polish — Micro-OSD Translúcido para Atalhos de Teclado (*Volume / Mute / Shuffle / Repeat*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `ShortcutOsd.tsx`, `osd.ts`, `useKeyboardShortcuts.ts` e `App.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Média]` | **Impacto:** `[Médio / Alto em Modo Vinil & Teatro]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`ShortcutOsd.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/OSD/ShortcutOsd.tsx), [`osd.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/osd.ts), [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) e [`useKeyboardShortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useKeyboardShortcuts.ts)
* **Descrição:**
  Pílula OSD translúcida ultraleve (`1.1s`, 100% GPU `opacity`/`scale`, `pointer-events-none`) exibindo feedback imediato ao acionar Volume (`↑`/`↓`), Mudo (`M`), Aleatório (`S`), Repetição (`R`) e Barra Lateral (`Ctrl+B`).

---

#### 2.16 UI Polish — Delta de Tempo (`+0:42` / `-0:18`) & Indicador de Buffer no `TimelineScrubber`
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `TimelineScrubber.tsx`, `useYouTubePlayer.ts` e `PlayerContext.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Baixa / Média]` | **Impacto:** `[Médio / Precisão de Seek]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`TimelineScrubber.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/TimelineScrubber.tsx), [`useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts) e [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx)
* **Descrição:**
  Tooltip do `TimelineScrubber` enriquecido com o deslocamento relativo (`+0:42` / `-0:18`) ao lado do timestamp alvo e trilha de buffer GPU (`transform: scaleX(...)`) alimentada pelo progresso real carregado (`AudioEngine.getBufferedRanges()` / IFrame `getVideoLoadedFraction()`).

---

#### 2.17 UI Polish — Busca Rápida nas Configurações & Prévia de Tema ao Passar o Mouse (*Settings Search & Live Hover*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `SettingsModal.tsx` e `settings.ts`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Baixa / Média]` | **Impacto:** `[Médio / Descoberta de Recursos]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) e [`settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts)
* **Descrição:**
  Caixa de busca rápida no topo da lateral do `SettingsModal` filtrando seções de todas as abas em tempo real + `SettingsService.previewAccentTheme` aplicando prévia temporária das paletas de destaque no hover sem gravar no `localStorage`.

---

### Eixo 3: Experiência de Letras, Karaokê & Diferenciais Culturais (J-Pop / Vocaloid / Global)

#### 3.1 Overlay Flutuante Transparente de Letras na Área de Trabalho (*Desktop Karaoke Overlay*)
* **Status:** `[Em Aberto / Grande Diferencial Desktop]` 💡
* **Impacto:** `[Muito Alto para Gamers & Multitarefa]` | **Esforço:** `[Médio]`
* **Origem:** Recurso consagrado nos players asiáticos e entusiastas (NetEase Cloud Music, QQMusic, Namida, Lyricify) e frequentemente requisitado no `th-ch/youtube-music`.
* **Arquitetura no Tauri v2:**
  - Segunda janela Tauri leve e sem bordas (`800x90px`), `alwaysOnTop: true`, `transparent: true` e `skipTaskbar: true`.
  - Suporte ao modo **Click-Through** (`window.setIgnoreCursorEvents(true)` via comando Rust): o mouse atravessa a letra flutuante sem interferir no jogo, navegador ou IDE que está por baixo!
  - Exibe a estrofe atual em destaque neon com contorno de alto contraste e a próxima linha logo abaixo em opacidade suave. Ao passar o mouse com uma tecla modificadora (ou pelo botão na `PlayerBar`), permite reposicionar ou trancar/destrancar a barra.

---

#### 3.2 Romanização Automática (Romaji) ✅ e Tradução Bilíngue nas Letras
* **Status:** `[Em Aberto — Parcialmente Concluído]` 💡 *(Romanização Romaji + Hangul 100% offline via Lindera IPADIC implementada e validada ✅; Tradução Bilíngue PT-BR segue em aberto)*
* **Impacto:** `[Muito Alto para o Perfil Musical do App]` | **Esforço:** `[Médio]`
* **Contexto:**
  Grande parte das bibliotecas modernas no YouTube Music inclui faixas em japonês (ex: *Kikuo, DECO*27, ryo/supercell, Hatsune Miku, Kasane Teto, Ado, YOASOBI*) e coreano.
* **Estado Atual:**
  - **Romanização `[あ→A Romaji]` *(Implementado e Validado ✅)*:** Comando nativo Rust `romanize_lyrics` com pipeline offline de **5 camadas** (furigana inline `宇宙(そら)` + normalização full-width → análise morfológica Viterbi `lindera` v7.4.2 + `embed-ipadic` via `OnceLock` → glossário de compostos modernos/Vocaloid + desambiguação contextual e sufixo contador `話 → -wa` → espaçamento natural por POS/lookahead → Hepburn com *sokuon*/`n'` inter-token e Hangul), cache em 2 camadas (memória LRU + SQLite `app_cache`, chave `tetplayer_romaji_v3_`) em [`romaji.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/romaji.ts) e sub-linhas tipográficas escaláveis em [`LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx).
  - **Tradução Bilíngue `[Traduzir]` *(Em Aberto)*:** Tradução contextual para português abaixo de cada verso com cache no SQLite local.

---

#### 3.3 Letras Sincronizadas Palavra-por-Palavra (*Syllable / Word-by-Word Karaoke Sync*)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Alto / Visual]` | **Esforço:** `[Médio]`
* **Descrição Conceitual:**
  Suporte a arquivos LRC estendidos (`<mm:ss.xx>palavra`) retornados pelo LRCLIB ou fontes compatíveis, preenchendo gradualmente cada palavra com um gradiente luminoso (`background-clip: text`) conforme o vocalista a pronuncia, além de um controle de **Offset de Sincronia (`-0.5s` / `+0.5s`)** por música caso uma letra da comunidade esteja levemente adiantada ou atrasada.

---

#### 3.4 Cartões Estilizados de Compartilhamento de Versos (*Lyric Quote Share Cards* PNG)
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Média]` | **Impacto:** `[Alto para Engajamento e Charme Visual]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Recurso amplamente elogiado no *Apple Music*, *Spotify* e extensão *Spicetify Beautiful Lyrics* (`r/truespotify`).
* **Arquivos Relacionados:** [`LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx) e [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx)
* **Descrição:**
  Reaproveitar o gerador Canvas PNG já consolidado no `StatsShareModal` para permitir selecionar 1 a 4 versos na `LyricsView` e exportar ou copiar para a área de transferência um card minimalista com a capa, tipografia limpa e gradiente da paleta Aurora da faixa.

---

#### 3.5 Cobertura Automática Extra de Letras Sincronizadas (*KuGou LRC/KRC, Paralelismo `tokio::join!` & Cache SQLite*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `ytm.rs` e `lib.rs`)*
* **Prioridade:** `[Média]` | **Impacto:** `[Alto para Faixas Indie / Doujin / Vocaloid / Global]` | **Esforço:** `[Médio]`
* **Origem / Evidência:** Estratégia multi-provedor usada por *Spicy Lyrics*, *Lyricify* e *Foobar2000 ESLyric* para máxima cobertura sincronizada sem exigir nenhum ajuste manual do usuário.
* **Arquivos Relacionados:** [`ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) e [`lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs)
* **Descrição:**
  Pipeline automático em 4 fontes no backend Rust com **KuGou Music (`lyrics.kugou.com` LRC Base64 + decoder `.krc` XOR/Zlib nativo sem crates extras)**, execução paralela via `tokio::join!` (LRCLIB + YTM Timed na Fase 1; NetEase + KuGou na Fase 2) e cache persistente no SQLite (`tetplayer_lyrics_v2_{video_id}`) — entregando abertura em 0ms nas próximas reproduções e **zero intervenção manual** do ouvinte.

---

### Eixo 4: Navegação, Descoberta, Busca & Ergonomia Desktop

#### 4.1 Command Palette Universal (`Ctrl+K` — Estilo Raycast / Linear)
* **Status:** `[Implementado e Validado]` ✅ *(validado visualmente no print `09_command_palette.png`)*
* **Impacto:** `[Muito Alto para Produtividade]` | **Esforço:** `[Baixo / Médio]`
* **Descrição Conceitual:**
  Pressionar `Ctrl+K` em qualquer tela abre o modal central [`CommandPalette.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/CommandPalette/CommandPalette.tsx) com busca difusa unificando playlists, álbuns, busca no YouTube Music e ações rápidas do sistema.

---

#### 4.2 Histórico de Navegação Voltar / Avançar (`Alt+←` / `Alt+→` e Botões Laterais do Mouse)
* **Status:** `[Implementado e Validado]` ✅
* **Impacto:** `[Médio / Ergonomia Desktop]` | **Esforço:** `[Baixo]`
* **Descrição Conceitual:**
  Manter uma pilha de histórico de rotas internas (`viewStack` em `App.tsx`) e escutar os botões físicos `MouseButton 4 (Back)` e `MouseButton 5 (Forward)`, além de `Alt + Seta Esquerda/Direita` e setas `<` `>` discretas no `TitleBar`, permitindo voltar instantaneamente de um Álbum para a Playlist ou Busca anterior.

---

#### 4.3 Persistência e Restauração Completa de Sessão ao Reabrir o App
* **Status:** `[Implementado e Validado]` ✅ *(validado na abertura da sessão restaurada em `01_biblioteca_home.png`)*
* **Impacto:** `[Alto]` | **Esforço:** `[Baixo]`
* **Descrição Conceitual:**
  Persiste fila ativa, fila original, índice atual, tempo (`PLAYER_TIME_STORAGE_KEY`), `isShuffle`, `repeatMode` e `isAutoplayRadio`, restaurando a última faixa pausada no segundo exato ao reabrir o app.

---

#### 4.4 Sleep Timer (Temporizador de Suspensão com Fade-Out Gradual) & Scroll Wheel Volume
* **Status:** `[Implementado e Validado]` ✅
* **Impacto:** `[Médio]` | **Esforço:** `[Baixo]`
* **Funcionalidades Concluídas:**
  - **Sleep Timer *(Implementado ✅)*:** Componente isolado [`SleepTimerControl.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/SleepTimerControl.tsx) na `PlayerBar` com presets *15/30/45/60 min* e *"Fim da música atual"*, rampa de fade-out gradual nos últimos 20s e restauração automática do volume original após pausar.
  - **Scroll Wheel Volume *(Implementado ✅)*:** Listener `wheel` na `PlayerBar` e no `MiniPlayer`.

---

#### 4.5 Proteção Contra Destruição Acidental da Fila (*Queue Undo*) & Histórico de Buscas Recentes
* **Status:** `[Implementado e Validado]` ✅
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto para Ergonomia Diária]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Dor recorrente em `r/truespotify` / `r/YoutubeMusic` + Auditoria Visual do estado vazio de busca no print `02_busca.png`.
* **Arquivos Relacionados:** [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts) e [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx)
* **Descrição:**
  - **Queue Undo (5s) *(Implementado e Validado ✅)*:** Snapshot automático ao substituir uma fila ativa (`>= 2` faixas) ou limpar próximas faixas, exibindo toast flutuante com botão **"Desfazer"** (`RESTORE_QUEUE_SNAPSHOT`) restaurando fila, índice, shuffle e timestamp exatos.
  - **Buscas Recentes & Sugestões Locais na `SearchView` *(Implementado e Validado ✅)*:** Chips de buscas recentes persistidos em `localStorage` (com remoção individual e limpeza total) + chips clicáveis dos top artistas do SQLite local.

---

#### 4.6 Cheatsheet de Atalhos (`?`) & Atalhos Customizáveis
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `shortcuts.ts`, `ShortcutsCheatsheetModal.tsx`, `useKeyboardShortcuts.ts`, `TitleBar.tsx`, `SettingsModal.tsx` e `App.tsx`; validado em `Vinyl2AndUiPolish.test.tsx`)*
* **Prioridade:** `[Baixa / Média]` | **Impacto:** `[Médio para Power-Users]` | **Esforço:** `[Baixo / Médio]`
* **Origem / Evidência:** Extensões mais recomendadas no *Spicetify Marketplace*, *Pear Desktop* (`th-ch/youtube-music`) e *Foobar2000*.
* **Arquivos Relacionados:** [`shortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/shortcuts.ts), [`ShortcutsCheatsheetModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/ShortcutsCheatsheetModal.tsx), [`useKeyboardShortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useKeyboardShortcuts.ts), [`TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição:**
  Modal compacto de consulta rápida acionado por `?` (com suporte nativo a layouts US e ABNT2 `AltGr+W` / `Shift+IntlRo`, além de botão `?` na `TitleBar`) e gravador interativo de remapeamento de atalhos com resolução automática de conflitos e restauração em *Configurações > Sistema & Atalhos*.

---

#### 4.8 Navegação Rápida por Teclado Estilo Vim (`J` / `K` / `Enter`) em Listas Virtualizadas
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Baixa]` | **Impacto:** `[Médio para Power-Users]` | **Esforço:** `[Baixo / Médio]`
* **Arquivos Relacionados:** [`VirtualizedTrackList.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/VirtualizedTrackList.tsx) e [`shortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/shortcuts.ts)
* **Descrição:**
  Permitir percorrer faixas de playlists, álbuns e resultados de busca usando `J`/`K` (ou setas) com foco visual discreto e `Enter` para tocar / `Shift+Enter` para inserir a seguir, integrado ao registro customizável de `shortcuts.ts`.

---

#### 4.7 *Moment Bookmarks* (Marcadores de Drops, Solos e Refrões Favoritos na Waveform)
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Baixa / Média]` | **Impacto:** `[Médio / Charme Único]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Extensão *Bookmark* do *Spicetify Marketplace* e marcadores temporais do *SoundCloud* / *Plexamp*.
* **Arquivos Relacionados:** [`TimelineScrubber.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/TimelineScrubber.tsx) e [`stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs)
* **Descrição:**
  Atalho rápido (`B` ou clique com botão direito no `TimelineScrubber`) para marcar um segundo favorito de uma música (ex.: *"Drop 1:42"*, *"Solo de guitarra"*), exibindo um pequeno diamante luminoso sobre a barra de progresso para pular direto àquele momento em 1 clique.

---

### Eixo 5: Curadoria, Biblioteca & Playlists Inteligentes

#### 5.1 Curtir / Descurtir Músicas Sincronizado com o YouTube Music (`like/like` & `like/removelike`)
* **Status:** `[Implementado e Validado]` ✅
* **Impacto:** `[Muito Alto]` | **Esforço:** `[Baixo / Médio]`
* **Descrição Conceitual:**
  - Botão de coração (`Heart`) na `PlayerBar`, no `MiniPlayer`, em cada `TrackRow` (visível no hover ou quando curtida) e no `TrackContextMenu`.
  - Chama os endpoints autenticados `https://music.youtube.com/youtubei/v1/like/like` e `like/removelike` em `ytm.rs`, atualizando automaticamente o cache da playlist *"Músicas Curtidas"* (`VLLM`) com UI otimista de 0ms.

---

#### 5.2 "Smart Mixes & Time Travel" baseados no Histórico Local SQLite (Estilo Plexamp)
* **Status:** `[Em Aberto / Diferencial Exclusivo]` 💡
* **Impacto:** `[Alto / Valor Pessoal]` | **Esforço:** `[Baixo / Médio]`
* **Descrição Conceitual:**
  Aproveitar a tabela `playback_history` do banco SQLite local (`stats.rs`) para gerar cards de **Smart Mixes Automáticos** no topo da Biblioteca, sem depender de algoritmos repetitivos da nuvem:
  - 🔥 **Em Alta na Sua Semana:** As 30 músicas que você mais repetiu nos últimos 7 dias.
  - 🕰️ **Cápsula do Tempo (Esquecidas):** Músicas que você ouvia muito há mais de 30 dias, mas não tocou recentemente.
  - 🌙 **Sessão da Madrugada:** Músicas que você costuma ouvir entre 23h e 05h.
  - 🎲 **Redescoberta da Biblioteca:** Mix inteligente combinando faixas de todas as suas playlists fixadas.

---

#### 5.3 Salvar Fila Atual como Nova Playlist & Detector de Músicas Duplicadas
* **Status:** `[Implementado e Validado]` ✅
* **Impacto:** `[Médio / Alto]` | **Esforço:** `[Baixo]`
* **Funcionalidades Concluídas:**
  - **Salvar Fila como Playlist:** Botão `"Salvar como Playlist"` no cabeçalho de [`QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx) integrado ao evento `tetplayer:save-queue-as-playlist` em [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) abrindo `CreatePlaylistModal` com a fila ativa deduplicada.
  - **Detector de Duplicatas em Playlist:** [`findDuplicatePlaylistTracks`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/libraryIndex.ts) + banner discreto com botão `"Remover duplicatas"` em 1 clique em [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx) sincronizando com `remove_track_from_playlist`.

---

#### 5.4 Bloquear Faixas e Artistas da Rádio Contínua (*Radio Blacklist*)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio]` | **Esforço:** `[Baixo]`
* **Descrição Conceitual:**
  Opção *"Não tocar esta música na rádio"* e *"Não sugerir este artista"* no `TrackContextMenu`. O `PlayerContext` filtra automaticamente a lista negra local ao receber recomendações de `get_radio_tracks`, com gerenciamento na aba de Configurações.

---

#### 5.5 Indicador "Já na Biblioteca / Playlist" na Busca & Aviso Anti-Duplicata ao Adicionar
* **Status:** `[Implementado e Validado]` ✅
* **Prioridade:** `[Alta]` | **Impacto:** `[Alto para Curadoria de Playlists]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Uma das omissões básicas mais criticadas do YouTube Music Desktop em `r/YoutubeMusic` (2025/2026).
* **Arquivos Relacionados:** [`libraryIndex.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/libraryIndex.ts), [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx), [`TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx) e [`AddToPlaylistModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/AddToPlaylistModal.tsx)
* **Descrição:**
  Índice local instantâneo (`buildLibraryTrackMap`) exibindo badge `"Na biblioteca"` (com tooltip das playlists) nos resultados de busca e crachá `"Já contém"` + aviso de confirmação em 2 cliques no `AddToPlaylistModal` para evitar adições duplicadas por acidente.

---

#### 5.6 Modo "100% Música" (*Filtro Anti-Podcast, Anti-Shorts & Compilações Longas*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `ytm.rs`, `lib.rs`, `musicFilter.ts`, `PlayerContext.tsx`, `settings.ts` e `SettingsModal.tsx`; validado em `musicFilter.test.ts` e `cargo test`)*
* **Prioridade:** `[Média / Alta]` | **Impacto:** `[Alto para Pureza do Catálogo]` | **Esforço:** `[Baixo]`
* **Origem / Evidência:** Uma das reclamações mais votadas de 2025/2026 em `r/YoutubeMusic` sobre a mistura de episódios de podcast, lives de 2 horas e vídeos curtos nas recomendações e rádios.
* **Arquivos Relacionados:** [`ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`musicFilter.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/musicFilter.ts), [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição:**
  Toggle opt-in (`pureMusicMode`) em *Configurações > Áudio & Reprodução* filtrando na camada Rust (`get_radio_tracks` / `get_quick_tracks`) e em defesa em profundidade no frontend (`filterPureMusicTracks`) itens fora da janela musical (`< 45s` ou `> 15 min`), podcasts, `#shorts`, lives e compilações longas, preservando faixas sem duração informada.

---

### Eixo 6: Ecossistema, Integrações Sociais & Modo Offline

#### 6.1 Integração Nativa com Discord Rich Presence (Discord RPC via Rust)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `discord.rs`, `discordRpc.ts`, `PlayerContext.tsx` e `SettingsModal.tsx`)*
* **Impacto:** `[Muito Alto para Engajamento Social]` | **Esforço:** `[Baixo / Médio]`
* **Arquitetura Técnica:**
  - Cliente IPC nativo em Rust (`\\.\pipe\discord-ipc-0..9`) em worker thread dedicada sob demanda (`0%` CPU ocioso, zero crates extras), publicando atividade `type: 2` (*Ouvindo / Listening*) com título, artista, capa em alta resolução (com fallback automático para `i.ytimg.com` caso a URL `lh3` exceda 256 bytes), barra de progresso em tempo real (pausando ao pausar) e botão *"Ouvir no YouTube Music"*.
  - Toggle de ativação/desativação + campo opcional para *Client ID Personalizado* em *Configurações > Sistema*.

---

#### 6.2 Downloads para Reprodução Offline & Modo Híbrido Local (`.opus` / `.m4a` em `data/music/`)
* **Status:** `[Implementado e Validado]` ✅
* **Impacto:** `[Muito Alto]` | **Esforço:** `[Alto]`
* **Arquitetura Técnica:**
  - A pasta dedicada `data/music/` já é criada e gerenciada por [`stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs)!
  - Comando Rust para baixar o stream direto de áudio (`itag 251` Opus ou `itag 140` AAC) em segundo plano com barra de progresso, salvando em `data/music/{video_id}.opus` e registrando na tabela `downloads` do SQLite.
  - O `useYouTubePlayer` verifica primeiro se a faixa possui arquivo local baixado: se sim, toca instantaneamente do disco (0ms de latência, zero uso de rede e funcionamento 100% offline!).

---

#### 6.3 Pular Trechos Não Musicais Automaticamente via SponsorBlock (`music_offtopic`)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio]` | **Esforço:** `[Baixo]`
* **Descrição Conceitual:**
  Muitos videoclipes no YouTube Music possuem introduções faladas, créditos longos ou esquetes silenciosas. Consultar a API pública do SponsorBlock (`category=music_offtopic`) no carregamento da faixa e realizar seek automático sobre segmentos não musicais, com um toast discreto *"Introdução não musical pulada"*.

---

#### 6.4 Scrobbling Nativo para Last.fm e ListenBrainz (com Fila Offline SQLite)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio / Alto para Entusiastas]` | **Esforço:** `[Médio]`
* **Descrição Conceitual:**
  Envio automático de *Now Playing* ao iniciar uma música e *Scrobble* ao atingir 50% da duração (ou 4 minutos), com fila persistente no SQLite caso o usuário esteja temporariamente sem conexão.

---

#### 6.5 API Local para Stream Deck, OBS & Rainmeter *(Mobile Hub QR Code já implementado na v2.2.0 ✅)*
* **Status:** `[Em Aberto — Parcialmente Concluído]` 💡
* **Impacto:** `[Médio / Alto]` | **Esforço:** `[Baixo / Médio]`
* **Origem / Evidência:** Feature requests recorrentes em `th-ch/youtube-music` (*Pear Desktop*) para controle externo, widgets de barra e overlays de stream.
* **Arquivos Relacionados:** [`server.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/server.rs) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição Conceitual:**
  O servidor local HTTP + WebSocket em Rust com pareamento por QR Code já está operando para o **TetPlayer Mobile Hub** (`v2.2.0`). Estender esse servidor (sob toggle opt-in em *Configurações*) com endpoints REST/WS read-only e de controle (`/api/now-playing`, `/api/control`) para integração instantânea com Elgato Stream Deck, OBS Browser Source e Rainmeter/WebNowPlaying.

---

#### 6.6 Notificações Nativas discretas ao Trocar de Faixa & Botões na Miniatura da Barra de Tarefas
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio]` | **Esforço:** `[Baixo / Médio]`
* **Funcionalidades:**
  - Opção para emitir notificação com capa, título e artista apenas quando a música mudar automaticamente e o TetPlayer estiver minimizado/em segundo plano.
  - Botões `Anterior`, `Play/Pause` e `Próxima` diretamente na miniatura da janela na barra de tarefas do Windows (`ITaskbarList3`).

---

#### 6.7 Importador de Playlists Externas (`CSV` / `M3U` / Exportify)
* **Status:** `[Em Aberto]` 💡
* **Impacto:** `[Médio]` | **Esforço:** `[Médio]`
* **Descrição Conceitual:**
  Agora que o TetPlayer já cria e manipula playlists na nuvem (Histórico #51), adicionar um assistente para importar arquivos `.csv` (Spotify/Exportify) ou `.m3u`, resolvendo os `videoId`s via `search_ytm` e criando a playlist completa na conta do YouTube Music do usuário.

---

#### 6.8 Auto-Cache Inteligente de Streaming em Disco (LRU) & Backup Portátil (`JSON`)
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Média]` | **Impacto:** `[Alto para Resiliência e Migração de PC]` | **Esforço:** `[Médio]`
* **Origem / Evidência:** Reclamações de perda de preferências/sessão em clientes desktop (*Apple Music Windows* na Microsoft Store) e padrão-ouro de cache do *Plexamp* / *Symfonium* (`r/musichoarder`).
* **Arquivos Relacionados:** [`stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs), [`downloads.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/downloads.ts) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx)
* **Descrição:**
  - **Auto-Cache LRU Configurável (ex.: `256 MB` – `1 GB`):** Guardar automaticamente em disco as faixas reproduzidas recentemente para reprodução instantânea (0ms) e proteção contra quedas momentâneas de rede, sem exigir download manual faixa a faixa.
  - **Exportar / Importar Backup Portátil (`JSON`):** Botões em *Configurações > Sessão & Cache* para exportar e restaurar preferências, playlists fixadas, ordem de pins e histórico de estatísticas ao formatar ou trocar de PC.

---

#### 6.9 *Retrospectiva Musical Instantânea & Conquistas Locais* (*Offline Wrapped & Listening Milestones*)
* **Status:** `[Implementado e Validado]` ✅ *(ativo em `stats.rs`, `StatsView.tsx` e `StatsShareModal.tsx`; validado em `cargo test` e `AuditBatchAndWrapped.test.tsx`)*
* **Prioridade:** `[Baixa / Média]` | **Impacto:** `[Alto / Valor Emocional & Visual]` | **Esforço:** `[Baixo / Médio]`
* **Origem / Evidência:** Popularidade anual do *Spotify Wrapped* / *YouTube Music Recap*, mas disponível a qualquer dia do ano sem esperar dezembro, usando dados 100% locais (como nas extensões *Stats* do Spicetify e *ListenBrainz*).
* **Arquivos Relacionados:** [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx), [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx) e [`stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs)
* **Descrição:**
  Carrossel interativo estilo *Stories* acelerado por GPU (`translate3d`) e grade de insígnias em `StatsView.tsx` alimentados em transação única pelo SQLite local (`stats.rs`: horário favorito do dia, sequência atual e recorde de dias consecutivos, descoberta do período com Play em 1 clique e conquistas como *"Top Fã: 100 plays"*, *"No Repeat"*, *"Sequência de N dias"*, *"Maratona Sonora"* e *"Explorador Musical"*), com exportação dedicada em PNG `1200×675` integrada ao `StatsShareModal.tsx`.

---

#### 6.10 Exportação Vertical `9:16` (*Stories Mobile*) & Recorte Sazonal Personalizado na Retrospectiva Musical
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Baixa]` | **Impacto:** `[Médio / Compartilhamento Mobile]` | **Esforço:** `[Baixo]`
* **Arquivos Relacionados:** [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx) e [`stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs)
* **Descrição:**
  Complementar a Retrospectiva Musical (`6.9`) permitindo alternar a proporção do cartão PNG entre `16:9` (`1200×675` para Discord/X/Desktop) e `9:16` (`1080×1920` para Instagram/WhatsApp Status) e filtrar períodos sazonais personalizados (ex.: *"Este Ano"*, *"Últimos 90 Dias"*).

---

## 4. Matriz de Priorização (Impacto × Esforço) & Roadmap Visual *(Apenas Itens Ativos em Aberto)*

> [!NOTE]
> O item **`2.2` (Modo OLED Abyss)** está marcado como `[Pausado / Em Espera — Não Sugerir]` e foi removido intencionalmente desta matriz.

| Prioridade | ID | Sugestão | Impacto | Esforço | Versão Alvo |
| :---: | :---: | :--- | :---: | :---: | :---: |
| ⚡ **P1** | **1.1** | Equalizador 10 Bandas + Efeitos DSP (*Slowed+Reverb / Nightcore*) | Alto | Médio | `v2.6.0` |
| ⚡ **P1** | **3.2** | Tradução Bilíngue PT-BR nas Letras *(Romaji/Hangul 5 camadas + 4 fontes LRC já concluídos ✅)* | Alto | Médio | `v2.6.0` |
| ⚡ **P1** | **5.2** | Smart Mixes & Time Travel baseados no Histórico Local SQLite | Alto | Baixo/Médio | `v2.6.0` |
| 🌟 **P2** | **1.2** | Insígnia de Caminho de Sinal Audiófilo (*Signal Path Badge*) | Médio | Baixo | `v2.6.0` |
| 🌟 **P2** | **2.4 / 2.5** | Tela Cheia Modo TV/Karaokê (`F11`) & Seletor de Qualidade / PiP de Vídeo | Alto | Baixo/Médio | `v2.6.0` |
| 🌟 **P2** | **3.1 / 3.4** | Desktop Karaoke Overlay (Click-Through) & Lyric Quote Share Cards | Muito Alto | Baixo/Médio | `v2.6.0` |
| 🌟 **P2** | **5.4** | Bloquear Faixas e Artistas da Rádio Contínua (*Radio Blacklist*) | Médio | Baixo | `v2.6.0` |
| 🔮 **P3** | **3.3 / 4.7 / 4.8 / 6.3–6.8 / 6.10** | Karaokê Palavra-por-Palavra, *Moment Bookmarks*, Navegação `J`/`K`, SponsorBlock, Last.fm, API OBS, Importador CSV, Auto-Cache LRU & Exportação `9:16` | Médio/Alto | Baixo/Médio | `v2.7.0+` |

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                     LINHA DO TEMPO EVOLUTIVA — TETPLAYER                     │
└──────────────────────────────────────────────────────────────────────────────┘
  [CONCLUÍDO] v0.1 → v2.6-dev — Core 144 FPS, Vinil 2.0, Clean UI, Densidade & Wrapped ✅
  ├── Arquitetura Modular + Virtualização Universal 144 FPS + Cache SQLite flate2 + DPAPI
  ├── Motor Dual-Deck Crossfade + ReplayGain + AnalyserNode FFT + Audio Output Switcher
  ├── Tema Camaleão + Ambient Glow + Modos de Densidade (Compacto/Padrão/Confortável)
  ├── Modo Vídeo Cinema (ATV↔OMV) + Romaji/Hangul 5 Camadas + Letras 4 Fontes (KuGou KRC)
  ├── Modo Vinil 2.0 (Conceito A Hi-Fi, Tela Cheia ITaskbarList2, Estúdio 12×9, VU LED)
  └── Auditoria Clean UI 100% PT-BR + Acessibilidade WAI-ARIA + Offline Wrapped & Conquistas

  [PRÓXIMA ONDA] v2.6.0 — DSP Audiófilo, Karaokê & Smart Mixes Locais 🎧
  ├── Equalizador 10 Bandas + Slowed & Reverb / Nightcore DSP + Signal Path Badge
  ├── Tradução Bilíngue PT-BR nas Letras + Smart Mixes Locais SQLite + Radio Blacklist
  └── Qualidade/PiP de Vídeo, Modo TV/Karaokê (F11) & Lyric Quote Share Cards (PNG)

  [ECOSSISTEMA & IMERSÃO] v2.7.0+ — Overlay, Automação & Portabilidade 🔮
  ├── Overlay Transparente Click-Through de Letras + Karaokê Palavra-por-Palavra
  ├── Auto-Cache Inteligente LRU + Backup/Restore Portátil JSON + Moment Bookmarks
  └── SponsorBlock, Last.fm Scrobbling, API Stream Deck/OBS, Importador CSV & Stories 9:16
```

---

## 5. Histórico Consolidado: 93 Funcionalidades e Otimizações Concluídas

> [!NOTE]
> Todos os **93 itens** listados nesta seção foram projetados, implementados, testados e validados no código-fonte do TetPlayer Desktop. Eles estão organizados cronologicamente e servem como registro arquitetural definitivo da evolução do projeto.

### Resumo Rápido por Marcos de Versão

| Faixa de Itens | Marco / Fase | Destaques Principais |
| :---: | :--- | :--- |
| **#01 – #18** | **Fundação & Arquitetura Core (`v0.1.x`)** | Modularização do `App.tsx`, Virtualização 144 FPS, Cache SWR, Web Worker de Cores, Aurora `@property`, Mini Player PiP/Docking, System Tray, Rádio Contínua, LRC Avançado, Estatísticas SQLite e SMTC. |
| **#19 – #37** | **Performance Extrema & Release Oficial (`v0.2` → `v1.0.0`)** | `PlaybackProgressContext`, Gapless Prefetch (88%), Cache SQLite com `flate2`, Vitest, `TimelineScrubber` isolado, `playerReducer`, Menu de Contexto, Motion Cover 3D, `SettingsModal`, Drag & Drop na Fila, Teclas Globais de Mídia e Share Cards PNG. |
| **#38 – #49** | **Maturidade, Auto-Update & Motor Nativo (`v1.1` → `v1.3.3`)** | Crossfade, Histórico "Músicas que Já Passaram", Scroll Cinético de Letras com Spring Bounce, Login Google Nativo via Webview, Auto-Update In-App Minisign, Pasta Portátil `data/`, Busca/Ordenação em Playlists, Paginação de 2.500 Faixas e Motor de Áudio Nativo Híbrido (`AudioEngine`). |
| **#50 – #53** | **Álbuns, CRUD de Playlists & UI/UX 144 FPS (`v1.4.0+`)** | Suporte Completo a Álbuns com Discografia Relacionada, Manipulação Bidirecional de Playlists (Criar/Editar/Excluir/Adicionar/Remover), Drag & Drop com Card Flutuante a 144 FPS sincronizado com o YouTube Music e Seletores Customizados Dark com Pílula Deslizante. |
| **#54 – #61** | **Release GA v2.0 → v2.1 (`v2.0.0` → `v2.1.x`)** | `ArtistDetailView`, Busca Multi-Categoria, Dual-Deck True Crossfade, ReplayGain `loudnessDb`, Waveform/Tooltip de Letras, Histórico Voltar/Avançar, Curtir/Descurtir Sincronizado e Downloads Offline (`data/music/`). |
| **#62 – #72** | **Release v2.2 → v2.3 (`v2.2.0` → `v2.3.x`)** | Vídeo Cinema (ATV↔OMV), Tema Camaleão, Command Palette, Mobile Hub QR Code, Clean UI Overhaul completo, Audio Output Switcher, Sleep Timer (Fade 20s), Queue Undo (5s), Salvar Fila + Detector de Duplicatas, Badge *"Na biblioteca"* + Anti-Duplicata e Romanização Romaji/Hangul 100% offline (`lindera` IPADIC). |
| **#73 – #79** | **Release v2.4 → v2.5 (`v2.4.0` → `v2.5.0`)** | Letras Ampliadas + Modo Foco, Discord Rich Presence Nativo, Modo Vinil Imersivo 2D (Tela Cheia sobre Taskbar + Scrub Circular), KuGou LRC/KRC Paralelo + Cache SQLite, Smart Shuffle Anti-Cluster, Modo "100% Música" e Ambient Sidebar & Edge Glow. |
| **#80 – #93** | **Modo Vinil 2.0, Clean UI Overhaul 2, Densidade & Offline Wrapped (`v2.6-dev`)** | Troca Animada de LP + *"A Seguir"*, Conceito A Hi-Fi + Estúdio da Vitrola, *1-Line Lyric Whisper*, Relógio Ambiente & Micro VU LED, Cabeçalho *Sticky* Compacto, `Sidebar` Redimensionável + Auto-Trilho `<960px`, Micro-OSD, Delta + Buffer no Scrubber, Guia de Atalhos (`?`), Unificação de Coleções 100% PT-BR, Modos de Densidade (`2.7`) e Retrospectiva Musical & Conquistas Locais (`6.9`). |

---

### Detalhamento Completo dos 93 Itens Concluídos

#### 1. Modularização de `App.tsx` em Componentes e Custom Hooks
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx), [`desktop/src/hooks/`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/) e [`desktop/src/components/`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/).
* **Implementação Concluída:** O arquivo monolítico inicial foi decomposto em módulos atômicos e especializados: `useYouTubePlayer`, `useLyrics`, `useAuroraColor`, `useMediaSession`, `useKeyboardShortcuts`, `PlayerContext`, `MainView`, `Sidebar`, `TitleBar`, `PlayerBar`, `NowPlayingDrawer`, `MiniPlayer`, `StatsView` e `UpdateModal`.

#### 2. Virtualização de Listas de Músicas (`@tanstack/react-virtual`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/VirtualizedTrackList.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/VirtualizedTrackList.tsx).
* **Implementação Concluída:** Renderiza apenas os elementos visíveis na janela de rolagem (*windowing*), mantendo o DOM leve em playlists com centenas ou milhares de faixas e garantindo **144 FPS locked**.

#### 3. Cache Local e Persistência Offline via Stale-While-Revalidate
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/cache.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/cache.ts).
* **Implementação Concluída:** `LocalCacheService` persistindo biblioteca de playlists, álbuns e faixas em disco, exibindo a biblioteca instantaneamente em **0ms** enquanto atualizações de rede ocorrem em segundo plano.

#### 4. Processamento do Amostrador de Cores em Web Worker / OffscreenCanvas
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/workers/colorWorker.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/workers/colorWorker.ts).
* **Implementação Concluída:** Algoritmo de amostragem de cores e agrupamento euclidiano de saturação/brilho movido para Web Worker dedicado, liberando 100% da thread de UI.

#### 5. Transição Suave e Fade Gradual no Fundo Aurora (CSS `@property`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css) e [`desktop/src/hooks/useAuroraColor.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useAuroraColor.ts).
* **Implementação Concluída:** Propriedades CSS tipadas (`@property --aurora-1/2/3`) com `syntax: "<color>"`, interpolando canais RGBA com curva `0.75s cubic-bezier(0.2, 0.8, 0.2, 1)`.

#### 6. Desacoplamento do Estado de Alta Frequência (`currentTime`) e Memoização da Árvore
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx) e [`desktop/src/components/`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/).
* **Implementação Concluída:** `PlayerContext.Provider` envolvido em `useMemo` e views principais encapsuladas em `React.memo`, eliminando re-renderizações em cascata a cada tick de 80ms.

#### 7. Otimização de GPU Compositing no Spectrum Visualizer (`transform: scaleY`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Visualizer/SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx).
* **Implementação Concluída:** Substituída a mutação de `height` por transformações aceleradas na GPU com `transform: scaleY(...)` e `will-change-transform`.

#### 8. Política de Evicção LRU e Quota Resiliente no Cache de Faixas e Cores
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/cache.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/cache.ts) e [`desktop/src/hooks/useAuroraColor.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useAuroraColor.ts).
* **Implementação Concluída:** Fila LRU limitando o cache local a 25 playlists e 25 álbuns ativos com tratamento resiliente de `QuotaExceededError`, além de teto rotativo de 150 paletas Aurora.

#### 9. Mini Player Flutuante (Always-on-Top / PiP Mode & Snap Magnético)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MiniPlayer/MiniPlayer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MiniPlayer/MiniPlayer.tsx) e [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs).
* **Implementação Concluída:** Janela compacta sem decorações (`380x140px`) Always-on-Top com mini espectro, scrubber, controles de áudio e encaixe magnético retrátil nas bordas da tela (`38x90px`) sem interromper o áudio.

#### 10. Minimizar para a Bandeja do Sistema (System Tray com Menu de Contexto)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs) e [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx).
* **Implementação Concluída:** `TrayIconBuilder` no Tauri v2 com menu nativo (Play/Pause, Próxima, Anterior, Mostrar/Ocultar, Mini Player e Sair).

#### 11. Autoplay Infinito & Rádio da Faixa (Continuous Radio)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Comando `get_radio_tracks` consultando `/next` do InnerTube para anexar recomendações automaticamente antes da fila acabar.

#### 12. Parser Avançado de Letras LRC com Suporte a Interlúdios e Múltiplos Timestamps
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/hooks/useLyrics.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useLyrics.ts).
* **Implementação Concluída:** Regex global processando múltiplos marcadores de tempo por linha e convertendo linhas instrumentais vazias no marcador musical `♪`.

#### 13. Acessibilidade e Ergonomia no Modal de Atualização (`UpdateModal`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/UpdateModal/UpdateModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/UpdateModal/UpdateModal.tsx).
* **Implementação Concluída:** Fechamento via tecla `Escape` e clique no backdrop escuro seguindo normas WAI-ARIA.

#### 14. Visualizador de Áudio e Espectro Dinâmico Multi-Variante
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Visualizer/SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx).
* **Implementação Concluída:** Barras harmônicas em 3 variantes (`mini`, `inline` e `full`) e 4 estilos visuais (`bars`, `blocks`, `gradient`, `pulse`).

#### 15. Suporte Inicial Multi-Navegador para Sessão do YouTube (Posteriormente Evoluído para Webview Isolada no Item #43)
* **Status:** `[Implementado e Evoluído]` ✅
* **Localização:** [`desktop/src-tauri/src/auth.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/auth.rs).
* **Implementação Concluída:** Suporte inicial a leitura de sessão, posteriormente substituído na v1.1.0 por login Google nativo 100% independente de navegadores externos.

#### 16. Estatísticas de Reprodução Pessoais ("Resumo Musical" / SQLite)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs) e [`desktop/src/components/StatsView/StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx).
* **Implementação Concluída:** Banco SQLite gravando histórico de reprodução com métricas de tempo total, faixas tocadas, top 5 artistas com medalhas, top 10 músicas e filtros temporais (7 dias, 30 dias, todo o histórico).

#### 17. Sistema Automático de Notificação de Atualizações via GitHub
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/updater.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/updater.ts) e [`desktop/src/components/UpdateModal/UpdateModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/UpdateModal/UpdateModal.tsx).
* **Implementação Concluída:** Checagem periódica e sob demanda de novas releases no GitHub com comparação SemVer.

#### 18. Correção de Sincronia de Seek no Windows Media Session (SMTC)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/hooks/useMediaSession.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useMediaSession.ts).
* **Implementação Concluída:** Referência `lastTrackedPositionRef` garantindo atualização imediata no overlay nativo do Windows após um seek manual.

#### 19. Separação do Contexto de Alta Frequência (`PlaybackProgressContext`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/PlaybackProgressContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlaybackProgressContext.tsx) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Isolamento atômico de `currentTime`, `duration` e `buffered` para manter toda a árvore de listas e barra lateral 100% estática durante o streaming.

#### 20. Pipeline de Pré-Carregamento Inteligente e Buffer Antecipado (88% Gapless Prefetch)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`desktop/src/hooks/useLyrics.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useLyrics.ts) e [`desktop/src/hooks/useAuroraColor.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useAuroraColor.ts).
* **Implementação Concluída:** Aos 88% da música atual (ou últimos 20s), pré-carrega letras, paleta Aurora e recomendações da rádio para a próxima música.

#### 21. Indexação e Persistência de Cache no Banco SQLite Nativo (`app_cache`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs) e [`desktop/src/services/cache.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/cache.ts).
* **Implementação Concluída:** Tabela `app_cache` no SQLite espelhando gravações de cache local sem o limite de 5MB do `localStorage`.

#### 22. Tratamento de Conectividade Offline e Resiliência de Rede com Backoff Exponencial
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/network.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/network.ts) e [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx).
* **Implementação Concluída:** Utilitário `retryWithBackoff` e hook `useNetworkStatus()` com badge animado de status de rede na barra de título.

#### 23. Suíte de Testes Automatizados Unitários e de Integração com Vitest
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/vite.config.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/vite.config.ts) e [`desktop/src/test/setup.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/test/setup.ts).
* **Implementação Concluída:** Suíte completa de testes cobrindo parser LRC, cache LRU, `playerReducer`, `TimelineScrubber`, `AudioEngine`, `Sidebar`, `PlaylistDetailView` e `SearchView` (89 testes Vitest + 14 testes Cargo).

#### 24. Isolamento do Scrubber da Linha do Tempo em Componente Memoizado (`TimelineScrubber`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/TimelineScrubber.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/TimelineScrubber.tsx) e [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx).
* **Implementação Concluída:** Extração do slider de progresso para subcomponente dedicado, tornando o `PlayerBar` 100% livre de re-renderizações por ticks de tempo.

#### 25. Pipeline de Telemetria de Desempenho Local e Monitor de Taxa de Frames (FPS & Profiler)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/telemetry.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/telemetry.ts) e [`desktop/src/hooks/usePerformanceTelemetry.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/usePerformanceTelemetry.ts).
* **Implementação Concluída:** Monitoramento em `requestAnimationFrame` detectando quedas de quadros (*jank* > 16.6ms e > 33.3ms) em desenvolvimento.

#### 26. Compressão Transparente de Payloads no Cache SQLite Nativo (`flate2` / Deflate)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs).
* **Implementação Concluída:** Compactação Deflate + Base64 reduzindo em até 75% o espaço ocupado por JSONs de playlists e álbuns no SQLite.

#### 27. Máquina de Estados Finita e Reducer Estruturado para o Ciclo de Fila e Reprodução (`playerReducer`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Consolidação determinística de fila, shuffle, repeat, inserção, remoção, reordenação e rádio contínua.

#### 28. Menu de Contexto Flutuante e Ações Rápidas por Faixa (`TrackContextMenu`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/ContextMenu/TrackContextMenu.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/ContextMenu/TrackContextMenu.tsx).
* **Implementação Concluída:** Menu glassmorphic escuro com Tocar a Seguir, Adicionar à Fila, Adicionar a uma Playlist (com sub-menu), Remover desta Playlist, Iniciar Rádio, Buscar mais do Artista, Ver Álbum, Copiar Link e Copiar Nome/Artista.

#### 29. Refinamento Visual do Drawer com Foco Minimalista e Iluminação Volumétrica Aurora
* **Status:** `[Concluído e Limpo]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx).
* **Implementação Concluída:** Design limpo com iluminação volumétrica Aurora e zero ruído visual.

#### 30. Capas Cinematográficas Animadas estilo Apple Music Motion Cover com Amortecimento Ultra Suave
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/MotionCover.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx).
* **Implementação Concluída:** Perspectiva 3D interativa com feixe de luz especular contínuo (`motionSweep`), respiração rítmica e retorno suave em `1.4s cubic-bezier(0.16, 1, 0.3, 1)`.

#### 31. Encaixe Sólido de Borda a Borda no Mini Player Docked (Fim dos Cantos Vazios)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MiniPlayer/MiniPlayer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MiniPlayer/MiniPlayer.tsx).
* **Implementação Concluída:** Preenchimento sólido da janela nativa sem cantos ocos transparentes.

#### 32. Layout Proporcional Responsivo de 3 Colunas no PlayerBar e Drawer Header
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) e [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx).
* **Implementação Concluída:** Arquitetura simétrica garantindo centralização perfeita dos controles de transporte e abas em qualquer resolução a partir de 800px.

#### 33. Modal Centralizado de Configurações do Aplicativo (`SettingsModal` & `SettingsService`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) e [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts).
* **Implementação Concluída:** Painel com 5 abas (*Áudio & Fila*, *Aparência & Efeitos*, *Sistema & Atalhos*, *Sessão & Armazenamento* e *Sobre*), acessível via `Ctrl + ,`.

#### 34. Reordenação da Fila de Reprodução via Drag & Drop (`REORDER_QUEUE`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/QueueView/QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx) e [`desktop/src/context/playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts).
* **Implementação Concluída:** Reordenação de faixas na seção "A Seguir" da gaveta mantendo a integridade do índice em execução.

#### 35. Teclas Multimídia Globais do Sistema Operacional (`tauri-plugin-global-shortcut`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs).
* **Implementação Concluída:** Suporte global a `MediaPlayPause`, `MediaTrackNext`, `MediaTrackPrevious`, `MediaStop` e `Ctrl+Alt+Space/Left/Right` mesmo com o app em segundo plano.

#### 36. Exportação e Compartilhamento de Estatísticas em PNG ("Resumo Musical" Canvas 2D)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/StatsView/StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx).
* **Implementação Concluída:** Gerador em Canvas 2D (`1200x675`) com cores sincronizadas ao tema ativo, cópia direta para a área de transferência e download em PNG.

#### 37. Fechamento e Unificação da Versão 1.0.0 Oficial (Release GA)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/package.json`](file:///d:/progrmação/programas/TetPlayer/desktop/package.json), [`desktop/src-tauri/Cargo.toml`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/Cargo.toml) e [`desktop/README.md`](file:///d:/progrmação/programas/TetPlayer/desktop/README.md).
* **Implementação Concluída:** Consolidação da release 1.0.0 com documentação completa.

#### 38. Transição Musical Suave e Crossfade Configurável entre Faixas (0s a 12s)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts) e [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx).
* **Implementação Concluída:** Fade-out e fade-in configuráveis de 0s a 12s com botão de ciclo rápido no cabeçalho da gaveta.

#### 39. Histórico de Faixas Tocadas com Reexecução Imediata ("Músicas que Já Passaram")
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/QueueView/QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx).
* **Implementação Concluída:** Seção retrátil no topo da fila permitindo revisitar e tocar novamente qualquer faixa anterior da sessão.

#### 40. Sincronização Determinística do Ciclo de Vida da Gaveta de Reprodução (`toggleNowPlaying`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Unificação dos estados `isNowPlayingOpen` e `showLyrics` com transição acelerada por GPU de 200ms sem reflow.

#### 41. Unificação de Controles e Simetria nos Extremos do PlayerBar
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx).
* **Implementação Concluída:** Botão do Mini Player posicionado na extrema esquerda e seta de expansão da gaveta na extrema direita para simetria ergonômica perfeita.

#### 42. Animação Cinematográfica, Scroll Cinético e Spring Bounce na Troca de Letras
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/hooks/useLyrics.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useLyrics.ts), [`desktop/src/components/LyricsView/LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx) e [`desktop/src/index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css).
* **Implementação Concluída:** Algoritmo `requestAnimationFrame` com curva elástica `kineticSpringBounce`, keyframes `lyric-spring-bounce` de 5 estágios e profundidade de campo graduada.

#### 43. Login Próprio com Conta Google via Webview Embutida Isolada
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/auth.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/auth.rs).
* **Implementação Concluída:** Autenticação nativa via `WebviewWindowBuilder` com validação de perfil InnerTube e persistência local no SQLite, eliminando dependência de navegadores externos.

#### 44. Sistema Completo de Auto-Update Silencioso In-App via Tauri v2 e GitHub Actions
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/updater.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/updater.ts), [`desktop/src-tauri/tauri.conf.json`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/tauri.conf.json) e [`.github/workflows/release.yml`](file:///d:/progrmação/programas/TetPlayer/.github/workflows/release.yml).
* **Implementação Concluída:** Atualização silenciosa in-app com verificação de assinatura criptográfica Minisign (`latest.json`) e reinício automático.

#### 45. Armazenamento Unificado e Portátil na Pasta de Instalação (`data/tetstats.db` e `data/music/`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs) e [`desktop/src-tauri/tauri.conf.json`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/tauri.conf.json).
* **Implementação Concluída:** Centralização dos dados na pasta `data/` junto ao executável, migração automática de `%LOCALAPPDATA%` e seleção de diretório no instalador NSIS.

#### 46. Fechamento Automático da Gaveta de Reprodução ao Navegar na Barra Lateral
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) e [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx).
* **Implementação Concluída:** Ao clicar em Biblioteca, Buscar, Estatísticas ou em uma Playlist/Álbum na Sidebar, a gaveta expandida recolhe automaticamente.

#### 47. Busca Instantânea (`Ctrl+F`) e Ordenação Flexível Dentro de Playlists
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx).
* **Implementação Concluída:** Filtro em tempo real por título, artista e álbum com atalho `Ctrl+F` e ordenação por Ordem Original, Título (A-Z), Artista (A-Z) e Duração.

#### 48. Paginação Completa de Playlists com Continuação Automática (Até 2.500 Faixas)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs).
* **Implementação Concluída:** Extrator recursivo `extract_continuation_token` e loop iterativo de até 25 páginas em `get_playlist_tracks`, superando definitivamente o limite de 100 faixas por requisição da API InnerTube.

#### 49. Motor de Áudio Nativo Híbrido com Pré-Buffer em RAM e Fallback Resiliente para IFrame
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts), [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts) e [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs).
* **Implementação Concluída:** Extração autenticada de stream direto (`get_stream_info`, priorizando Opus 160kbps e AAC 128kbps) reproduzido pelo `AudioEngine` sobre HTML5 Audio + Web Audio API `GainNode`, com fallback automático para o IFrame do YouTube em caso de `signatureCipher` ou erro de rede.

#### 50. Suporte Completo a Álbuns na Biblioteca com Detalhes Editoriais, Indicador de Onda e Discografia Relacionada (Antigo Item 2.11 — Release v1.4.0)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src/components/MainView/AlbumGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumGridView.tsx), [`desktop/src/components/MainView/AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx), [`desktop/src/components/MainView/AlbumCard.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumCard.tsx) e [`desktop/src/services/cache.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/cache.ts).
* **Implementação Concluída:**
  - Comandos Rust `get_user_albums` (`FEmusic_liked_albums` + extração automática de álbuns das faixas da biblioteca), `get_album_details` e `search_album_by_name`.
  - Visualização em grade (`AlbumGridView`) com busca, ordenação, fixação no topo (*Pin*) e **Indicador de Onda Sutil** animado quando um álbum está tocando.
  - Página de detalhes (`AlbumDetailView`) com numeração oficial das faixas, duração total, botão de Shuffle e carrossel de *"Mais deste artista / Recomendações"* no rodapé.
  - Navegação direta para o álbum ao clicar no nome do álbum em qualquer `TrackRow` ou pelo menu de contexto (*"Ver Álbum"*).

#### 51. Manipulação Bidirecional Completa de Playlists Sincronizada com o YouTube Music (Antigo Item 2.4 — Release v1.4.0+)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/components/PlaylistModals/PlaylistModals.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/PlaylistModals/PlaylistModals.tsx), [`desktop/src/components/ContextMenu/TrackContextMenu.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/ContextMenu/TrackContextMenu.tsx) e [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx).
* **Implementação Concluída:**
  - **5 Comandos de Mutação em Rust:** `create_playlist` (`/playlist/create`), `delete_playlist` (`/playlist/delete`), `edit_playlist` (`/browse/edit_playlist` para título e descrição), `add_track_to_playlist` (`ACTION_ADD_VIDEO`) e `remove_track_from_playlist` (`ACTION_REMOVE_VIDEO` via `setVideoId`).
  - **Modais Dedicados (`PlaylistModals.tsx`):** Modais estilizados de Criar Playlist (com privacidade Pública/Não listada/Privada), Editar Playlist e Confirmar Exclusão.
  - **UI Otimista de 0ms:** Todas as adições, remoções e edições refletem instantaneamente na tela e no `LocalCacheService`, sincronizando em segundo plano com a conta oficial do YouTube Music.

#### 52. Reordenação Drag-and-Drop de Faixas em Playlists com Card Flutuante a 144 FPS e Sincronização na Nuvem (`ACTION_MOVE_VIDEO_BEFORE`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/VirtualizedTrackList.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/VirtualizedTrackList.tsx), [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx), [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) e [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx).
* **Implementação Concluída:**
  - **Alça de Arrasto Precisa à Esquerda:** O arrasto é iniciado exclusivamente ao segurar na região esquerda da faixa (`[ índice/grip | capa | título e artista ]`) na Ordem Original de playlists editáveis, com limiar de movimento de 5px e supressão de cliques acidentais ao soltar.
  - **Card Flutuante Acelerado por GPU a 144 FPS (`createPortal`):** Ao agarrar uma música, uma prévia flutuante da faixa acompanha o cursor via `translate3d(...)` direto na referência DOM (zero re-render do React por pixel movido), enquanto o slot original fica tracejado e uma linha luminosa colorida (`var(--accent)`) indica onde a faixa será encaixada.
  - **Auto-Scroll Contínuo e Sincronização Determinística:** Rolagem automática nas bordas da lista virtualizada e comando Rust `reorder_playlist_track` (incluindo manobra atômica de 2 passos para a última posição da playlist), eliminando os glitches visuais do cliente web oficial do YouTube Music.

#### 53. Refinamento de UI/UX: Seletores Customizados Dark Glassmorphic e Segmented Control com Pílula Deslizante
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/PlaylistGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistGridView.tsx), [`desktop/src/components/MainView/AlbumGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumGridView.tsx) e [`desktop/src/components/MainView/PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx).
* **Implementação Concluída:**
  - Substituídos os elementos `<select>` nativos claros do Windows por menus dropdown customizados em vidro escuro (`bg-[#12151f]/95 backdrop-blur-xl`), com destaque pelo tema ativo, ícone `Check`, fechamento por `Escape`/clique externo e hierarquia de empilhamento (`z-30` vs `z-10`) sempre acima da lista de faixas.
  - Implementado Segmented Control unificado entre *Playlists* e *Álbuns* com pílula deslizante neutra animada via `transform: translateX(100%)` e `cubic-bezier(0.22, 1, 0.36, 1)` sem desmontar o cabeçalho.

#### 54. Perfil Completo e Página Dedicada de Artista (`ArtistDetailView`) com Discografia, Músicas e Biografia (Antigo Item 4.3 — Release v2.0.0)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx), [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) (`get_artist_details`) e [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx).
* **Implementação Concluída:**
  - Clique no nome do artista em qualquer faixa abre o perfil rico do artista com banner fotográfico em alta resolução, bio expansível, métricas de ouvintes e botão de rádio contínua.
  - Seções completas de **Músicas Mais Populares**, **Álbuns Completos** e **Singles & EPs**, integrados com cache local Stale-While-Revalidate em 0ms.

#### 55. Busca Multi-Categoria e Segmented Control Dinâmico (Tudo, Músicas e Álbuns) a 144 FPS (Antigo Item 4.2 — Release v2.0.1)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) (`search_albums`), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs) e [`desktop/src/components/MainView/SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx).
* **Implementação Concluída:**
  - Extração nativa de álbuns via `search_albums` com filtro oficial do YouTube Music (`EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D`).
  - Segmented Control com pílula deslizante acelerada por GPU entre abas **Tudo**, **Músicas** e **Álbuns** com contadores dinâmicos.
  - Cards de álbum no resultado de busca com navegação direta para `AlbumDetailView`, reprodução rápida e fixação na coleção.

#### 56. Crossfade Real com Sobreposição de Duplo Deck (*Dual-Deck True Crossfade*) (Antigo Item 1.1 — Release v2.0.1+)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts) e [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts).
* **Implementação Concluída:**
  - Evolução do `AudioEngine` para arquitetura Dual-Deck com instâncias independentes (`primaryDeck` e `secondaryDeck`).
  - Método `startCrossfadeToNext` executando rampa *equal-power* contínua baseada em curva trigonométrica ($\sin/\cos$) entre a faixa em encerramento e a faixa pré-carregada em RAM, eliminando qualquer silêncio ou oscilação de volume acústico.

#### 57. Normalização Real de Volume por Faixa via `loudnessDb` (ReplayGain Nativo) (Antigo Item 1.3 — Release v2.0.1+)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts) e [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts).
* **Implementação Concluída:**
  - Extração do campo `playerConfig.audioConfig.loudnessDb` retornado pelo endpoint `/player` do YouTube Music dentro da struct `StreamInfo`.
  - Cálculo de atenuação logarítmica ($10^{-	ext{loudnessDb}/20}$) dentro de uma faixa de ganho seguro (`0.35` a `1.6`) no `AudioEngine` e no player IFrame, garantindo volume percebido (LUFS) constante entre gravações antigas e contemporâneas.

#### 58. Barra Reta Minimalista no Player com Tooltip de Letras & Visualizador de Onda Sincronizado à Música (Eixo 1 & 3 — Release v2.0.1+)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/TimelineScrubber.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/TimelineScrubber.tsx), [`desktop/src/components/Visualizer/SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx), [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts) e [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx).
* **Implementação Concluída:**
  - **Barra de Progresso Reta Clássica:** Linha do tempo reta, contínua e elegante na `PlayerBar`, eliminando segmentações visuais na barra e mantendo o tooltip dark glassmorphic no hover com **timestamp exato** e **estrofe correspondente da letra** via busca binária em $O(\log N)$.
  - **Sincronia Acústica do Visualizador de Espectro:** A onda de espectro exibida abaixo da capa do álbum na gaveta (`SpectrumVisualizer`) foi sincronizada diretamente com o áudio da música, integrando dados reais de FFT do Web Audio API (`AudioEngine.getSpectrumData()`) e síntese acústica com batida rítmica (bumbo, caixa e hi-hats), dinâmicas de compasso e modulação vocal via letras sincronizadas.


#### 59. Histórico de Navegação Voltar / Avançar (`Alt+←` / `Alt+→`, Mouse 4/5 e Setas no TitleBar) (Item 4.2)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) e [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx).
* **Implementação Concluída:**
  - Pilha interna de histórico com gerenciamento de `historyStack` e `historyIndex` memorizando rotas, playlists, álbuns, artistas e termos de busca.
  - Setas interativas no `TitleBar` com estados de desativação translúcidos e transições suaves.
  - Atalhos físicos no teclado (`Alt + Seta Esquerda/Direita`) e suporte total aos botões laterais do mouse (botões 3 e 4 do hardware).

#### 60. Curtir / Descurtir Músicas Sincronizado com o YouTube Music (`like_track` & `unlike_track`) (Item 5.1)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/likes.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/likes.ts), [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx), [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx), [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx) e [`desktop/src/components/ContextMenu/TrackContextMenu.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/ContextMenu/TrackContextMenu.tsx).
* **Implementação Concluída:**
  - Integração nativa com os endpoints autenticados do YouTube Music (`like/like` e `like/removelike`).
  - Atualização otimista de 0ms na UI sincronizada via serviço global e eventos em tempo real.
  - Botão de coração acessível em todos os pontos da aplicação (PlayerBar, NowPlayingDrawer, TrackRow e Menu de Contexto).

#### 61. Downloads para Reprodução Offline & Modo Híbrido Local (`data/music/` com SQLite e Blob Stream Instantâneo) (Item 6.2)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/services/downloads.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/downloads.ts), [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts), [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx) e [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx).
* **Implementação Concluída:**
  - Tabela `downloads` criada no SQLite gerenciando metadados, tamanhos e caminhos em `data/music/`.
  - Backend Rust realizando streaming e gravação direta dos arquivos de áudio (`.opus` / `.m4a`) com feedback de progresso e comandos IPC rápidos.
  - `useYouTubePlayer` com verificação primária offline: se a música estiver no disco, ela toca instantaneamente através de Blob URL em ~5ms sem consumir rede.
  - Coleção "Músicas Baixadas" na barra lateral e biblioteca, crachá visual de download concluído nas faixas e botões de baixar/remover em todos os menus.

---

#### 62. Alternância Música / Vídeo na Gaveta Expandida (`NowPlayingDrawer` & `NowPlayingVideo`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts), [`desktop/src/types/index.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/types/index.ts), [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx) e [`desktop/src/components/NowPlayingDrawer/NowPlayingVideo.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingVideo.tsx).
* **Implementação Concluída:**
  - Extração opcional do melhor stream direto de vídeo (`video_stream_url`, `video_mime_type`, `video_width`, `video_height`) no mesmo payload de `get_stream_info` em `ytm.rs`, priorizando 480p–720p H.264 (`avc1`)/VP9 com fallback para `streamingData.formats` muxado.
  - **Vínculo Automático Música (ATV) ↔ Videoclipe Oficial (OMV) (`get_video_counterpart` em `ytm.rs`, `lib.rs`, `streamCache.ts` e `PlayerContext.tsx`):** Resolução em 2 camadas — (1) `playlistPanelVideoWrapperRenderer` + `segmentMap` oficial via endpoint `youtubei/v1/next` (`WEB_REMIX`) com tradução de timestamp em milissegundos para clipes com intro cinematográfica, e (2) busca estrita na aba Vídeos do YTM com validação de título, artista, exclusão de covers/lives/remixes e proximidade de duração para faixas ATV sem `counterpart` (contas gratuitas ou catálogos Vocaloid/indie) — com cache em memória, prefetch automático do `StreamInfo` do clipe e proteção offline.
  - Layout de duas colunas unificado estilo YouTube Music Web em largura total sobre a `Sidebar` (`App.tsx`), com o alternador deslizante **`[ Música | Vídeo ]`** (100% GPU `translate3d`) ancorado diretamente acima da capa/vídeo, coluna lateral direita dedicada com cabeçalho próprio (`[ Fila | Letras ]` + `Crossfade` + **Modo Teatro** + `X`) e largura adaptativa (`370px–430px` para Fila e `430px–560px` para Letras).
  - Tipografia de `LyricsView` recalibrada para leitura fluida no painel lateral: alinhamento à esquerda (`text-left`), remoção de ~112px de paddings horizontais aninhados e do subcabeçalho duplicado, máscara suave de fade no topo/rodapé e destaque limpo da linha ativa (`1.45rem`).
  - Componente isolado `NowPlayingVideo` com `<video muted>` travado ao relógio real de áudio via `getExactPlaybackTime()`, barramento direto `subscribePlaybackSync` (0ms em seek/play/pause), correção suave de micro-drift por PLL (`playbackRate` ±6% em `rAF` sem stutter), **Aspect Ratio Dinâmico via `ResizeObserver`** (`video_width`/`video_height` + `videoWidth`/`videoHeight` eliminando tarjas pretas em `16:9`, `4:3`, `1:1` e verticais), modo *warm-pause* (alternância Música ↔ Vídeo instantânea mantendo o buffer aquecido a 0% de CPU enquanto a gaveta estiver aberta), crossfade 100% GPU (`opacity`/`transform`), retry com `forceRefresh` antes de fallback para IFrame mudo e estados de *Loading*, *Empty*, *Offline* e *Error*.
  - Desmontagem automática ao fechar a gaveta ou retornar para `Música`, liberando imediatamente decodificação de vídeo, CPU e memória.

#### 63. Tema "Camaleão Dinâmico" Sincronizado à Capa Atual (Item 2.1)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts), [`desktop/src/hooks/useAuroraColor.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useAuroraColor.ts), [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) e [`desktop/src/services/__tests__/settings.test.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/__tests__/settings.test.ts).
* **Implementação Concluída:** Adicionado o tema `"chameleon"` que converte a paleta dominante extraída pelo `colorWorker.ts` em tokens CSS dinâmicos (`--accent`, `--accent-hover`, `--accent-text`, `--accent-glow`, `--accent-border`) aplicados em tempo real a toda a interface.

#### 64. Command Palette (`Ctrl+K`), Restauração Completa de Sessão e Volume por Scroll Wheel (Itens 4.1, 4.3 e 4.4 parcial)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/CommandPalette/CommandPalette.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/CommandPalette/CommandPalette.tsx), [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) e [`desktop/src/components/MiniPlayer/MiniPlayer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MiniPlayer/MiniPlayer.tsx).
* **Implementação Concluída:** Paleta de comandos universal acionada por `Ctrl+K`, persistência/restauração da sessão (fila, índice, tempo e modos) ao reabrir o app e ajuste de volume sem cliques via roda do mouse (`wheel`).

#### 65. Servidor Local HTTP/WebSocket & Pareamento QR Code para o TetPlayer Mobile Hub (`v2.2.0` — Item 6.5 parcial)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/server.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/server.rs), [`desktop/src/services/mobileHub.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/mobileHub.ts) e [`desktop/src/components/Modals/MobileHubModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/MobileHubModal.tsx).
* **Implementação Concluída:** Servidor LAN autenticado por token de pareamento e QR Code SVG nativo em Rust, servindo estado de reprodução, streams, letras e comandos de controle remoto para o app Android.

#### 66. Clean UI/UX Overhaul — Despoluição de `TitleBar`, `Sidebar`, Biblioteca, Cabeçalhos, `TrackRow`, `PlayerBar` e `NowPlayingDrawer` (Seção 6.2 & Rodada Visual 2026-12-19)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx), [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx), [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx), [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx), [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx), [`TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx), [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx), [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx), [`SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx), [`CommandPalette.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/CommandPalette/CommandPalette.tsx) e [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** Aplicadas integralmente as diretrizes *Icon-First* e *Progressive Disclosure* em todo o shell, incluindo a consolidação da toolbar da Biblioteca em linha única (removendo duplicações com a `Sidebar`), grade simétrica no Acesso Rápido, Buscas Recentes + Top Artistas na `SearchView`, alinhamento em linha única na `StatsView`, superfície Aurora translúcida no `SpectrumVisualizer`, destaque exclusivo na linha ativa da `CommandPalette`, remoção do botão `←` redundante na `PlaylistDetailView`, fade de scroll no `SettingsModal` e alinhamento de altura/raio no Modo Teatro.

#### 67. Seletor Rápido de Saída de Áudio no App (`setSinkId` — Item 1.3)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/AudioOutputControl.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/AudioOutputControl.tsx), [`desktop/src/services/audioEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/audioEngine.ts), [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx).
* **Implementação Concluída:** Popover na `PlayerBar` listando saídas de áudio (`enumerateDevices` + `devicechange`), aplicando `setSinkId()` nos dois decks do `AudioEngine` e salvando a preferência em `SettingsService`.

#### 68. Sleep Timer com Fade-Out Gradual de 20s & Modo Fim da Faixa (Item 4.4)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/SleepTimerControl.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/SleepTimerControl.tsx), [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx) e [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx).
* **Implementação Concluída:** Temporizador com presets `15/30/45/60 min` e `"Fim da música atual"`, contagem regressiva isolada sem re-renderizar o `PlayerContext`, atenuação suave nos últimos 20 segundos e restauração automática do volume original após pausar.

#### 69. Queue Undo contra Substituição ou Limpeza Acidental da Fila (Item 4.5)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Ação `RESTORE_QUEUE_SNAPSHOT` + toast flutuante de 5 segundos com botão **"Desfazer"** ao substituir uma fila ativa ou limpar próximas faixas, restaurando fila, índice, shuffle e segundo exato.

#### 70. Salvar Fila Atual como Nova Playlist & Detector de Músicas Duplicadas (Item 5.3)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/QueueView/QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx), [`desktop/src/components/MainView/PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`desktop/src/services/libraryIndex.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/libraryIndex.ts) e [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx).
* **Implementação Concluída:** Botão `"Salvar como Playlist"` na `QueueView` pré-carregando o `CreatePlaylistModal`, e detector de faixas duplicadas (`videoId` ou `título + artista` normalizados) em playlists editáveis com remoção em 1 clique sincronizada com o YouTube Music.

#### 71. Indicador "Já na Biblioteca" na Busca & Aviso Anti-Duplicata no `AddToPlaylistModal` (Item 5.5)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/libraryIndex.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/libraryIndex.ts), [`desktop/src/components/MainView/SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx), [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx) e [`desktop/src/components/Modals/AddToPlaylistModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/AddToPlaylistModal.tsx).
* **Implementação Concluída:** Crachá `"Na biblioteca"` com tooltip listando as playlists salvas nos resultados de busca, e destaque `"Já contém"` + proteção de 2 cliques contra duplicatas acidentais ao adicionar em playlists.

#### 72. Romanização Automática (Romaji & Hangul) 100% Offline nas Letras (`lindera` IPADIC — Item 3.2 parcial)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/Cargo.toml`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/Cargo.toml), [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/services/romaji.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/romaji.ts) e [`desktop/src/components/LyricsView/LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx).
* **Implementação Concluída:** Analisador morfológico Viterbi offline em Rust (`lindera` v7.4.2 + `embed-ipadic` com inicialização preguiçosa `OnceLock` e `spawn_blocking`), convertendo Kanji contextual, conjugações verbais, *sokuon* entre tokens, partículas (`は→wa`, `へ→e`, `を→o`) e Hangul coreano para Romaji em ~1ms sem rede, com cache em 2 camadas (LRU memória + SQLite) e toggle **`[あ→A Romaji]`** persistente em `LyricsView`.

#### 73. Letras Ampliadas, Modo Foco Karaokê, Transição Fluida sem "Pop" & Motor Multi-Fonte Sincronizado
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts), [`desktop/src/hooks/useLyrics.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useLyrics.ts), [`desktop/src/components/LyricsView/LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx) e [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx).
* **Implementação Concluída:**
  - **Tipografia, Transição Suave & Layout:** Escala de fonte ampliada e uniforme entre linhas em `LyricsView` (eliminando salto de tamanho/`pop` ao trocar de verso, com indicador lateral luminoso + deslize horizontal 100% GPU e rolagem contínua `kineticEaseOut` sem overshoot), seletor rápido persistente **`A−` / `A+`** (`sm` / `md` / `lg` / `xl`), proporção inteligente da gaveta (`52–56%` no modo Música; `440–580px` no modo Vídeo) e **Modo Foco nas Letras** (`Maximize2` / `Minimize2`). Faixas sem timestamps oficiais exibem diretamente texto limpo e amplo para leitura rápida, sem controles manuais intrusivos.
  - **Motor Multi-Fonte de Letras Sincronizadas (Rust):** Normalização inteligente com candidatos bilíngues (`build_title_candidates`), ranking estrito LRCLIB com duração e validação de título/artista, **YouTube Music Timed Lyrics** (`ANDROID_MUSIC` → `MPLYt_...` → `timedLyricsData`) e fallback **NetEase Cloud Music LRC** com cross-check de idioma.

#### 74. Integração Nativa com Discord Rich Presence via Rust IPC (Item 6.1)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/discord.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/discord.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/services/discordRpc.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/discordRpc.ts), [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** Cliente IPC binário nativo em Rust (`\\.\pipe\discord-ipc-0..9`, 0 crates extras, worker thread dedicada dormindo em canal `mpsc`), exibindo status `Listening` (`type: 2`) com faixa, artista, capa (com fallback automático para `i.ytimg.com` em URLs `> 256` bytes), barra de progresso sincronizada a seeks/play/pause e botão *"Ouvir no YouTube Music"*, configurável em *Configurações > Sistema*.

#### 75. Modo Vinil Imersivo 2D em Tela Inteira, Tela Cheia Nativa & Auto-Hide HUD (Item 2.3)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx), [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx), [`desktop/src/components/NowPlayingDrawer/MotionCover.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx), [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) e [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs).
* **Implementação Concluída:** Removidos os botões sobrepostos da capa em `MotionCover` e promovido **`Vinil`** ao alternador superior `[ Música | Vídeo | Vinil ]`, abrindo o palco `VinylStage` em 100% da janela sem letras/fila e sem `PlayerBar`, com estética neo-esqueumórfica minimalista 2D (estilo Dieter Rams/Braun & Teenage Engineering), inércia física *spin-up/spin-down* em `rAF`, scrub circular por arrasto no disco, braço `VinylTonearm` proporcional ao progresso real, teclas táteis e volume integrados ao gabinete, Tela Cheia nativa (`F11`) e *auto-hide HUD* após 4s.

#### 76. Provedor Automático KuGou LRC/KRC, Busca Paralela `tokio::join!` & Cache SQLite de Letras Sincronizadas (Item 3.5)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) e [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs).
* **Implementação Concluída:** Adicionado 4º provedor automático de letras sincronizadas (**KuGou Music** LRC Base64 + decoder nativo `.krc` XOR 16 bytes + `ZlibDecoder` com teto de 2 MiB e cross-check de Kana), orquestração paralela em 2 fases via `tokio::join!` (LRCLIB + YTM Timed na Fase 1; NetEase + KuGou na Fase 2) e cache persistente no SQLite (`tetplayer_lyrics_v2_{video_id}`) para reabertura instantânea em 0ms.

#### 77. True Unbiased Smart Shuffle Anti-Cluster (Item 1.4 — Release v2.5.0)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/context/playerReducer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/playerReducer.ts), [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx), [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** Algoritmo `smartShuffleTracks` combinando Fisher-Yates imparcial, espalhamento estratificado anti-adjacência por artista normalizado e penalidade de 60 minutos para faixas recém-tocadas.

#### 78. Modo "100% Música" Anti-Podcast, Anti-Shorts & Compilações Longas (Item 5.6 — Release v2.5.0)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs), [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs), [`desktop/src/services/musicFilter.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/musicFilter.ts) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Filtro opt-in `pureMusicMode` em Rust e no frontend bloqueando itens `< 45s` ou `> 15 min`, podcasts, `#shorts`, lives e compilações nas recomendações e rádios automáticas.

#### 79. Ambient Sidebar & Edge Glow Sincronizado à Aurora (Item 2.6 — Release v2.5.0)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css), [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) e [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts).
* **Implementação Concluída:** Banho de luz ambiente 100% CSS puro nas bordas da `Sidebar` e da `PlayerBar`, escalado por `--aurora-glow-multiplier` com 0% de CPU extra.

#### 80. Modo Vinil 2.0 — Troca Animada de LP & Faixa Clicável "A Seguir" (Item 2.8)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) e [`desktop/src/index.css`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css).
* **Implementação Concluída:** Animação GPU `.animate-vinyl-swap` direto em `platterRef` com levantamento momentâneo do braço ao trocar de faixa e linha `NEXT // Título — Artista` clicável abaixo do visor OLED.

#### 81. Modo Vinil 2.0 — Acabamentos de Disco LP & Gabinete Tátil 100% CSS (Item 2.9)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx), [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) e [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** 3 prensagens de disco (`classic`, `chameleon`, `splatter`) e 3 acabamentos de gabinete (`anodized`, `titanium`, `walnut`) selecionáveis no HUD do Vinil e em *Configurações > Aparência* com 0% de CPU extra.

#### 82. Modo Vinil 2.0 — Needle Drop & Micro Crackle DSP Sintetizado em RAM (Item 2.10)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/vinylSoundEngine.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/vinylSoundEngine.ts), [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) e [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** Motor Web Audio procedural lazy (`< 480 KB` em RAM apenas quando ativado, zero arquivos externos) com chave `LP` no chassis e intensidade `1%–15%` via roda do mouse ou slider.

#### 83. Modo Vinil 2.0 — Sussurro de Letra Sincronizada em 1 Linha (`VinylLyricWhisper` — Item 2.11)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx).
* **Implementação Concluída:** Botão `Mic2` no HUD do Vinil exibindo apenas o verso sincronizado atual (+ Romaji opcional) na base da tela, isolado de re-renders de 80ms.

#### 84. Modo Vinil 2.0 — Relógio Ambiente `HH:MM` & Micro VU Estéreo no Visor OLED (Item 2.12)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx).
* **Implementação Concluída:** Subcomponentes isolados `VinylAmbientClock` (visível em modo ambiente mesmo com HUD oculto) e `VinylOledVuMeter` (barras estéreo `L`/`R` atualizadas via `scaleX` em `ref` a partir de `nativeAudioEngine.getSpectrumData`, 0 re-renders React).

#### 85. Cabeçalho Sticky Compacto em Playlists, Álbuns e Artistas (`StickyCollectionHeader` — Item 2.13)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/MainView/StickyCollectionHeader.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/StickyCollectionHeader.tsx), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx) e [`ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx).
* **Implementação Concluída:** Barra compacta *sticky* (`52px`) com âncora de altura zero (`h-0 overflow-visible`) revelada após `160px` de scroll com mini-capa, título, Play/Pause, Shuffle e atalho de busca sem afetar `scrollMargin`.

#### 86. Sidebar Redimensionável (`200px–320px`) & Modo Trilho Compacto (`72px` / `Ctrl+B` — Item 2.14)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx) e [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts).
* **Implementação Concluída:** Arrasto contínuo da borda direita (`200px–320px`, duplo clique restaura `256px`) e recolhimento em 1 clique ou `Ctrl+B` para trilho de ícones e mini-capas de `72px` alinhado à `TitleBar`.

#### 87. Micro-OSD Translúcido de Atalhos de Teclado (`ShortcutOsd` — Item 2.15)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/OSD/ShortcutOsd.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/OSD/ShortcutOsd.tsx), [`desktop/src/services/osd.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/osd.ts), [`desktop/src/hooks/useKeyboardShortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useKeyboardShortcuts.ts) e [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx).
* **Implementação Concluída:** Pílula flutuante GPU-only (`opacity`/`scale`, `1.1s`, `pointer-events-none`) confirmando ações de Volume, Mudo, Shuffle, Repeat e Sidebar.

#### 88. Delta de Tempo Relativo (`+0:42` / `-0:18`) & Barra de Buffer GPU no `TimelineScrubber` (Item 2.16)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/Player/TimelineScrubber.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/TimelineScrubber.tsx), [`desktop/src/hooks/useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts) e [`desktop/src/context/PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx).
* **Implementação Concluída:** Badge de delta relativo em relação ao `currentTime` no tooltip de hover e barra de buffer acelerada por `scaleX` conectada ao buffer real carregado do stream.

#### 89. Busca Rápida Global & Prévia Ao Vivo de Temas no `SettingsModal` (Item 2.17)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) e [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts).
* **Implementação Concluída:** Filtro instantâneo multi-aba na coluna lateral esquerda das Configurações e `previewAccentTheme` aplicando tokens de cor no hover sem escrita em `localStorage`.

#### 90. Modal Cheatsheet de Atalhos (`?`) & Remapeamento Interativo de Teclas (Item 4.6)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/shortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/shortcuts.ts), [`desktop/src/components/Modals/ShortcutsCheatsheetModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/ShortcutsCheatsheetModal.tsx), [`desktop/src/hooks/useKeyboardShortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useKeyboardShortcuts.ts), [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx) e [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx).
* **Implementação Concluída:** Registro unificado de atalhos com suporte a teclados US e ABNT2 (`?`), botão `?` na `TitleBar`, modal Guia de Atalhos categorizado e gravador interativo de atalhos com resolução automática de conflitos e reset individual ou global.

#### 91. Padronização Visual, Minimalismo 100% PT-BR, Unificação de Coleções & Acessibilidade/Virtualização Completa (Seção 6.5 & `CORRECOES` `#01`–`#11`)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`formatters.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/utils/formatters.ts), [`useFocusTrap.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useFocusTrap.ts), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx), [`ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx), [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx), [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx), [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx), [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx), [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx), [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) e [`lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs).
* **Implementação Concluída:** Unificação visual das páginas `Playlist`, `Álbum` e `Artista` (mesma superfície hero neutra, sem `←` redundante, `<kbd>Ctrl+F</kbd>`, botões `Reproduzir` + `Shuffle`/`Fixar`/`Baixar`, sem duplicar título com `StickyCollectionHeader` e formatadores únicos preservando `P0pes •` na `Sidebar`), eliminação de `[Tudo | Playlists | Álbuns]` duplicado e da repetição tripla de `Músicas Curtidas` na Home, estado inicial centralizado na `SearchView`, grade `3×3` de temas e botões `--accent` no `SettingsModal`, idioma 100% PT-BR consistente, Tela Cheia Win32 com `ITaskbarList2::MarkFullscreenWindow`, substituição de `filter: blur` por `radial-gradient` puro no WebView2, focus trap WAI-ARIA nos modais e virtualização `@tanstack/react-virtual` em `AlbumDetailView`, `ArtistDetailView` e `QueueView`.

#### 92. Modos de Densidade da Interface — Compacto (`42px`), Padrão & Confortável (Item 2.7)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts), [`desktop/src/hooks/useUiDensity.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useUiDensity.ts), [`desktop/src/components/SettingsModal/SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`desktop/src/components/MainView/VirtualizedTrackList.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/VirtualizedTrackList.tsx), [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx), [`desktop/src/components/QueueView/QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx) e [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx).
* **Implementação Concluída:** Seletor em *Configurações > Aparência* persistido em `SettingsService` (`uiDensity`) ajustando instantaneamente altura de linha (`42px` no modo Compacto), espaçamentos, miniaturas e `estimateSize`/`measure()` dos virtualizadores em todas as listas e na `Sidebar`.

#### 93. Retrospectiva Musical Instantânea & Conquistas Locais (*Offline Wrapped & Milestones* — Item 6.9)
* **Status:** `[Implementado e Validado]` ✅
* **Localização:** [`desktop/src-tauri/src/stats.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/stats.rs), [`desktop/src/components/StatsView/StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx) e [`desktop/src/components/StatsView/StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx).
* **Implementação Concluída:** Cálculo local em transação única no SQLite (`favorite_period`, `active_days`, `current_streak_days`, `longest_streak_days`, `period_discovery` e `milestones`), carrossel de *Stories* GPU-only (`translate3d`) + grade de insígnias em `StatsView` e exportação PNG `1200×675` dedicada no `StatsShareModal` portalizado em `document.body`.


---

## 6. Plano Diretor de Minimalismo, Despoluição Visual & Redução de Cliques (*Clean UI/UX Overhaul*)

> [!NOTE]
> **Status da Seção 6.2 e 6.4 (100% Concluídas em 2026-12-19 ✅):** Todos os blocos da Seção **6.2 (A–F)** e todos os **14 apontamentos** (6 bugs/inconsistências + 8 melhorias de UX/UI) da auditoria visual real da **Seção 6.4** foram implementados e validados no app (consolidados no Histórico #66).

> **Objetivo deste Segmento:** Auditoria completa da interface atual do **TetPlayer Desktop** com foco em eliminar a sensação de "interface entupida", reduzir o ruído cognitivo/textual, substituir rótulos verbosos por **ícones universais limpos**, eliminar controles duplicados entre painéis adjacentes e diminuir o número de cliques para as ações cotidianas — mantendo **100% das funcionalidades acessíveis** e preservando a performance extrema (**< 50MB RAM, < 1% CPU, 144 FPS locked**).

---

### 6.1 Princípios Norteadores do Redesign *Clean & Minimalista*

1. **Regra "Ícone Primeiro, Texto no Tooltip" (*Icon-First Secondary Actions*):**
   - Apenas a ação primária de uma tela (ex: **Reproduzir**) deve ter destaque cheio. Todas as ações secundárias (`Aleatório`, `Baixar Offline`, `Fixar`, `Editar`, `Excluir`, `Copiar Link`, `Nova Playlist`, `Sincronizar`, `Fila`, `Letras`) devem ser convertidas em botões circulares/quadrados somente-ícone (`w-9 h-9` ou `w-10 h-10`) com `title` / `aria-label` instantâneos e feedback por cor semântica.
2. **Zero Duplicação Simultânea na Mesma Viewport:**
   - Nenhum dado ou controle deve aparecer duplicado na mesma tela (ex: status da conta Google repetido na `TitleBar` e na `Sidebar`; título da música repetido 3 vezes quando o `NowPlayingDrawer` está aberto; filtros e botões de criar/sincronizar duplicados lado a lado entre `Sidebar` e `LibraryView`).
3. **Revelação Progressiva (*Progressive Disclosure* no Hover):**
   - Elementos de manipulação estrutural (alças de arrasto `<GripVertical />`, botões de opções `<MoreVertical />`, ações rápidas de fila e contadores secundários) devem permanecer invisíveis em repouso (`opacity-0 group-hover:opacity-100`), garantindo alinhamento geométrico limpo e zero custo de *layout reflow* (animando exclusivamente `opacity` e `transform`).
4. **Ergonomia de 0 a 1 Clique (*Zero/One-Click Flows*):**
   - Ações frequentes devem exigir no máximo **1 clique** (ou **0 cliques** via roda do mouse / hover), eliminando menus intermediários desnecessários.

---

### 6.2 Diagnóstico e Propostas Componente por Componente (*Antes vs. Depois*)

#### A. Barra de Título Superior (`TitleBar.tsx`) — Topo Respirável e Livre para Arrasto
* **Arquivo:** [`desktop/src/components/TitleBar/TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **Crachá de versão fixo (`v2.1.0`):** Ocupa espaço permanente ao lado do logo sem utilidade contínua para o usuário durante a audição.
  - **Status de Autenticação Duplicado:** Exibe uma pílula `"Google: {user_name}"` ou `"Modo Visitante"` no topo direito (linhas 230–240), repetindo a mesma informação que já ocupa todo o rodapé da `Sidebar`.
  - **Breadcrumb Verboso (`Biblioteca > Nome da Playlist`):** Repete o prefixo `"Biblioteca >"` e o nome da playlist/álbum que já está renderizado em fonte `text-3xl` poucos pixels abaixo no banner principal.
  - **Banner Offline Extenso:** O aviso `"Modo offline (sem conexão com a internet)"` ocupa grande largura horizontal na barra de título.
* **Proposta de Limpeza (*Clean UI*):**
  1. **Mover a tag de versão (`v2.1.0`)** exclusivamente para o rodapé do modal de Configurações (`SettingsModal`).
  2. **Remover o crachá textual `"Google: Nome"` da `TitleBar`**, deixando na direita apenas indicadores de estado críticos e os 4 botões de janela nativos.
  3. **Simplificar o Indicador Offline:** Reduzir o texto na `TitleBar` para uma pílula compacta `<WifiOff /> Offline` (exibindo a explicação completa no tooltip ao passar o mouse).
  4. **Breadcrumb Inteligente (Contextual ao Scroll):** Ocultar o título redundante no `TitleBar` enquanto o cabeçalho grande da playlist/álbum estiver visível no topo, exibindo-o suavemente (`opacity`) apenas quando o usuário rolar a lista de músicas para baixo.
* **Impacto:** Libera **+40% de área livre** na barra de título para arrastar a janela (`start_drag_window`) sem clicar acidentalmente em crachás.

---

#### B. Barra Lateral (`Sidebar.tsx`) — Alinhamento Limpo, Busca Retrátil e Rodapé Compacto
* **Arquivo:** [`desktop/src/components/Sidebar/Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **Alça `<GripVertical />` sempre visível nos Fixados (linha 793):** Cada playlist/álbum fixado renderiza 6 pontos de arrasto fixos à esquerda da capa, empurrando as miniaturas para a direita e quebrando o alinhamento vertical com o restante da lista.
  - **Excesso de Cabeçalhos em Caixa Alta e Badges:** Divisórias com texto `"FIXADOS (X)"`, `"OUVIDOS RECENTES"`, além de pílulas textuais `"Tocando"` e `"Fixado"` dentro de cada linha, espremendo o título da playlist em uma barra de apenas `256px` (`w-64`).
  - **Subtítulos Verbosos em Cada Item:** Cada linha repete `"Playlist • Autor • 109 músicas"` ou `"Álbum • Artista"`, gerando três informações truncadas na mesma linha.
  - **Caixa de Busca Sempre Aberta + Segmented Control:** O topo da coleção empilha título + 2 botões + 3 abas + 1 input de busca permanente, consumindo **~135px verticais** antes mesmo do primeiro item da lista.
  - **Card de Conta Gigante no Rodapé (linhas 950–1018):** Ocupa **~76px de altura** mostrando Avatar, Nome, E-mail completo, botão de Revalidar Sessão e botão de Configurações.
* **Proposta de Limpeza & Redução de Cliques:**
  1. **Alinhamento Perfeito das Capas (Zero `<GripVertical />` Fixo):** Remover o `<GripVertical />` estático da esquerda; permitir arrastar diretamente pelo item fixado (ou exibir o grip sutilmente sobreposto no `group-hover`), mantendo todas as capas `w-10 h-10` alinhadas na mesma coluna.
  2. **Substituir Rótulos `"FIXADOS"` e `"OUVIDOS RECENTES"` por Divisória Minimalista:** Trocar os cabeçalhos de texto em caixa alta por uma linha sutil de `1px` (`border-white/5`) e identificar itens fixados apenas por um discreto ícone `<Pin className="w-3 h-3" />`.
  3. **Substituir o Badge `"Tocando"` por Indicador Acústico na Capa:** Em vez de uma tag de texto `"Tocando"` ao lado do nome, exibir o mini indicador de barras de áudio diretamente sobre a miniatura da capa da playlist ativa, ganhando **+65px horizontais** para leitura do nome da playlist.
  4. **Busca Retrátil por Ícone (`1 Clique`):** Substituir o campo de texto permanente `"Filtrar coleção..."` por uma lupa `<Search />` integrada na mesma linha das pílulas `[Tudo | Playlists | Álbuns]`. Ao clicar na lupa, o input desliza suavemente sobre a linha; ao limpar/pressionar `Esc`, recolhe novamente.
  5. **Unificar Rodapé em Pílula Compacta de 1 Clique:** Compactar o rodapé de conta para uma única linha discreta (`Avatar 28px + Nome + Ícone Engrenagem`), movendo o e-mail completo e o botão `"Revalidar sessão"` para dentro da aba Conta do `SettingsModal`.
* **Impacto:** Economiza **~110px de altura vertical** na `Sidebar` (permitindo ver **+2 a 3 playlists extras** sem rolar) e elimina o truncamento prematuro dos títulos.

---

#### C. Tela Principal da Biblioteca (`App.tsx` / `PlaylistGridView` / `AlbumGridView`) — Desduplicação da Toolbar
* **Arquivos:** [`desktop/src/App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx), [`desktop/src/components/MainView/PlaylistGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistGridView.tsx) e [`desktop/src/components/MainView/AlbumGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumGridView.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **Subtítulo Explicativo Redundante (linha 1782):** Exibe a frase longa *"Suas playlists e álbuns salvos sincronizados com o YouTube Music (X playlists • Y álbuns)"*.
  - **Toolbar Repetida:** A barra superior da grade principal repete os mesmos controles que já estão a poucos centímetros de distância na `Sidebar` (`[Tudo | Playlists | Álbuns]`, campo de busca, botão `+ Nova Playlist` com texto e botão `Sincronizar`).
  - **Seletor de Ordenação Verboso:** O botão de ordenação exibe o prefixo estático `"Ordenar: Recentes"`, ocupando largura desnecessária.
* **Proposta de Limpeza & Redução de Cliques:**
  1. **Remover o Subtítulo Longo:** Deixar apenas o título `"Biblioteca"` acompanhado de um contador discreto em pílula (`24`).
  2. **Converter Botões de Texto em Ícones Circulares (`w-9 h-9`):**
     - Substituir o botão largo `[+ Nova Playlist]` por um botão circular somente-ícone `<Plus />` com tooltip `"Nova Playlist"`.
     - No dropdown de ordenação, remover o texto `"Ordenar:"` e manter apenas o ícone `<ArrowUpDown />` + critério curto (`Recentes`, `A–Z`), ou apenas o ícone com indicador.
     - Transformar o input `"Filtrar playlists e álbuns..."` em um botão `<Search />` expansível.
  3. **Sincronia Silenciosa:** Ocultar os contadores numéricos dentro de cada aba do Segmented Control (`Tudo`, `Playlists`, `Álbuns`), deixando a pílula deslizante muito mais limpa e simétrica.

---

#### D. Cabeçalho de Playlists e Álbuns (`PlaylistDetailView.tsx` & `AlbumDetailView.tsx`) — Fim da "Muralha de Botões"
* **Arquivos:** [`desktop/src/components/MainView/PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx) e [`desktop/src/components/MainView/AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **Fileira de 5 a 7 Botões com Texto Lado a Lado:**
    Atualmente, abrir uma playlist ou álbum renderiza uma fileira pesada de botões retangulares com texto:
    `[▶ Tocar Playlist]` + `[🔀 Aleatório]` + `[➕ Adicionar à Playlist]` + `[⬇ Baixar Playlist]` + `[📌 Fixar]` + `[✏️ Editar]` + `[🗑️ Excluir]` / `[🔗 Copiar Link]`.
  - **Triplicação da Contagem de Faixas:**
    1. Linha 1 do cabeçalho: `P0pes • 109 itens`
    2. Linha 2 do cabeçalho: `109 músicas carregadas` (visível nas capturas de tela)
    3. Barra de busca abaixo: `109 itens`
  - **Botão `"← Voltar para Biblioteca"` Repetido:** Ocupa uma linha vertical inteira acima da capa, repetindo a função da seta `<` que já existe logo acima no `TitleBar`.
  - **Segunda Barra de Ferramentas Volumosa:** Um container inteiro abaixo do cabeçalho só para abrigar o campo `"Buscar música ou artista na playlist... (Ctrl+F)"`, o dropdown `"Posição original"` e o contador repetido.
* **Proposta de Limpeza (*Padrão Spotify / Apple Music / Cider 2*):**
  1. **1 Botão Principal + Fileira de Ícones Circulares (`Icon Action Bar`):**
     - Manter **apenas** o botão primário de **Play/Pause** em destaque (um botão circular `w-12 h-12 rounded-full bg-[var(--accent)]` ou pílula curta `Reproduzir`).
     - Converter **todas** as demais ações em **botões circulares somente-ícone** (`w-10 h-10 rounded-full`):
       - `<Shuffle />` (*Modo Aleatório*)
       - `<Download />` / `<CheckCircle2 />` (*Baixar Offline / Baixada* — fica verde-esmeralda quando concluído, ou mostra anel de progresso compacto durante o download)
       - `<Pin />` (*Fixar na Biblioteca*)
       - `<ListPlus />` (*Adicionar Álbum à Playlist*)
       - `<Pencil />` (*Editar Playlist*)
       - `<Link2 />` (*Copiar Link*)
       - `<Trash2 />` (*Excluir Playlist*)
  2. **Unificar Metadados em 1 Única Linha:**
     - Fundir tudo em `P0pes • 109 músicas • 6h 12m`, **removendo completamente** a segunda linha `"109 músicas carregadas"` e o contador repetido da barra inferior.
  3. **Remover a Linha `"← Voltar para Biblioteca"` (ou torná-la apenas um ícone circular discreto):** Como o `TitleBar`, o atalho `Alt+←` e o botão lateral do mouse já voltam instantaneamente, eliminar o texto `"Voltar para Biblioteca"` ganha **+36px verticais** imediatos.
  4. **Integrar Busca (`Ctrl+F`) e Ordenação na Mesma Linha dos Botões de Ação:**
     - Em vez de uma segunda caixa inteira abaixo do banner, posicionar no lado direito da própria linha de botões de ação uma lupa `<Search />` (que expande o input quando clicada ou via `Ctrl+F`) e o ícone `<ArrowUpDown />` de ordenação.
* **Impacto:** Reduz a largura ocupada pelos botões em **~65%**, elimina **3 textos repetidos** e libera **+90px de espaço vertical** para exibir imediatamente mais faixas da playlist na tela.

---

#### E. Linhas de Música (`TrackRow.tsx`) — Ações de 1 Clique e Eliminação do Play Duplicado
* **Arquivo:** [`desktop/src/components/MainView/TrackRow.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/TrackRow.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **Botão de Play Redundante na Extrema Direita (linhas 233–249):** Mesmo que clicar em qualquer lugar da linha (`TrackRow`) já reproduza ou pause a faixa, toda linha renderiza um botão circular `w-8 h-8` de Play permanente na extrema direita ao lado de `Duração`, `Heart` e `MoreVertical`.
  - **3 Cliques para Adicionar à Fila ou Playlist:** Para colocar uma música como "Tocar a seguir" ou salvá-la em uma playlist, o usuário precisa clicar em `...` (`MoreVertical`) e depois procurar a opção no menu.
* **Proposta de Limpeza & Redução de Cliques:**
  1. **Unificar Número da Faixa + Botão Play na Esquerda:**
     - Remover o botão circular de Play da extrema direita.
     - Na coluna esquerda (onde fica o índice `1, 2, 3...`), exibir o número em repouso; no `group-hover` (ou quando a faixa estiver tocando), substituir suavemente o número pelo ícone `<Play />` / `<Pause />` (ou mini barras animadas).
  2. **Ação Rápida de 1 Clique no Hover (`Adicionar à Fila / Playlist`):**
     - Na direita da linha, manter visível em repouso **apenas** a `Duração` (e o `<Heart />` se a música já for curtida).
     - Ao passar o mouse (`group-hover`), revelar suavemente 3 ícones limpos de **1 clique**:
       - `<Heart />` (*Curtir / Descurtir em 1 clique*)
       - `<ListPlus />` (*Adicionar para Tocar a Seguir em 1 clique*, sem precisar abrir o menu de contexto!)
       - `<MoreVertical />` (*Mais opções*)

---

#### F. Barra do Reprodutor (`PlayerBar.tsx`) & Gaveta (`NowPlayingDrawer.tsx`) — Foco Absoluto na Música
* **Arquivos:** [`desktop/src/components/Player/PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) e [`desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx)
* **Problemas de Poluição Identificados (Estado Atual):**
  - **3 Botões Diferentes para Abrir a Mesma Gaveta na `PlayerBar`:** Na direita da `PlayerBar`, existem o botão `[🎵 Fila]`, o botão `[🎤 Letras]` e um terceiro botão `[⌃ Seta]` (`ChevronUp/Down`), além do clique na capa/título da esquerda.
  - **Textos Desnecessários na Direita da `PlayerBar`:** Rótulos `"Fila"`, `"Letras"` e o crachá `"Tocando"` / `"Pausa"` ao lado do mini visualizador (sendo que o botão central de Play/Pause já mostra claramente se está tocando ou pausado).
  - **Triplicação da Faixa Atual no `NowPlayingDrawer`:** Quando a gaveta está aberta, o título e o artista da música aparecem simultaneamente em **3 lugares** na mesma tela (no topo esquerdo da gaveta com o badge `"REPRODUZINDO AGORA"`, abaixo da capa 3D central e na `PlayerBar` inferior), além de **2 botões de Curtir** e **2 indicadores de Crossfade** visíveis ao mesmo tempo.
* **Proposta de Limpeza & Ergonomia de 0/1 Clique:**
  1. **`PlayerBar` 100% Iconográfica na Direita:**
     - Remover os textos `"Fila"` e `"Letras"` dos botões da `PlayerBar`, mantendo apenas os ícones `<ListMusic />` e `<Mic2 />` com o mesmo ponto luminoso inferior (`w-1 h-1 rounded-full bg-[var(--accent)]`) já usado nos botões de `Shuffle`, `Repeat` e `Radio` — criando unidade visual perfeita em toda a barra inferior.
     - Remover o texto `"Tocando"` / `"Pausa"` do mini visualizador de espectro.
     - Remover o botão redundante `<ChevronUp />` da extrema direita (clicar em `<ListMusic />` abre/fecha a Fila em 1 clique; clicar em `<Mic2 />` abre/fecha as Letras em 1 clique; clicar na capa também alterna a gaveta).
  2. **Volume com Scroll do Mouse (*0 Cliques*):**
     - Adicionar suporte a `onWheel` sobre a área de volume da `PlayerBar` para aumentar/diminuir o som em passos de `5%` apenas girando o scroll do mouse, sem precisar clicar e arrastar a barra.
  3. **Cabeçalho Minimalista no `NowPlayingDrawer`:**
     - Remover a repetição do título/artista e o crachá `"REPRODUZINDO AGORA"` do canto superior esquerdo da gaveta.
     - Remover o botão duplicado `"Curtir"` com texto e o badge repetido `"Crossfade Xs"` que ficam empilhados abaixo da capa `MotionCover` (já que o botão interativo de Crossfade está no topo da gaveta e o botão de Curtir está logo abaixo na `PlayerBar`), deixando a capa 3D, o título principal e o `SpectrumVisualizer` respirarem com estética de galeria (*Apple Music / Cider 2*).

---

### 6.3 Matriz Resumo de Impacto: Redução de Cliques, Textos e Ganho de Espaço

| Área / Componente | O Que Sai (Poluição Removida) | O Que Entra (Solução Clean) | Economia de Espaço / Cliques |
| :--- | :--- | :--- | :--- |
| **`TitleBar`** | Tag `v2.1.0`, pílula duplicada `Google: Nome`, prefixo `Biblioteca >` e texto longo do modo offline. | Indicadores compactos por ícone e barra superior desobstruída para arrasto. | **-4 textos fixos** / **+40% área de drag** |
| **`Sidebar`** | `<GripVertical />` fixo desalinhado, cabeçalhos `FIXADOS` / `OUVIDOS RECENTES`, badge `Tocando`, input de busca fixo e rodapé de 76px. | Capas 100% alinhadas, lupa expansível em 1 clique, onda sobre a capa e rodapé compacto em linha única. | **+110px verticais livres** (+3 playlists visíveis sem scroll) |
| **`Library Toolbar`** | Subtítulo longo, texto `+ Nova Playlist`, prefixo `Ordenar:` e contadores redundantes nas abas. | Botões circulares somente-ícone (`<Plus />`, `<ArrowUpDown />`, `<Search />`). | **-60% de ruído textual** no topo da grade |
| **`Playlist & Album Header`** | Fileira de 6 botões largos com texto, linha repetida `X músicas carregadas`, linha `Voltar para Biblioteca` e 2ª barra de busca volumosa. | **1 botão Play de destaque** + fileira de **ícones circulares (`w-10 h-10`)** com busca/ordenação integradas na mesma linha. | **-65% largura de botões** / **+90px verticais** para a lista |
| **`TrackRow`** | Botão circular de Play duplicado na extrema direita da linha. | Play integrado no número da faixa no hover + botão rápido `<ListPlus />` (*Tocar a seguir*). | **De 2 cliques para 1 clique** para adicionar à fila |
| **`PlayerBar` & `Drawer`** | Rótulos `Fila`/`Letras`, texto `Tocando/Pausa`, botão `<ChevronUp>` extra, e triplicação de título/Curtir/Crossfade na gaveta. | Controles 100% por ícones com ponto luminoso ativo, volume via *Mouse Wheel* e gaveta limpa focada na arte. | **0 cliques** p/ volume (scroll) e **-5 elementos duplicados** |

---

### 6.4 Auditoria Visual & Usabilidade — Rodada 2026-12-19 *(Inspeção Real em 11 Prints)*

> **Escopo Inspecionado:** `11` capturas reais do TetPlayer Desktop em execução nativa no Windows (`1315×902` padrão e `1034×712` em teste de largura mínima): Biblioteca/Home, Busca, Estatísticas, Detalhe de Playlist, Gaveta Expandida (Fila, Letras, Vídeo e Modo Teatro), Command Palette (`Ctrl+K`), Configurações e Janela Mínima.

| Tela / Print | Categoria | Status | Impacto | Inconsistência Observada | Melhoria / Resolução | Componente |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| `05_drawer_fila.png` | Bug / Usabilidade | `[Corrigido]` ✅ | `[Alto]` | A aba **Fila** abria rolada no topo em `"MÚSICAS QUE JÁ PASSARAM"`, escondendo `"TOCANDO AGORA"` e `"A SEGUIR"` abaixo da dobra. | Auto-scroll imediato para `"TOCANDO AGORA"` ao abrir a aba Fila (`scrollContainerRef` + `nowPlayingAnchorRef`). | [`QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx) |
| `07_drawer_video.png` / `08_drawer_teatro.png` | Bug / Aparência | `[Corrigido]` ✅ | `[Alto]` | Ao ativar o modo **Vídeo** estando com a faixa **pausada** (sessão restaurada), a área exibia um retângulo preto sem affordance visual de play ou preview da capa. | Adicionado `poster` + guarda `!video.seeking` no `<video>` nativo e overlay com capa + botão Play no IFrame pausado antes do primeiro frame. | [`NowPlayingVideo.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingVideo.tsx) |
| `03_estatisticas.png` | Bug / Idioma | `[Corrigido]` ✅ | `[Médio]` | Plural/idioma inconsistente (`"1 plays"` nos Top Artistas vs `"1 vez"` nas Top Músicas). *(Alinhamento opcional do botão `"Compartilhar"` listado em aberto abaixo.)* | Padronizado singular/plural em português (`"1 vez"` / `"N vezes"`) em `StatsView` e `StatsShareModal`. | [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx) |
| `05_drawer_fila.png` | Bug / Layout | `[Corrigido]` ✅ | `[Médio]` | Em títulos longos da fila (`"君はできない子 - Kimi wa d...4:22"`), o texto truncado encostava diretamente no timestamp de duração por falta de `gap`. | Adicionado `gap-3` nas três seções da fila (`pastTracks`, `currentTrack` e `upcomingTracks`). | [`QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx) |
| `04_playlist_detail.png` / `11_janela_minima.png` | Bug / Consistência | `[Corrigido]` ✅ | `[Médio]` | Em `1034×712`, o placeholder da busca interna cortava no meio (`"Filtrar nesta playlist... (C"`) e havia divergência de contagem (`114 itens` na Sidebar vs `113 músicas` no header). | Placeholder encurtado para `"Filtrar na playlist..."` com `<kbd>Ctrl+F</kbd>` discreto e sincronização automática da contagem real (`syncPlaylistTrackCount`) ao carregar a playlist. | [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx) / [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) |
| `01_biblioteca_home.png` | Bug / Consistência | `[Corrigido]` ✅ | `[Médio]` | No **Acesso Rápido**: botão Play invisível roubava ~48px do título em repouso truncando cedo; dica usava emoji azul nativo do Windows (`▶`); `"Músicas Curtidas"` tinha 🔥 duplicado (ícone + emoji em `ytm.rs`). | Botão Play sobreposto via GPU (`opacity`/`transform`) sem roubar largura; emoji `▶` trocado por `<Play />` Lucide; prefixo `"🔥 "` removido de `VLLM` (`ytm.rs` + normalização de cache em `App.tsx`). | [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx) / [`ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs) |
| `01_biblioteca_home.png` | UX / UI | `[Corrigido]` ✅ | `[Alto]` | A barra `[Tudo \| Playlists \| Álbuns]` + `[🔍]` + `[+]` + `[🔄]` estava duplicada lado a lado entre `Sidebar` e topo da Biblioteca (quebrando em 2 linhas). | Toolbar consolidada em linha única (`w-[86px]` por aba) mantendo apenas busca retrátil, ordenação e densidade na grade principal (sem duplicar `+` e `Sincronizar` da `Sidebar`). | [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) |
| `01_biblioteca_home.png` | UI | `[Corrigido]` ✅ | `[Baixo]` | Em telas `lg` (3 colunas), 8 itens de Acesso Rápido formavam grade assimétrica `3+3+2` e havia texto de dica verboso acima da grade. | Removida a frase de dica e aplicado `lg:hidden xl:flex` nos itens 7–8 (`2×4` em `sm`, `3×2` em `lg`, `4×2` em `xl` — simetria pura via CSS). | [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx) |
| `02_busca.png` | UX | `[Corrigido]` ✅ | `[Médio]` | Estado inicial da aba **Buscar** exibia um grande bloco tracejado vazio sem atalhos de descoberta. | Adicionados chips clicáveis de **Buscas Recentes** (`localStorage`, remoção individual/limpar) e **Seus Artistas Mais Ouvidos** (SQLite local) disparando busca em 1 clique. | [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx) / [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) |
| `03_estatisticas.png` | UI | `[Corrigido]` ✅ | `[Baixo]` | Título `"Estatísticas de Reprodução"` quebrava em 2 linhas e o botão `"Compartilhar"` ficava desalinhado sob as abas de período. | Cabeçalho compacto (`whitespace-nowrap`) e barra de controles `h-9 flex-nowrap` mantendo período, limpar e `"Compartilhar"` alinhados na mesma linha. | [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx) |
| `06_drawer_letras.png` | UI | `[Corrigido]` ✅ | `[Médio]` | Quando pausado, o `SpectrumVisualizer` renderizava uma caixa retangular preta sólida pesada sobre o gradiente suave da Aurora. | Substituída a caixa opaca (`bg-[#0c0e15]/70`) por superfície translúcida sutil (`bg-white/[0.02..0.03] border-white/[0.05..0.07]`) integrada à Aurora nos 4 estilos `full`. | [`SpectrumVisualizer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Visualizer/SpectrumVisualizer.tsx) |
| `09_command_palette.png` | UI | `[Corrigido]` ✅ | `[Médio]` | Todas as 7 linhas visíveis da `CommandPalette` mostravam botões circulares vermelhos brilhantes simultaneamente, competindo com o item focado. | Destaque colorido `bg-[var(--accent)]` restrito à linha ativa (`isSelected`) e ícone discreto `bg-white/[0.04] text-[#63697e]` nas inativas. | [`CommandPalette.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/CommandPalette/CommandPalette.tsx) |
| `04_playlist_detail.png` | UX | `[Corrigido]` ✅ | `[Baixo]` | O botão circular `←` ao lado do rótulo `PLAYLIST` repetia a seta `<` de navegação já presente no `TitleBar`. | Removido o botão `←` redundante no cabeçalho da `PlaylistDetailView` (mantendo `onBack?` opcional por retrocompatibilidade). | [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx) |
| `10_configuracoes.png` / `08_drawer_teatro.png` | UI | `[Corrigido]` ✅ | `[Baixo]` | No `SettingsModal`, o conteúdo cortava bruscamente no rodapé; no Modo Teatro, a pílula `[Música \| Vídeo]` (`h-8 rounded-full`) e a barra flutuante direita (`rounded-xl`) diferiam em altura/raio. | Adicionado gradiente de fade inferior (`h-8`) na área rolável do `SettingsModal` e unificadas altura (`h-9`), raio (`rounded-full`) e vidro (`bg-[#131622]/90`) entre a pílula `[Música \| Vídeo]` e a barra do Modo Teatro. | [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) / [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx) |

---

### 6.5 Auditoria Visual & UX/UI ao Vivo — Rodada 2026-12-27 *(100% Implementada e Validada em 2026-12-28 ✅)*

> [!NOTE]
> **Status da Seção 6.5 (`[Implementado e Validado]` ✅):** Todos os apontamentos das tabelas **A**, **B** e **C** abaixo — juntamente com todas as correções `#01`–`#11` de [`CORRECOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/CORRECOES.md) — foram integralmente implementados e validados no código-fonte (consolidados no Histórico `#91`). *(Decisões fechadas respeitadas: itens `2.2` OLED Abyss e `2.10` chiado/scratch permanecem inalterados/descartados.)*

#### A. Ganhos Rápidos de Minimalismo, Idioma PT-BR & Polimento (`[Baixo Esforço / Alto Impacto Visual]`)

| Tela / Evidência | Prioridade | Esforço | Oportunidade Observada nos Prints | Melhoria Recomendada | Arquivos Relacionados |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `SettingsModal` → *Sobre* | **Alta** | Baixo | Botão `"Verificar Atualizações Agora"` usa azul/índigo hardcoded (`bg-indigo-600`) destoando do tema `--accent` ativo (ex.: Rosa Choque). | Trocar para `bg-[var(--accent)]` mantendo 100% de coerência com o tema escolhido e Camaleão. | [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) |
| `SettingsModal` → *Aparência* | **Alta** | Baixo | Os 9 temas em `grid-cols-4` formam `4 + 4 + 1` órfão (`Laranja`), deixando 75% da 3ª linha vazia e espremendo nomes (`"Camaleão (Dinâmico)"`). | Usar `grid-cols-3` (`3×3` perfeitamente simétrico, zero card órfão e descrições sem quebra excessiva). | [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) |
| `SettingsModal` → *Sistema* & *Áudio* | **Alta** | Baixo | Badge `"Aguardando Discord"` quebra em 2 linhas apertadas; conteúdo de *Áudio* (`Smart Shuffle`), *Aparência* (`Motion Cover`) e *Sistema* (`Atalhos`) corta no rodapé sem barra/fade evidente; termos `"Off"` e jargão `"Fisher-Yates imparcial"` aparecem expostos. | Aplicar `whitespace-nowrap` no badge, aumentar altura útil (`h-[640px] max-h-[85vh]`) com fade inferior visível de scroll, trocar `"Off"` por `"Desl."` e simplificar descrições técnicas. | [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx) |
| `StatsView` | **Alta** | Baixo | Todas as 10 linhas de *Top Músicas* exibem botões circulares sólidos rosa simultaneamente (poluição visual) e o subtítulo expõe jargão interno (*"persistida no seu SQLite do TetPlayer"*). | Aplicar *Progressive Disclosure*: revelar o Play no hover da linha (como `TrackRow` e `CommandPalette`), unificar cores dos 4 ícones KPI (monocromático + `--accent`) e suavizar o subtítulo para linguagem do ouvinte. | [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx) |
| `SleepTimerControl` & `ShortcutsCheatsheetModal` | **Média** | Baixo | Mistura de inglês com PT-BR: `"SLEEP TIMER"`, `"fade-out 20s"`, `"Cheatsheet de Atalhos"`, `"Always-on-Top"`, `"Spotlight"`, `"Sidebar"`, `"Auto-playlist"`; uma linha de descrição do modal de atalhos trunca cedo (`"...trilho de íc..."`). | Padronizar 100% PT-BR consistente (`"Temporizador"`, `"redução gradual 20s"`, `"Guia de Atalhos"`, `"Mini Player Flutuante"`, `"Busca Rápida"`, `"Barra Lateral"`, `"Playlist automática"`) e ajustar descrição sem truncamento. | [`SleepTimerControl.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/SleepTimerControl.tsx), [`ShortcutsCheatsheetModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/ShortcutsCheatsheetModal.tsx), [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx) |
| `LyricsView` | **Média** | Baixo | Versos rolam diretamente por trás da pílula `[あ→A Romaji]` sem máscara/scrim superior, prejudicando contraste; além disso, empilha duas barras de controle no topo do painel. | Adicionar scrim/fade superior sob a barra do Romaji ou fundir `[あ→A Romaji]` + `[A− XL A+]` na própria linha superior do painel economizando espaço vertical. | [`LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx) |
| `VinylStage` (HUD + *Estúdio*) | **Média** | Baixo | Cápsula superior direita aninha 3 bordas concêntricas (*pílula dentro de pílula*); tooltip nativo `"Abrir Estúdio..."` cobre o título do popover quando aberto; descrições dos 12 discos truncam (`"Vinil audiófilo tradicional c..."`) e a lista corta no rodapé sem fade. | Simplificar a cápsula do HUD para uma única superfície limpa com divisores finos, suprimir/trocar `title` para `"Fechar Estúdio"` quando aberto, encurtar legendas dos discos para 2–3 palavras e adicionar fade inferior no scroll do Estúdio. | [`VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx), [`vinylThemes.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/vinylThemes.ts) |

#### B. Consistência da Identidade Visual Entre Views (`[Médio Esforço / Muito Alto Impacto]`)

| Área / Views | Prioridade | Esforço | Inconsistência Observada nos Prints | Padronização Recomendada | Arquivos Relacionados |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **Detalhes de Coleção** (`Playlist`, `Álbum`, `Artista`) | **Alta** | Médio | As 3 páginas parecem de gerações diferentes: `Álbum` e `Artista` ainda têm botão circular `←` redundante no hero (`Playlist` já removeu); `Álbum` tem borda rosa vibrante no hero enquanto `Playlist` usa borda neutra; `Playlist` lista faixas em cards soltos enquanto `Álbum`/`Artista` usam tabela com borda e cabeçalho `# TÍTULO DURAÇÃO`; `Playlist` usa `<kbd>Ctrl+F</kbd>` enquanto `Artista` usa texto plano; `Playlist` omite botões `Shuffle` e `Fixar` no hero. | Unificar o **Sistema de Coleções** com o mesmo padrão limpo: remover o `←` redundante de `Álbum` e `Artista`, adotar a mesma superfície sutil de hero, padronizar a lista de faixas e `<kbd>Ctrl+F</kbd>`, e alinhar botões de ação (`Reproduzir` + ícones circulares `Shuffle`/`Fixar`/`Baixar`). | [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx), [`ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx) |
| **`StickyCollectionHeader` × `TitleBar`** | **Alta** | Baixo | Ao rolar qualquer coleção, o título aparece **duplicado** empilhado a 40px de distância (na `TitleBar` e no `StickyCollectionHeader`); além disso, o sticky usa `"Tocar"` enquanto o hero usa `"REPRODUZIR"`, e `Playlist` omite `Shuffle` no sticky enquanto `Artista` inclui. | Ocultar o título do breadcrumb na `TitleBar` quando `StickyCollectionHeader` estiver ativo (ou manter apenas o `StickyCollectionHeader` unificado) e padronizar rótulo/ações (`Play` + `Shuffle`) nas 3 coleções. | [`TitleBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/TitleBar/TitleBar.tsx), [`StickyCollectionHeader.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/StickyCollectionHeader.tsx) |
| **Unidades de Tempo e Contagem** | **Média** | Baixo | Contagens e durações variam entre telas: `5h 43m` vs `(17 min 7 s)`, `113 músicas` vs `5 faixas` vs `17 itens`; na `Sidebar`, a playlist ativa perde o prefixo `P0pes •` ao sincronizar a contagem. | Criar formatador único (`formatTrackCount` → `"N músicas"`, `formatTotalDuration` → `"Xh Ym"` / `"Y min"`) e preservar o autor no subtítulo da `Sidebar` ao atualizar a contagem. | [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`AlbumDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx) |

#### C. Melhorias Maiores de Design, Espaço & Ergonomia Desktop (`[Médio Esforço / Alto Impacto]`)

| Área / Tela | Prioridade | Esforço | Diagnóstico nos Prints | Proposta Clean UI | Arquivos Relacionados |
| :--- | :---: | :---: | :--- | :--- | :--- |
| **`Biblioteca / Home`** (`LibraryOverview` + `Sidebar`) | **Alta** | Médio | 1. O seletor `[Tudo \| Playlists \| Álbuns]` ainda aparece duplicado lado a lado na `Sidebar` e no topo da `Biblioteca`;<br>2. **`Músicas Curtidas`** aparece **3 vezes simultaneamente** na mesma tela com 2 identidades conflitantes (ícone chama escuro na `Sidebar`/`Acesso Rápido` vs. card gradiente roxo vibrante com subtítulo cortado `"Sua coleção automática do YouTub..."` em `Suas Playlists`);<br>3. Um card gigante `"Nova Playlist"` ocupa o 1º slot da grade repetindo o `+` que já está na `Sidebar`. | Remover a duplicação de `[Tudo \| Playlists \| Álbuns]` (ou manter abas contextuais apenas na grade principal quando a `Sidebar` estiver no trilho compacto), unificar a identidade visual de `Músicas Curtidas` (evitando repetir o card em `Suas Playlists` quando já está fixado no `Acesso Rápido`) e remover o card vazio `"Nova Playlist"` da grade deixando a criação pelo botão `+` da barra. | [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx), [`PlaylistGridView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistGridView.tsx), [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx) |
| **`SearchView` (Estado Inicial em Telas Largas)** | **Média** | Baixo/Médio | Em monitores `1440p`, o estado inicial da busca fica agrupado no canto superior esquerdo deixando ~85% da viewport vazia. | Centralizar o bloco de entrada com `max-w-3xl mx-auto` no estado vazio (estilo Spotlight/Raycast) e exibir abaixo uma grade compacta de *Artistas Mais Ouvidos* com avatares circulares ou *Sugestões Rápidas* locais do SQLite. | [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx) |
| **`PlayerBar` (Limpeza & Respiro em Pausado)** | **Baixa/Média** | Baixo | O mini visualizador em caixa com borda (`....`) à direita adiciona ruído geométrico quando a música está pausada (e duplica o visualizador grande quando a gaveta está aberta). | Ocultar ou recolher suavemente (`opacity-0` / sem borda de caixa) o mini visualizador quando pausado ou quando o `NowPlayingDrawer` estiver aberto, reduzindo a densidade de ícones à direita. | [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx) |
