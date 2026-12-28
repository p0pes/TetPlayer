import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Play,
  Shuffle,
  ListPlus,
  Pin,
  FolderPlus,
  Pencil,
  Trash2,
  Copy,
  Download,
  Loader2,
  Disc3,
  ListMusic,
  Flame,
} from "lucide-react";
import { Playlist, Album } from "../../types";
import { upgradeArtworkQuality } from "../../utils/artwork";
import { DownloadsService } from "../../services/downloads";
import { NetworkService } from "../../services/network";

export type CollectionContextItem =
  | { kind: "playlist"; playlist: Playlist; isPinned: boolean }
  | { kind: "album"; album: Album; isPinned: boolean };

export interface CollectionContextMenuProps {
  item: CollectionContextItem | null;
  position: { x: number; y: number } | null;
  onClose: () => void;
  onPlay: (item: CollectionContextItem, shuffle?: boolean) => void;
  onAddToQueue: (item: CollectionContextItem) => void;
  onTogglePin: (item: CollectionContextItem) => void;
  onAddAlbumToPlaylist?: (album: Album) => void;
  onEditPlaylist?: (playlist: Playlist) => void;
  onDeletePlaylist?: (playlist: Playlist) => void;
  onDownloadCollection?: (item: CollectionContextItem) => void;
  onRemoveCollectionDownloads?: (item: CollectionContextItem) => void;
}

export function triggerCollectionContextMenu(
  e: React.MouseEvent,
  item: CollectionContextItem
) {
  e.preventDefault();
  e.stopPropagation();
  window.dispatchEvent(
    new CustomEvent("tetplayer:collection-context-menu", {
      detail: {
        x: e.clientX,
        y: e.clientY,
        item,
      },
    })
  );
}

export const CollectionContextMenu = React.memo(function CollectionContextMenu({
  item,
  position,
  onClose,
  onPlay,
  onAddToQueue,
  onTogglePin,
  onAddAlbumToPlaylist,
  onEditPlaylist,
  onDeletePlaylist,
  onDownloadCollection,
  onRemoveCollectionDownloads,
}: CollectionContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);
  const [isClosing, setIsClosing] = useState(false);
  const [hasImgError, setHasImgError] = useState(false);
  const [downloadState, setDownloadState] = useState(() => ({
    isDownloading: false,
    isDownloaded: false,
    isAvailableOffline: false,
  }));

  const isOpen = Boolean(item && position);

  useEffect(() => {
    if (isOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      isClosingRef.current = false;
      setIsClosing(false);
      setHasImgError(false);
    }
  }, [isOpen, item, position?.x, position?.y]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!item) return;
    const itemId = item.kind === "playlist" ? item.playlist.id : item.album.id;
    const update = () => {
      setDownloadState({
        isDownloading: DownloadsService.isPlaylistDownloading(itemId),
        isDownloaded: DownloadsService.isPlaylistDownloaded(itemId),
        isAvailableOffline: DownloadsService.isCollectionAvailableOffline(itemId),
      });
    };
    update();
    return DownloadsService.subscribe(update);
  }, [item]);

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

  // Só registra listeners globais quando o menu está aberto e ignora scroll interno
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

  if (!item || !position) return null;

  const isPlaylist = item.kind === "playlist";
  const playlist = isPlaylist ? item.playlist : null;
  const album = !isPlaylist ? item.album : null;
  const isVllm = playlist?.id === "VLLM";

  // Dimensões dinâmicas para clamp na viewport sem cortar topo ou base
  const menuWidth = 240;
  const menuHeight = isPlaylist ? (isVllm ? 280 : 380) : 340;
  const safeX = Math.max(12, Math.min(position.x, window.innerWidth - menuWidth - 16));
  const safeY = Math.max(12, Math.min(position.y, window.innerHeight - menuHeight - 16));

  function showToast(msg: string) {
    window.dispatchEvent(
      new CustomEvent("tetplayer:toast", {
        detail: { message: msg },
      })
    );
    handleClose();
  }

  function handlePlayAction(shuffle = false) {
    onPlay(item!, shuffle);
    onClose();
  }

  function handleQueueAction() {
    onAddToQueue(item!);
    if (NetworkService.isOnline() || downloadState.isAvailableOffline) {
      showToast(isPlaylist ? "Playlist adicionada à fila!" : "Álbum adicionado à fila!");
    } else {
      handleClose();
    }
  }

  function handleDownloadAction() {
    if (item && onDownloadCollection) {
      onDownloadCollection(item);
    }
    handleClose();
  }

  function handleRemoveDownloadsAction() {
    if (item && onRemoveCollectionDownloads) {
      onRemoveCollectionDownloads(item);
    }
    handleClose();
  }

  function handlePinAction() {
    onTogglePin(item!);
    showToast(item!.isPinned ? "Desafixado do topo" : "Fixado no topo!");
  }

  function handleAddAlbumToPlaylistAction() {
    if (album && onAddAlbumToPlaylist) {
      onAddAlbumToPlaylist(album);
    }
    handleClose();
  }

  function handleEditAction() {
    if (playlist && onEditPlaylist) {
      onEditPlaylist(playlist);
    }
    handleClose();
  }

  function handleDeleteAction() {
    if (playlist && onDeletePlaylist) {
      onDeletePlaylist(playlist);
    }
    handleClose();
  }

  function handleCopyLink() {
    const url = isPlaylist
      ? `https://music.youtube.com/playlist?list=${playlist?.id}`
      : `https://music.youtube.com/browse/${album?.id}`;

    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        showToast("Link copiado!");
      })
      .catch(() => {
        showToast("Erro ao copiar link");
      });
  }

  const title = isPlaylist ? playlist?.title || "Playlist" : album?.title || "Álbum";
  const subtitle = isPlaylist
    ? playlist?.subtitle || playlist?.track_count || "Playlist"
    : album?.artist || "Álbum";
  const artworkUrl = isPlaylist ? playlist?.artwork_url : album?.artwork_url;

  return (
    <>
      <div
        ref={menuRef}
        role="menu"
        data-context-menu="true"
        aria-label={`Ações para ${title}`}
        style={{
          top: `${safeY}px`,
          left: `${safeX}px`,
        }}
        className={`fixed z-50 w-60 max-h-[calc(100vh-24px)] overflow-y-auto overscroll-contain bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5 select-none ${isClosing ? "animate-modal-out" : "animate-modal-in"}`}
      >
        {/* Cabeçalho do Menu com Miniatura e Título */}
        <div className="flex items-center gap-2.5 px-2.5 py-2 border-b border-[#212638] mb-1">
          <div className="w-8 h-8 rounded-lg bg-[#181b28] overflow-hidden shrink-0 border border-[#2c3248] flex items-center justify-center">
            {artworkUrl && !hasImgError ? (
              <img
                src={upgradeArtworkQuality(artworkUrl, undefined, "thumb")}
                alt={title}
                onError={() => setHasImgError(true)}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : isVllm ? (
              <Flame className="w-4 h-4 text-orange-400" />
            ) : isPlaylist ? (
              <ListMusic className="w-4 h-4 text-[#8c91a4]" />
            ) : (
              <Disc3 className="w-4 h-4 text-[var(--accent-text)]" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">{title}</p>
            <p className="text-[11px] text-[#8c91a4] truncate flex items-center gap-1">
              <span className="uppercase text-[9px] font-bold text-[var(--accent-text)]">
                {isPlaylist ? "Playlist" : "Álbum"}
              </span>
              <span>•</span>
              <span className="truncate">{subtitle}</span>
            </p>
          </div>
        </div>

        {/* Opção 1: Reproduzir */}
        <button
          type="button"
          role="menuitem"
          onClick={() => handlePlayAction(false)}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
        >
          <Play className="w-4 h-4 text-[var(--accent-text)] shrink-0 fill-current ml-0.5" />
          <span>{isPlaylist ? "Tocar Playlist" : "Tocar Álbum"}</span>
        </button>

        {/* Opção 2: Tocar Aleatório */}
        <button
          type="button"
          role="menuitem"
          onClick={() => handlePlayAction(true)}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Shuffle className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span>Tocar Aleatório</span>
        </button>

        {/* Opção 3: Adicionar à Fila */}
        <button
          type="button"
          role="menuitem"
          onClick={handleQueueAction}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <ListPlus className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span>Adicionar à Fila</span>
        </button>

        {/* Opção 4: Fixar / Desafixar */}
        <button
          type="button"
          role="menuitem"
          onClick={handlePinAction}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Pin className={`w-4 h-4 shrink-0 ${item.isPinned ? "fill-current text-[var(--accent-text)]" : "text-[#8c91a4] group-hover:text-white"}`} />
          <span>{item.isPinned ? "Desafixar do Topo" : "Fixar no Topo"}</span>
        </button>

        {/* Opção Download Offline da Coleção (oculta quando já 100% baixada) */}
        {(!downloadState.isDownloaded || downloadState.isDownloading) && (
          <button
            type="button"
            role="menuitem"
            disabled={downloadState.isDownloading}
            onClick={handleDownloadAction}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
          >
            {downloadState.isDownloading ? (
              <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-[var(--accent-text)] group-hover:scale-110 transition-transform shrink-0" />
            )}
            <span>
              {downloadState.isDownloading
                ? "Baixando faixas offline..."
                : isPlaylist
                ? "Baixar Playlist Offline"
                : "Baixar Álbum Offline"}
            </span>
          </button>
        )}

        {/* Opção Remover Downloads da Coleção (também permite cancelar download em curso) */}
        {(downloadState.isAvailableOffline || downloadState.isDownloaded || downloadState.isDownloading) && (
          <button
            type="button"
            role="menuitem"
            onClick={handleRemoveDownloadsAction}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-400 hover:text-rose-200 hover:bg-rose-500/15 border border-transparent transition-colors cursor-pointer group text-left"
          >
            <Trash2 className="w-4 h-4 text-rose-400 group-hover:scale-110 transition-transform shrink-0" />
            <span>
              {isPlaylist
                ? "Remover Downloads da Playlist"
                : "Remover Downloads do Álbum"}
            </span>
          </button>
        )}

        {/* Opção 5 (Álbuns): Adicionar Álbum à Playlist */}
        {!isPlaylist && (
          <button
            type="button"
            role="menuitem"
            onClick={handleAddAlbumToPlaylistAction}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[var(--accent-subtle)] hover:border-[var(--accent-border)] border border-transparent transition-colors cursor-pointer group text-left"
          >
            <FolderPlus className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
            <span>Adicionar Álbum à Playlist...</span>
          </button>
        )}

        {/* Opção 6 (Playlists, exceto VLLM): Editar Metadados */}
        {isPlaylist && !isVllm && (
          <button
            type="button"
            role="menuitem"
            onClick={handleEditAction}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
          >
            <Pencil className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
            <span>Editar Playlist</span>
          </button>
        )}

        {/* Divisor antes de Ações Externas / Destrutivas */}
        <div className="h-px bg-[#212638] my-1" />

        {/* Opção 7: Copiar Link */}
        <button
          type="button"
          role="menuitem"
          onClick={handleCopyLink}
          className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-[#1a1e2e] transition-colors cursor-pointer group text-left"
        >
          <Copy className="w-4 h-4 text-[#8c91a4] group-hover:text-white shrink-0" />
          <span>Copiar Link</span>
        </button>

        {/* Opção 8 (Playlists, exceto VLLM): Excluir Playlist */}
        {isPlaylist && !isVllm && (
          <button
            type="button"
            role="menuitem"
            onClick={handleDeleteAction}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-400 hover:text-rose-200 hover:bg-rose-500/15 transition-colors cursor-pointer group text-left"
          >
            <Trash2 className="w-4 h-4 text-rose-400 group-hover:text-rose-200 shrink-0" />
            <span>Excluir Playlist</span>
          </button>
        )}
      </div>
    </>
  );
});
