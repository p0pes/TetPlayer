# 🛠️ Relatório de Auditoria Técnica & Plano de Correções — TetPlayer Desktop

> **Escopo do Documento:** Registro técnico oficial do **TetPlayer Desktop** (Frontend React 19 + TypeScript + Tailwind CSS v4, Backend Nativo Tauri v2 + Rust + SQLite e Workflows CI/CD).  
> **Situação Atual:** Todos os **15 apontamentos `[Crítico]`** e a totalidade das correções técnicas puras de segurança, estabilidade, backend Rust, áudio, concorrência, vazamentos de memória, performance transparente e CI/CD foram aplicados. Restam ativos **7 apontamentos adiados intencionalmente para revisão do desenvolvedor**, pois envolvem mudanças na UI, no layout, na experiência padrão do usuário ou em interações/atalhos.

---

## 📑 Índice Navegável

1. [Sumário Executivo](#1-sumário-executivo)
2. [Apontamentos Ativos Pendentes (Revisão de UI/UX e Comportamento — #01 a #07)](#2-apontamentos-ativos-pendentes-revisão-de-uiux-e-comportamento--01-a-07)
3. [Histórico Consolidado de Correções Aplicadas](#3-histórico-consolidado-de-correções-aplicadas)

---

## 1. Sumário Executivo

| Severidade | Pendentes Ativos | Resolvidos nesta Rodada | Foco dos Itens Restantes |
| :--- | :---: | :---: | :--- |
| 🔴 **`[Crítico]`** | **0** | **15** | Todos os itens críticos de segurança, crash, isolamento 80ms, race conditions e memory leaks foram sanados |
| 🟡 **`[Aviso]`** | **6** | **21** *(+4 parciais)* | Error States visuais com retry, ajustes de layout/overflow/imagens, acessibilidade (a11y/atalhos), prévias no `SettingsModal`, virtualização de listas restantes e animação de `LyricsView` |
| 🔵 **`[Sugestão]`** | **1** | **2** | Substituição de classes CSS mortas (`animate-in`, `custom-scrollbar`) e `@media (prefers-reduced-motion: reduce)` |
| **Total** | **7** | **38** *(+parciais)* | 🟡 **Aguardando revisão de UI/UX/comportamento pelo desenvolvedor** |

> [!NOTE]
> **Status da Validação (100% Aprovado):** Frontend (`npm test --prefix desktop -- --run`: **23 arquivos / 156 testes aprovados**), Build (`npm run build --prefix desktop`: **0 erros** de TypeScript/Vite), Backend Rust (`cargo test --manifest-path desktop/src-tauri/Cargo.toml`: **22/22 testes aprovados**, `0` erros) e Grafo de Conhecimento (`graphify update .`: atualizado com sucesso).

---

## 2. Apontamentos Ativos Pendentes (Revisão de UI/UX e Comportamento — #01 a #07)

> Os itens abaixo foram mantidos em aberto de propósito por alterarem visualmente componentes, textos, fluxos de erro na tela, atalhos ou o comportamento padrão de interação do aplicativo.

---

### 01. Ausência do Estado de Erro Visual (Error State com Botão "Tentar Novamente") nas Views e Modais
* **Severidade:** `[Aviso]` *(UI/UX — 4 Estados Vitais; consolida ex-#40 e resíduos visuais de ex-#11 e ex-#38)*
* **Localização:** [`LyricsView.tsx:134-143`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx#L134-L143), [`StatsView.tsx:143-156`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx#L143-L156), [`AlbumDetailView.tsx:646-654`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx#L646-L654), [`ArtistDetailView.tsx:746-756`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx#L746-L756), [`PlaylistDetailView.tsx:540-549`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx#L540-L549), [`SearchView.tsx:156-177`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx#L156-L177), [`PlaylistGridView.tsx:335-348`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistGridView.tsx#L335-L348), [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx), [`SettingsModal.tsx:118-132`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx#L118-L132)
* **Diagnóstico Técnico da Causa-Raiz:**
  Quando há falha de rede/API/SQLite/canvas, essas telas caem no Empty State (*"Nenhum resultado/faixa/letra/dado encontrado"*) ou mascaram o erro (no check manual de update do `SettingsModal`, falhas de rede caem em `"upToDate"`), sem oferecer bloco dedicado de erro com botão `"Tentar novamente"`. `PlaylistGridView` também não trata empty state quando `!onCreatePlaylist` e considera espaços em branco como busca ativa.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Propagar props `error` + `onRetry` para cada view (e adicionar estado visual `"error"` no check manual de update do `SettingsModal`, no `StatsShareModal` quando `!ctx`/`!blob`, em `LyricsView` e em `StatsView`), exibindo bloco consistente com mensagem sanitizada e ação `"Tentar novamente"`.

---

### 02. Cortes de Layout, Overflow, Inconsistências Visuais e Imagens sem `no-referrer`/`onError`
* **Severidade:** `[Aviso]` *(UI/UX — ex-#41)*
* **Localização:** [`CollectionContextMenu.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/ContextMenu/CollectionContextMenu.tsx), [`TrackContextMenu.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/ContextMenu/TrackContextMenu.tsx), [`MotionCover.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx), [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`SearchView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/SearchView.tsx), [`UpdateModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/UpdateModal/UpdateModal.tsx), [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx), [`PlaylistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/PlaylistDetailView.tsx), [`ArtistDetailView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx), [`LibraryOverview.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/LibraryOverview.tsx), [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx), [`QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx), [`StatsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsView.tsx)
* **Diagnóstico Técnico da Causa-Raiz:**
  - `CollectionContextMenu`: altura hardcoded (`360px`) sem `max-h-[calc(100vh-24px)] overflow-y-auto` corta opções na base; `TrackContextMenu`: `safeY` sem `Math.max(12, ...)`;
  - `MotionCover`: `lg:w-72` + `max-h-[32vh]` distorce a capa quadrada em 720p (falta `max-w-[32vh]`);
  - `SettingsModal`: `h-[580px]` fixo sem `max-h-[90vh]` corta em telas com DPI 125%–150%;
  - `SearchView`: abas `w-28` fixo quebram contadores de 3 dígitos; `UpdateModal`: `w-full` no rodapé de erro espreme `"Ver no GitHub"`;
  - `StatsShareModal`: título/badge/arquivo fixos em `"Resumo Semanal"`, cores hardcoded em vermelho (ignorando tema/Camaleão) e possível sobreposição de texto no canvas;
  - Imagens sem `referrerPolicy="no-referrer"` ou `onError` em `SettingsModal` (avatar Google), `AddToPlaylistModal`, `TrackContextMenu`, `CollectionContextMenu`, `Sidebar` (avatar) e aura de `MotionCover`;
  - Inconsistências de UX: botão principal de `PlaylistDetailView` não alterna para `"Pausar"`, `aria-label` divergente com filtro em `ArtistDetailView`, legenda imprecisa em `LibraryOverview`, `animate-ping` pulsando pausado e sem menu de contexto no card atual da `QueueView`, falta botão visual de fechar no header de `NowPlayingDrawer`, botão de limpar histórico habilitado com 0 plays em `StatsView`, e toast otimista contraditório em `CollectionContextMenu` offline.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Ajustar dimensões responsivas (`max-h-[90vh]`, `max-w-[32vh]`, `overflow-y-auto`, largura fluida no segmented control), parametrizar rótulos/cores/medição `ctx.measureText` no `StatsShareModal`, padronizar `referrerPolicy="no-referrer"` + fallback `onError` em todas as `<img>` e alinhar os estados visuais dos botões de ação.

---

### 03. Acessibilidade Universal (a11y): Elementos Clicáveis sem Teclado, Conflitos de `Escape`/Atalhos e Lacunas ARIA
* **Severidade:** `[Aviso]` *(Acessibilidade WAI-ARIA — ex-#42)*
* **Localização:** [`PlayerBar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Player/PlayerBar.tsx), [`NowPlayingDrawer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/NowPlayingDrawer.tsx), [`LyricsView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx), [`QueueView.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx), [`Sidebar.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/Sidebar/Sidebar.tsx), [`MiniPlayer.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MiniPlayer/MiniPlayer.tsx), [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx), [`CommandPalette.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/CommandPalette/CommandPalette.tsx), [`useKeyboardShortcuts.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/hooks/useKeyboardShortcuts.ts), [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx)
* **Diagnóstico Técnico da Causa-Raiz:**
  1. Controles primários em `<div>`/`<span>`/`<p>` sem `role`, `tabIndex={0}` ou `onKeyDown`, e botões de ação `opacity-0 group-hover:opacity-100` sem `focus:opacity-100`;
  2. `Escape` em menus de contexto vaza para `useKeyboardShortcuts` fechando também o `NowPlayingDrawer`; `Ctrl+K`/`Ctrl+,` abrem modais mesmo em `isMiniPlayer`; `useKeyboardShortcuts` não ignora `<select>` e intercepta `Space` em `<button>` focado e `Alt+Space`;
  3. `StatsShareModal` omite `role="dialog"` / `aria-modal="true"`; `SettingsModal` omite `tablist`/`tab`/`aria-selected`, duplica `<main>`, tem inputs sem label e oculta anel de foco nos toggles (`peer-focus:outline-none`); nenhum modal possui focus trap nem restaura foco; `CommandPalette` omite padrão `combobox`/`listbox`; faltam atributos WAI-ARIA em banners/toasts/menus.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Migrar elementos clicáveis para `<button type="button">` ou adicionar `role`/`tabIndex`/`onKeyDown` + `focus:opacity-100`; implementar focus trap e restauração de foco para os 7 modais; isolar `Escape`/`Ctrl+K`/`Ctrl+,`/`Space` conforme contexto ativo; e completar os atributos WAI-ARIA.

---

### 04. Classes CSS de Animação Inexistentes (Dead Classes) e `prefers-reduced-motion` do SO Ignorado
* **Severidade:** `[Sugestão]` *(UI/UX / CSS — ex-#43)*
* **Localização:** [`desktop/src/index.css:207-214`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css#L207-L214), [`MotionCover.tsx:133-140`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx#L133-L140), [`App.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/App.tsx), [`SettingsModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx), [`StatsShareModal.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/StatsView/StatsShareModal.tsx)
* **Diagnóstico Técnico da Causa-Raiz:**
  O projeto não possui `tailwindcss-animate` instalado nem definições de `.animate-fade-in`, `.custom-scrollbar` ou `@keyframes shimmer` em `index.css`; todas as ocorrências de `animate-in`, `fade-in`, `zoom-in-95`, `slide-in-from-*`, `animate-fade-in` e `custom-scrollbar` são inócuas. Além disso, `.reduce-motion` em `index.css` não inclui `@media (prefers-reduced-motion: reduce)` e `MotionCover` aplica `style.animation` inline contornando `motion-safe:`.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Decidir se deseja substituir classes inexistentes pelas animações reais de `index.css` (`.animate-view-fade`, `.animate-modal-in`, `.animate-backdrop-in`) ou removê-las, limpar `.custom-scrollbar`, adicionar `@media (prefers-reduced-motion: reduce)` em `index.css` e mover `motionSweep` para classe controlada por `motion-safe:`.

---

### 05. Prévias Animadas Simultâneas do `SpectrumVisualizer` no `SettingsModal`
* **Severidade:** `[Aviso]` *(Performance / UI — resíduo de ex-#33)*
* **Localização:** [`SettingsModal.tsx:647-675`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/SettingsModal/SettingsModal.tsx#L647-L675)
* **Diagnóstico Técnico da Causa-Raiz:**
  A pausa automática via `visibilitychange` e `IntersectionObserver` já foi implementada no `SpectrumVisualizer`, mas a aba Aparência do `SettingsModal` ainda monta 4 instâncias animadas simultâneas (4 loops `rAF`) como prévias de estilo.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Avaliar a troca das 4 prévias no `SettingsModal` por prévias estáticas (animando apenas o card selecionado ou no hover) para economizar CPU/GPU quando a aba Aparência estiver aberta.

---

### 06. Virtualização (`@tanstack/react-virtual`) em Listas Longas de `AlbumDetailView`, `ArtistDetailView` e `QueueView`
* **Severidade:** `[Aviso]` *(Performance / UX — resíduo de ex-#34)*
* **Localização:** [`AlbumDetailView.tsx:656-671`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/AlbumDetailView.tsx#L656-L671), [`ArtistDetailView.tsx:771-786`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/MainView/ArtistDetailView.tsx#L771-L786), [`QueueView.tsx:98-333`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/QueueView/QueueView.tsx#L98-L333)
* **Diagnóstico Técnico da Causa-Raiz:**
  O downsampling de miniaturas 40×40px para `"thumb"` + `loading="lazy" decoding="async"` já foi aplicado em `ArtistDetailView`, `StatsView` e `QueueView`. Permanece pendente a adoção de virtualização (`@tanstack/react-virtual`) em `AlbumDetailView`, `ArtistDetailView` e `QueueView` para listas acima de ~40 itens (que envolve ajustar o container de scroll e o drag-and-drop da fila).
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Avaliar a adoção de `@tanstack/react-virtual` nessas 3 views (com atenção especial à experiência de scroll/drag-and-drop na `QueueView`).

---

### 07. Animação de `font-size`/`drop-shadow` em `LyricsView` e Padronização Restante de `transition-all`
* **Severidade:** `[Aviso]` *(Performance / Visual — resíduo de ex-#35)*
* **Localização:** [`LyricsView.tsx:29-74`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/LyricsView/LyricsView.tsx#L29-L74), [`index.css:314-334`](file:///d:/progrmação/programas/TetPlayer/desktop/src/index.css#L314-L334)
* **Diagnóstico Técnico da Causa-Raiz:**
  `MotionCover`, `Sidebar`, `TimelineScrubber`, `MiniPlayerScrubber`, Aurora em `0%`, `@property` duplicado e `saveSession` já foram otimizados. Resta pendente revisar `LyricsView` (que altera `font-size`/`font-weight` entre linhas e aplica `filter: drop-shadow` em `lyric-spring-bounce`, cuja migração para `transform: scale(...)` impacta quebra de linha e tipografia) e a substituição cosmética de `transition-all` restante em botões/cards.
* **Diretriz de Correção (Para Revisão de UI/UX):**
  Validar visualmente a troca de `font-size` animado por `transform: scale(...)` em `LyricsView` (sem cortar texto nem alterar o ritmo visual da letra) e estreitar os `transition-all` restantes para `transition-colors` / `transition-[transform,opacity]`.

---

## 3. Histórico Consolidado de Correções Aplicadas

### Segurança, Backend Rust, SQLite & Mini Player Nativo (ex-#01, #02, #12–#20)
- **#01 — Path Traversal em Comandos Offline (`lib.rs`):** Adicionada validação estrita `validate_video_id` (`[A-Za-z0-9_-]`, 1..64 chars) e verificação `parent() == Some(&music_dir)` em `download_track`, `read_offline_track`, `is_track_downloaded` e `delete_downloaded_track`, com testes unitários.
- **#02 — Blindagem de Autenticação, Cache SQLite e CSP (`auth.rs`, `lib.rs`, `tauri.conf.json`, `types/index.ts`):** Criado DTO `PublicAuthStatus` redatando `cookie_header` e `sapisid` de IPC/eventos; bloqueada a chave `"tetplayer_google_session"` nos comandos de cache IPC; adicionada criptografia Windows DPAPI (`__dpapi__:`) com migração transparente de sessões em texto claro; configurada CSP restritiva em `tauri.conf.json` e removido `sapisid` do tipo frontend `AuthSession`.
- **#12 — Crash UTF-8 em Release (`ytm.rs`):** Substituído fatiamento por byte `trimmed_date[..4]` em `extract_album_header` por `.chars().take(4)` seguro para UTF-8.
- **#13 — Parsing de Álbuns Corrompido (`ytm.rs`):** Corrigidas comparações `lower.contains("ep"/"single")` em `parse_album_two_row`, `parse_album_responsive_item` e `extract_album_header` para igualdade exata de tokens (ignorando links `UC...`) e adicionada proteção contra sobrescrita de `artist`.
- **#14 — `musicCarouselShelfRenderer` e Early-Return (`ytm.rs`):** Adicionado `extract_tracks_from_value_opts(..., skip_carousels)` habilitando carrosséis na Home (`get_home_recommendations`) e adicionados `return;` após parse de itens nos extratores de faixas/playlists/álbuns.
- **#15 — Diretório de Armazenamento Somente-Leitura (`stats.rs`):** Implementado teste real de escrita (`.write_test_<pid>`) antes de aceitar `exe_dir/data` (com fallback seguro para `%LOCALAPPDATA%`) e cache do caminho em `OnceLock<PathBuf>`.
- **#16 — Troca de Conta Google e Polling Duplicado (`lib.rs`):** Janela `google_login` agora usa `.incognito(true)`, `LOGIN_POLL_GEN` (`AtomicU64`) cancela loops concorrentes e `logout_google` limpa dados de navegação do WebView2.
- **#17 — Resiliência de `download_track` (`lib.rs`):** Lock por `video_id` com RAII `ActiveDownloadGuard`, suporte a loop de `Content-Range` em HTTP 206, emissão de `status: "error"` em falhas pós-stream (`rename`/`save_download_record`) e limpeza de extensões conflitantes antigas (`.opus`/`.m4a`/`.webm`).
- **#18 — Main Thread Livre, Pool SQLite e Compressão HTTP (`lib.rs`, `stats.rs`, `Cargo.toml`):** Comandos pesados de disco/SQLite convertidos para `async fn` + `tokio::task::spawn_blocking`; conexão SQLite persistente em `OnceLock<Mutex<Option<Connection>>>` com `prepare_cached`; `Compression::fast()` com teto de 32 MiB na descompressão; habilitadas features `"gzip"` e `"brotli"` no `reqwest`.
- **#19 — Mini Player Nativo Win32 (`lib.rs`):** Corrigida race condition no click-through (`DOCKED_WATCHER_GEN == my_gen`), cancelamento de watchers e `DRAG_SNAP_GEN` em `hide_to_tray`/`close_window`/`toggle_win`, saída segura quando `GetWindowRect` falha, backoff adaptativo, suporte a `SM_SWAPBUTTON` (canhotos) e guarda `#[cfg(target_os = "windows")]`.
- **#20 — Resiliência Geral do Backend (`lib.rs`, `ytm.rs`, `stats.rs`):** Coordenadas físicas multi-monitor negativas em `start_drag_window`; checagem de `STATUS_FAILED` em `remove_track_from_playlist` e `edit_playlist_metadata`; guarda `!run_text.is_empty()` na busca de artista; filtro de contagens de views/plays no fallback de álbum; paginação com `continuation` no JSON body + `HashSet` de tokens; invalidação de `CACHED_VISITOR_DATA` em falha `VISIONOS`; `RwLock<Arc<AuthSession>>` com recuperação de poison; `init_db` único no startup; `MAIN_WINDOW_SHOWN` no fallback de 1,5s; transação + `saturating_mul` + filtro temporal em `query_stats`; `PRAGMA wal_checkpoint(TRUNCATE)` antes da migração legada; e isolamento de todos os testes de `stats.rs` em SQLite in-memory.

### Áudio, Player, Fila, Serviços & Hooks (ex-#03–#07, #21–#31)
- **#03 & #04 — Isolamento de 80ms e Cache de Settings (`useYouTubePlayer.ts`, `settings.ts`, `TrackContextMenu.tsx`):** `playIframeVideo` e `loadAndPlayVideo` memoizados com `useCallback`; `TrackContextMenu` envolvido em `React.memo`; cache em memória no `SettingsService`; `normalizeVolume` via ref assinada e polling nativo de 80ms guardado com `if (!isPlayingRef.current) return;`.
- **#05 & #06 — Race Conditions e Fallback Duplo de Áudio (`useYouTubePlayer.ts`, `audioEngine.ts`):** Guardas de `requestId`/`currentVideoIdRef` após todo `await` sem interromper faixas mais novas; `AudioEngine.play()` não dispara `onError` antes de relançar o erro; `nativeAudioEngine.onError` guardado com `NetworkService.isOnline()`.
- **#07 — Proteção Offline no Cache LRU (`cache.ts`, `downloads.ts`, `stats.rs`, `lib.rs`):** Chave unificada `DOWNLOADED_TRACK_IDS_KEY`; coleções offline protegidas nos fallbacks de cota, nas listas LRU e em `clearCache()` (via `clear_all_cache_except(preserved_keys)` no SQLite).
- **#21 — Autoplay Radio (`PlayerContext.tsx`):** Pré-filtragem de duplicatas antes do dispatch, validação com `radioRequestIdRef` + `currentTrackRef`, e antecipação na última faixa usando `nextTrack ?? currentTrackRef.current`.
- **#22 — Listeners Tauri em Unmount/StrictMode (`PlayerContext.tsx`, `App.tsx`, `MiniPlayer.tsx`):** Flag `cancelled` adicionada em todos os `listen(...)` assíncronos para invocar `unlisten()` imediatamente se já desmontado.
- **#23 & #24 — Crossfade, Equalizer e `AudioEngine` (`audioEngine.ts`, `useYouTubePlayer.ts`):** Crossfade cancelável (`crossfadeGen`/`crossfadeTimerId`) com `ensureAudioContext()` e reconexão ao `AnalyserNode`, janela `suppressPauseUntil`, parada de tracks de `MediaStream`, buffers pré-alocados no espectro, e sincronia de `shouldFadeInCurrentTrackRef` + `lastAppliedNativeVolumeRef`.
- **#25 & #26 — Media Keys, MediaSession e Ciclo de Vida (`lib.rs`, `useKeyboardShortcuts.ts`, `useMediaSession.ts`, `useYouTubePlayer.ts`, `PlayerContext.tsx`):** `MediaStop` emite `"pause"`; deduplicação de teclas de mídia no Tauri; ações explícitas `playPlayback`/`pausePlayback`/`stopPlayback`; limpeza de `navigator.mediaSession.metadata` ao esvaziar fila; `isPlayerReadyRef`, cleanup de `iframeCheckTimerRef` e callbacks do `AudioEngine`, e `isPlayingRef.current = true` em `restartCurrentTrack`.
- **#27 — Downloads Offline (`downloads.ts`):** Constante `EMPTY_TRACKS` + shallow equality eliminando loop infinito em `usePlaylistDownload`; deduplicação de `getOfflineAudioUrl` concorrente; proteção da faixa em reprodução contra evicção LRU de Blob URLs; proteção de `activePlaylistBatches` por referência; rollback em falha de `removeDownload`; deduplicação de `init()` e conclusão apenas quando `status === "completed"`.
- **#28 — Pureza do `playerReducer` e Shuffle (`playerReducer.ts`, `PlayerContext.tsx`):** Validação de `Array.isArray(session.originalQueue)`, suporte a `preservedOriginalQueue` no modo append+shuffle, correção de `CLEAR_UPCOMING_QUEUE`/`INSERT_NEXT`/`TOGGLE_SHUFFLE`, e remoção de `localStorage.setItem` de dentro do reducer.
- **#29 — Letras e Cache Reativo (`useLyrics.ts`, `TimelineScrubber.tsx`, `SpectrumVisualizer.tsx`):** Adicionado `subscribeLyricsCache`, reset de `isLoadingLyrics` nos retornos antecipados, atualização funcional de `activeLyricIndex` e `suppressNextAutoScrollRef` após clique manual na estrofe.
- **#30 — `colorWorker`, `streamCache` e `PerformanceTelemetry` (`colorWorker.ts`, `useAuroraColor.ts`, `streamCache.ts`, `telemetry.ts`, `usePerformanceTelemetry.ts`):** Fallback neutro em capas monocromáticas, limpeza de `paletteCacheRef` no `tetplayer:cache-cleared`, TTL + `clearTimeout` + teto LRU de 50 entradas em `streamCache`, e ref-counting + pausa em `document.hidden` + expiração de transições em `PerformanceTelemetry`.
- **#31 — Serviços Auxiliares (`likes.ts`, `cache.ts`, `network.ts`, `updater.ts`, `artwork.ts`, `errors.ts`, `settings.ts`):** Lock `pendingLikeIds` + preservação otimista em `LikesService`; LRU para artistas e leitura pura sem escrita síncrona em `LocalCacheService`; checagem de `navigator.onLine`, `AbortSignal` e callbacks estáveis em `NetworkService`; `.close()` de `Update` descartados, fim do fallback redundante ao GitHub e suporte a `TB` em `updater.ts`; fallback transparente em `artwork.ts` sem `display: none`; word-boundary `\b40[134]\b` em `humanizeApiError`; e evento em `resetSettings()`.

### Views, Menus, Modais, Shell, Performance 144 FPS, Limpeza & CI/CD (ex-#08–#11, #32–#39, #44, #45)
- **#08 — GPU-Only em Progresso e Visualizador (`SpectrumVisualizer.tsx`, `UpdateModal.tsx`):** Estilos `gradient`/`pulse` migrados para `h-full` + `scaleY` e barra de progresso do `UpdateModal` migrada para `origin-left` + `scaleX`.
- **#09 — `scrollMargin` na Virtualização (`VirtualizedTrackList.tsx`):** Cálculo relativo a `parentRef.current` via `getBoundingClientRect() + scrollTop` + `ResizeObserver` no conteúdo rolável.
- **#10 — Menus de Contexto (`TrackContextMenu.tsx`, `CollectionContextMenu.tsx`):** Listeners globais montados apenas quando abertos, ignorando scroll interno, com `closeTimerRef` limpo e reset de `isClosing` ao reabrir; `React.memo` e `.catch()` no clipboard.
- **#11 (parte técnica) — Memória/Race no `StatsShareModal` (`StatsShareModal.tsx`):** Revogação de `ObjectURL` no fechamento/troca/unmount, flag `cancelled` em `canvas.toBlob`, encerramento do spinner em `!ctx`/`!blob` e cleanup de timers.
- **#32 — Eficácia do `React.memo` (`VirtualizedTrackList`, `TrackRow`, `PlaylistDetailView`, `AlbumDetailView`, `ArtistDetailView`, `PlaylistGridView`, `AlbumGridView`, `LibraryOverview`, `SearchView`, `CommandPalette`, `TitleBar`, `App.tsx`):** Prop `isPlaying` isolada por item ativo (`isCurrent && isPlaying`), callbacks estabilizados com `useCallback`, props não utilizadas removidas da `TitleBar` e split de `CommandPalette` para evitar `useMemo` quando fechado.
- **#33 (parte técnica) — `SpectrumVisualizer` Oculto (`SpectrumVisualizer.tsx`):** Pausa/retomada automática do `rAF` via `visibilitychange` + `IntersectionObserver`.
- **#34 (parte técnica) — Miniaturas `"thumb"` (`ArtistDetailView.tsx`, `StatsView.tsx`, `QueueView.tsx`):** Aplicado `"thumb"` + `loading="lazy" decoding="async"` nas miniaturas 36–40px.
- **#35 (parte técnica) — Performance 144 FPS (`MotionCover.tsx`, `Sidebar.tsx`, `TimelineScrubber.tsx`, `MiniPlayer.tsx`, `App.tsx`, `index.css`, `PlayerContext.tsx`, `useYouTubePlayer.ts`):** Tilt 3D e ghost de drag movidos para `transform` via `ref` (zero re-render por pixel); tooltip do scrubber via `translate3d`; `MiniPlayerScrubber` sem flood de `onSeek` durante `pointermove`; Aurora desmontada em `0%`; remoção de transição duplicada de `@property` em `index.css`; persistência leve de `currentTime` separado das filas e leitura única da sessão no boot.
- **#36 & #37 — Bugs de Estado, Concorrência e Views (`App.tsx`, `StatsView.tsx`, `AlbumDetailView.tsx`, `PlaylistDetailView.tsx`, `QueueView.tsx`, `VirtualizedTrackList.tsx`, `TrackRow.tsx`, `PlaylistGridView.tsx`, `SearchView.tsx`):** Guardas `selectedPlaylistRef` em remoções/reordenações; `collectionId` explícito em `handlePlayAlbum`/artista; histórico unificado puro + `try/finally` síncrono; tokens `requestIdRef` em buscas/álbum/artista offline/estatísticas; `isLoading && tracks.length === 0` no `AlbumDetailView`; `"OFFLINE_DOWNLOADS"` como coleção virtual; duração isolada e drag resiliente na `QueueView`; cleanup de drag listeners na `VirtualizedTrackList`; guarda `shouldSuppressClick` na `TrackRow`; reset de imagem em `PlaylistCardItem`; `lastSubmittedQuery` na `SearchView`; lock e checagem `removed > 0` na remoção de downloads.
- **#38 (parte técnica) — Modais e `useModalAnimation` (`useModalAnimation.ts`, `EditPlaylistModal.tsx`, `AddToPlaylistModal.tsx`, `CreatePlaylistModal.tsx`, `ConfirmDeleteModal.tsx`, `UpdateModal.tsx`, `SettingsModal.tsx`):** Animação de saída respeitada antes de `onClose()`; envio de `""` ao limpar descrição; exclusão de `OFFLINE_DOWNLOADS`, desabilitação durante lote e retry sem duplicatas em `AddToPlaylistModal`; `!isUpdating` no `Escape` do `UpdateModal` e bloqueio durante update in-app no `SettingsModal`; `try/catch` em `handleClearCache`; guardas síncronas contra duplo submit; `onMouseDown` no backdrop; e cleanup de timers.
- **#39 — Bugs na Shell (`TitleBar.tsx`, `PlayerBar.tsx`, `TimelineScrubber.tsx`, `MiniPlayer.tsx`, `ErrorBoundary.tsx`):** Ignorado duplo clique em controles na `TitleBar`, drag maximizado via listeners em `window` e debounce de `resize`; listener `wheel` com `{ passive: false }` na `PlayerBar`; desabilitação de seek com `duration <= 0` no `TimelineScrubber`; `pointerup` global no volume, rollback em `handleUndock` e `resize` reativo no `MiniPlayer`; e `show_main_window`, limpeza seletiva de cache (preservando configurações/pins) e `select-text` no `ErrorBoundary`.
- **#44 & #45 — Limpeza de Código Morto e CI/CD (`App.css` removido, `Cargo.toml`, `types/index.ts`, `useYouTubePlayer.ts`, `TrackRow.tsx`, `.github/workflows/ci.yml`, `.github/workflows/release.yml`):** Removidos `App.css` e `rapidSkipTimerRef`, tipada `YouTubePlayerInstance`, restritas features do `tokio`, adicionados `npm test` + `cargo test` no `ci.yml`, e restringido o gatilho automático de `release.yml` a tags `v*`.
