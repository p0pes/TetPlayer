import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  ListPlus,
  ListMusic,
  Radio,
  Link2,
  Copy,
  Search,
  Disc3,
  FolderPlus,
  FolderMinus,
  Heart,
  Download,
  Trash2,
  Loader2,
} from "lucide-react";
import { Track } from "../../types";
import { usePlayer } from "../../context/PlayerContext";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import { useLikedTrack } from "../../services/likes";
import { DownloadsService, useTrackDownload } from "../../services/downloads";

export interface ContextMenuPosition {
  x: number;
  y: number;
}

export interface TrackContextMenuProps {
  track: Track | null;
  position: ContextMenuPosition | null;
  contextPlaylistId?: string | null;
  onClose: () => void;
}

export const TrackContextMenu = React.memo(function TrackContextMenu({
  track,
  position,
  contextPlaylistId,
  onClose,
}: TrackContextMenuProps) {
  const { handlePlayNext, handleAddToQueue, handleStartRadio, searchArtist } =
    usePlayer();
  const { isLiked, toggleLike } = useLikedTrack(track);
  const { isDownloaded, isDownloading, progress } = useTrackDownload(track);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const [isClosing, setIsClosing] = useState(false);

  const isOpen = Boolean(track && position);

  // Reseta estado de fechamento e cancela timers pendentes ao abrir um novo item
  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      isClosingRef.current = false;
      setIsClosing(false);
    }
  }, [isOpen, track?.id, position?.x, position?.y]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  const handleClose = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      isClosingRef.current = false;
      setIsClosing(false);
      onClose();
    }, 120);
  }, [onClose]);

  // Só registra listeners globais enquanto o menu estiver aberto e ignora scroll interno
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        handleClose();
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
      }
    }

    function handleScroll(e: Event) {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      handleClose();
    }

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleClose);

    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [isOpen, handleClose]);

  if (!track || !position) return null;

  // Ajuste inteligente para evitar que o menu transborde a tela
  const isCustomPlaylist = !!contextPlaylistId && contextPlaylistId !== "VLLM" && contextPlaylistId !== "OFFLINE_DOWNLOADS";
  const menuWidth = 240;
  const menuHeight = isCustomPlaylist ? 520 : 480;
  const safeX = Math.max(12, Math.min(position.x, window.innerWidth - menuWidth - 16));
  const safeY = Math.max(12, Math.min(position.y, window.innerHeight - menuHeight - 16));

  function emitGlobalToast(message: string) {
    window.dispatchEvent(
      new CustomEvent("tetplayer:toast", {
        detail: { message },
      })
    );
  }

  function showToast(msg: string) {
    emitGlobalToast(msg);
    handleClose();
  }

  async function onToggleDownload() {
    if (!track || !track.id) return;
    if (isDownloading) return;

    const targetTrack = track;
    if (isDownloaded) {
      handleClose();
      const ok = await DownloadsService.removeDownload(targetTrack.id);
      emitGlobalToast(
        ok
          ? "Música removida dos downloads offline!"
          : "Falha ao remover música do disco"
      );
    } else {
      emitGlobalToast(`Baixando "${targetTrack.title}" para ouvir offline...`);
      handleClose();
      try {
        await DownloadsService.downloadTrack(targetTrack);
        emitGlobalToast(`"${targetTrack.title}" salva para ouvir offline!`);
      } catch {
        emitGlobalToast(`Falha ao baixar "${targetTrack.title}" offline`);
      }
    }
  }

  function onPlayNext() {
    if (!track) return;
    handlePlayNext(track);
    showToast("Adicionada para tocar a seguir!");
  }

  function onAddToQueue() {
    if (!track) return;
    handleAddToQueue(track);
    showToast("Adicionada ao fim da fila!");
  }

  function onAddToPlaylist() {
    if (!track) return;
    window.dispatchEvent(
      new CustomEvent("tetplayer:open-add-to-playlist", {
        detail: { track },
      })
    );
    handleClose();
  }

  function onRemoveFromPlaylist() {
    if (!track || !contextPlaylistId) return;
    window.dispatchEvent(
      new CustomEvent("tetplayer:remove-from-playlist", {
        detail: { track, playlistId: contextPlaylistId },
      })
    );
    handleClose();
  }

  function onStartRadio() {
    if (!track) return;
    handleStartRadio(track);
    handleClose();
  }

  async function onCopyLink() {
    if (!track) return;
    const url = `https://music.youtube.com/watch?v=${track.id}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link do YouTube Music copiado!");
    } catch {
      showToast("Erro ao copiar link");
    }
  }

  async function onCopyInfo() {
    if (!track) return;
    const text = `${track.title} - ${track.artist}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Título e artista copiados!");
    } catch {
      showToast("Erro ao copiar informações");
    }
  }

  function onSearchMoreArtist() {
    if (!track) return;
    searchArtist(track.artist, track.artist_id);
    handleClose();
  }

  function onOpenAlbum() {
    if (!track) return;
    window.dispatchEvent(
      new CustomEvent("tetplayer:open-album", {
        detail: {
          albumId: track.album_id,
          albumTitle: track.album,
          artist: track.artist,
          artworkUrl: track.artwork_url,
        },
      })
    );
    handleClose();
  }

  return (
    <>
      <div
        ref={menuRef}
        role="menu"
        data-context-menu="true"
        aria-label={`Ações para ${track.title}`}
        style={{
          top: `${safeY}px`,
          left: `${safeX}px`,
        }}
        className={`fixed z-50 w-60 max-h-[calc(100vh-24px)] overflow-y-auto overscroll-contain bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5 select-none ${isClosing ? "animate-modal-out" : "animate-modal-in"}`}
      >
        {/* Cabeçalho do Menu com Prévia da Faixa */}
        <div className="flex items-center gap-2.5 px-2.5 py-2 border-b border-[#212638] mb-1">
          <div className="w-8 h-8 rounded-lg bg-[#181b28] overflow-hidden shrink-0 border border-[#2c3248]">
            <img
              src={upgradeArtworkQuality(track.artwork_url, track.id, "thumb")}
              alt={track.title}
              onError={(e) => handleArtworkError(e, track.id)}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{track.title}</p>
            <p className="text-[11px] text-[#8c91a4] truncate">{track.artist}</p>
          </div>
        </div>

        {/* Opção Curtir / Descurtir (Item 5.1) */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            toggleLike();
            showToast(isLiked ? "Removida das Músicas Curtidas" : "Adicionada às Músicas Curtidas!");
          }}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
        >
          <Heart
            className={`w-4 h-4 shrink-0 group-hover:scale-110 transition-transform ${isLiked ? "text-[var(--accent)] fill-current" : "text-[#8c91a4] group-hover:text-[var(--accent)]"
              }`}
          />
          <span>{isLiked ? "Descurtir música" : "Curtir música"}</span>
        </button>

        {/* Opção Download Offline / Remover do Download */}
        <button
          type="button"
          role="menuitem"
          disabled={isDownloading}
          onClick={onToggleDownload}
          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-transparent transition-colors text-left ${isDownloading
              ? "text-[#8c91a4] cursor-wait"
              : isDownloaded
                ? "text-rose-400 hover:text-rose-200 hover:bg-rose-500/15 cursor-pointer group"
                : "text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] cursor-pointer group"
            }`}
        >
          {isDownloading ? (
            <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
          ) : isDownloaded ? (
            <Trash2 className="w-4 h-4 text-rose-400 group-hover:scale-110 transition-transform shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-[var(--accent-text)] group-hover:scale-110 transition-transform shrink-0" />
          )}
          <span>
            {isDownloading
              ? `Baixando... (${progress}%)`
              : isDownloaded
                ? "Remover do download"
                : "Baixar para ouvir offline"}
          </span>
        </button>

        {/* Opção 1: Tocar a Seguir */}
        <button
          type="button"
          role="menuitem"
          onClick={onPlayNext}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
        >
          <ListPlus className="w-4 h-4 text-[var(--accent-text)] shrink-0 group-hover:scale-110 transition-transform" />
          <span>Tocar a Seguir</span>
        </button>

        {/* Opção 2: Adicionar ao Fim da Fila */}
        <button
          type="button"
          role="menuitem"
          onClick={onAddToQueue}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <ListMusic className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0 group-hover:scale-110 transition-transform" />
          <span>Adicionar ao Fim da Fila</span>
        </button>

        {/* Opção 3: Iniciar Rádio a partir desta música */}
        <button
          type="button"
          role="menuitem"
          onClick={onStartRadio}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Radio className="w-4 h-4 text-[#8c91a4] group-hover:text-[var(--accent-text)] shrink-0 group-hover:scale-110 transition-transform" />
          <span>Iniciar Rádio desta música</span>
        </button>

        {/* Opção 3.5: Ver Álbum Completo */}
        {(track.album || track.album_id) && (
          <button
            type="button"
            role="menuitem"
            onClick={onOpenAlbum}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
          >
            <Disc3 className="w-4 h-4 text-[var(--accent-text)] shrink-0 group-hover:scale-110 transition-transform" />
            <span className="truncate">Ver Álbum {track.album ? `(${track.album})` : ""}</span>
          </button>
        )}

        {/* Opção 3.6: Adicionar à Playlist */}
        <button
          type="button"
          role="menuitem"
          onClick={onAddToPlaylist}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
        >
          <FolderPlus className="w-4 h-4 text-[var(--accent-text)] shrink-0 group-hover:scale-110 transition-transform" />
          <span>Adicionar à Playlist...</span>
        </button>

        {/* Opção 3.7: Remover desta Playlist (se estiver dentro de uma playlist pessoal) */}
        {isCustomPlaylist && (
          <button
            type="button"
            role="menuitem"
            onClick={onRemoveFromPlaylist}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-transparent transition-colors cursor-pointer group text-left"
          >
            <FolderMinus className="w-4 h-4 text-rose-400 shrink-0 group-hover:scale-110 transition-transform" />
            <span>Remover desta playlist</span>
          </button>
        )}

        <div className="h-px bg-[#212638] my-1" />

        {/* Opção 4: Copiar Link do YouTube */}
        <button
          type="button"
          role="menuitem"
          onClick={onCopyLink}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Link2 className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span>Copiar Link do YouTube</span>
        </button>

        {/* Opção 5: Copiar Nome / Artista */}
        <button
          type="button"
          role="menuitem"
          onClick={onCopyInfo}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Copy className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span>Copiar Nome e Artista</span>
        </button>

        {/* Opção 6: Buscar mais músicas deste artista */}
        <button
          type="button"
          role="menuitem"
          onClick={onSearchMoreArtist}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Search className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span className="truncate">Ir para o artista ({track.artist})</span>
        </button>
      </div>
    </>
  );
});
