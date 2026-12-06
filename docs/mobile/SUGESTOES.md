# 🚀 TetPlayer Mobile — Roadmap de Experiência, Diferenciais & Sugestões

> **Escopo do Documento:** Catálogo de funcionalidades futuras, diferenciais de ergonomia móvel, recursos audiófilos no Android e integrações inteligentes com o **TetPlayer Desktop Hub**, preservando a leveza e a identidade visual dark do ecossistema.

---

## 📑 Índice Navegável

1. [Visão de Produto Mobile](#1-visão-de-produto-mobile)
2. [Eixo 1: Conexão Inteligente & Automação Wi-Fi / Bluetooth](#eixo-1-conexão-inteligente--automação-wi-fi--bluetooth)
3. [Eixo 2: Experiência Visual & Identidade TetPlayer no Celular](#eixo-2-experiência-visual--identidade-tetplayer-no-celular)
4. [Eixo 3: Áudio Avançado no Android (Media3 + DSP)](#eixo-3-áudio-avançado-no-android-media3--dsp)
5. [Eixo 4: Ergonomia, Lockscreen, Widgets & Controle Remoto](#eixo-4-ergonomia-lockscreen-widgets--controle-remoto)
6. [Eixo 5: Modo Offline & Independência Parcial do PC](#eixo-5-modo-offline--independência-parcial-do-pc)

---

## 1. Visão de Produto Mobile

O **TetPlayer Mobile** nasce como o **receptor Bluetooth definitivo de alta fidelidade** para o Desktop Hub, mas pode evoluir para oferecer recursos únicos de smartphone sem perder a filosofia *clean, simples e leve*.

---

## Eixo 1: Conexão Inteligente & Automação Wi-Fi / Bluetooth

### 1.1 Auto-Conexão ao Detectar o Fone Bluetooth em Casa
* **Prioridade:** `[Alta]` | **Esforço:** `[Médio]`
* **Descrição:** Quando o smartphone conectar a um fone Bluetooth cadastrado pelo usuário e estiver no Wi-Fi residencial onde o Desktop Hub responde via mDNS, exibir uma notificação rápida *"Conectar ao TetPlayer PC?"* ou reconectar automaticamente em segundo plano.

### 1.2 Handover Instantâneo (`PC ↔ Celular` sem Corte)
* **Prioridade:** `[Alta]` | **Esforço:** `[Médio]`
* **Descrição:** Botão de 1 toque para transferir a música em andamento do alto-falante do PC para o fone no celular (e vice-versa) preservando o milissegundo exato da reprodução (`positionMs`) e a fila completa.

### 1.3 Modo "Apenas Controle Remoto" (Sem Áudio no Celular)
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo]`
* **Descrição:** Permitir usar o celular apenas como controle remoto na mão enquanto o som continua saindo pelas caixas do PC — ideal quando se está longe da mesa.

---

## Eixo 2: Experiência Visual & Identidade TetPlayer no Celular

### 2.1 Motion Cover 3D Reativa ao Giroscópio (`SensorManager`)
* **Prioridade:** `[Média]` | **Esforço:** `[Baixo]`
* **Descrição:** No Desktop a capa reage ao ponteiro do mouse; no Mobile, aplicar inclinação sutil (`±4°`) via `TYPE_ROTATION_VECTOR` com filtro passa-baixa e limite de FPS para dar profundidade viva sem gastar bateria.

### 2.2 Sincronização Automática dos 10 Temas + Modo Camaleão + OLED Abyss
* **Prioridade:** `[Alta]` | **Esforço:** `[Baixo]`
* **Descrição:** Herdando o tema ativo do Desktop via `SYNC_STATE` (com opção de sobrescrever localmente) e oferecendo **OLED Abyss (`#000000` puro)** para telas AMOLED de smartphones, economizando bateria e destacando o Aurora Glow.

### 2.3 Visualizador Harmônico Nativo na Tela Now Playing
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Replicar os estilos `bars`, `blocks`, `gradient`, `pulse` e `wave` em `Canvas` do Jetpack Compose usando `Visualizer` do Android ou dados leves de envelope.

---

## Eixo 3: Áudio Avançado no Android (Media3 + DSP)

### 3.1 Equalizador Nativo (`DynamicsProcessing` API 28+)
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Equalizador de 10 bandas ligado ao `audioSessionId` do ExoPlayer, com perfis salvos por modelo de fone Bluetooth conectado!

### 3.2 Sleep Timer (Desligar Sozinho)
* **Prioridade:** `[Alta]` | **Esforço:** `[Baixo]`
* **Descrição:** Temporizador de 15, 30, 45, 60 min ou *"Ao fim desta faixa"* com fade-out suave de volume nos últimos 10 segundos.

---

## Eixo 4: Ergonomia, Lockscreen, Widgets & Controle Remoto

### 4.1 Letras Sincronizadas & Modo Karaokê no Celular
* **Prioridade:** `[Média]` | **Esforço:** `[Médio]`
* **Descrição:** Receber o payload de letras sincronizadas já buscado pelo Desktop Hub, permitindo acompanhar e clicar em qualquer estrofe para fazer seek remoto.

### 4.2 Widget de Tela Inicial (Glance / Jetpack Compose)
* **Prioridade:** `[Baixa]` | **Esforço:** `[Médio]`
* **Descrição:** Widget minimalista `4x1` / `4x2` com capa arredondada, título, artista, botão Play/Pause e badge de status da conexão com o PC.

### 4.3 Navegação por Gestos na Capa
* **Prioridade:** `[Alta]` | **Esforço:** `[Baixo]`
* **Descrição:** Deslizar a capa para esquerda/direita para avançar/voltar faixa e deslizar para baixo para recolher a tela Now Playing.

---

## Eixo 5: Modo Offline & Independência Parcial do PC

### 5.1 Sincronização Seletiva de Playlists Offline (PC → Celular)
* **Prioridade:** `[Futuro / v1.2+]` | **Esforço:** `[Alto]`
* **Descrição:** Transferir via HTTP local faixas já baixadas no cache offline do Desktop para o armazenamento interno do celular, permitindo continuar ouvindo mesmo ao sair de casa sem Wi-Fi.
