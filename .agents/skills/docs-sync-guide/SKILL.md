---
name: docs-sync-guide
description: >-
  Guia obrigatório de consulta prévia e atualização contínua da documentação em docs/ (Desktop e Mobile) no TetPlayer.
  Use esta skill SEMPRE que o usuário pedir para implementar, corrigir, planejar, refatorar ou evoluir qualquer funcionalidade
  em desktop/ ou mobile/, garantindo que os documentos sejam usados como referência fiel (sem implementar nada fora do pedido)
  e atualizados ao final com checks, novas descobertas e novas sugestões.
---

# 📚 Skill: Guia Vivo de Documentação & Escopo Estrito (`docs-sync-guide`)

Esta skill transforma a pasta [`docs/`](file:///d:/progrmação/programas/TetPlayer/docs/README.md) na **fonte única de verdade** (*Single Source of Truth*) do **TetPlayer** — garantindo continuidade arquitetural, fidelidade visual e memória técnica viva tanto no **Desktop** quanto no **Mobile**.

---

## ⛔ 1. Mandamentos Inegociáveis (Regras de Ouro)

1. **Consultar Antes, Nunca no Escuro:**
   Antes de propor arquitetura, criar arquivos ou editar código em `desktop/` ou `mobile/`, leia os documentos relevantes em `docs/` para alinhar design system, contratos de API/WebSocket, padrões de performance e débitos conhecidos.
2. **NUNCA Implementar o Que Não Foi Pedido (Escopo Estrito):**
   - Os documentos (`PLANEJAMENTO.md`, `SUGESTOES.md`, `CORRECOES.md`) são **guias de consulta**, **NÃO** ordens automáticas de execução.
   - É **terminantemente proibido** implementar itens extras, fases futuras, refatorações oportunistas ou sugestões encontradas nos docs que o usuário **não solicitou explicitamente** na mensagem atual.
   - *Exemplo:* Se o usuário pedir *"implemente a Fase 1 do mobile"*, implemente **apenas** a Fase 1 — não avance para a Fase 2 nem aplique itens de `SUGESTOES.md` por conta própria. Se identificar algo útil nos docs, **apenas sugira ao final** ou pergunte antes.
3. **Inviolabilidade de `docs/desktop/anotacoes.md`:**
   - O arquivo `docs/desktop/anotacoes.md` é privado do desenvolvedor. **NUNCA** leia, cite, altere, adicione ao stage (`git add`) ou commite esse arquivo, mesmo durante varreduras em `docs/`.
4. **Atualização Obrigatória Pós-Implementação:**
   - Toda implementação ou correção concluída **só termina** quando a documentação correspondente em `docs/` for atualizada com:
     - ✅ **Checks / Promoção** do que foi efetivamente concluído e validado;
     - 🔎 **Novas descobertas técnicas** (armadilhas, contratos reais, limites de SO/API);
     - 💡 **Novas sugestões** que surgiram durante o trabalho (sem tê-las implementado fora de escopo).
5. **Proibido Dar Check Falso:**
   - Só marque `[x]` ou mova um item para *Histórico Consolidado* após verificar que o código existe, compila e passou nos testes aplicáveis.

---

## 🧭 2. Mapa de Consulta por Plataforma e Contexto

Antes de iniciar qualquer tarefa, identifique a plataforma afetada e consulte **apenas** os arquivos pertinentes (economizando contexto):

| Contexto da Tarefa | Documentos Obrigatórios para Consulta |
| :--- | :--- |
| **Desktop (`desktop/` ou `desktop/src-tauri/`)** | 1. [`docs/desktop/CORRECOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/CORRECOES.md) *(verificar se há débito relacionado ou regra de UI/performance)*<br>2. [`docs/desktop/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/desktop/SUGESTOES.md) *(se for nova feature, conferir especificação de design/DSP)*<br>3. [`docs/ARQUITETURA.md`](file:///d:/progrmação/programas/TetPlayer/docs/ARQUITETURA.md) *(se envolver servidor local / integração com Mobile)* |
| **Mobile (`mobile/`)** | 1. [`docs/mobile/PLANEJAMENTO.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/PLANEJAMENTO.md) *(seguir exatamente a fase, stack Kotlin/Compose/Media3, paleta e contrato WebSocket)*<br>2. [`docs/mobile/CORRECOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/CORRECOES.md) *(seguir o Checklist Preventivo Android/Media3 e checar débitos abertos)*<br>3. [`docs/mobile/SUGESTOES.md`](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md) *(alinhar decisões futuras sem implementá-las sem pedido)*<br>4. [`docs/ARQUITETURA.md`](file:///d:/progrmação/programas/TetPlayer/docs/ARQUITETURA.md) *(diagrama e fluxo Hub ↔ Receptor)* |
| **Integração Desktop ↔ Mobile** | Consultar **ambos**: `docs/ARQUITETURA.md`, `docs/mobile/PLANEJAMENTO.md` (Seção 3 — Protocolo JSON) e `docs/desktop/CORRECOES.md`. |
| **Identidade Visual / Cores / Temas** | Consultar `docs/ARQUITETURA.md` (Seção 6), `docs/mobile/PLANEJAMENTO.md` (Seção 2) e [`desktop/src/services/settings.ts`](file:///d:/progrmação/programas/TetPlayer/desktop/src/services/settings.ts) (`THEME_PALETTES`). |

---

## 🔄 3. Fluxo Operacional Passo a Passo

### Etapa A — Pré-Implementação (Leitura & Alinhamento)
1. **Classifique o pedido do usuário:** É Desktop, Mobile ou Integração? É bugfix, nova feature ou etapa do planejamento?
2. **Leia os docs mapeados na Seção 2** (usando `read_file` direcionado às seções relevantes).
3. **Verifique aderência e conflitos:**
   - O pedido bate com alguma especificação em `PLANEJAMENTO.md` ou `SUGESTOES.md`? Use os nomes de módulos, paleta de cores, tipos e contratos lá definidos.
   - Há algum risco listado no `CORRECOES.md` (ex.: isolamento 80ms/60–120 FPS, `WakeLock`, `Escape`, GPU-only `transform`/`opacity`)? Aplique a prevenção desde o início.
   - Se houver ambiguidade entre o pedido e o documento, **pergunte ao usuário** antes de assumir.

### Etapa B — Implementação (Escopo Cirúrgico)
1. Implemente **estritamente** o que foi pedido pelo usuário.
2. Durante o código, mantenha um bloco mental (ou notas temporárias) de:
   - **Descobertas técnicas:** comportamentos inesperados de bibliotecas, limitações do Android/Windows/Tauri/InnerTube, decisões reais de porta/payload/permissão que precisaram ser adaptadas em relação ao plano original.
   - **Débitos não resolvidos:** se você notar um bug pré-existente ou melhoria fora do escopo pedido, **não mexa no código fora do escopo** — anote para registrar na Etapa D.
   - **Ideias / Sugestões novas:** melhorias de UX, performance ou arquitetura que combinam com o que acabou de ser feito.

### Etapa C — Validação Técnica
1. Execute os testes e builds aplicáveis à plataforma alterada:
   - **Desktop:** `npm test --prefix desktop -- --run`, `npm run build --prefix desktop`, e (se mexeu em Rust) `cargo check` / `cargo test --manifest-path desktop/src-tauri/Cargo.toml`.
   - **Mobile:** `./gradlew test`, `./gradlew lint` e `./gradlew assembleDebug` (quando o projeto Gradle estiver inicializado).
2. Se alterou código-fonte, execute `graphify update .`.

### Etapa D — Pós-Implementação (Atualização Obrigatória dos Docs)
Antes de responder ao usuário, atualize os documentos da plataforma modificada seguindo as regras exatas abaixo:

#### 1. Atualizando `PLANEJAMENTO.md` (Mobile) ou `ARQUITETURA.md`
- **Checks:** Marque `[x]` nos critérios de aceite ou entregas da fase que foram 100% implementadas e validadas. Se uma fase inteira terminou, atualize seu status (ex.: `*(Concluída)*`).
- **Descobertas & Ajustes de Contrato:** Se na prática um payload WebSocket, porta, biblioteca ou estrutura de pasta precisou ser diferente do rascunho inicial, atualize o `PLANEJAMENTO.md` (e o `ARQUITETURA.md` se afetar o ecossistema) para que a documentação nunca fique obsoleta em relação ao código real.

#### 2. Atualizando `CORRECOES.md` (Desktop ou Mobile)
- **Itens Corrigidos:** Se você resolveu algum item que estava listado em *Apontamentos Ativos Pendentes*, remova-o dos pendentes, mova um resumo técnico objetivo para o *Histórico Consolidado de Correções Aplicadas*, e **recalcule a tabela do Sumário Executivo** (`[Crítico]`, `[Aviso]`, `[Sugestão]`, Total) + linha de *Status da Validação*.
- **Novas Descobertas de Bugs/Débitos:** Se durante a implementação você descobriu um novo bug, limitação ou débito técnico que ficou pendente (por estar fora do escopo pedido), catalogue-o em *Apontamentos Ativos Pendentes* usando o formato padrão (`Severidade`, `Localização`, `Diagnóstico Técnico da Causa-Raiz`, `Diretriz de Correção`) e atualize os contadores do Sumário Executivo.
- **Novas Regras Preventivas:** Se descobriu uma armadilha técnica importante (ex.: peculiaridade do Android 14+, WebView2 ou Media3) mesmo já tendo contornado no código, adicione uma nota objetiva no *Checklist Preventivo* (Mobile) ou histórico técnico.

#### 3. Atualizando `SUGESTOES.md` (Desktop ou Mobile)
- **Sugestões Implementadas:** Se a tarefa do usuário implementou uma sugestão que estava em aberto no `SUGESTOES.md`, atualize o status dela para concluída ou mova-a para a seção de *Histórico Consolidado* do respectivo `SUGESTOES.md`.
- **Novas Sugestões Descobertas:** Se você identificou oportunidades reais de evolução ligadas ao recurso implementado (que você **não** implementou por respeito ao escopo), adicione-as no eixo temático correspondente do `SUGESTOES.md` com:
  - Título claro
  - `**Prioridade:**` e `**Esforço:**`
  - `**Descrição:**` técnica concisa e contextualizada com os arquivos reais do projeto.

---

## ✅ 4. Checklist Final Antes de Responder ao Usuário

Antes de enviar sua resposta final após qualquer implementação, confirme mentalmente:
- [ ] Consultei os arquivos pertinentes em `docs/` antes de codar?
- [ ] Implementei **apenas** o que o usuário pediu (zero extras não autorizados)?
- [ ] Não li, alterei nem stageei `docs/desktop/anotacoes.md`?
- [ ] Dei check no que foi concluído em `PLANEJAMENTO.md` / `SUGESTOES.md` / `CORRECOES.md`?
- [ ] Registrei novas descobertas técnicas e novas sugestões encontradas durante a implementação?
- [ ] Validei testes, build e `graphify update .`?
- [ ] Na resposta ao usuário, mencionei claramente quais documentos de `docs/` foram consultados e quais foram atualizados (com links `file://`)?
