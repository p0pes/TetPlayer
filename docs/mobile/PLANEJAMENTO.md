# 📱 TetPlayer Mobile — Planejamento Mestre de Implementação

> **Objetivo:** Construir o aplicativo **TetPlayer Mobile** (Android Nativo em **Kotlin + Jetpack Compose + AndroidX Media3/ExoPlayer**) como um **reprodutor híbrido completo e independente** (catálogo YouTube Music via InnerTube, Login Google seguro no Android Keystore, Rádio Contínua, Letras Sincronizadas e Downloads Offline no próprio celular), mantendo também a integração via Wi-Fi com o **TetPlayer Desktop Hub (`v2.1.8+`)** e 100% da identidade visual do ecossistema.

---

## 📑 Índice

1. [Princípios Arquiteturais & Requisitos de Conexão](#1-princípios-arquiteturais--requisitos-de-conexão)
2. [Identidade Visual, Capricho Artesanal & Design System Compartilhado](#2-identidade-visual-capricho-artesanal--design-system-compartilhado)
3. [Protocolo de Comunicação Desktop ↔ Mobile](#3-protocolo-de-comunicação-desktop--mobile)
4. [Etapas de Desenvolvimento (Fase 0 a Fase 9)](#4-etapas-de-desenvolvimento-fase-0-a-fase-9)
5. [Critérios de Aceite da v1.0.0 Mobile](#5-critérios-de-aceite-da-v100-mobile)

---

## 1. Princípios Arquiteturais & Modos de Operação (Híbrido: Standalone + PC Hub)

* **Modo 1 — Standalone 100% Independente (Padrão ao abrir o app em Wi-Fi, 4G/5G ou Offline):**
  - **Cliente InnerTube Nativo em Kotlin (`InnerTubeClient.kt`):** Busca de músicas/álbuns/artistas, recomendações da Home (`FEmusic_home`), playlists da conta (`VLLM`, `FEmusic_liked_playlists`), detalhes de álbuns/artistas com paginação, rádio automática infinita (`/next`), curtidas, criação/adição em playlists e extração direta de streams (`VISIONOS` / `WEB_REMIX` / `IOS` / `ANDROID_VR`) + letras sincronizadas (`LRCLIB` + fallback YTM).
  - **Autenticação Google Blindada (`MobileAuthManager.kt`):** Login via Android `WebView` dedicado com filtragem de cookies essenciais, cálculo `SAPISIDHASH` e armazenamento criptografado via **Android Keystore (`AES/GCM/NoPadding`)**.
  - **Downloads Offline Locais (`OfflineDownloadsManager.kt`):** Download de faixas e coleções para armazenamento interno (`filesDir/music/`) com reprodução instantânea `0ms` sem consumir dados móveis.
* **Modo 2 — Sincronização com Desktop Hub (`PC Sync` via Wi-Fi Local):**
  - Aba dedicada para conectar ao PC em casa via mDNS/UDP/QR Code, funcionando como receptor de áudio Wi-Fi → Bluetooth ou controle remoto bidirecional do Desktop.
* **Leveza e Fluidez:**
  - Consumo mínimo de bateria e RAM, renderização a 60/120 FPS em Jetpack Compose sem recomposições desnecessárias no ticker de progresso (`StateFlow` isolado para o scrubber e `derivedStateOf` nas letras).

---

## 2. Identidade Visual, Capricho Artesanal & Design System Compartilhado

O app Mobile deve parecer uma extensão nativa do **TetPlayer Desktop**, mas fugindo da armadilha de "template genérico dark". A interface deve transmitir **identidade própria, profundidade tátil e capricho artesanal** (inspirada no que há de melhor em Apple Music, Plexamp, Oto Music, Poweramp, Tidal e Namida), mantendo leveza extrema a 60/120 FPS:

| Elemento Visual | Especificação (Espelhada do `desktop/src/index.css` e `settings.ts`) |
| :--- | :--- |
| **Fundo Principal** | `#0b0c10` (Modo Padrão) / `#000000` (futuro Modo OLED Abyss) |
| **Superfícies / Cards** | `#12141c` e `#171a24` com bordas especulares translúcidas (`1dp` gradiente vertical `white/18` → `white/4`) e vidro fosco sutil |
| **Tipografia & Hierarquia** | Branco `#ffffff` (títulos), Cinza Claro `#e0e2ec` (primário), `#8c91a4` (secundário), `#555a6d` (muted) + `fontFeatureSettings = "tnum"` em contadores e contraste editorial forte entre título e metadados |
| **10 Temas de Destaque** | `chameleon` (dinâmico pela capa), `ruby` (`#ef4444`), `rose` (`#ec4899`), `indigo` (`#8b5cf6`), `ocean` (`#0ea5e9`), `emerald` (`#10b981`), `lime`, `amber` (`#eab308`), `sunset` (`#f97316`), `monochrome` |
| **Fundo Atmosférico (Aurora / UltraBlur)** | Gradientes radiais suaves em GPU (`750ms`), `RenderEffect` Blur real da capa ou futuro Shader AGSL (`RuntimeShader` Mesh Gradient), sempre com **escurecimento adaptativo por luminância** para garantir contraste impecável mesmo em capas brancas/amarelas |
| **Motion Cover (Capa Viva)** | Capa 1:1 com cantos arredondados (`20dp`), brilho especular sutil, inclinação 3D por toque/giroscópio, **escala orgânica Play ↔ Pause** (`0.88f` pausado → `1.0f` tocando com `Spring`) e sombra difusa colorida projetada pela própria arte |
| **Indicadores de Rede/Saída** | Badges de status em Esmeralda (`#10b981`) para **Wi-Fi Hub Conectado** e **Fone Bluetooth Ativo** |
| **Motion, Física & Hápticos** | Respeitar `ANIMATOR_DURATION_SCALE` do Android; animações rápidas (`< 300ms`) baseadas em física de mola (`Spring`), exclusivamente em GPU (`graphicsLayer`: `translationX/Y`, `scale`, `alpha`), pareadas a **coreografia háptica** sutil (clicks secos em Play/Pause, *detents* ao arrastar scrubber ou acionar gestos) |

### 2.1 Pilares de Identidade & Capricho Visual (Anti-Genérico)
Para que o TetPlayer Mobile tenha personalidade reconhecível no primeiro olhar e não pareça apenas "mais um cliente Material 3 padrão":
1. **Continuidade Espacial Real:** Toda transição importante deve explicar de onde o elemento veio e para onde vai (`MiniPlayer` expandindo continuamente 1:1 com o dedo até virar `NowPlaying`, capas fazendo *shared-element morph*, abas com transição sutil de eixo).
2. **Profundidade Óptica em Camadas (Glass & Specular Rim):** Em vez de caixas cinzas chapadas, dock inferior, MiniPlayer e sheets devem usar camadas translúcidas com borda superior iluminada (*rim highlight*) e sombra real projetada sobre o conteúdo rolável.
3. **Controles que Parecem Físicos:** Scrubber que engrossa e ganha destaque tátil ao segurar (com opção de onda orgânica *squiggly* enquanto toca), botão Play/Pause com morph geométrico fluido e resposta de pressão imediata (`0.94f`), e capa que "respira" (encolhe ao pausar, expande ao tocar).
4. **Respeito Absoluto à Arte & Foco na Música:** Zero poluição de vídeos curtos, feeds sociais ou banners agressivos; espaçamento generoso em grade `8dp`, progressive disclosure (ações secundárias organizadas sem poluir a tela principal) e contraste garantido em qualquer cor de capa.
5. **Previsibilidade & Controle do Usuário:** Nenhuma ação destrutiva silenciosa (sempre oferecer toast **Desfazer/Undo**), busca acessível dentro de playlists longas e separação clara entre *"Tocar a seguir"* e *"Adicionar ao fim da fila"*.

---

## 3. Protocolo de Comunicação Desktop ↔ Mobile

Antes de escrever telas no Mobile, o contrato entre o servidor Rust (`desktop/src-tauri/src/server/`) e o cliente Kotlin (`mobile/.../network/`) deve ser fechado:

```mermaid
sequenceDiagram
    participant PC as Desktop Hub (Rust Server)
    participant Mob as Mobile App (Kotlin + Media3)
    participant BT as Fone Bluetooth

    PC->>Mob: Anúncio mDNS (_tetplayer._tcp.local.) + QR Code (IP:Porta + Token)
    Mob->>PC: Conexão WebSocket ws://<IP>:<PORT>/ws?token=...
    loop Heartbeat (5s)
        Mob->>PC: {"type":"PING"}
        PC-->>Mob: {"type":"PONG","serverTime":...}
    end
    PC->>Mob: {"type":"SYNC_STATE", "track":..., "queue":..., "theme":..., "isPlaying":true, "positionMs":12400}
    Mob->>PC: GET http://<IP>:<PORT>/stream/<videoId>?token=... (Range Bytes)
    PC-->>Mob: Stream AAC/Opus (HTTP 200 / 206 Partial Content)
    Mob->>BT: Reprodução contínua via Media3 ExoPlayer (Tela apagada)
    BT->>Mob: Botão físico Next (AVRCP)
    Mob->>PC: {"type":"PLAYBACK_COMMAND","action":"NEXT"}
```

### Contratos de Mensagem JSON (v1 — Implementado em `server.rs` & `MobileSessionCoordinator.kt`)
* **Portas Padrão:** TCP `45825` (HTTP + WebSocket, com fallback automático `45827..45829`) e UDP `45826` (Descoberta rápida `TETPLAYER_DISCOVER_V1` complementar ao mDNS `_tetplayer._tcp.local.`).
* **Endpoints HTTP Auxiliares:**
  - `GET /stream/{videoId}?token=...` (suporta `Range` 206, `&warm=1` via `HEAD` para pré-aquecer cache InnerTube da próxima faixa e `&refresh=1` para renovar URL expirada).
  - `GET /lyrics/{videoId}?token=...&title=...&artist=...` (retorna JSON `LyricsData` com cache em memória de 6h no Hub).
* **URI de Pareamento (QR Code SVG & Deep-Link):** `tetplayer://connect?host=<IP>&port=<PORT>&token=<TOKEN_6_CHARS>&name=<HOST_NAME>`.
1. `PING` / `PONG` — Detecção de queda de Wi-Fi e medição de latência RTT em milissegundos.
2. `AUTH_HELLO` — Handshake inicial com nome do modelo Android, versão do protocolo (`1`) e validação constant-time do token.
3. `PLAY_TRACK` — Payload com `track`, `positionMs`, `durationMs`, `isPlaying`, `outputRoute`, `accentTheme` e `streamPath` (`/stream/{videoId}`).
4. `PLAYBACK_COMMAND` — `PLAY`, `PAUSE`, `TOGGLE`, `NEXT`, `PREVIOUS`, `SEEK(positionMs)`, `SET_VOLUME(0..1)`, `SELECT_QUEUE_INDEX`, `TOGGLE_SHUFFLE`, `CYCLE_REPEAT`.
5. `REMOTE_COMMAND` — Comando instantâneo PC → Celular (`PLAY`, `PAUSE`, `SEEK`, `STOP`, `SET_VOLUME`) sem recarregar o stream no ExoPlayer.
6. `SYNC_STATE` — Estado autoritativo enviado pelo Desktop Hub (faixa atual, fila, posição, status, shuffle/repeat, tema ativo e rota `LOCAL_PC` | `MOBILE_PHONE`).
7. `OUTPUT_ROUTE` — Alternância limpa entre tocar no PC ou redirecionar o áudio para o celular preservando `positionMs`.
8. `MOBILE_PROGRESS` / `MOBILE_TRACK_ENDED` / `MOBILE_STREAM_ERROR` / `TOKEN_ROTATED` — Telemetria contínua do ExoPlayer para manter scrubber/letras e avanço automático da fila sincronizados no Desktop.

---

## 4. Etapas de Desenvolvimento (Fase 0 a Fase 9)

```mermaid
flowchart LR
    F0["Fase 0\nContrato & Rust Server"] --> F1["Fase 1\nSetup Android & Tema"]
    F1 --> F2["Fase 2\nDescoberta & WebSocket"]
    F2 --> F3["Fase 3\nMedia3 Background & BT"]
    F3 --> F4["Fase 4\nUI Now Playing & Fila"]
    F4 --> F5["Fase 5\nResiliência & Otimização"]
    F5 --> F6["Fase 6\nPlayer Híbrido Standalone"]
    F6 --> F7["Fase 7\nRedesign & Fluidez 120 FPS"]
    F7 --> F75["Fase 7.5\nPolimento Clean (Prints)"]
    F75 --> F8["Fase 8\nUI Flagship (Benchmark)"]
    F8 --> F85["Fase 8.5\nIdentidade Artesanal & UX"]
    F85 --> F9["Fase 9\nTestes, CI & Release APK"]
```

### Fase 0 — Contrato e Servidor Local no Desktop Hub (`desktop/src-tauri/`) *(Concluída — Base v0.1.0)*
- **Objetivo:** Habilitar o PC a servir estado e áudio na rede local com segurança.
- **Entregas:**
  - [x] 1. Criar módulo [`desktop/src-tauri/src/server.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/server.rs) com servidor HTTP + WebSocket em `tokio` / `axum` (`0.8`).
  - [x] 2. Implementar anúncio mDNS (`_tetplayer._tcp.local.`) + responder UDP (`45826`) + endpoint de stream proxy `/stream/{video_id}` com suporte a `Range` (`206 Partial Content`) para arquivos offline e streams InnerTube com renovação automática de cache expirado.
  - [x] 3. Gerar token efêmero de 6 caracteres (CSPRNG + verificação constant-time) + exibição de **QR Code SVG / IP Local** no [`MobileHubModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Modals/MobileHubModal.tsx) acionado pela [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx).
  - [x] 4. Adicionar chave seletora de **Saída de Áudio (`PC` ↔ `Celular`)** no [`PlayerContext.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/context/PlayerContext.tsx) e motor `"remote"` em [`useYouTubePlayer.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useYouTubePlayer.ts).

### Fase 1 — Fundação Android, Gradle e Design System (`mobile/`) *(Concluída — Base v0.1.0)*
- **Objetivo:** Projeto compilável em Kotlin + Jetpack Compose com identidade visual idêntica ao Desktop.
- **Entregas:**
  - [x] 1. Configurar `settings.gradle.kts`, `build.gradle.kts` (root e `app/` com redirecionamento automático de `buildDirectory` em caminhos Windows não-ASCII), Gradle Wrapper `8.11.1` e `AndroidManifest.xml` (permissões Android 12–15 + deep-link `tetplayer://connect`).
  - [x] 2. Implementar `ui/theme/` (`Color.kt` com `#0b0c10` e todos os temas do Desktop incluindo Camaleão, `Type.kt`, `Theme.kt`) e `AuroraBackground.kt` com extração assíncrona via `Palette` e renderização GPU (`graphicsLayer`).
  - [x] 3. Implementar coordenador singleton de aplicação (`MobileSessionCoordinator.kt`) e `PlayerViewModel.kt` com `StateFlow` imutável e `positionMs` isolado.

### Fase 2 — Descoberta de Rede e Cliente WebSocket Resiliente (`network/`) *(Base Concluída — Falta apenas leitor QR in-app opcional)*
- **Objetivo:** Conectar o celular ao PC em menos de 2 segundos sem digitar IP manualmente.
- **Entregas:**
  - [x] 1. `DeviceDiscovery.kt`: Descoberta dupla via Android `NsdManager` (`_tetplayer._tcp.`) + probe UDP Broadcast (`45826`), com persistência das credenciais em `HubPreferences.kt`.
  - [x] 2. Conexão via **QR Code Deep-Link** (`tetplayer://connect` pela câmera nativa do Android / colagem de link) e **IP + Código manual**; *(leitor CameraX embutido fica como melhoria opcional)*.
  - [x] 3. `MobileSessionCoordinator.kt` (OkHttp WebSocket): Máquina de estados (`DISCONNECTED`, `CONNECTING`, `CONNECTED`, `RECONNECTING`, `AUTH_FAILED`), heartbeat `PING`/`PONG` a cada 5s com medição de RTT e backoff exponencial.

### Fase 3 — Motor de Áudio em Segundo Plano (`service/` — Media3/ExoPlayer) *(Concluída — Base v0.1.0)*
- **Objetivo:** Reprodução contínua com tela desligada, notificação nativa e suporte total a botões Bluetooth.
- **Entregas:**
  - [x] 1. `PlaybackService.kt`: `MediaSessionService` com `ExoPlayer` configurado para `C.USAGE_MEDIA` + `AudioAttributes` (`handleAudioFocus = true`, `setWakeMode(C.WAKE_MODE_NETWORK)`).
  - [x] 2. Notificação de mídia nativa do Media3 alimentada com `MediaMetadata` e capa em alta resolução (`=w544-h544`).
  - [x] 3. Integração AVRCP / Bluetooth via `ForwardingPlayer` anunciando `COMMAND_SEEK_TO_NEXT`/`PREVIOUS` e encaminhando comandos de fone/lockscreen ao Desktop Hub via WebSocket.
  - [x] 4. Tratamento automático de desconexão abrupta de fone (`setHandleAudioBecomingNoisy(true)`).

### Fase 4 — Interface Mobile Completa (`ui/screens/` e `ui/components/`) *(Concluída)*
- **Objetivo:** Experiência mobile refinada, ergonômica com uma mão e visualmente idêntica ao Desktop.
- **Entregas:**
  - [x] 1. **`ConnectScreen.kt`:** Busca automática de PCs na rede (mDNS + Wi-Fi UDP), seleção em 1 toque, entrada de código de pareamento de 6 caracteres e IP/porta.
  - [x] 2. **`NowPlayingScreen.kt` & `MotionCoverCard.kt`:** Aurora Glow reativa à capa, Motion Cover 3D interativa em GPU com swipe horizontal para trocar música, badges (`Wi-Fi Hub + RTT` e `Bluetooth`), chave seletora 1-toque (`Áudio neste Celular` ↔ `Áudio no PC`), `PlaybackScrubber.kt` isolado e controles completos.
  - [x] 3. **Fila Sincronizada (`ModalBottomSheet`):** Lista da fila atual do Desktop com destaque da faixa ativa e salto imediato ao tocar.
  - [x] 4. **`LyricsSheet.kt` (Fase 4.5):** Letras sincronizadas LRC (`LyricsModels.kt` com busca binária `O(log N)` e `derivedStateOf`), auto-scroll suave com pausa ao rolar manualmente, toque no verso para seek remoto e suporte aos 4 estados (Loading, Empty, Error c/ Retry e Plain/Synced).
  - [x] 5. **Painel de Ajustes, Aparência & Diagnóstico (`ModalBottomSheet`):** Sincronização automática com o tema do Desktop ou override local (incluindo Camaleão), toggles de Aurora e Motion Cover, status de bateria/Doze e diagnóstico ao vivo (IP, RTT `ms`, status de pré-buffer e rota Bluetooth).

### Fase 5 — Resiliência de Rede, Economia de Bateria e Polimento 120 FPS *(Concluída)*
- **Objetivo:** Estabilidade em sessões longas (horas de uso com tela apagada).
- **Entregas:**
  - [x] 1. Pre-buffering inteligente da próxima faixa (`HEAD /stream/{nextId}?warm=1` após 3s de estabilização) + `DefaultLoadControl` calibrado (`15s..60s`) + auto-recuperação em até 2 tentativas com `&refresh=1` retomando na posição exata (`lastKnownPositionMs`) antes de exibir erro.
  - [x] 2. Isolamento estrito de `positionMs` (coletado apenas em `PlaybackScrubber` e `LyricsSheet`), guarda de zero-alocação em `reportLocalEngineProgress` e anotações `@Immutable` em todos os modelos de estado para fluidez a 60/120 FPS.
  - [x] 3. `BatteryOptimizationHelper.kt`: detecção de `isIgnoringBatteryOptimizations` reavaliada em `ON_RESUME`, pill de alerta rápido 1-toque (`ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`) e dicas específicas para OEMs (Xiaomi/MIUI/HyperOS, Samsung One UI, OPPO/Realme/OnePlus e Motorola).

### Fase 6 — Evolução para Player Híbrido 100% Independente (Standalone + Offline) *(Concluída — v0.3.0)*
- **Objetivo:** Permitir que o TetPlayer Mobile funcione completamente sozinho em qualquer rede (Wi-Fi, 4G/5G ou Offline), sem depender do PC ligado.
- **Entregas:**
  - [x] 1. **Autenticação Google & Keystore (`auth/`):** Login Google em [`GoogleLoginDialog.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/GoogleLoginDialog.kt) via WebView (com remoção de `; wv` no User-Agent), higienização de cookies, `SAPISIDHASH` e criptografia `AES-256-GCM` no Android Keystore em [`MobileAuthManager.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/auth/MobileAuthManager.kt).
  - [x] 2. **Motor InnerTube & Letras em Kotlin ([`InnerTubeClient.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/network/InnerTubeClient.kt)):** Home/Supermix, Busca (Músicas/Álbuns), Playlists paginadas (`continuation`), Álbuns (`MPREb_`), Artistas, Rádio Contínua (`/next`), Curtidas, criação/adição em Playlists, Streams diretos em 4 camadas (`VISIONOS` → `WEB_REMIX` → `IOS` → `ANDROID_VR`, preferindo `itag 251/140`) e `LRCLIB` com fallback YTM.
  - [x] 3. **Downloads Offline & Fila Local no Media3 ([`OfflineDownloadsManager.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/data/OfflineDownloadsManager.kt) & [`MobileSessionCoordinator.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/network/MobileSessionCoordinator.kt)):** Download atômico `.part` de faixas e coleções em disco local (`filesDir/music/`), reprodução híbrida (`file://` offline → `https://` online → `http://` LAN Hub) em [`PlaybackService.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/service/PlaybackService.kt) e máquina de fila local (Shuffle preservando ordem original, Repeat, Autoplay Rádio e pulo inteligente de faixas sem rede no modo offline).
  - [x] 4. **Shell Mobile Completa ([`StandaloneCatalogScreens.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/StandaloneCatalogScreens.kt), [`TrackListItem.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TrackListItem.kt) & [`MainActivity.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/MainActivity.kt)):** Navegação inferior de 4 abas (`Início`, `Buscar`, `Biblioteca`, `PC Sync`), `MiniPlayerBar` persistente com barra de progresso isolada em GPU (`scaleX`), `CollectionDetailScreen` (Playlist/Álbum/Artista/Offline com `BackHandler`) e modais de Login, Nova Playlist e Adicionar à Playlist.

### Fase 7 — Redesign Visual Premium (Identidade TetPlayer Desktop) & Engenharia de Fluidez 120 FPS *(Concluída — v0.4.0-r8)*
- **Objetivo:** Eliminar o aspecto prototipal/genérico e todos os engasgos de clique/rolagem, elevando o app mobile ao mesmo nível de acabamento visual, coesão estética e resposta instantânea do **TetPlayer Desktop**.
- **Entregas — Parte A: Engenharia de Fluidez & Zero Engasgos (Performance Real em Compose):**
  - [x] 1. **Refatoração Zero-Alocação do [`AuroraBackground.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/AuroraBackground.kt):** Fundo Aurora desacoplado como camada irmã folha (`AuroraLayer`) fora do escopo de recomposição do conteúdo, com gradientes pré-cacheados em `drawWithCache` e movimento exclusivo em GPU (`graphicsLayer`).
  - [x] 2. **Isolamento de Estado na Raiz ([`MainActivity.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/MainActivity.kt)) & Cache de Capas ([`TetPlayerApp.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/TetPlayerApp.kt)):** Coleta de estados de alta frequência desmembrada em sub-hosts (`HomeTabHost`, `SearchTabHost`, `LibraryTabHost`, `PcSyncTabHost`, `NowPlayingOverlayHost`, `TrackActionSheetHost`), `ImageLoader` customizado (RAM 25% + Disco 100MB + crossfade `160ms`) e `thumbnailArtworkUrl()` (`=w180-h180`) nas listas.
  - [x] 3. **Resposta Tátil Instantânea & Preservação de Scroll:** Micro-escala GPU + háptico (`tetBounceClick`) em [`TetPremiumComponents.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TetPremiumComponents.kt), indicador imediato de buffering/equalizador animado na faixa clicada, preservação de `LazyListState` por aba e transições sutis (`Crossfade` / slide em GPU).
  - [x] 4. **Otimização de Build com R8 & ART Profile ([`build.gradle.kts`](file:///d:/progrmação/programas/TetPlayer/mobile/app/build.gradle.kts) & [`proguard-rules.pro`](file:///d:/progrmação/programas/TetPlayer/mobile/app/proguard-rules.pro)):** Build type `staging` (`v0.4.0-r8`) com `isMinifyEnabled = true`, `isShrinkResources = true`, `lintVitalStaging` e ART Baseline Profile compilado, mantendo `.debug` para atualização direta em 1 toque.
- **Entregas — Parte B: Identidade Visual Coesa com o TetPlayer Desktop (Fim da Cara Prototipal):**
  - [x] 5. **Shell & Navegação Assinatura TetPlayer:** `FloatingGlassNavBar` flutuante translúcida, `TetBrandBadge` oficial no topo, saudação contextual na Home (*"Bom dia / Boa tarde / Boa noite"*) e dock inferior com gradiente suave de leitura.
  - [x] 6. **Redesign Editorial da Home, Busca e Biblioteca ([`StandaloneCatalogScreens.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/StandaloneCatalogScreens.kt)):** `TrackListItem` editorial limpo sem caixas/bordas cinzas, carrossel horizontal `"Ouvir de novo"` com capas grandes (`146dp`), Skeleton Shimmer em GPU (`TetShimmerBox`/`TrackListSkeleton`), **Histórico de Buscas Recentes** clicável e Biblioteca em grid editorial.
  - [x] 7. **Hero Imersivo nas Telas de Detalhe (`CollectionDetailScreen`):** Cabeçalho com gradiente dinâmico extraído da capa da coleção, capa central grande (`182dp`) e botões circulares/pill (`Tocar`, `Aleatório`, `Baixar Tudo`).
  - [x] 8. **MiniPlayer, Now Playing Cinematográficos & Sleep Timer:** `MiniPlayerBar` flutuante glass com gesto horizontal (trocar faixa) e vertical (expandir), `NowPlayingScreen` com **swipe-to-dismiss vertical**, **aura radiante pulsante atrás da capa (`CoverRadiantAura`)** e **Sleep Timer com fade-out suave nos últimos 10s** (`SleepTimerBottomSheet` + `SleepTimerTopBadge` isolado).

### Fase 7.5 — Polimento Visual Clean & Correções dos Prints Reais *(Concluída — v0.4.1-r8)*
- **Objetivo:** Corrigir todas as imperfeições visuais observadas nos prints reais do aparelho (`SM-A266M`), devolvendo a estética **ultra-clean, escura e minimalista** do TetPlayer Desktop sem elementos aglomerados nem componentes gigantes do Material 3.
- **Entregas:**
  - [x] 1. **Correção Definitiva do Fundo Aurora ([`AuroraBackground.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/AuroraBackground.kt)):** Eliminados os retângulos sobrepostos (removido `translationX/Y` em canvas full-screen), adotando gradientes radiais multi-stop até `0%` com opacidades sutis sobre base escura `#0b0c10`.
  - [x] 2. **Scrubber Ultra-Fino Customizado & Limpeza do [`NowPlayingScreen.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/NowPlayingScreen.kt):** Criado `ThinTrackSlider` (`3.5dp` + ponto `10dp`) em [`PlaybackScrubber.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/PlaybackScrubber.kt), removido badge `"Standalone"`, movido aviso de bateria apenas para `SettingsBottomSheet` e ocultado slider de volume redundante no modo Standalone.
  - [x] 3. **Home Ultra-Clean & Correção de Metadados ([`StandaloneCatalogScreens.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/StandaloneCatalogScreens.kt) & [`InnerTubeClient.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/network/InnerTubeClient.kt)):** Removidas caixas e subtítulos redundantes na Home (trocados por chips compactos discretos) e corrigido `extractArtistFromRuns` em `parseTwoRowTrack`/`parsePanelTrack` para ignorar `"Música"`/`"Vídeo"`.
  - [x] 4. **Barra de Navegação Inferior Compacta & MiniPlayer Refinado ([`TetPremiumComponents.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TetPremiumComponents.kt) & [`TrackListItem.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TrackListItem.kt)):** Barra flutuante reduzida para ~`52dp` sem retângulo vermelho pesado atrás do item ativo e `MiniPlayerBar` mais fino e discreto.

### Fase 8 — Arquitetura de UI Flagship (Benchmark Apple Music, Spotify, YouTube Music & Open-Source) *(Concluída — v0.5.0-r8)*
- **Objetivo:** Elevar o TetPlayer Mobile do nível "funcional limpo" para acabamento de **app flagship de música**, incorporando os padrões visuais e de interação comprovados no **Apple Music**, **Spotify**, **YouTube Music** e nos projetos open-source referência em Jetpack Compose (**Metrolist**, **SimpMusic**, **OuterTune** e **Gramophone**), preservando a leveza e a identidade dark do TetPlayer Desktop.
- **Entregas Essenciais:**
  - [x] 1. **Fundo Vivo com Blur Real da Capa (`RenderEffect` API 31+ / Fallback `AuroraLayer` — [`AuroraBackground.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/AuroraBackground.kt)):** `ArtworkBlurBackground` renderiza a capa ampliada e desfocada em GPU (`72.dp` `BlurredEdgeTreatment.Unbounded`) + vinheta escura multi-stop no `NowPlayingScreen`.
  - [x] 2. **Morph Contínuo `MiniPlayer ↔ NowPlaying` via `SharedTransitionLayout` ([`MainActivity.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/MainActivity.kt)):** `SharedTransitionLayout` + `AnimatedContent` + `sharedElement("active_cover_<id>")` conectando fisicamente a capa do `MiniPlayerBar` à capa Hero do `NowPlayingScreen`.
  - [x] 3. **Geometria em Grade `8dp`, Tipografia Polida & Micro-Detalhes ([`NowPlayingScreen.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/NowPlayingScreen.kt) & [`PlaybackScrubber.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/PlaybackScrubber.kt)):** Margens de `24.dp`, `basicMarquee()` suave no título, `fontFeatureSettings = "tnum"` nos timestamps e coração elástico (`Spring`) no botão Curtir.
  - [x] 4. **Letras Imersivas com Profundidade de Campo ("Fall-Away Blur" — [`LyricsSheet.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/LyricsSheet.kt)):** Verso ativo em `22.sp ExtraBold` branco puro, desfoque progressivo (`0.8dp`/`2dp`) em GPU nos versos distantes e fade vertical suave nas bordas superior e inferior.
  - [x] 5. **Home Híbrida Spotify × YouTube Music & Top Bar Retrátil ([`StandaloneCatalogScreens.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/StandaloneCatalogScreens.kt) & [`MainActivity.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/MainActivity.kt)):** Grade rápida 2×3 estilo Spotify no topo, `"Escolhas rápidas"` em `HorizontalPager` de 4 linhas com indicadores de página estilo YouTube Music, carrossel `"Ouvir de novo"` e Top Bar retrátil ao rolar.
  - [x] 6. **Gestos de Produtividade & Bottom Sheets Padronizados ([`TrackListItem.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TrackListItem.kt) & [`TetPremiumComponents.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TetPremiumComponents.kt)):** Gesto *swipe-to-queue* (`SwipeToDismissBox` → *"Tocar a seguir"* com háptico e retorno elástico) em listas verticais e *grabber handles* padronizados nas folhas.

### Fase 8.5 — Identidade Artesanal, Capricho Visual & Refinamento de UX *(Concluída — v0.6.0-r8)*
- **Objetivo:** Superar o visual "limpo, porém genérico", dando ao TetPlayer Mobile **assinatura estética inconfundível, animações físicas caprichadas (< 300ms em GPU) e elementos de UI muito mais bem aproveitados**, resolvendo simultaneamente as reclamações mais frequentes de usuários em apps grandes (Spotify, YouTube Music, Apple Music) e clientes open-source (Tópicos 2, 3, 4, 5 e 8).
- **Entregas Concluídas:**
  - [x] 1. **Expansão Contínua 1:1 no Dedo (`MiniPlayer ↔ NowPlaying`) & Dock em Vidro Especular ([`MainActivity.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/MainActivity.kt), [`TetPremiumComponents.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TetPremiumComponents.kt), [`TrackListItem.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TrackListItem.kt)):** Controlador contínuo `Animatable<Float>` acompanhando 1:1 o arrasto vertical no `MiniPlayerBar` e `NowPlayingScreen` (casca principal recuando em escala `1.0 → 0.935` com cantos arredondados estilo Apple Music), superfícies `tetGlassSurface` com borda especular iluminada no topo e ação rápida configurável no MiniPlayer (`Próxima` / `Curtir`).
  - [x] 2. **Capa Viva ("Cover Breathing") + Sombra Colorida Projetada + Carrossel Parallax ([`MotionCoverCard.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/MotionCoverCard.kt)):** Escala orgânica Play ↔ Pause (`0.88f ↔ 1.0f` com `Spring`), sombra difusa tingida pela cor dominante da arte, *peek* com parallax da capa anterior/próxima ao arrastar horizontalmente e transição direcional sincronizada.
  - [x] 3. **Scrubber Elástico & Onda Orgânica (*Squiggly* — [`PlaybackScrubber.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/PlaybackScrubber.kt)):** Trilha que engrossa ao arrastar (`3.5dp → 6dp`), tooltip flutuante de tempo acompanhando o polegar, *detents* hápticos nas extremidades e modo **Onda Orgânica (*Squiggly*)** em `Canvas` que achata suavemente em linha reta ao pausar ou arrastar.
  - [x] 4. **Fundo Vivo AGSL Mesh Gradient (`RuntimeShader` API 33+), OLED Abyss & Contraste Adaptativo por Luminância ([`AuroraBackground.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/AuroraBackground.kt), [`Theme.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/theme/Theme.kt)):** Shader AGSL com 4 núcleos orgânicos + micro-dither anti-banding AMOLED (pausando o relógio quando `!isPlaying`), `AdaptiveScrimCalculator` calculando a luminância média real do bitmap para proteger contraste em capas brancas/claras, e modo **OLED Abyss (`#000000` puro)** selecionável nos Ajustes.
  - [x] 5. **Micro-Animações, Coreografia Háptica & Motor Gapless/Crossfade + SmartShuffle ([`TetHaptics.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/components/TetHaptics.kt), [`SmartShuffle.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/data/SmartShuffle.kt), [`PlaybackService.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/service/PlaybackService.kt), [`MobileSessionCoordinator.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/network/MobileSessionCoordinator.kt)):** Anel expansivo + partículas no Curtir, slide direcional nos metadados, `SmartShuffle` Fisher-Yates sem *Lazy Queue* com anti-repetição de artista consecutivo, **Gapless Playback nativo 0ms** (`addMediaItem` no ExoPlayer) e **Crossfade equal-power (`0s`–`12s`)** com promoção limpa de `MediaSession.setPlayer()`.
  - [x] 6. **Busca em Playlists/Biblioteca, Fast-Scroller, Gestão Segura de Fila com Undo & Empty States ([`TrackFilterAndSort.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/data/TrackFilterAndSort.kt), [`StandaloneCatalogScreens.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/StandaloneCatalogScreens.kt), [`NowPlayingScreen.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/ui/screens/NowPlayingScreen.kt)):** Busca instantânea sempre acessível (com sticky top bar ao rolar playlists longas), ordenação (`Padrão`, `A–Z`, `Artista`, `Duração`, `Offline`), `TetFastScroller` lateral, discografia separada (**Álbuns** vs **EPs & Singles**), persistência da fila Standalone, remoção/limpeza na fila, **Toast universal `UndoGlassToast`** (`4.2s`) e `TetEmptyState` artesanal.

### Fase 9 — Testes Ampliados, Auditoria Final, CI/CD e Release APK
- **Objetivo:** Qualidade equivalente à do Desktop (`v2.1.8`).
- **Entregas:**
  - [ ] 1. Testes unitários Kotlin ampliados (`PairingAndModelsTest`, `InnerTubeParserTest`, `OfflineAndAuthTest`).
  - [ ] 2. Auditoria completa (`./gradlew lintDebug` + revisão de ciclo de vida/memória) registrada em `docs/mobile/CORRECOES.md`.
  - [ ] 3. Workflow GitHub Actions `.github/workflows/mobile-ci.yml` (`./gradlew test`, `./gradlew lint`, build de APK debug/release).
  - [ ] 4. Primeira tag mobile ou release conjunta documentada.

---

## 5. Critérios de Aceite da v1.0.0 Mobile

- [x] Descoberta automática do Desktop Hub na mesma rede Wi-Fi em `< 3s` (ou via QR Code).
- [ ] Reprodução contínua via fone Bluetooth por `> 60 min` com a tela apagada sem cortes do Doze Mode.
- [ ] Troca de faixa, pause/play e seek pelo fone Bluetooth refletem no Desktop em `< 250ms`.
- [ ] Pausar automaticamente ao desconectar o fone Bluetooth (`AUDIO_BECOMING_NOISY`).
- [x] Fidelidade visual verificada contra `desktop/src/index.css` (`#0b0c10`, 10 temas e Aurora dinâmica).
- [x] Zero erros em `./gradlew testDebugUnitTest` e `./gradlew assembleDebug`.
