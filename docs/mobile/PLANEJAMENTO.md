# 📱 TetPlayer Mobile — Planejamento Mestre de Implementação

> **Objetivo:** Construir o aplicativo **TetPlayer Mobile** (Android Nativo em **Kotlin + Jetpack Compose + AndroidX Media3/ExoPlayer**) como receptor de áudio em segundo plano e controle remoto bidirecional do **TetPlayer Desktop Hub (`v2.1.8+`)**, mantendo fidelidade visual absoluta ao ecossistema TetPlayer.

---

## 📑 Índice

1. [Princípios Arquiteturais & Requisitos de Conexão](#1-princípios-arquiteturais--requisitos-de-conexão)
2. [Identidade Visual & Design System Compartilhado](#2-identidade-visual--design-system-compartilhado)
3. [Protocolo de Comunicação Desktop ↔ Mobile](#3-protocolo-de-comunicação-desktop--mobile)
4. [Etapas de Desenvolvimento (Fase 0 a Fase 6)](#4-etapas-de-desenvolvimento-fase-0-a-fase-6)
5. [Critérios de Aceite da v1.0.0 Mobile](#5-critérios-de-aceite-da-v100-mobile)

---

## 1. Princípios Arquiteturais & Requisitos de Conexão

* **Papel do Mobile no Ecossistema (`docs/ARQUITETURA.md`):**
  - O **Desktop (PC Hub)** continua responsável pela autenticação Google/YouTube Music, extração InnerTube, gerenciamento de biblioteca/playlists e fila principal.
  - O **Mobile (Android Receptor)** conecta-se ao PC na rede Wi-Fi local, recebe o fluxo de áudio via proxy HTTP local (ou URL segura assinada) e reproduz em segundo plano no **ExoPlayer (`Media3`)**, enviando o som diretamente para o **fone Bluetooth** pareado ao celular — mesmo com a tela apagada (*Doze-safe* via `MediaSessionService` + `Partial WakeLock`).
  - **Controle Bidirecional:** Play, Pause, Next, Previous, Seek, Volume, Troca de Faixa na Fila e Botões Físicos do Fone Bluetooth (AVRCP) sincronizam instantaneamente nos dois dispositivos via WebSocket.
* **Leveza e Fluidez:**
  - Consumo mínimo de bateria e RAM, renderização a 60/120 FPS em Jetpack Compose sem recomposições desnecessárias no ticker de progresso (`StateFlow` isolado para o scrubber).

---

## 2. Identidade Visual & Design System Compartilhado

O app Mobile deve parecer uma extensão nativa do **TetPlayer Desktop**:

| Elemento Visual | Especificação (Espelhada do `desktop/src/index.css` e `settings.ts`) |
| :--- | :--- |
| **Fundo Principal** | `#0b0c10` (Modo Padrão) / `#000000` (futuro Modo OLED Abyss) |
| **Superfícies / Cards** | `#12141c` e `#171a24` com bordas translúcidas `white/10` (`#232733`) |
| **Tipografia & Hierarquia** | Branco `#ffffff` (títulos), Cinza Claro `#e0e2ec` (primário), `#8c91a4` (secundário), `#555a6d` (muted) |
| **10 Temas de Destaque** | `chameleon` (dinâmico pela capa), `ruby` (`#ef4444`), `rose` (`#ec4899`), `indigo` (`#8b5cf6`), `ocean` (`#0ea5e9`), `emerald` (`#10b981`), `lime`, `amber` (`#eab308`), `sunset` (`#f97316`), `monochrome` |
| **Fundo Atmosférico (Aurora)** | 3 gradientes radiais suaves interpolados em GPU (`Color` animado em `750ms`) extraídos da capa do álbum (equivalente ao `colorWorker.ts`) |
| **Motion Cover** | Capa 1:1 com cantos arredondados (`20dp`), brilho especular sutil e inclinação 3D opcional por toque/giroscópio |
| **Indicadores de Rede/Saída** | Badges de status em Esmeralda (`#10b981`) para **Wi-Fi Hub Conectado** e **Fone Bluetooth Ativo** |
| **Motion & Acessibilidade** | Respeitar `ANIMATOR_DURATION_SCALE` do Android; animações sutis apenas em propriedades de GPU (`graphicsLayer`: `translationX/Y`, `scale`, `alpha`) |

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

### Contratos de Mensagem JSON (v1)
1. `PING` / `PONG` — Detecção de queda de Wi-Fi e latência de rede.
2. `AUTH_HELLO` — Handshake inicial com nome do dispositivo, versão do protocolo e token de pareamento local.
3. `PLAY_TRACK` — Payload com `videoId`, `title`, `artist`, `album`, `artworkUrl`, `durationSec`, `streamEndpoint`, `startPositionMs`.
4. `PLAYBACK_COMMAND` — `PLAY`, `PAUSE`, `TOGGLE`, `NEXT`, `PREVIOUS`, `SEEK(positionMs)`, `SET_VOLUME(0..100)`.
5. `SYNC_STATE` — Estado autoritativo enviado pelo Desktop Hub (faixa atual, posição, status, shuffle/repeat, tema ativo e rota de saída `LOCAL_PC` | `MOBILE_PHONE`).
6. `QUEUE_SNAPSHOT` / `QUEUE_SELECT` — Lista resumida da fila atual para visualização e salto rápido no celular.
7. `OUTPUT_ROUTE` — Alternância limpa entre tocar no PC ou redirecionar o áudio para o celular sem perder a posição da faixa.

---

## 4. Etapas de Desenvolvimento (Fase 0 a Fase 6)

```mermaid
flowchart LR
    F0["Fase 0\nContrato & Rust Server"] --> F1["Fase 1\nSetup Android & Tema"]
    F1 --> F2["Fase 2\nDescoberta & WebSocket"]
    F2 --> F3["Fase 3\nMedia3 Background & BT"]
    F3 --> F4["Fase 4\nUI Now Playing & Fila"]
    F4 --> F5["Fase 5\nResiliência & Otimização"]
    F5 --> F6["Fase 6\nTestes, CI & Release APK"]
```

### Fase 0 — Contrato e Servidor Local no Desktop Hub (`desktop/src-tauri/`)
- **Objetivo:** Habilitar o PC a servir estado e áudio na rede local com segurança.
- **Entregas:**
  1. Criar módulo `desktop/src-tauri/src/server/` com servidor HTTP + WebSocket em `tokio` / `axum` (ou `tokio-tungstenite`).
  2. Implementar anúncio mDNS (`_tetplayer._tcp.local.`) + endpoint de stream proxy `/stream/{video_id}` com suporte a `Range` (`206 Partial Content`) reaproveitando o cache/InnerTube do Rust.
  3. Gerar token efêmero de pareamento por sessão + exibição de **QR Code / IP Local** em um card discreto nas Configurações ou PlayerBar do Desktop.
  4. Adicionar chave seletora de **Saída de Áudio (`PC` ↔ `Celular`)** no `PlayerContext` do Desktop (pausa o `AudioEngine`/IFrame local quando roteado para o Mobile, mantendo o progresso sincronizado).

### Fase 1 — Fundação Android, Gradle e Design System (`mobile/`)
- **Objetivo:** Projeto compilável em Kotlin + Jetpack Compose com identidade visual idêntica ao Desktop.
- **Entregas:**
  1. Configurar `settings.gradle.kts`, `build.gradle.kts` (root e `app/`), Gradle Wrapper e `AndroidManifest.xml` (permissões `INTERNET`, `ACCESS_NETWORK_STATE`, `CHANGE_WIFI_MULTICAST_STATE`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK`, `POST_NOTIFICATIONS`, `BLUETOOTH_CONNECT`).
  2. Implementar `ui/theme/`: `Color.kt` (paleta `#0b0c10` + 10 `AccentTheme`), `Type.kt`, `Theme.kt` e componente `AuroraBackground.kt` com extração de cor via `Palette` (equivalente ao `colorWorker.ts`).
  3. Configurar injeção de dependência simples (Hilt ou módulo manual limpo) e `PlayerViewModel` com `StateFlow` imutável.

### Fase 2 — Descoberta de Rede e Cliente WebSocket Resiliente (`network/`)
- **Objetivo:** Conectar o celular ao PC em menos de 2 segundos sem digitar IP manualmente.
- **Entregas:**
  1. `DeviceDiscovery.kt`: Descoberta automática via Android `NsdManager` (`_tetplayer._tcp.`) + armazenamento do último host pareado em `DataStore`.
  2. Conexão via **QR Code** (CameraX/MLKit leve ou intent) e **IP manual** como fallback para redes corporativas/isoladas.
  3. `WebSocketManager.kt` (OkHttp): Máquina de estados (`DISCONNECTED`, `CONNECTING`, `CONNECTED`, `RECONNECTING`), heartbeat `PING`/`PONG` a cada 5s e backoff exponencial em quedas de Wi-Fi.

### Fase 3 — Motor de Áudio em Segundo Plano (`service/` — Media3/ExoPlayer)
- **Objetivo:** Reprodução contínua com tela desligada, notificação nativa e suporte total a botões Bluetooth.
- **Entregas:**
  1. `PlaybackService.kt`: Estender `MediaSessionService` com `ExoPlayer` configurado para `C.USAGE_MEDIA` + `AudioAttributes` (`handleAudioFocus = true`, `setWakeMode(C.WAKE_MODE_NETWORK)`).
  2. `MediaNotification.kt`: Notificação persistente Media3 com capa da música, título, artista e ações Play/Pause/Next/Previous.
  3. Integração AVRCP / Bluetooth: Interceptar comandos de mídia da `MediaSession` e encaminhar `PLAYBACK_COMMAND` via WebSocket ao Desktop Hub quando o controle for remoto, mantendo fila/posição sincronizadas.
  4. Tratamento de interrupções (ligação telefônica, desconexão abrupta do fone `ACTION_AUDIO_BECOMING_NOISY` pausando automaticamente).

### Fase 4 — Interface Mobile Completa (`ui/screens/` e `ui/components/`)
- **Objetivo:** Experiência mobile refinada, ergonômica com uma mão e visualmente idêntica ao Desktop.
- **Entregas:**
  1. **`ConnectScreen`:** Radar animado sutil de busca do PC na rede, lista de PCs descobertos, botão "Escanear QR Code" e entrada manual de IP/porta.
  2. **`NowPlayingScreen`:** Aurora Glow reativa à capa, Motion Cover central, título/artista, badges de conexão (`Wi-Fi Hub` + `Bluetooth`), Waveform/Scrubber interativo sem recomposição da tela inteira, controles grandes de reprodução e barra inferior rápida (Fila, Letras, Saída PC/Celular, Tema).
  3. **`QueueScreen`:** Bottom sheet / aba com a fila atual sincronizada do Desktop, destaque para a faixa tocando e toque para pular.
  4. **`LyricsSheet` (Opcional na v1.0 / Fase 4.5):** Exibição das letras sincronizadas recebidas do Hub com auto-scroll suave.
  5. **`SettingsScreen`:** Seleção dos 10 temas (incluindo Camaleão), toggle de Aurora/Motion Cover, reconexão automática e informações de diagnóstico de latência/codec.

### Fase 5 — Resiliência de Rede, Economia de Bateria e Polimento 120 FPS
- **Objetivo:** Estabilidade em sessões longas (horas de uso com tela apagada).
- **Entregas:**
  1. Pre-buffering inteligente da próxima faixa e tratamento de expiração de stream com re-solicitação automática ao Hub.
  2. Isolamento estrito de `positionMs` em um `StateFlow` próprio lido apenas pelo componente `Scrubber`, evitando recomposição da `NowPlayingScreen` a cada frame.
  3. Verificação de bateria e orientação clara para desativar otimização agressiva de bateria (OEMs Xiaomi/Samsung) quando necessário.

### Fase 6 — Testes, Auditoria, CI/CD e Release APK
- **Objetivo:** Qualidade equivalente à do Desktop (`v2.1.8`).
- **Entregas:**
  1. Testes unitários Kotlin (`WebSocketProtocolTest`, `PlayerViewModelTest`, `SyncStateReducerTest`).
  2. Auditoria completa registrada em `docs/mobile/CORRECOES.md`.
  3. Workflow GitHub Actions `.github/workflows/mobile-ci.yml` (`./gradlew test`, `./gradlew lint`, build de APK debug/release).
  4. Primeira tag mobile ou release conjunta documentada.

---

## 5. Critérios de Aceite da v1.0.0 Mobile

- [ ] Descoberta automática do Desktop Hub na mesma rede Wi-Fi em `< 3s` (ou via QR Code).
- [ ] Reprodução contínua via fone Bluetooth por `> 60 min` com a tela apagada sem cortes do Doze Mode.
- [ ] Troca de faixa, pause/play e seek pelo fone Bluetooth refletem no Desktop em `< 250ms`.
- [ ] Pausar automaticamente ao desconectar o fone Bluetooth (`AUDIO_BECOMING_NOISY`).
- [ ] Fidelidade visual verificada contra `desktop/src/index.css` (`#0b0c10`, 10 temas e Aurora dinâmica).
- [ ] Zero erros em `./gradlew test` e `./gradlew assembleDebug`.
