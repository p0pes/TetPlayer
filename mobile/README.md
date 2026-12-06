# 📱 TetPlayer Mobile (Android Nativo)

> **Status:** Estrutura inicial preparada (`v0.1.0-skeleton`).  
> **Stack Alvo:** Kotlin + Jetpack Compose + AndroidX Media3 (ExoPlayer) + OkHttp WebSocket + NSD (mDNS).

---

## 📂 Estrutura de Diretórios

```text
mobile/
├── README.md
├── gradle/
│   └── wrapper/
└── app/
    └── src/
        ├── main/
        │   ├── res/
        │   │   ├── drawable/
        │   │   ├── values/
        │   │   └── xml/
        │   └── java/com/tetplayer/mobile/
        │       ├── data/          # Modelos, repositórios e persistência local (DataStore/Room)
        │       ├── network/       # Descoberta mDNS (NSD), cliente WebSocket e HTTP stream
        │       ├── service/       # MediaSessionService (Media3/ExoPlayer) e notificações
        │       ├── viewmodel/     # StateFlow / PlayerViewModel sincronizado com Desktop Hub
        │       └── ui/
        │           ├── theme/     # Paleta dark (#0b0c10), 10 temas e tipografia do TetPlayer
        │           ├── components/# AuroraGlow, MotionCover, Scrubber, Visualizer, Badges
        │           └── screens/   # ConnectScreen, NowPlayingScreen, QueueScreen, SettingsScreen
        └── test/
            └── java/com/tetplayer/mobile/  # Testes unitários (ViewModel, Protocolo WS, Parser)
```

---

## 📚 Documentação Relacionada

- **[Planejamento em Etapas (`PLANEJAMENTO.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/PLANEJAMENTO.md)** — Roteiro estruturado fase a fase do zero à release.
- **[Sugestões e Roadmap (`SUGESTOES.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md)** — Diferenciais de UI/UX, áudio e integração Bluetooth/Wi-Fi.
- **[Auditoria e Correções (`CORRECOES.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/CORRECOES.md)** — Checklist preventivo Android/Media3 e registro de correções.
- **[Arquitetura do Ecossistema (`ARQUITETURA.md`)](file:///d:/progrmação/programas/TetPlayer/docs/ARQUITETURA.md)** — Diagrama e protocolo entre Desktop Hub e Mobile Receptor.
