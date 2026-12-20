# 🌍 Guia de Pesquisa Profunda de Mercado — TetPlayer (`sugestoes-auditor`)

Este manual define exatamente **onde**, **como** e **o que** pesquisar na internet durante a **Fase 2** da skill `sugestoes-auditor`, com fontes específicas para **Mobile** e **Desktop**.

---

## 🎯 1. Metodologia de Pesquisa (Obrigatória)

Em toda execução da skill, realize **6 a 10 buscas focadas via `search_web`** cobrindo obrigatoriamente **4 categorias de sinal**:

1. **Dores Reais (Reviews 1★–3★ & Reclamações Recorrentes):** o que faz usuários abandonarem ou xingarem Spotify, YouTube Music, Apple Music e apps alternativos hoje.
2. **Recursos Mais Pedidos (Feature Requests com mais upvotes/👍):** o que a comunidade pede há anos e os gigantes ignoram (ou cobram caro).
3. **Referências de Excelência em UI/UX & Capricho (Reviews 5★ & Design):** micro-interações, animações leves, organização de biblioteca, tipografia e ergonomia mais elogiadas.
4. **Diferenciais de Nicho Alinhados ao TetPlayer:** audiófilos (DSP, ReplayGain, EQ, lossless/Opus, bit-perfect, AutoEQ), colecionadores de bibliotecas grandes (`1.000+` faixas) e ouvintes de J-Pop / Vocaloid / K-Pop / Anime (letras, romaji, tradução, MV ↔ áudio).

> [!IMPORTANT]
> Sempre inclua o ano atual ou o ano anterior nas queries (ex.: `2025`, `2026`) para evitar reciclar reclamações antigas de 2019 que já não refletem o estado atual dos concorrentes.

---

## 📱 2. Mapa de Fontes — Alvo `mobile` (Android / Ecossistema Mobile)

### 2.1 Google Play Store (Reviews e Diferenciais Android)
Concorrentes e benchmarks obrigatórios:
- **Streaming:** YouTube Music, Spotify, Apple Music (Android), Tidal, Deezer, Qobuz.
- **Players Locais / Audiófilos:** Poweramp, Musicolet, Oto Music, Symfonium, Plexamp, GoneMAD, USB Audio Player PRO (UAPP), Neutron, Salt Player.

**Exemplos de queries `search_web`:**
- `"YouTube Music" android app reviews complaints missing features 2025 OR 2026`
- `site:play.google.com "Poweramp" OR "Musicolet" OR "Oto Music" OR "Symfonium" music player best features`
- `"Symfonium" OR "Poweramp" OR "Musicolet" UX features users love reddit`

### 2.2 Apple App Store (Referência Máxima de Polimento Visual & Micro-Interações)
Mesmo o TetPlayer Mobile sendo Android (Jetpack Compose), a **App Store** é a maior vitrine de polimento visual, física de gestos e tipografia musical:
- **Apps referência:** Apple Music (iOS 18 / 26 Liquid Glass, Sing, Motion Art), **Marvis Pro** (customização de biblioteca e regras inteligentes), **Soor**, **Plexamp iOS**, **Doppler**, **Demus**, **Prism Music**.

**Exemplos de queries `search_web`:**
- `"Apple Music" iOS UI UX best features liquid glass lyrics now playing 2025 OR 2026`
- `"Marvis Pro" OR "Soor" OR "Plexamp" app store music player UX features people love`
- `site:apps.apple.com music player client lyrics queue gestures reviews`

### 2.3 Outras Lojas & Ecossistemas FOSS (F-Droid, IzzyOnDroid, Obtainium, GitHub)
Clientes open-source de YouTube Music e players modernos são fonte direta de features que o público do TetPlayer realmente valoriza:
- **Repositórios chave:** **Metrolist**, **SimpMusic**, **OuterTune**, **Namida**, **Kreate / RiMusic**, **Harmony Music**, **Bloomee**, **InnerTune**, **Convx**, **Echo**, **Gramophone**.

**Exemplos de queries `search_web`:**
- `site:github.com "Metrolist" OR "SimpMusic" OR "OuterTune" OR "Namida" feature request OR enhancements`
- `"F-Droid" OR "fossdroid" best YouTube Music client android features 2025 OR 2026`
- `"Namida" OR "Metrolist" OR "OuterTune" UI UX complaints missing features reddit`

### 2.4 Reddit & Comunidades Mobile
Subreddits prioritários:
- `r/YoutubeMusic`, `r/truespotify`, `r/AppleMusic`, `r/androidapps`, `r/fossdroid`, `r/headphones`, `r/audiophile`, `r/musichoarder`, `r/UI_Design`, `r/userexperience`, `r/MaterialYou`.

**Exemplos de queries `search_web`:**
- `site:reddit.com/r/YoutubeMusic missing features OR UI complaints OR wish list 2025 OR 2026`
- `site:reddit.com/r/androidapps best music player UI UX features 2025 OR 2026`
- `site:reddit.com/r/truespotify OR site:reddit.com/r/AppleMusic best UI micro-interactions queue lyrics`

---

## 💻 3. Mapa de Fontes — Alvo `desktop` (Windows / Tauri v2)

### 3.1 Reddit (Principal Fonte de Dores & Desejos no PC)
Subreddits prioritários:
- `r/YoutubeMusic`, `r/truespotify`, `r/AppleMusic`, `r/audiophile`, `r/musichoarder`, `r/Windows11`, `r/plexamp`, `r/foobar2000`, `r/roonlabs`, `r/software`, `r/UI_Design`, `r/selfhosted`.

**Exemplos de queries `search_web`:**
- `site:reddit.com/r/YoutubeMusic desktop app missing features OR UI improvements 2025 OR 2026`
- `site:reddit.com/r/truespotify desktop UI complaints OR best spicetify extensions 2025 OR 2026`
- `site:reddit.com/r/audiophile OR site:reddit.com/r/musichoarder best Windows music player features 2025 OR 2026`
- `site:reddit.com/r/plexamp OR site:reddit.com/r/roonlabs favorite features desktop`

### 3.2 GitHub Issues, Discussions & Ecossistema de Plugins Desktop
Os plugins mais instalados de clientes desktop mostram **exatamente** o que falta nativamente nos apps oficiais:
- **YouTube Music Desktop:** `th-ch/youtube-music` (Pear Desktop — lista de plugins mais usados), `ytmdesktop/ytmdesktop`.
- **Apple Music / Spotify Mods:** `CiderCollective/Cider` (Cider 2), `spicetify/cli` & **Spicetify Marketplace** (extensões/temas mais populares).
- **Players Desktop Modernos & Audiófilos:** **Feishin**, **MusicBee**, **Foobar2000**, **Plexamp Desktop**, **Roon**, **Tauon Music Box**, **Dopamine**, **Harmonoid**, **Spotube**, **Nuclear**.

**Exemplos de queries `search_web`:**
- `site:github.com "th-ch/youtube-music" OR "pear-desktop" most popular plugins OR feature request`
- `site:github.com "spicetify" most popular extensions OR custom apps 2025 OR 2026`
- `"Cider 2" OR "Feishin" OR "MusicBee" OR "Plexamp" desktop best UI UX features`

### 3.3 Microsoft Store, Mac App Store & Outras Plataformas Relevantes
- **Microsoft Store & Mac App Store:** reviews recentes de Spotify Windows, Apple Music Windows, Tidal Desktop, Cider, MusicBee, Foobar2000, Dopamine.
- **Outras plataformas de alto sinal:** **Hacker News** (`news.ycombinator.com`), **Product Hunt**, **AlternativeTo**, **Head-Fi**, **Audio Science Review (ASR)**, **Hydrogenaudio** e discussões de UX design (Dribbble / Mobbin / Nielsen Norman Group para padrões de player desktop).

**Exemplos de queries `search_web`:**
- `site:news.ycombinator.com desktop music player lightweight features OR YouTube Music client`
- `"Apple Music" Windows Microsoft Store reviews complaints OR missing features 2025 OR 2026`
- `site:alternativeto.net "YouTube Music" desktop client best features`
- `"MusicBee" OR "Foobar2000" OR "Roon" features modern streaming apps lack`

---

## 🧪 4. Matriz de Filtragem — O Que Entra vs. O Que é Descartado

Antes de propor qualquer item encontrado na internet para o `SUGESTOES.md`, passe-o por este filtro de 4 perguntas:

| Critério | ✅ Aprovar se... | ❌ Descartar se... |
| :--- | :--- | :--- |
| **Aderência ao DNA TetPlayer** | Melhora velocidade, leveza, qualidade de áudio, controle da biblioteca, letras, ergonomia ou estética dark limpa | Introduz bloat social (comentários, feeds, stories, reels), podcasts intrusivos ou animações pesadas que degradam FPS/bateria |
| **Viabilidade Técnica Real** | Executável com Tauri v2/Rust/React/Web Audio (Desktop) ou Kotlin/Compose/Media3/InnerTube (Mobile) sem depender de APIs privadas bloqueadas ou DRM quebrado | Exige acesso exclusivo pago de terceiros sem alternativa real ou viola a arquitetura/segurança do projeto |
| **Novidade (Zero Duplicação)** | Ainda não existe no código atual nem está descrito no `SUGESTOES.md` (ou representa uma evolução claramente nova de um item existente) | Já está implementado (nesse caso, marque o existente como concluído!) ou apenas repete com outras palavras um item aberto |
| **Evidência Concreta** | Possui origem real identificável (ex.: *"Reclamação recorrente em `r/YoutubeMusic` e reviews 2★ na Google Play"*, *"Plugin mais instalado do Pear Desktop / Spicetify"*) | É genérico/vago (*"melhorar o design"*, *"adicionar IA"*) sem dor concreta nem especificação acionável |
