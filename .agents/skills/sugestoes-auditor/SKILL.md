---
name: sugestoes-auditor
description: >-
  Ative APENAS quando o usuário chamar explicitamente esta skill (ex.: "use a skill sugestoes-auditor",
  "atualize as sugestões do desktop/mobile", "audite o app e atualize SUGESTOES.md") e apontar o alvo
  (`desktop` ou `mobile`). NUNCA ative proativamente em tarefas comuns de implementação, refatoração ou bugfix.
  Executa pesquisa profunda de mercado na internet (App Store, Google Play Store, F-Droid/Microsoft Store,
  Reddit, GitHub e fóruns audiófilos), abre automaticamente o TetPlayer no PC ou no Android, captura prints
  das telas principais, audita visualmente inconsistências de aparência e usabilidade, e atualiza
  exclusivamente `docs/desktop/SUGESTOES.md` ou `docs/mobile/SUGESTOES.md`.
---

# 🔭 Skill: Auditoria Visual, Pesquisa de Mercado & Atualização de Sugestões (`sugestoes-auditor`)

Esta skill transforma o agente em um **Product Designer Sênior + Pesquisador de UX + Auditor Visual** dedicado a evoluir o roadmap do **TetPlayer** com base em **evidências reais** (feedback público da internet + inspeção visual real das telas em execução).

---

## ⛔ 1. Regras de Ativação & Red Lines (Invioláveis)

1. **Ativação Estritamente Sob Demanda:**
   - Esta skill **NUNCA** deve ser executada automaticamente em pedidos normais de código ou correção de bugs. Ela só roda quando o usuário pedir explicitamente para atualizar/auditar sugestões.
2. **Alvo Obrigatório (`desktop` ou `mobile`):**
   - Antes de executar **qualquer** ferramenta de pesquisa, script ou edição, confirme qual plataforma o usuário apontou:
     - **`desktop`** → audita apenas `desktop/` e atualiza exclusivamente [`docs/desktop/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/SUGESTOES.md).
     - **`mobile`** → audita apenas `mobile/` e atualiza exclusivamente [`docs/mobile/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md).
   - Se o usuário chamou a skill **sem informar se é Desktop ou Mobile**, **PARE e pergunte** antes de prosseguir.
3. **Somente Auditoria e Documentação (Zero Código de Produção Fora de Escopo):**
   - Esta skill **NÃO altera código-fonte** em `desktop/src*`, `desktop/src-tauri*` ou `mobile/app*`. Todo achado visual, inconsistência ou ideia deve ser catalogado em `SUGESTOES.md` (ou reportado como recomendação para aprovação do usuário).
   - Caso encontre um **bug crítico visível** (ex.: crash, texto sobreposto ilegível, botão inacessível), destaque-o claramente no relatório final ao usuário e pergunte se ele deseja catalogar também em `CORRECOES.md` ou corrigir em seguida.
4. **Inviolabilidade de `docs/desktop/anotacoes.md`:**
   - **NUNCA** leia, cite, altere ou adicione ao Git o arquivo `docs/desktop/anotacoes.md`.
5. **DNA TetPlayer (Filtro Obrigatório de Curadoria):**
   - **Desktop:** Clean, simples e leve (`< 50MB RAM`, `< 1% CPU`, `144 FPS`, GPU-only `transform`/`opacity`, estética dark + Aurora).
   - **Mobile:** Híbrido (Standalone + Receptor PC Hub), fluido a `120 FPS`, ergonomia de uma mão (zona do polegar), economia de bateria, estética artesanal (evitando visual genérico Material 3).
   - **Rejeite sempre** bloat social, feeds de vídeos curtos/reels, podcasts empurrados na Home e efeitos pesados que derrubam FPS.

---

## 🔄 2. Fluxo Operacional Completo (5 Fases Obrigatórias)

Execute todas as fases abaixo na ordem exata para a plataforma escolhida (`desktop` ou `mobile`).

### Fase 1 — Baseline do Documento Atual (Evitar Duplicatas)
1. Leia integralmente o documento alvo:
   - Se **`desktop`**: [`docs/desktop/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/SUGESTOES.md) e o sumário de [`docs/desktop/CORRECOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/CORRECOES.md).
   - Se **`mobile`**: [`docs/mobile/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md), [`docs/mobile/PLANEJAMENTO.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/PLANEJAMENTO.md) e o sumário de [`docs/mobile/CORRECOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/CORRECOES.md).
2. Mapeie:
   - Quais sugestões já estão listadas (e seus IDs/eixos);
   - Quais itens já foram implementados no código atual (consulte com `graphify query` antes de abrir vários arquivos) e merecem ser marcados como `[Implementado]` / movidos para Histórico;
   - Quais lacunas ainda existem no roadmap.

---

### Fase 2 — Pesquisa Profunda de Mercado na Internet
Consulte o roteiro completo de fontes, queries e critérios em:
👉 [`references/pesquisa-mercado.md`](./references/pesquisa-mercado.md)

Use `search_web` de forma sistemática (mínimo **6 a 10 buscas direcionadas** por execução, cobrindo fontes diversas e atuais):
- **Quando o alvo for `mobile`:**
  1. **Google Play Store** (reclamações 1★–3★ e elogios 5★ de YouTube Music, Spotify, Poweramp, Musicolet, Oto Music, Symfonium, Plexamp, Apple Music Android, Tidal);
  2. **Apple App Store** (diferenciais UX/UI de Apple Music iOS, Marvis Pro, Soor, Plexamp iOS, Spotify iOS, Demus);
  3. **Outras lojas & FOSS** (F-Droid, IzzyOnDroid, GitHub Issues/Discussions mais votadas de Metrolist, SimpMusic, OuterTune, Namida, Kreate/RiMusic, Convx, Salt Player);
  4. **Reddit & Comunidades** (`r/YoutubeMusic`, `r/truespotify`, `r/AppleMusic`, `r/androidapps`, `r/fossdroid`, `r/headphones`, `r/audiophile`, `r/UI_Design`).
- **Quando o alvo for `desktop`:**
  1. **Reddit** (`r/YoutubeMusic`, `r/truespotify`, `r/AppleMusic`, `r/audiophile`, `r/musichoarder`, `r/Windows11`, `r/plexamp`, `r/foobar2000`, `r/roonlabs`, `r/UI_Design`);
  2. **GitHub Feature Requests & Plugins Mais Populares** (`th-ch/youtube-music` / Pear Desktop, `CiderCollective/Cider`, `spicetify/cli` & Spicetify Marketplace, `feishin`, `spotube`, `TauonMusicBox`, `MusicBee`);
  3. **Microsoft Store, Mac App Store & Outras Plataformas** (reviews de Spotify Desktop, Apple Music Windows, Tidal, Cider, MusicBee, Dopamine, Product Hunt, Hacker News, Head-Fi, AlternativeTo, fóruns audiófilos).

Filtre cada descoberta pelo **DNA TetPlayer** e mantenha apenas sugestões de alto valor prático, originais (não duplicadas no doc) e justificadas por evidência real de usuários.

---

### Fase 3 — Abertura Automática do App & Captura de Screenshots
Crie um diretório temporário de auditoria dentro da pasta `scratch` da conversa atual:
`<appDataDir>\brain\<conversation-id>\scratch\audit_<platform>_<YYYYMMDD_HHmm>\`

> [!IMPORTANT]
> Em Windows, abrir a janela GUI do Tauri (`desktop`), capturar a tela Win32 ou conversar com `adb` conectado a um celular físico/emulador normalmente requer `BypassSandbox: true` no `run_command` (tente sandboxed primeiro apenas se aplicável; se bloquear por acesso a dispositivo/janela/rede, execute a chamada específica com `BypassSandbox: true`).

#### Caminho A — Alvo `desktop` (Windows Tauri v2)
Use o script helper [`scripts/capture_desktop.ps1`](./scripts/capture_desktop.ps1):

1. **Abrir ou localizar o TetPlayer Desktop:**
   - Verifique se o processo/janela `TetPlayer` já está aberto.
   - Se não estiver aberto, inicie o app em background (`IsDaemon: true`, `BypassSandbox: true`) executando `npm run tauri dev` no diretório `desktop/` (ou o executável compilado em `desktop/src-tauri/target/release/desktop.exe` se o usuário preferir build release) e aguarde a janela `"TetPlayer"` aparecer.
2. **Capturar o roteiro completo de telas** usando `scripts/capture_desktop.ps1`:
   - `01_biblioteca_home.png` — Tela inicial (Biblioteca / Sidebar / TitleBar / PlayerBar)
   - `02_busca.png` — Aba Buscar no YT Music (clique na aba Buscar ou navegação)
   - `03_estatisticas.png` — Aba Estatísticas (TetStats)
   - `04_drawer_fila.png` — Gaveta expandida na aba **Fila** (tecla `q`)
   - `05_drawer_letras.png` — Gaveta expandida na aba **Letras** (tecla `l`)
   - `06_drawer_video.png` — Gaveta expandida no modo **Vídeo** (clique na aba Vídeo) e **Modo Teatro**
   - `07_command_palette.png` — Paleta de Comandos (`Ctrl+K`)
   - `08_configuracoes.png` — Modal de Configurações (`Ctrl+,`)
   - `09_mini_player.png` — Modo Mini Player (`Ctrl+M` — depois pressione `Ctrl+M` de novo para restaurar a janela!)
   - `10_janela_minima.png` — Teste de responsividade em largura mínima (`1050x720`, usando `-ResizeWidth 1050 -ResizeHeight 720`, e depois restaurar!)
3. **Encerramento limpo:** Se você abriu `tauri dev` apenas para a auditoria, encerre a tarefa daemon ao finalizar as capturas usando `manage_task` (`kill`).

#### Caminho B — Alvo `mobile` (Android via ADB)
Use o script helper [`scripts/capture_mobile.ps1`](./scripts/capture_mobile.ps1):

1. **Detectar dispositivo/emulador Android:**
   - Execute `.\.agents\skills\sugestoes-auditor\scripts\capture_mobile.ps1 -Action status`.
   - Se não houver celular conectado nem emulador rodando:
     - Verifique se há AVDs disponíveis (`emulator -list-avds`). Se houver, pergunte ou inicie o emulador; se não houver dispositivo conectado/autorizado, **reporte claramente ao usuário** (ex.: ativar Depuração USB / conectar cabo / desbloquear tela) e aguarde antes de continuar a inspeção visual.
2. **Abrir o TetPlayer Mobile:**
   - Execute `.\.agents\skills\sugestoes-auditor\scripts\capture_mobile.ps1 -Action launch` (detecta automaticamente `com.tetplayer.mobile.debug` ou `com.tetplayer.mobile` e inicia `MainActivity`; se o APK não estiver instalado, informe ou compile/instale com `.\gradlew.bat installDebug` se autorizado).
3. **Capturar o roteiro completo de telas** combinando `-Action dump` (lê `window_dump.xml` do `uiautomator` para obter as coordenadas exatas dos botões/abas), `-Action tap -X ... -Y ...`, `-Action swipe ...` e `-Action capture -OutputPath ...`:
   - `01_home.png` — Tela Início (Standalone) + barra inferior + mini player
   - `02_buscar.png` — Tela Buscar (vazia e/ou com resultados)
   - `03_biblioteca.png` — Tela Biblioteca (playlists/álbuns/baixadas)
   - `04_detalhe_playlist.png` — Detalhe de uma playlist ou álbum
   - `05_pc_sync.png` — Tela Conectar / PC Sync (pareamento e status)
   - `06_now_playing_musica.png` — Tela `NowPlayingScreen` expandida (modo Música)
   - `07_now_playing_video.png` — Tela `NowPlayingScreen` no modo Vídeo (se faixa tocando)
   - `08_now_playing_fila.png` — Sheet/aba de Fila de Reprodução
   - `09_now_playing_letras.png` — Sheet/aba de Letras Sincronizadas
   - `10_configuracoes.png` — Sheet/tela de Configurações

---

### Fase 4 — Inspeção Visual Profunda (Screenshot por Screenshot)
Consulte a rubrica completa de auditoria em:
👉 [`references/checklist-ux-ui.md`](./references/checklist-ux-ui.md)

1. **Abra CADA screenshot capturado com `read_file`** (não pule nenhum print!).
2. Para **cada tela**, inspecione rigorosamente as 8 dimensões da rubrica:
   - **Hierarquia Visual & Densidade** (espaços mortos, elementos espremidos, competição de foco);
   - **Alinhamento, Espaçamento & Consistência** (raios de borda, alturas de botões, paddings desiguais, desalinhamento entre colunas);
   - **Tipografia & Legibilidade** (quebras de linha ruins, truncamentos precoces, contraste WCAG AA sobre fundo escuro ou capas claras/Aurora);
   - **Usabilidade & Economia de Cliques/Polegar** (controles distantes do foco, ações frequentes escondidas, falta de feedback de estado);
   - **Consistência de Design System** (tokens `--accent` / `TetTheme`, glassmorphism, ícones coerentes, ausência de componentes genéricos destoando);
   - **Responsividade & Overflow** (cortes em `1050x720` no Desktop ou telas estreitas/entalhe/navigation bar no Android);
   - **Estados de Borda** (Loading, Empty, Error, Offline, texto longo em japonês/português);
   - **Oportunidades de Polimento & "Capricho"** (micro-interações leves GPU-only que elevam a percepção de qualidade).
3. Para cada inconsistência encontrada, anote: **Tela/Print**, **Evidência visual observada**, **Componente real no código** (localizado via `graphify query`), **Impacto (Aparência vs. Usabilidade)** e **Proposta concreta de melhoria**.

---

### Fase 5 — Atualização Estruturada do `SUGESTOES.md`
Consulte o contrato exato de formatação e deduplicação em:
👉 [`references/formato-sugestoes.md`](./references/formato-sugestoes.md)

1. **Atualize APENAS o `SUGESTOES.md` da plataforma alvo:**
   - Desktop → [`docs/desktop/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/SUGESTOES.md)
   - Mobile → [`docs/mobile/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md)
2. **Aplique 4 atualizações cirúrgicas no documento:**
   - **Panorama de Mercado / Benchmarking:** atualize ou enriqueça com as tendências e dores novas coletadas na Fase 2 (citando as plataformas: App Store, Google Play, Reddit, GitHub etc.).
   - **Saneamento de Itens Já Concluídos:** se algum item em aberto já estiver 100% implementado no código, marque-o como concluído / promova ao histórico (somente após confirmar no código!).
   - **Novas Sugestões de Mercado:** insira as melhores oportunidades descobertas na internet no eixo temático correspondente (sem duplicar itens existentes), indicando origem/evidência, `Prioridade`, `Esforço` e `Descrição` contextualizada aos arquivos reais do TetPlayer.
   - **Achados da Auditoria Visual & Usabilidade (Inconsistências Reais):** adicione/atualize uma seção dedicada (ou itens nos eixos corretos) listando as inconsistências reais detectadas nos screenshots (separando claramente **Usabilidade** e **Aparência/Consistência**), referenciando os componentes reais afetados.
3. **Verifique índices, contagens e links:** certifique-se de que o índice navegável, contadores de propostas ativas/concluídas e links `file://` ficaram 100% consistentes.

---

## ✅ 3. Entrega Final ao Usuário

Ao concluir, entregue um resumo executivo claro e objetivo contendo:
1. **Alvo auditado** (`Desktop` ou `Mobile`) e **lista de telas capturadas** (com contagem e eventuais telas que não puderam ser abertas, explicando o motivo).
2. **Principais achados da pesquisa de mercado** (agrupados por fonte: lojas, Reddit, GitHub/comunidades).
3. **Principais inconsistências visuais e de usabilidade encontradas nos prints** (top 5–8 pontos de maior impacto, diferenciando aparência e usabilidade).
4. **Resumo do que foi adicionado/atualizado** com link clicável para o `SUGESTOES.md` modificado.
5. **Próximo passo sugerido:** perguntar quais itens o usuário quer priorizar para implementação (sem implementar nada fora do pedido).
