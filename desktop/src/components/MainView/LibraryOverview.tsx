import React, { useMemo, useState, useEffect, useCallback } from "react";
import {
  Play,
  Pause,
  Pin,
  Disc3,
  ListMusic,
  Flame,
  Sparkles,
  Plus,
  ArrowRight,
} from "lucide-react";
import { Playlist, Album } from "../../types";
import { formatPlaylistSubtitle } from "../../utils/formatters";
import { upgradeArtworkQuality } from "../../utils/artwork";
import { triggerCollectionContextMenu } from "../ContextMenu/CollectionContextMenu";
import { GridDensity } from "./AlbumCard";
import { PlaylistGridView, LibrarySortOption } from "./PlaylistGridView";
import { AlbumGridView } from "./AlbumGridView";

interface QuickAccessItem {
  kind: "playlist" | "album";
  id: string;
  title: string;
  subtitle: string;
  artworkUrl?: string;
  isPinned: boolean;
  lastPlayedAt: number;
  playlist?: Playlist;
  album?: Album;
}

interface LibraryOverviewProps {
  playlists: Playlist[];
  isLoadingPlaylists: boolean;
  albums: Album[];
  isLoadingAlbums: boolean;
  onRefreshAlbums: () => void;
  pinnedIds: string[];
  playlistHistory: Record<string, number>;
  activeCollectionId: string | null;
  isPlaying: boolean;
  onSelectPlaylist: (pl: Playlist) => void;
  onSelectAlbum: (al: Album) => void;
  onPlayPlaylistQuick: (pl: Playlist, e: React.MouseEvent) => void;
  onPlayAlbumQuick: (al: Album, e: React.MouseEvent) => void;
  onTogglePin: (id: string, e?: React.MouseEvent) => void;
  onTogglePlayPause: () => void;
  onCreatePlaylist: () => void;
  onSwitchSection: (section: "playlists" | "albums") => void;
  searchQuery: string;
  sortBy: LibrarySortOption;
  density: GridDensity;
  playlistsError?: string | null;
  onRetryPlaylists?: () => void;
}

const SubtleWaveIndicator = React.memo(function SubtleWaveIndicator({
  isPlaying,
}: {
  isPlaying: boolean;
}) {
  return (
    <div
      className="flex items-end justify-center gap-[2px] h-3.5 w-4 px-0.5 shrink-0"
      aria-hidden="true"
    >
      {[
        { dur: "1.4s", delay: "0s" },
        { dur: "1.6s", delay: "0.35s" },
        { dur: "1.3s", delay: "0.7s" },
      ].map((b, i) => (
        <span
          key={i}
          className="w-[2px] h-full rounded-full bg-[var(--accent)] shadow-[0_0_5px_var(--accent-glow)] will-change-transform"
          style={{
            transformOrigin: "bottom",
            animation: isPlaying
              ? `subtle-equalizer-wave ${b.dur} ease-in-out infinite alternate`
              : "none",
            animationDelay: isPlaying ? b.delay : undefined,
            transform: isPlaying ? undefined : "scaleY(0.28)",
          }}
        />
      ))}
    </div>
  );
});

const QuickAccessCard = React.memo(function QuickAccessCard({
  item,
  isActivePlaying,
  isPlaying,
  onSelectItem,
  onQuickPlayItem,
  className = "",
}: {
  item: QuickAccessItem;
  isActivePlaying: boolean;
  isPlaying: boolean;
  onSelectItem: (item: QuickAccessItem) => void;
  onQuickPlayItem: (item: QuickAccessItem, isActivePlaying: boolean, e: React.MouseEvent) => void;
  className?: string;
}) {
  const [hasImgError, setHasImgError] = useState(false);

  useEffect(() => {
    setHasImgError(false);
  }, [item.id, item.artworkUrl]);

  const isAlbum = item.kind === "album";
  const isLiked = item.id === "VLLM";

  return (
    <div
      onClick={() => onSelectItem(item)}
      onContextMenu={(e) => {
        if (item.kind === "playlist" && item.playlist) {
          triggerCollectionContextMenu(e, {
            kind: "playlist",
            playlist: item.playlist,
            isPinned: item.isPinned,
          });
        } else if (item.kind === "album" && item.album) {
          triggerCollectionContextMenu(e, {
            kind: "album",
            album: item.album,
            isPinned: item.isPinned,
          });
        }
      }}
      data-testid="quick-access-card"
      className={`group relative flex items-center gap-3 p-2 pr-3 rounded-2xl bg-[#121520]/80 hover:bg-[#171b28]/95 border transition-colors duration-200 cursor-pointer select-none shadow-sm hover:shadow-md hover:shadow-[var(--accent-glow)]/10 ${
        isActivePlaying
          ? "border-[var(--accent)] ring-1 ring-[var(--accent-glow)]/35 bg-[#171b29]"
          : item.isPinned
          ? "border-[var(--accent-border)]/70 hover:border-[var(--accent-border)]"
          : "border-[#1f2434] hover:border-[var(--accent-border)]"
      } ${className}`}
    >
      <div
        className={`flex items-center gap-3 min-w-0 flex-1 ${
          isActivePlaying ? "pr-11" : ""
        }`}
      >
        {/* Miniatura 48x48px com borda de vinil sutil para Álbuns */}
        <div className="relative w-[54px] h-12 shrink-0 flex items-center">
          {isAlbum && (
            <div
              aria-hidden="true"
              className="absolute right-0 w-11 h-11 rounded-full bg-gradient-to-tr from-[#07080c] via-[#262b3f] to-[#090a10] border border-white/20 shadow-md flex items-center justify-center transition-transform duration-200 group-hover:translate-x-0.5 pointer-events-none"
            >
              <div className="w-3 h-3 rounded-full bg-[var(--accent)]/85 border border-black/70" />
            </div>
          )}

          <div className="relative z-10 w-12 h-12 rounded-xl overflow-hidden bg-[#181b28] border border-white/10 shadow-md flex items-center justify-center shrink-0">
            {item.artworkUrl && !hasImgError ? (
              <img
                src={upgradeArtworkQuality(item.artworkUrl, undefined, "thumb")}
                alt={item.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setHasImgError(true)}
                className="w-full h-full object-cover transform-gpu transition-transform duration-300 ease-out group-hover:scale-[1.015]"
              />
            ) : isLiked ? (
              <Flame className="w-5 h-5 text-orange-400" />
            ) : isAlbum ? (
              <Disc3 className="w-5 h-5 text-[#787f98]" />
            ) : (
              <ListMusic className="w-5 h-5 text-[#787f98]" />
            )}
          </div>
        </div>

        {/* Título e Metadados */}
        <div className="min-w-0 flex-1">
          <p
            title={item.title}
            className={`text-xs sm:text-sm font-bold truncate transition-colors ${
              isActivePlaying
                ? "text-[var(--accent-text)]"
                : "text-white group-hover:text-[var(--accent-text)]"
            }`}
          >
            {item.title}
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-[#848a9e] truncate mt-0.5">
            {item.isPinned && (
              <Pin className="w-3 h-3 text-[var(--accent-text)] fill-current shrink-0" />
            )}
            {isAlbum ? (
              <Disc3 className="w-3 h-3 text-[var(--accent-text)] shrink-0" />
            ) : (
              <ListMusic className="w-3 h-3 text-[#63697e] shrink-0" />
            )}
            <span className="truncate">{item.subtitle}</span>
          </div>
        </div>
      </div>

      {/* Indicador de Onda + Botão de Play Rápido (sobreposto no hover via GPU sem reflow ou roubo de largura) */}
      <div
        className={`absolute right-0 top-0 bottom-0 flex items-center gap-2 pr-2.5 pl-6 rounded-r-2xl pointer-events-none ${
          isActivePlaying
            ? ""
            : "bg-gradient-to-l from-[#171b28] via-[#171b28]/90 to-transparent opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-200"
        }`}
      >
        {isActivePlaying && (
          <div className="group-hover:hidden">
            <SubtleWaveIndicator isPlaying={isPlaying} />
          </div>
        )}
        <button
          type="button"
          onClick={(e) => onQuickPlayItem(item, isActivePlaying, e)}
          title={
            isActivePlaying && isPlaying
              ? `Pausar ${item.title}`
              : `Tocar ${item.title} agora`
          }
          aria-label={
            isActivePlaying && isPlaying
              ? `Pausar ${item.title}`
              : `Reproduzir ${item.title} no acesso rápido`
          }
          className={`w-9 h-9 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shadow-lg shadow-black/50 hover:scale-105 active:scale-95 transition-[opacity,transform] duration-200 cursor-pointer pointer-events-auto ${
            isActivePlaying
              ? "opacity-100 scale-100"
              : "opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 focus:opacity-100 focus:scale-100"
          }`}
        >
          {isActivePlaying && isPlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>
      </div>
    </div>
  );
});

export const LibraryOverview = React.memo(function LibraryOverview({
  playlists,
  isLoadingPlaylists,
  albums,
  isLoadingAlbums,
  onRefreshAlbums,
  pinnedIds,
  playlistHistory,
  activeCollectionId,
  isPlaying,
  onSelectPlaylist,
  onSelectAlbum,
  onPlayPlaylistQuick,
  onPlayAlbumQuick,
  onTogglePin,
  onTogglePlayPause,
  onCreatePlaylist,
  onSwitchSection,
  searchQuery,
  sortBy,
  density,
  playlistsError,
  onRetryPlaylists,
}: LibraryOverviewProps) {
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const handleSelectQuickItem = useCallback(
    (item: QuickAccessItem) => {
      if (item.kind === "playlist" && item.playlist) {
        onSelectPlaylist(item.playlist);
      } else if (item.kind === "album" && item.album) {
        onSelectAlbum(item.album);
      }
    },
    [onSelectPlaylist, onSelectAlbum]
  );

  const handleQuickPlayItem = useCallback(
    (item: QuickAccessItem, isActivePlaying: boolean, e: React.MouseEvent) => {
      e.stopPropagation();
      if (isActivePlaying) {
        onTogglePlayPause();
        return;
      }
      if (item.kind === "playlist" && item.playlist) {
        onPlayPlaylistQuick(item.playlist, e);
      } else if (item.kind === "album" && item.album) {
        onPlayAlbumQuick(item.album, e);
      }
    },
    [onTogglePlayPause, onPlayPlaylistQuick, onPlayAlbumQuick]
  );

  // Constrói até 8 itens de Acesso Rápido (Fixados na ordem do usuário + Ouvidos Recentemente)
  const quickAccessItems = useMemo<QuickAccessItem[]>(() => {
    const query = searchQuery.trim().toLowerCase();

    const allItems: QuickAccessItem[] = [
      ...playlists.map((pl) => ({
        kind: "playlist" as const,
        id: pl.id,
        title: pl.title,
        subtitle: formatPlaylistSubtitle(pl),
        artworkUrl: pl.artwork_url,
        isPinned: pinnedSet.has(pl.id),
        lastPlayedAt: playlistHistory[pl.id] || 0,
        playlist: pl,
      })),
      ...albums.map((al) => ({
        kind: "album" as const,
        id: al.id,
        title: al.title,
        subtitle: al.artist ? `Álbum • ${al.artist}` : "Álbum",
        artworkUrl: al.artwork_url,
        isPinned: pinnedSet.has(al.id),
        lastPlayedAt: playlistHistory[al.id] || 0,
        album: al,
      })),
    ];

    const filtered = query
      ? allItems.filter(
          (item) =>
            item.title.toLowerCase().includes(query) ||
            item.subtitle.toLowerCase().includes(query)
        )
      : allItems;

    const itemById = new Map(filtered.map((item) => [item.id, item]));

    const pinnedOrdered = pinnedIds
      .map((id) => itemById.get(id))
      .filter((item): item is QuickAccessItem => !!item);

    const recentUnpinned = filtered
      .filter((item) => !pinnedSet.has(item.id) && item.lastPlayedAt > 0)
      .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);

    const combined = [...pinnedOrdered, ...recentUnpinned];

    // Se ainda houver espaço em Acesso Rápido (< 4 itens) e sem busca ativa, completa com primeiros itens
    if (combined.length < 4 && !query) {
      for (const item of filtered) {
        if (combined.length >= 8) break;
        if (!combined.some((c) => c.id === item.id)) {
          combined.push(item);
        }
      }
    }

    return combined.slice(0, 8);
  }, [playlists, albums, pinnedIds, pinnedSet, playlistHistory, searchQuery]);

  // Evita exibir "Músicas Curtidas" (VLLM) repetida na grade "Suas Playlists" quando ela já está visível no Acesso Rápido (Seção 6.5.C)
  const isVllmInQuickAccess = useMemo(
    () => !searchQuery.trim() && quickAccessItems.some((item) => item.id === "VLLM"),
    [quickAccessItems, searchQuery]
  );

  const overviewPlaylists = useMemo(
    () =>
      isVllmInQuickAccess && playlists.length > 1
        ? playlists.filter((pl) => pl.id !== "VLLM")
        : playlists,
    [playlists, isVllmInQuickAccess]
  );

  return (
    <div className="space-y-8 animate-view-fade">
      {/* Seção 1: Acesso Rápido (Fixados & Ouvidos Recentemente — Grade Sempre Simétrica: 2×4 sm, 3×2 lg, 4×2 xl) */}
      {quickAccessItems.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#9ca2b8] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <span>Acesso Rápido — Fixados & Recentes</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {quickAccessItems.map((item, idx) => {
              const isActivePlaying = activeCollectionId === item.id;
              return (
                <QuickAccessCard
                  key={`${item.kind}-${item.id}`}
                  item={item}
                  isActivePlaying={isActivePlaying}
                  isPlaying={isActivePlaying && isPlaying}
                  onSelectItem={handleSelectQuickItem}
                  onQuickPlayItem={handleQuickPlayItem}
                  className={idx >= 6 ? "lg:hidden xl:flex" : ""}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Seção 2: Suas Playlists */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ListMusic className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-extrabold text-white tracking-tight">
              Suas Playlists
            </h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/5 text-[#8c91a4] border border-white/5">
              {playlists.length}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCreatePlaylist}
              title="Criar nova playlist"
              aria-label="Criar nova playlist"
              className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[#8c91a4] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSwitchSection("playlists")}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#8c91a4] hover:text-[var(--accent-text)] transition-colors cursor-pointer group"
            >
              <span>Ver apenas playlists</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>

        <PlaylistGridView
          playlists={overviewPlaylists}
          isLoadingPlaylists={isLoadingPlaylists}
          pinnedPlaylistIds={pinnedIds}
          onSelectPlaylist={onSelectPlaylist}
          onTogglePinPlaylist={onTogglePin}
          onPlayPlaylistQuick={onPlayPlaylistQuick}
          activeCollectionId={activeCollectionId}
          isPlaying={isPlaying}
          onTogglePlayPause={onTogglePlayPause}
          playlistHistory={playlistHistory}
          searchQuery={searchQuery}
          sortBy={sortBy}
          density={density}
          hideHeader={true}
          hideCreateCard={true}
          error={playlistsError}
          onRetry={onRetryPlaylists}
        />
      </section>

      {/* Seção 3: Seus Álbuns */}
      <section className="space-y-3.5 pt-2 border-t border-white/5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Disc3 className="w-5 h-5 text-[var(--accent)]" />
            <h2 className="text-lg font-extrabold text-white tracking-tight">
              Seus Álbuns
            </h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/5 text-[#8c91a4] border border-white/5">
              {albums.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSwitchSection("albums")}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#8c91a4] hover:text-[var(--accent-text)] transition-colors cursor-pointer group"
          >
            <span>Ver apenas álbuns</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        <AlbumGridView
          albums={albums}
          isLoading={isLoadingAlbums}
          onRefresh={onRefreshAlbums}
          onSelectAlbum={onSelectAlbum}
          onPlayAlbumQuick={onPlayAlbumQuick}
          pinnedAlbumIds={pinnedIds}
          onTogglePinAlbum={onTogglePin}
          activeCollectionId={activeCollectionId}
          isPlaying={isPlaying}
          onTogglePlayPause={onTogglePlayPause}
          playlistHistory={playlistHistory}
          externalSearchQuery={searchQuery}
          externalSortBy={sortBy}
          density={density}
          hideToolbar={true}
        />
      </section>
    </div>
  );
});

