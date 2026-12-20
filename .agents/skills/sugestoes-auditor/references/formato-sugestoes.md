# 📝 Contrato de Atualização de `SUGESTOES.md` — TetPlayer (`sugestoes-auditor`)

Este manual define as regras exatas para editar [`docs/desktop/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/SUGESTOES.md) ou [`docs/mobile/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md) na **Fase 5**, mantendo a documentação limpa, sem duplicatas e 100% aderente ao padrão existente do repositório.

---

## ⛔ 1. Regras de Ouro da Edição

1. **Edite APENAS o arquivo do alvo solicitado:**
   - Alvo `desktop` → editar **somente** `docs/desktop/SUGESTOES.md`.
   - Alvo `mobile` → editar **somente** `docs/mobile/SUGESTOES.md`.
2. **Preserve Histórico e Estrutura Existente:**
   - **Nunca** apague itens do *Histórico Consolidado* nem destrua a numeração de eixos existentes.
   - Mantenha o índice navegável do topo atualizado (títulos, âncoras e contadores de propostas ativas/concluídas).
3. **Deduplicação Obrigatória:**
   - Antes de adicionar uma nova sugestão, verifique se ela já existe no documento.
   - Se já existe e você coletou evidência nova relevante (ex.: print confirmou a dor ou nova referência de mercado), **enriqueça o item existente** em vez de criar uma cópia duplicada.
   - Se um item listado como `[Em Aberto]` já foi 100% implementado no código atual (verifique no código real via `graphify query` + `read_file` antes de afirmar!), atualize seu status para `[Implementado e Validado] ✅` ou promova-o ao histórico conforme o padrão do arquivo.
4. **Proibido Inventar Evidências:**
   - Só cite uma tela como auditada se você realmente abriu e inspecionou o screenshot via `read_file`.
   - Só cite uma tendência de mercado se ela veio de uma busca `search_web` executada nesta sessão.

---

## 💻 2. Estrutura Padrão para `docs/desktop/SUGESTOES.md`

O arquivo `docs/desktop/SUGESTOES.md` possui 6 eixos temáticos na Seção 3 + Seção 4 (Matriz) + Seção 5 (Histórico Consolidado) + Seção 6 (Plano Diretor de Minimalismo / Clean UI):

| Tipo de Achado | Onde Inserir em `docs/desktop/SUGESTOES.md` |
| :--- | :--- |
| **Áudio, DSP, EQ, ReplayGain, Codec, Crossfade** | **Eixo 1** (`1.x`) |
| **Estética, Temas, Vídeo, Animações GPU, Modo Tela Cheia** | **Eixo 2** (`2.x`) |
| **Letras, Karaokê, Tradução, Romanização, Fontes LRC** | **Eixo 3** (`3.x`) |
| **Navegação, Atalhos, Busca, Ergonomia, Layout/Usabilidade Desktop** | **Eixo 4** (`4.x`) |
| **Biblioteca, Playlists, Álbuns, Smart Mixes, Curadoria** | **Eixo 5** (`5.x`) |
| **Integrações (Discord, Last.fm, SponsorBlock), Offline, Ecossistema/Mobile Hub** | **Eixo 6** (`6.x`) |
| **Achados Visuais & Inconsistências de UI/UX detectadas nos Screenshots** | Seção dedicada **`### 6.4 Auditoria Visual & Usabilidade (Rodada YYYY-MM-DD)`** dentro da Seção 6 (e/ou nos eixos aplicáveis quando for feature estrutural) |
| **Novos Benchmarks de Mercado (Reddit / GitHub / Microsoft Store / Fóruns)** | Atualizar a tabela da **Seção 2 (Pesquisa de Mercado Comparativa & Benchmarking)** sem apagar referências consolidadas |

### Template Obrigatório de Novo Item no Desktop
```markdown
#### X.Y Título Claro e Objetivo da Sugestão
* **Status:** `[Em Aberto]` 💡
* **Prioridade:** `[Alta / Média / Baixa]` | **Impacto:** `[Descrição curta]` | **Esforço:** `[Baixo / Médio / Alto]`
* **Origem / Evidência:** `[ex.: Pesquisa Reddit (r/YoutubeMusic, r/truespotify) + Pear Desktop / Auditoria Visual no print 04_drawer_fila.png]`
* **Arquivos Relacionados:** [`Componente.tsx`](file:///d:/progrmação/programas/TetPlayer/desktop/src/caminho/Componente.tsx)
* **Descrição:**
  Explicação técnica e de UX concisa, acionável e fiel ao DNA leve (`144 FPS`, GPU-only) do TetPlayer Desktop.
```

---

## 📱 3. Estrutura Padrão para `docs/mobile/SUGESTOES.md`

O arquivo `docs/mobile/SUGESTOES.md` possui Seção 2 (Panorama de Mercado: 2.1 O Que Amam, 2.2 O Que Odeiam, 2.3 Micro-Interações QoL) + 5 eixos temáticos:

| Tipo de Achado | Onde Inserir em `docs/mobile/SUGESTOES.md` |
| :--- | :--- |
| **Conexão Wi-Fi/mDNS, Bluetooth, Handover PC ↔ Celular** | **Eixo 1** (`1.x`) |
| **Identidade Visual, Capricho Artesanal, Animações 120 FPS, Contraste, Vídeo** | **Eixo 2** (`2.x`) |
| **Media3, DSP, EQ, AutoEQ, ReplayGain, Audio Focus, Gapless** | **Eixo 3** (`3.x`) |
| **Ergonomia de Uma Mão, Gestos, Lockscreen, Widgets, Controle Remoto** | **Eixo 4** (`4.x`) |
| **Offline, Cache Inteligente, Catálogo Standalone, Letras, Backup** | **Eixo 5** (`5.x`) |
| **Achados Visuais & Inconsistências de UI/UX detectadas nos Screenshots** | Seção dedicada **`## 8. Auditoria Visual & Usabilidade Mobile (Rodada YYYY-MM-DD)`** (criada ao final do documento e linkada no Índice Navegável) |
| **Novos Benchmarks (Google Play, App Store, F-Droid, GitHub, Reddit)** | Atualizar/enriquecer a **Seção 2 (Panorama de Mercado)** com data da rodada |

### Template Obrigatório de Novo Item no Mobile
```markdown
### X.Y Título Claro e Objetivo da Sugestão
* **Prioridade:** `[Alta / Média / Baixa]` | **Esforço:** `[Baixo / Médio / Alto]`
* **Origem / Evidência:** `[ex.: Google Play reviews 2★ (YTM/Spotify) + App Store (Marvis Pro) / Auditoria Visual no print 06_now_playing_musica.png]`
* **Arquivos Relacionados:** [`TelaOuComponente.kt`](file:///d:/progrmação/programas/TetPlayer/mobile/app/src/main/java/com/tetplayer/mobile/caminho/Arquivo.kt)
* **Descrição:**
  Descrição técnica e ergonômica concisa, respeitando 120 FPS em Jetpack Compose, zona do polegar e economia de bateria.
```

---

## 🖼️ 4. Template da Subseção de Auditoria Visual (Usabilidade & Aparência)

Ao registrar os achados reais coletados nos prints da **Fase 3 + Fase 4**, organize em uma tabela limpa + lista acionável separando **Usabilidade** e **Aparência**:

```markdown
### Auditoria Visual & Usabilidade — Rodada YYYY-MM-DD
> **Escopo Inspecionado:** `N` telas capturadas em execução real (`<resolução/dispositivo>`).

| Tela / Print | Categoria | Impacto | Inconsistência Observada | Melhoria Recomendada | Componente |
| :--- | :---: | :---: | :--- | :--- | :--- |
| `04_drawer_fila.png` | Usabilidade | `[Alto]` | Descrição objetiva do que foi visto no print | Ação clara e cirúrgica | [`NowPlayingDrawer.tsx`](file:///...) |
| `01_biblioteca_home.png` | Aparência | `[Médio]` | Descrição objetiva do desalinhamento/contraste | Ajuste visual específico | [`Sidebar.tsx`](file:///...) |
```
