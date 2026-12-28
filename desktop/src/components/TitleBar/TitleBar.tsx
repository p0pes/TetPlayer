import React, { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Minus,
  Copy,
  Square,
  X,
  ArrowDownToDot,
  WifiOff,
  Wifi,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Search,
} from "lucide-react";
import { Playlist, ActiveTab, NowPlayingTab, NowPlayingMediaMode, Album } from "../../types";
import { useNetworkStatus } from "../../services/network";
import { SettingsService } from "../../services/settings";

interface TitleBarProps {
  activeTab: ActiveTab;
  selectedPlaylist: Playlist | null;
  selectedAlbum?: Album | null;
  selectedArtist?: { id?: string; name: string } | null;
  isNowPlayingOpen: boolean;
  nowPlayingTab: NowPlayingTab;
  nowPlayingMediaMode?: NowPlayingMediaMode;
  showLyrics: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  isHeaderScrolled?: boolean;
  onOpenCommandPalette?: () => void;
  onOpenShortcutsHelp?: () => void;
}

export const TitleBar = React.memo(function TitleBar({
  activeTab,
  selectedPlaylist,
  selectedAlbum,
  selectedArtist,
  isNowPlayingOpen,
  nowPlayingTab,
  nowPlayingMediaMode = "music",
  showLyrics,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
  isHeaderScrolled = false,
  onOpenCommandPalette,
  onOpenShortcutsHelp,
}: TitleBarProps) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() =>
    SettingsService.getSetting("sidebarWidth")
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    SettingsService.getSetting("sidebarCollapsed")
  );
  const [effectiveCollapsed, setEffectiveCollapsed] = useState<boolean>(() => {
    const saved = SettingsService.getSetting("sidebarCollapsed");
    if (typeof window !== "undefined" && window.innerWidth > 0 && window.innerWidth < 960) {
      return true;
    }
    return saved;
  });
  const [isVinylAmbientHidden, setIsVinylAmbientHidden] = useState(false);
  const { isOnline, isSimulatedOffline, showRestoredNotice, toggleSimulatedOffline } = useNetworkStatus();

  useEffect(() => {
    const unsub = SettingsService.subscribe((s, key) => {
      if (!key || key === "sidebarWidth") setSidebarWidth(s.sidebarWidth);
      if (!key || key === "sidebarCollapsed") {
        setSidebarCollapsed(s.sidebarCollapsed);
        setEffectiveCollapsed(
          s.sidebarCollapsed ||
            (typeof window !== "undefined" && window.innerWidth > 0 && window.innerWidth < 960)
        );
      }
    });
    const onLiveWidth = (e: Event) => {
      const w = (e as CustomEvent<number>).detail;
      if (typeof w === "number") setSidebarWidth(w);
    };
    const onEffectiveCollapsed = (e: Event) => {
      const c = Boolean((e as CustomEvent<boolean>).detail);
      setEffectiveCollapsed(c);
    };
    const onVinylAmbientHide = (e: Event) => {
      const hidden = Boolean((e as CustomEvent<boolean>).detail);
      setIsVinylAmbientHidden(hidden);
    };
    window.addEventListener("tetplayer:sidebar-live-width", onLiveWidth);
    window.addEventListener("tetplayer:sidebar-effective-collapsed", onEffectiveCollapsed);
    window.addEventListener("tetplayer:vinyl-ambient-hide", onVinylAmbientHide);
    return () => {
      unsub();
      window.removeEventListener("tetplayer:sidebar-live-width", onLiveWidth);
      window.removeEventListener("tetplayer:sidebar-effective-collapsed", onEffectiveCollapsed);
      window.removeEventListener("tetplayer:vinyl-ambient-hide", onVinylAmbientHide);
    };
  }, []);

  useEffect(() => {
    checkMaximizedState();

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const handleResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        checkMaximizedState();
      }, 120);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      if (resizeTimer) clearTimeout(resizeTimer);
    };
  }, []);

  async function checkMaximizedState() {
    try {
      const maximized = await invoke<boolean>("is_window_maximized");
      setIsMaximized(maximized);
    } catch {
      // ignore
    }
  }

  async function handleMinimize() {
    try {
      await invoke("minimize_window");
    } catch (err) {
      console.error("Erro ao minimizar janela:", err);
    }
  }

  async function handleHideToTray() {
    try {
      await invoke("hide_to_tray");
    } catch (err) {
      console.error("Erro ao ocultar na bandeja:", err);
    }
  }

  async function handleToggleMaximize() {
    try {
      const maximized = await invoke<boolean>("toggle_maximize_window");
      setIsMaximized(maximized);
    } catch (err) {
      console.error("Erro ao alternar maximizar/modo janela:", err);
    }
  }

  async function handleClose() {
    try {
      const closeAction = SettingsService.getSetting("closeAction");
      if (closeAction === "tray") {
        await invoke("hide_to_tray");
      } else {
        await invoke("close_window");
      }
    } catch (err) {
      console.error("Erro ao fechar/ocultar aplicação:", err);
      try {
        await invoke("close_window");
      } catch {
        // ignore
      }
    }
  }

  const pendingMaxDragRef = useRef<{ x: number; y: number } | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const isNoDragTarget = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    return Boolean(
      el?.closest("button") ||
      el?.closest("input") ||
      el?.closest("a") ||
      el?.closest("select") ||
      el?.closest("[data-no-drag]")
    );
  };

  async function handleStartDrag(e: React.MouseEvent) {
    if (e.button === 0) {
      if (e.detail > 1) {
        dragCleanupRef.current?.();
        dragCleanupRef.current = null;
        pendingMaxDragRef.current = null;
        return;
      }
      if (isNoDragTarget(e.target)) {
        return;
      }
      if (isMaximized) {
        dragCleanupRef.current?.();
        pendingMaxDragRef.current = { x: e.screenX, y: e.screenY };

        const cleanup = () => {
          window.removeEventListener("mousemove", handleWindowMouseMove);
          window.removeEventListener("mouseup", handleWindowMouseUp);
          window.removeEventListener("blur", handleWindowMouseUp);
          if (dragCleanupRef.current === cleanup) {
            dragCleanupRef.current = null;
          }
        };

        const handleWindowMouseMove = async (ev: MouseEvent) => {
          if (!pendingMaxDragRef.current) {
            cleanup();
            return;
          }
          if ((ev.buttons & 1) === 0) {
            pendingMaxDragRef.current = null;
            cleanup();
            return;
          }
          const dx = Math.abs(ev.screenX - pendingMaxDragRef.current.x);
          const dy = Math.abs(ev.screenY - pendingMaxDragRef.current.y);
          if (dx > 3 || dy > 3) {
            pendingMaxDragRef.current = null;
            cleanup();
            setIsMaximized(false);
            try {
              await invoke("start_drag_window");
            } catch {
              // ignore fallback fora do Tauri
            }
          }
        };

        const handleWindowMouseUp = () => {
          pendingMaxDragRef.current = null;
          cleanup();
        };

        dragCleanupRef.current = cleanup;
        window.addEventListener("mousemove", handleWindowMouseMove);
        window.addEventListener("mouseup", handleWindowMouseUp);
        window.addEventListener("blur", handleWindowMouseUp);
        return;
      }
      try {
        await invoke("start_drag_window");
      } catch {
        // ignore fallback fora do Tauri
      }
    }
  }

  function handleHeaderDoubleClick(e: React.MouseEvent) {
    if (isNoDragTarget(e.target)) return;
    handleToggleMaximize();
  }

  const isCollectionDetailView =
    !isNowPlayingOpen &&
    !showLyrics &&
    activeTab === "library" &&
    Boolean(selectedPlaylist || selectedAlbum || selectedArtist);

  // Evita duplicação de título tanto no topo (Hero visível) quanto ao rolar (StickyCollectionHeader visível — Seção 6.5.B)
  const hideRedundantTitle = false;
  const _unusedHeaderScrolled = isHeaderScrolled;
  void _unusedHeaderScrolled;
  void sidebarCollapsed;

  const breadcrumbText = isNowPlayingOpen
    ? nowPlayingMediaMode === "vinyl"
      ? "Modo Vinil"
      : nowPlayingMediaMode === "video"
        ? "Modo Vídeo"
        : nowPlayingTab === "queue"
          ? "Fila de Reprodução"
          : "Letras Sincronizadas"
    : showLyrics
      ? "Letras Sincronizadas"
      : isCollectionDetailView
        ? "Biblioteca"
        : activeTab === "library"
          ? "Biblioteca"
          : activeTab === "search"
            ? "Busca"
            : "Estatísticas";

  return (
    <header
      onMouseDown={handleStartDrag}
      onDoubleClick={handleHeaderDoubleClick}
      className={`h-10 border-b flex items-center justify-between shrink-0 select-none z-50 cursor-default transition-colors duration-300 ${
        isVinylAmbientHidden
          ? "border-transparent bg-[#07080c]"
          : "border-white/[0.06] bg-[#0b0d13]/85 backdrop-blur-md"
      }`}
    >
      <div
        data-testid="titlebar-content"
        className={`w-full h-full flex items-center justify-between transition-opacity duration-300 ${
          isVinylAmbientHidden ? "opacity-0 pointer-events-none" : "opacity-100"
        }`}
      >
      {/* Esquerda: Logo TetPlayer limpo alinhado dinamicamente à largura da sidebar */}
      <div
        style={{ width: effectiveCollapsed ? 72 : sidebarWidth }}
        className={`flex items-center ${
          effectiveCollapsed ? "justify-center px-2" : "gap-2.5 px-4"
        } shrink-0 h-full border-r border-white/[0.06]`}
      >
        <div className="w-2 h-2 rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent-glow)] pointer-events-none shrink-0" />
        {!effectiveCollapsed && (
          <span className="font-bold text-xs tracking-wide text-white/90 pointer-events-none truncate">
            TetPlayer
          </span>
        )}
      </div>

      {/* Centro: Navegação Histórico + Contexto Conciso */}
      <div className="flex-1 flex items-center px-3 h-full min-w-0 overflow-hidden gap-2">
        <div data-no-drag className="flex items-center gap-0.5 shrink-0 pointer-events-auto">
          <button
            type="button"
            data-no-drag
            onClick={onGoBack}
            disabled={!canGoBack}
            title="Voltar (Alt+← / Mouse 4)"
            aria-label="Voltar para a tela anterior"
            className={`p-1 rounded-md transition-[color,background-color,transform] cursor-pointer ${canGoBack
                ? "text-[#8c91a4] hover:text-white hover:bg-white/[0.08] active:scale-95"
                : "text-[#8c91a4]/20 cursor-not-allowed"
              }`}
          >
            <ChevronLeft className="w-4 h-4 pointer-events-none" />
          </button>
          <button
            type="button"
            data-no-drag
            onClick={onGoForward}
            disabled={!canGoForward}
            title="Avançar (Alt+→ / Mouse 5)"
            aria-label="Avançar para a próxima tela"
            className={`p-1 rounded-md transition-[color,background-color,transform] cursor-pointer ${canGoForward
                ? "text-[#8c91a4] hover:text-white hover:bg-white/[0.08] active:scale-95"
                : "text-[#8c91a4]/20 cursor-not-allowed"
              }`}
          >
            <ChevronRight className="w-4 h-4 pointer-events-none" />
          </button>
        </div>

        <span
          key={breadcrumbText}
          className={`text-xs font-medium text-[#8c91a4] truncate transition-opacity duration-200 inline-block pointer-events-none ${hideRedundantTitle ? "opacity-0" : "opacity-100 animate-breadcrumb-fade"
            }`}
        >
          {breadcrumbText}
        </span>
      </div>

      {/* Direita: Atalho Command Palette (Ctrl+K) + Indicador Compacto de Rede + Controles de Janela */}
      <div className="flex items-center h-full shrink-0">
        {onOpenCommandPalette && (
          <button
            type="button"
            data-no-drag
            onClick={onOpenCommandPalette}
            title="Paleta de Comandos e Busca Rápida (Ctrl+K)"
            aria-label="Abrir paleta de comandos rápidos"
            className="hidden sm:inline-flex items-center gap-2 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] hover:border-[var(--accent-border)] text-[#8c91a4] hover:text-white px-2.5 py-1 rounded-lg text-[11px] font-medium mr-2 transition-colors cursor-pointer"
          >
            <Search className="w-3 h-3 text-[var(--accent-text)]" />
            <span>Ir para...</span>
            <kbd className="text-[10px] font-mono text-[#63697e] bg-black/30 px-1 rounded border border-white/[0.05]">
              Ctrl+K
            </kbd>
          </button>
        )}
        {onOpenShortcutsHelp && (
          <button
            type="button"
            data-no-drag
            onClick={onOpenShortcutsHelp}
            title="Guia de Atalhos de Teclado (?)"
            aria-label="Abrir guia de atalhos de teclado"
            className="hidden sm:inline-flex items-center justify-center w-7 h-6 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-[#8c91a4] hover:text-white mr-2 transition-colors cursor-pointer"
          >
            <CircleHelp className="w-3.5 h-3.5" />
          </button>
        )}
        {import.meta.env.DEV && !isOnline && isSimulatedOffline && (
          <button
            data-no-drag
            onClick={toggleSimulatedOffline}
            title="Dev: Conexão cortada para testes offline. Clique para RESTABELECER a conexão com a internet (Ctrl+Alt+O)."
            className="inline-flex items-center gap-1.5 bg-amber-500/15 text-amber-300 border border-amber-500/35 hover:bg-amber-500/25 px-2.5 py-0.5 rounded-full text-[11px] font-semibold mr-2 transition-colors cursor-pointer"
          >
            <WifiOff className="w-3 h-3 text-amber-400" />
            <span>Dev: Offline</span>
          </button>
        )}
        {!isOnline && !isSimulatedOffline && (
          <span
            data-no-drag
            role="status"
            aria-live="polite"
            title="Modo offline (sem conexão com a internet) — Exibindo apenas playlists e álbuns disponíveis offline"
            className="inline-flex items-center gap-1.5 bg-amber-950/70 text-amber-300 border border-amber-700/40 px-2.5 py-0.5 rounded-full text-[11px] font-medium mr-2.5"
          >
            <WifiOff className="w-3 h-3" />
            <span>Offline</span>
          </span>
        )}
        {import.meta.env.DEV && isOnline && (
          <button
            data-no-drag
            onClick={toggleSimulatedOffline}
            title="Dev: Cortar conexão da aplicação para testar reprodução e cache offline (Ctrl+Alt+O)"
            className="hidden sm:inline-flex items-center gap-1.5 bg-white/[0.03] hover:bg-white/[0.07] text-[#71778c] hover:text-white border border-white/[0.06] px-2 py-0.5 rounded-md text-[10px] font-mono mr-2 transition-colors cursor-pointer"
          >
            <Wifi className="w-2.5 h-2.5 text-emerald-400/80" />
            <span>Dev</span>
          </button>
        )}
        {isOnline && showRestoredNotice && (
          <span
            data-no-drag
            title="Conexão com a internet restaurada"
            className="inline-flex items-center gap-1.5 bg-emerald-950/70 text-emerald-300 border border-emerald-800/50 px-2.5 py-0.5 rounded-full text-[11px] font-medium mr-2.5 transition-colors"
          >
            <Wifi className="w-3 h-3" />
            <span>Online</span>
          </span>
        )}

        {/* Controles Nativos da Janela (Bandeja, Minimizar, Maximizar/Restaurar, Fechar) */}
        <div data-no-drag className="flex items-center h-full">
          <button
            onClick={handleHideToTray}
            title="Minimizar para a Bandeja do Windows (System Tray)"
            aria-label="Minimizar para bandeja"
            className="w-10 h-full flex items-center justify-center text-[#8c91a4] hover:text-amber-400 hover:bg-[#1f232e] transition-colors cursor-pointer"
          >
            <ArrowDownToDot className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleMinimize}
            title="Minimizar"
            aria-label="Minimizar"
            className="w-11 h-full flex items-center justify-center text-[#8c91a4] hover:text-white hover:bg-[#1f232e] transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleToggleMaximize}
            title={isMaximized ? "Restaurar (Modo Janela)" : "Maximizar"}
            aria-label={isMaximized ? "Restaurar" : "Maximizar"}
            className="w-12 h-full flex items-center justify-center text-[#8c91a4] hover:text-white hover:bg-[#1f232e] transition-colors cursor-pointer"
          >
            {isMaximized ? (
              <Copy className="w-3 h-3" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>

          <button
            onClick={handleClose}
            title="Fechar"
            aria-label="Fechar"
            className="w-12 h-full flex items-center justify-center text-[#8c91a4] hover:text-white hover:bg-[#e81123] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      </div>
    </header>
  );
});
