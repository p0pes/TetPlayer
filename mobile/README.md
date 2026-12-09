# 📱 TetPlayer Mobile (Android Nativo)

> **Status:** Player Híbrido 100% Independente + PC Sync com UI Flagship e Build R8 (`v0.5.0-r8`).  
> **Stack:** Kotlin 2.0 + Jetpack Compose + AndroidX Media3 (ExoPlayer) + InnerTube Client + Android Keystore (`AES-256-GCM`) + OkHttp WebSocket + NSD (mDNS) / UDP Discovery.
> **APK Debug Gerado:** `mobile/tetplayer-mobile-debug.apk`

---

## 🧪 Como Testar Manualmente

### Modo 1 — 100% Independente (Sem precisar do PC ligado)
1. Instale o arquivo `mobile/tetplayer-mobile-debug.apk` no celular Android (ou via `adb install -r mobile/tetplayer-mobile-debug.apk`).
2. Abra o **TetPlayer**: você já cairá diretamente na aba **Início** com recomendações e Supermix, podendo usar **Buscar** (músicas e álbuns), **Biblioteca** (Playlists, Álbuns, Curtidas e Downloads Offline), **Rádio Infinita**, **Letras Sincronizadas** e **Downloads Offline** para ouvir no 4G/5G ou sem internet.
3. *(Opcional)* Toque em **Entrar** no topo para conectar sua conta Google/YouTube Music (sessão protegida por criptografia `AES-256-GCM` no Android Keystore).

### Modo 2 — PC Sync (Conectado ao TetPlayer Desktop via Wi-Fi)
1. **Inicie o TetPlayer Desktop no PC:**
   ```powershell
   npm run tauri dev --prefix desktop
   ```
2. No celular, toque na 4ª aba inferior (**`PC Sync`**).
3. No Desktop, clique no ícone de **Celular (`Smartphone`)** no canto inferior direito da `PlayerBar` para ver o **QR Code**, **IP:Porta** e o **Código de 6 caracteres**, e conecte em 1 toque na mesma rede Wi-Fi!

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
        │       ├── auth/          # Login Google WebView + Android Keystore (AES-256-GCM)
        │       ├── data/          # Modelos @Immutable, parser LRC e OfflineDownloadsManager
        │       ├── network/       # InnerTubeClient Kotlin, LRCLIB, mDNS/UDP e coordenador híbrido
        │       ├── service/       # MediaSessionService (Media3/ExoPlayer: file:// + https:// + http://)
        │       ├── viewmodel/     # StateFlow / PlayerViewModel (Catálogo Standalone + PC Hub)
        │       └── ui/
        │           ├── theme/     # Paleta dark (#0b0c10), 10 temas + Camaleão e tipografia
        │           ├── components/# AuroraGlow, MotionCover, MiniPlayerBar, TrackListItem, Login/Lyrics
        │           └── screens/   # Home, Search, Library, CollectionDetail, NowPlaying, ConnectScreen
        └── test/
            └── java/com/tetplayer/mobile/  # Testes unitários (ViewModel, Protocolo WS, Parser)
```

---

## 📚 Documentação Relacionada

- **[Planejamento em Etapas (`PLANEJAMENTO.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/PLANEJAMENTO.md)** — Roteiro estruturado fase a fase do zero à release.
- **[Sugestões e Roadmap (`SUGESTOES.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/SUGESTOES.md)** — Diferenciais de UI/UX, áudio e integração Bluetooth/Wi-Fi.
- **[Auditoria e Correções (`CORRECOES.md`)](file:///d:/progrmação/programas/TetPlayer/docs/mobile/CORRECOES.md)** — Checklist preventivo Android/Media3 e registro de correções.
- **[Arquitetura do Ecossistema (`ARQUITETURA.md`)](file:///d:/progrmação/programas/TetPlayer/docs/ARQUITETURA.md)** — Diagrama e protocolo entre Desktop Hub e Mobile Receptor.
