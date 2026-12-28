import { useEffect, useRef } from "react";
import { NowPlayingTab, RepeatMode } from "../types";
import { NetworkService } from "../services/network";
import { triggerShortcutOsd } from "../services/osd";
import { SettingsService } from "../services/settings";
import { matchesShortcut } from "../services/shortcuts";

interface UseKeyboardShortcutsProps {
  togglePlayPause: () => void;
  handleNextTrack: () => void;
  handlePrevTrack: () => void;
  seekTo: (seconds: number) => void;
  currentTime: number;
  changeVolume: (volume: number) => void;
  volume: number;
  isMuted?: boolean;
  toggleMute: () => void;
  isShuffle?: boolean;
  toggleShuffle: () => void;
  repeatMode?: RepeatMode;
  cycleRepeatMode: () => void;
  isMiniPlayer?: boolean;
  toggleMiniPlayer: () => void;
  isNowPlayingOpen: boolean;
  nowPlayingTab: NowPlayingTab;
  isVinylMode?: boolean;
  toggleNowPlaying: () => void;
  openNowPlaying: (tab: NowPlayingTab) => void;
  closeNowPlaying: () => void;
}

export function useKeyboardShortcuts({
  togglePlayPause,
  handleNextTrack,
  handlePrevTrack,
  seekTo,
  currentTime,
  changeVolume,
  volume,
  isMuted = false,
  toggleMute,
  isShuffle = false,
  toggleShuffle,
  repeatMode = "off",
  cycleRepeatMode,
  isMiniPlayer = false,
  toggleMiniPlayer,
  isNowPlayingOpen,
  nowPlayingTab,
  isVinylMode = false,
  toggleNowPlaying,
  openNowPlaying,
  closeNowPlaying,
}: UseKeyboardShortcutsProps) {
  const stateAndHandlersRef = useRef({
    togglePlayPause,
    handleNextTrack,
    handlePrevTrack,
    seekTo,
    currentTime,
    changeVolume,
    volume,
    isMuted,
    toggleMute,
    isShuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    isMiniPlayer,
    toggleMiniPlayer,
    isNowPlayingOpen,
    nowPlayingTab,
    isVinylMode,
    toggleNowPlaying,
    openNowPlaying,
    closeNowPlaying,
  });

  stateAndHandlersRef.current = {
    togglePlayPause,
    handleNextTrack,
    handlePrevTrack,
    seekTo,
    currentTime,
    changeVolume,
    volume,
    isMuted,
    toggleMute,
    isShuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    isMiniPlayer,
    toggleMiniPlayer,
    isNowPlayingOpen,
    nowPlayingTab,
    isVinylMode,
    toggleNowPlaying,
    openNowPlaying,
    closeNowPlaying,
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      // Se o usuário estiver gravando um novo atalho no SettingsModal, ignora disparos globais
      if (typeof document !== "undefined" && document.querySelector("[data-recording-shortcut='true']")) {
        return;
      }

      // Atalho de Desenvolvedor (Develop Only): Ctrl + Alt + O para alternar simulação offline
      if (import.meta.env.DEV && (e.ctrlKey || e.metaKey) && e.altKey && e.code === "KeyO") {
        e.preventDefault();
        NetworkService.toggleSimulatedOffline();
        return;
      }

      const customShortcuts = SettingsService.getSetting("customShortcuts");
      const h = stateAndHandlersRef.current;
      const hasOpenDialog =
        typeof document !== "undefined" && Boolean(document.querySelector('[role="dialog"]'));
      const hasOpenOverlayMenu =
        typeof document !== "undefined" &&
        Boolean(
          document.querySelector(
            '[data-context-menu="true"], [role="menu"], [role="listbox"]'
          )
        );

      // Nunca intercepta Alt+Espaço (menu nativo da janela no Windows — CORRECOES #01)
      if (e.altKey && e.code === "Space") {
        return;
      }

      // Atalhos globais de navegação/modais (bloqueados quando no Mini Player — CORRECOES #01)
      if (!h.isMiniPlayer && matchesShortcut(e, "openCommandPalette", customShortcuts)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("tetplayer:toggle-command-palette"));
        return;
      }

      if (!h.isMiniPlayer && matchesShortcut(e, "openSettings", customShortcuts)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("tetplayer:toggle-settings"));
        return;
      }

      if (!h.isMiniPlayer && !hasOpenDialog && matchesShortcut(e, "openShortcutsHelp", customShortcuts)) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("tetplayer:toggle-shortcuts-help"));
        return;
      }

      // Quando há modal aberto (ex.: Settings, CommandPalette, Cheatsheet), não dispara atalhos de mídia de 1 tecla
      if (hasOpenDialog) {
        return;
      }

      if (matchesShortcut(e, "toggleSidebar", customShortcuts)) {
        e.preventDefault();
        const nextCollapsed = !SettingsService.getSetting("sidebarCollapsed");
        SettingsService.updateSetting("sidebarCollapsed", nextCollapsed);
        triggerShortcutOsd({
          icon: "sidebar",
          label: nextCollapsed ? "Barra Lateral Compacta" : "Barra Lateral Expandida",
        });
        return;
      }

      if (matchesShortcut(e, "toggleMiniPlayer", customShortcuts)) {
        e.preventDefault();
        h.toggleMiniPlayer();
        return;
      }

      const isTauriRuntime = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

      // Teclas físicas de mídia do teclado
      if (e.code === "MediaPlayPause") {
        if (!isTauriRuntime) {
          e.preventDefault();
          h.togglePlayPause();
        }
        return;
      }
      if (e.code === "MediaTrackNext") {
        if (!isTauriRuntime) {
          e.preventDefault();
          h.handleNextTrack();
        }
        return;
      }
      if (e.code === "MediaTrackPrevious") {
        if (!isTauriRuntime) {
          e.preventDefault();
          h.handlePrevTrack();
        }
        return;
      }

      if (matchesShortcut(e, "toggleDrawer", customShortcuts)) {
        e.preventDefault();
        h.toggleNowPlaying();
        return;
      }

      if (matchesShortcut(e, "playPause", customShortcuts)) {
        // Não intercepta Espaço se o foco estiver explicitamente em um elemento interativo focado (CORRECOES #01)
        if (
          e.code === "Space" &&
          target &&
          (target.tagName === "BUTTON" ||
            target.tagName === "A" ||
            target.tagName === "SUMMARY" ||
            Boolean(
              target.closest(
                'button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="option"]'
              )
            ))
        ) {
          return;
        }
        e.preventDefault();
        h.togglePlayPause();
        return;
      }

      if (matchesShortcut(e, "nextTrack", customShortcuts)) {
        e.preventDefault();
        h.handleNextTrack();
        return;
      }

      if (matchesShortcut(e, "prevTrack", customShortcuts)) {
        e.preventDefault();
        h.handlePrevTrack();
        return;
      }

      if (matchesShortcut(e, "seekBackward", customShortcuts)) {
        if (e.altKey) return;
        e.preventDefault();
        h.seekTo(h.currentTime - 5);
        return;
      }

      if (matchesShortcut(e, "seekForward", customShortcuts)) {
        if (e.altKey) return;
        e.preventDefault();
        h.seekTo(h.currentTime + 5);
        return;
      }

      if (matchesShortcut(e, "volumeUp", customShortcuts)) {
        e.preventDefault();
        const nextVol = Math.min(1, Math.round((h.volume + 0.05) * 100) / 100);
        h.changeVolume(nextVol);
        triggerShortcutOsd({
          icon: nextVol === 0 ? "mute" : "volume",
          label: "Volume",
          badge: `${Math.round(nextVol * 100)}%`,
        });
        return;
      }

      if (matchesShortcut(e, "volumeDown", customShortcuts)) {
        e.preventDefault();
        const nextVol = Math.max(0, Math.round((h.volume - 0.05) * 100) / 100);
        h.changeVolume(nextVol);
        triggerShortcutOsd({
          icon: nextVol === 0 ? "mute" : "volume",
          label: "Volume",
          badge: `${Math.round(nextVol * 100)}%`,
        });
        return;
      }

      if (matchesShortcut(e, "toggleMute", customShortcuts)) {
        e.preventDefault();
        const willBeMuted = !h.isMuted;
        h.toggleMute();
        triggerShortcutOsd({
          icon: willBeMuted ? "mute" : "volume",
          label: willBeMuted ? "Áudio Silenciado" : "Som Ativado",
          badge: willBeMuted ? "Mudo" : `${Math.round(h.volume * 100)}%`,
        });
        return;
      }

      if (matchesShortcut(e, "toggleLyrics", customShortcuts)) {
        e.preventDefault();
        if (h.isNowPlayingOpen && h.nowPlayingTab === "lyrics" && !h.isVinylMode) {
          h.closeNowPlaying();
        } else {
          h.openNowPlaying("lyrics");
        }
        return;
      }

      if (matchesShortcut(e, "toggleQueue", customShortcuts)) {
        e.preventDefault();
        if (h.isNowPlayingOpen && h.nowPlayingTab === "queue" && !h.isVinylMode) {
          h.closeNowPlaying();
        } else {
          h.openNowPlaying("queue");
        }
        return;
      }

      if (matchesShortcut(e, "toggleShuffle", customShortcuts)) {
        e.preventDefault();
        const nextShuffle = !h.isShuffle;
        h.toggleShuffle();
        triggerShortcutOsd({
          icon: "shuffle",
          label: "Modo Aleatório",
          badge: nextShuffle ? "Ativo" : "Desl.",
        });
        return;
      }

      if (matchesShortcut(e, "cycleRepeat", customShortcuts)) {
        e.preventDefault();
        const nextRepeat: RepeatMode =
          h.repeatMode === "off" ? "all" : h.repeatMode === "all" ? "one" : "off";
        h.cycleRepeatMode();
        triggerShortcutOsd({
          icon: nextRepeat === "one" ? "repeat-one" : "repeat",
          label: "Repetição",
          badge:
            nextRepeat === "off"
              ? "Desl."
              : nextRepeat === "all"
              ? "Toda a Fila"
              : "1 Faixa",
        });
        return;
      }

      if (e.code === "Escape") {
        // Não fecha a gaveta se houver menu de contexto ou popover aberto tratando o Escape
        if (hasOpenOverlayMenu) {
          return;
        }
        if (h.isNowPlayingOpen) {
          e.preventDefault();
          h.closeNowPlaying();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
