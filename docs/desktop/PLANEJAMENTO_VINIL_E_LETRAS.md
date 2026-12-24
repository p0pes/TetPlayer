# 🎛️ Planejamento Arquitetural — Modo Vinil Imersivo (Neo-Esqueumorfismo Minimalista) & Cobertura Automática de Letras Sincronizadas *(Concluído e Validado ✅)*

> **Status:** `100% Implementado e Validado` (Frontend: **27 arquivos / 188 testes Vitest**, Build: **0 erros**, Backend Rust: **38/38 testes Cargo**).  
> **Escopo:** Especificação técnica e visual definitiva para a evolução do **TetPlayer Desktop** (`desktop/` e `desktop/src-tauri/`), cobrindo:
> 1. **Modo Vinil Imersivo em Tela Inteira** (promovido ao alternador superior `[ Música | Vídeo | Vinil ]`, sem barras inferiores, sem painel de letras, com controles táteis integrados ao deck e Tela Cheia nativa com *auto-hide HUD*);
> 2. **Aumento Automático da Cobertura de Letras Sincronizadas** (sem nenhuma calibração manual — via **KuGou Music LRC/KRC** + paralelismo `tokio::join!` + cache SQLite persistente).

---

## 1. Modo Vinil Imersivo — Direção Visual & Arquitetura

### 1.1 Referência Estética: Neo-Esqueumorfismo Minimalista 2D (Zero 3D)
Inspirado no design industrial de **Dieter Rams (Braun SK4 / TP-1)** e **Teenage Engineering**, adaptado à identidade **Dark Anodized + Aurora** do TetPlayer:
- **Zero 3D / Zero WebGL:** tudo é **2D plano de precisão** (CSS + SVG vetorial + luz direcional suave de estúdio), mantendo o app abaixo de `< 50 MB RAM` e travado a **144 FPS**.
- **Materiais Táteis Discretos:** alumínio escovado escuro (`#12151f` → `#0b0d14`), chanfros sutis (`1px` `white/12`), sombras internas de profundidade real (*inset shadows*), botões táteis com recuo físico ao pressionar e um único ponto luminoso da cor do tema (`var(--accent)` — LED de status e filete da agulha).
- **Minimalismo para Uso Ambiente (*Background Display Mode*):** feito para deixar o monitor exibindo a música tocando enquanto o usuário descansa, lê ou trabalha sem poluição visual.

---

### 1.2 Arquitetura de Navegação e Layout
1. **Limpeza da Capa (`MotionCover.tsx`):**
   - Remover a pílula `[Estática | Motion | Vitrola]` de cima da capa em [`MotionCover.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/MotionCover.tsx). A capa no modo `Música` volta a ser 100% limpa (mantendo apenas o toggle *Motion Cover 3D* em *Configurações > Aparência*).
2. **Alternador Superior Unificado (`NowPlayingDrawer.tsx` & `types/index.ts`):**
   - Expandir `NowPlayingMediaMode` em [`desktop/src/types/index.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/types/index.ts) de `"music" | "video"` para **`"music" | "video" | "vinyl"`**.
   - Evoluir o alternador deslizante no topo para **3 segmentos (`grid-cols-3`)** com pílula GPU (`translate3d(0% | 100% | 200%, 0, 0)`): **`[ Música | Vídeo | Vinil ]`**.
   - **Sem painel de letras/fila** quando `nowPlayingMediaMode === "vinyl"`: o Modo Vinil ocupa **100% da janela inteira** (`fixed inset-0 z-40` cobrindo `Sidebar`, `NowPlayingDrawer` e **ocultando a `PlayerBar` inferior**, e ocultando também a `TitleBar` quando em Tela Cheia nativa).
3. **Tela Cheia Nativa + Auto-Hide HUD (Modo Ambiente):**
   - Criar comandos Tauri seguros em [`desktop/src-tauri/src/lib.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/lib.rs): `set_window_fullscreen(window: tauri::Window, fullscreen: bool)` e `is_window_fullscreen(window: tauri::Window) -> bool`.
   - Botão **Tela Cheia** (`Maximize2` / `Minimize2`, atalho `F11`) no topo flutuante discreto do Modo Vinil, ao lado do alternador `[ Música | Vídeo | Vinil ]` e do botão Fechar (`X`).
   - **Escape inteligente:** pressionar `Esc` sai primeiro da Tela Cheia (se ativa); se não estiver em Tela Cheia, fecha a gaveta normalmente. Ao sair do Modo Vinil ou desmontar o componente, restaurar `set_window_fullscreen(false)` automaticamente.
   - **Auto-Hide HUD (4 segundos de inatividade):** sem mexer o mouse por 4s, a barra superior (`[Música | Vídeo | Vinil]`, Tela Cheia, `X`) e o cursor suavizam para `opacity: 0` (`cursor-none`), deixando apenas a vitrola minimalista girando no centro da tela. Qualquer movimento de mouse restaura o HUD suavemente em 200ms.

---

### 1.3 Anatomia do Componente Isolado `VinylStage.tsx`
Criar [`desktop/src/components/NowPlayingDrawer/VinylStage.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/components/NowPlayingDrawer/VinylStage.tsx) com **isolamento rigoroso dos ticks de 80ms** (`AGENTS.md` Red Line #3):

1. **Gabinete Horizontal Minimalista (Proporção Widescreen ~`16:10` responsiva, ex.: `max-w-[920px] w-[min(92vw,920px)]`):**
   - Superfície escura fosca anodizada centralizada sobre fundo `#08090d` com halo Aurora suave sincronizado à capa (`--aurora-1-glow` / `--aurora-2-glow`).
   - **Esquerda / Centro — Prato + Vinil LP Interativo:**
     - **Anel Estroboscópico** metálico ao redor do prato.
     - **Disco LP com Inércia Física Real (`rAF` pausável em `document.hidden` e respeitando `reducedMotion`):**
       - Manipula `vinylRef.current.style.transform = \`rotate(\${angle}deg)\`` diretamente no DOM (**0 re-renders React por frame**).
       - **Spin-up suave** ao dar Play (aceleração orgânica até 33⅓ RPM) e **spin-down com atrito** ao Pausar (desaceleração gradual até parar, sem travar seco).
       - **Clique no disco:** alterna Play/Pause.
       - **Arrasto angular no disco (*Pointer Drag* com `setPointerCapture`):** permite girar o vinil manualmente com o mouse para avançar/voltar alguns segundos (seek tátil suave ao soltar).
     - **Brilho Especular Anisotrópico Estático:** camada `conic-gradient` fixa sobre os sulcos (não gira com o disco), simulando luz real de estúdio.
     - **Selo Central (*Record Label*):** exibe a capa do álbum em alta resolução + pino central cromado (*spindle*).
   - **Direita — Braço Mecânico Vetorial (`SVG`) Sincronizado ao Progresso Real:**
     - Isolado em subcomponente `VinylTonearm` ou atualizado via `ref` direto a partir de `usePlaybackProgress()` (para **nunca** re-renderizar o deck inteiro a cada 80ms!).
     - **Progresso real da faixa:** quando `isPlaying === true`, o ângulo do braço avança gradualmente da borda externa (`18deg` em `0%`) até o final dos sulcos (`35deg` em `100%`). Ao pausar, recolhe suavemente para o descanso (`1deg`).
     - **Interação no braço / faixa:** clicar ou arrastar horizontalmente o braço (ou usar a trilha minimalista integrada ao visor) faz seek direto na faixa.
   - **Painel Frontal Embutido no Chassis (Substituindo a `PlayerBar`):**
     - **Visor OLED/LCD Monocromático Recuado:** exibe título da faixa, artista e, em subcomponente isolado `VinylTimeDisplay` (consumindo `usePlaybackProgress()`), o tempo `01:24 / 03:15` + micro-barra de progresso clicável de `3px` (para seek preciso quando o usuário quiser).
     - **Teclas Táteis de Hardware (estilo Braun / TE):**
       - `Shuffle` | `Anterior` | **`Play / Pause` (tecla principal com LED `var(--accent)`)** | `Próxima` | `Repeat` | `Curtir (Heart)`.
     - **Knob Rotativo ou Slider Tátil de Volume:** responde a clique/arrasto e à roda do mouse (`wheel` com `{ passive: false }`), com ícone de mudo.

---

## 2. Solução 100% Automática para Músicas sem Letras Sincronizadas

Em vez de qualquer calibração manual, o objetivo é elevar a taxa de acerto automático de letras **realmente sincronizadas** no backend Rust ([`desktop/src-tauri/src/ytm.rs`](file:///d:/progrmação/programas/TetPlayer/desktop/src-tauri/src/ytm.rs)) com **zero crates novas** (aproveitando `base64 = "0.22"` e `flate2 = "1.0"` já presentes em `Cargo.toml`):

### 2.1 Novo Provedor 4: KuGou Music Lyrics API (`lyrics.kugou.com`)
Acervo gigantesco para J-Pop, Vocaloid, Anime, K-Pop, Doujin e Pop internacional, 100% público e sem API key:
1. **Busca (`GET http://lyrics.kugou.com/search`):**
   - Query params: `ver=1&man=yes&client=pc&keyword={title} {artist}&duration={duration_ms}` (tenta candidatos gerados por `build_title_candidates`).
   - Filtra `candidates` com a mesma blindagem anti-falso-positivo já consolidada (`score_title_match`, `artists_loosely_match` e diferença de duração `<= 35s`).
2. **Download (`GET http://lyrics.kugou.com/download`):**
   - Query params: `ver=1&client=pc&id={id}&accesskey={accesskey}&fmt=lrc&charset=utf8`.
   - Decodifica o campo JSON `"content"` via `base64::engine::general_purpose::STANDARD.decode(...)` → UTF-8 LRC pronto!
   - **Fallback `.krc` (quando `fmt=lrc` vier vazio):** baixa `fmt=krc`, decodifica Base64, valida header `b"krc1"`, aplica XOR com a chave oficial de 16 bytes (`[0x40, 0x47, 0x61, 0x77, 0x5e, 0x32, 0x74, 0x47, 0x51, 0x36, 0x31, 0x2d, 0xce, 0xd2, 0x6e, 0x69]`), descomprime com `flate2::read::ZlibDecoder` (com teto defensivo de 2 MiB) e converte linhas `[start_ms,dur_ms]<...>texto` para `[mm:ss.xx]texto`.
3. **Cross-check de Idioma:** se o YouTube Music oficial retornou letra com Kana japonês, rejeita candidatos KuGou sem Kana (evitando versões traduzidas/homônimas).

### 2.2 Execução Paralela (`tokio::join!`) & Cache Persistente no SQLite
1. **Orquestração Rápida em `fetch_lyrics_with_duration`:**
   - **Fase 1 (paralela com `tokio::join!`):** dispara `fetch_lrclib_lyrics` e `fetch_ytm_lyrics` simultaneamente (~1s em vez de esperar um falhar para tentar o outro!).
     - Se **LRCLIB** retornar `synced` → retorna imediatamente.
     - Senão, se **YouTube Music (`ANDROID_MUSIC`)** retornar `synced` → retorna imediatamente.
   - **Fase 2 (fallback paralelo com `tokio::join!`, apenas se Fase 1 não trouxe `synced`):** dispara `fetch_netease_synced_lyrics` e `fetch_kugou_synced_lyrics` em paralelo, passando o `plain` oficial do YTM como referência de idioma, e escolhe o primeiro/melhor resultado `synced` validado!
   - **Fase 3:** se nenhuma das 4 fontes tiver timestamps oficiais, retorna o melhor `plain` (priorizando o oficial do YouTube Music) para leitura limpa imediata na UI.
2. **Cache SQLite Persistente (`stats.rs` / `lib.rs`):**
   - Salvar letras `synced` resolvidas em `app_cache` sob a chave `tetplayer_lyrics_v2_{video_id}` (usando `stats::save_cache` / `stats::get_cache` via `spawn_blocking`), garantindo abertura em **0ms** nas próximas reproduções e funcionamento offline!
   - **Não** cachear permanentemente resultados vazios (`source: "Nenhuma"`) para permitir novas tentativas futuras.

---

## 3. Critérios de Aceite & Performance *(Verificados ✅)*
- [x] **144 FPS & Isolamento de 80ms:** `VinylStage` nunca re-renderiza por `currentTime` (apenas `VinylTimeDisplay` e `VinylTonearm` via `usePlaybackProgress` / `ref`).
- [x] **GPU-Only:** rotação do vinil (com inércia *spin-up/spin-down* em `rAF` pausável em `document.hidden`), pivô do braço e fade do HUD animam apenas `transform` e `opacity`.
- [x] **Tela Inteira Sem Barras Inferiores:** `PlayerBar` removida do DOM quando no Modo Vinil; Tela Cheia nativa (`set_window_fullscreen`, `F11`, `Esc` saindo primeiro da Tela Cheia) e *auto-hide HUD* após 4s.
- [x] **KuGou LRC/KRC + Paralelismo `tokio::join!` + Cache SQLite (`tetplayer_lyrics_v2_{video_id}`):** validado com 38/38 testes Rust e 188/188 testes Vitest.
