# 🛠️ Relatório de Auditoria Técnica & Plano de Correções — TetPlayer Mobile

> **Escopo do Documento:** Registro técnico oficial do **TetPlayer Mobile** (Android Nativo em Kotlin + Jetpack Compose + AndroidX Media3/ExoPlayer + OkHttp WebSocket).  
> **Situação Atual:** Projeto em fase de preparação estrutural (`v0.1.0-skeleton`). Nenhum código Kotlin foi auditado ainda; este documento estabelece o **Checklist Preventivo de Qualidade** e o registro mestre para todas as auditorias a partir da Fase 1.

---

## 📑 Índice Navegável

1. [Sumário Executivo](#1-sumário-executivo)
2. [Apontamentos Ativos Pendentes](#2-apontamentos-ativos-pendentes)
3. [Checklist Preventivo de Engenharia Android / Media3 (Regras de Ouro)](#3-checklist-preventivo-de-engenharia-android--media3-regras-de-ouro)
4. [Histórico Consolidado de Correções Aplicadas](#4-histórico-consolidado-de-correções-aplicadas)

---

## 1. Sumário Executivo

| Severidade | Pendentes Ativos | Resolvidos Consolidados | Observação |
| :--- | :---: | :---: | :--- |
| 🔴 **`[Crítico]`** | **0** | **0** | Aguardando início da implementação da Fase 1 |
| 🟡 **`[Aviso]`** | **0** | **0** | — |
| 🔵 **`[Sugestão]`** | **0** | **0** | — |
| **Total** | **0** | **0** | 🟢 **Estrutura inicial preparada** |

---

## 2. Apontamentos Ativos Pendentes

> *Nenhum apontamento ativo no momento. Toda bug, race condition, memory leak, falha de ciclo de vida Android ou regressão visual detectada durante o desenvolvimento deverá ser catalogada aqui seguindo o padrão `[Crítico]` / `[Aviso]` / `[Sugestão]`.*

---

## 3. Checklist Preventivo de Engenharia Android / Media3 (Regras de Ouro)

Antes de encerrar qualquer etapa do `PLANEJAMENTO.md`, validar os pontos críticos específicos de Android:

1. **Ciclo de Vida e Memory Leaks:**
   - Liberar `ExoPlayer.release()`, `MediaSession.release()` e `NsdManager.unregisterService/stopServiceDiscovery` em `onDestroy()`.
   - Nunca guardar referência de `Activity`/`Context` de UI dentro de `ViewModel` ou singletons de rede.
   - Coletar `StateFlow` na UI sempre com `collectAsStateWithLifecycle()`.
2. **Isolamento de Alta Frequência (60/120 FPS em Compose):**
   - O avanço de `positionMs` do player **jamais** deve recompor `NowPlayingScreen` inteira; isolar em um composable folha (`PlaybackScrubber`) ou usar `Modifier.graphicsLayer {}` com lambda.
3. **Segundo Plano, Bluetooth e Doze Mode:**
   - Usar `FOREGROUND_SERVICE_MEDIA_PLAYBACK` declarado corretamente no `AndroidManifest.xml` (Android 14+ exige `foregroundServiceType="mediaPlayback"`).
   - Tratar `ACTION_AUDIO_BECOMING_NOISY` pausando a reprodução quando o fone Bluetooth desconectar.
   - Configurar `setWakeMode(C.WAKE_MODE_NETWORK)` e `setHandleAudioBecomingNoisy(true)` no `ExoPlayer`.
4. **Resiliência de Rede Local (WebSocket + HTTP Stream):**
   - Token efêmero obrigatório em `/ws` e `/stream/{videoId}` (nunca expor streams sem autenticação local na sub-rede).
   - Cancelar timers/coroutines de heartbeat e reconexão ao desconectar manualmente.
   - Permitir tráfego cleartext (`usesCleartextTraffic` ou `network_security_config.xml`) restrito apenas à rede local / IPs privados RFC1918.

---

## 4. Histórico Consolidado de Correções Aplicadas

> *As correções concluídas em cada fase serão movidas para esta seção após validação com `./gradlew test` e `./gradlew lint`.*
