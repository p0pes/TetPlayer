import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  Music,
  Play,
  Loader2,
  Search,
  X,
  ArrowUpDown,
  SearchX,
  Edit3,
  Trash2,
  ChevronDown,
  Check,
  Download,
  CheckCircle2,
  AlertCircle,
  Copy,
  Pause,
  RefreshCw,
  Shuffle,
  Pin,
  Flame,
} from "lucide-react";
import { Playlist, Track } from "../../types";
import { StickyCollectionHeader } from "./StickyCollectionHeader";
import { VirtualizedTrackList } from "./VirtualizedTrackList";
import { upgradeArtworkQuality } from "../../utils/artwork";
import {
  extractCleanAuthorFromSubtitle,
  formatCollectionDuration,
  formatTrackCount,
  parseDurationToSeconds,
} from "../../utils/formatters";
import { usePlaylistDownload } from "../../services/downloads";
import { findDuplicatePlaylistTracks } from "../../services/libraryIndex";

export type PlaylistSortOption =
  | "original"
  | "title"
  | "artist"
  | "duration_desc"
  | "duration_asc";

const sortOptions: { value: PlaylistSortOption; label: string }[] = [
  { value: "original", label: "Ordem Original" },
  { value: "title", label: "Título (A-Z)" },
  { value: "artist", label: "Artista (A-Z)" },
  { value: "duration_desc", label: "Duração (Mais longas)" },
  { value: "duration_asc", label: "Duração (Mais curtas)" },
];

const sortOptionLabels: Record<PlaylistSortOption, string> = {
  original: "Ordem Original",
  title: "Título (A-Z)",
  artist: "Artista (A-Z)",
  duration_desc: "Duração (Mais longas)",
  duration_asc: "Duração (Mais curtas)",
};

interface PlaylistDetailViewProps {
  playlist: Playlist;
  tracks: Track[];
  isLoadingTracks: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  onBack?: () => void;
  onPlayPlaylist: (customTracks?: Track[]) => void;
  onShufflePlaylist?: (customTracks?: Track[]) => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
  onEditPlaylist?: (playlist: Playlist) => void;
  onDeletePlaylist?: (playlist: Playlist) => void;
  onReorderTrack?: (fromIndex: number, toIndex: number) => void;
  onRemoveDuplicateTracks?: (duplicates: Track[]) => Promise<void>;
  scrollRef: React.RefObject<HTMLElement | null>;
  error?: string | null;
  onRetry?: () => void;
}

export const PlaylistDetailView = React.memo(function PlaylistDetailView({
  playlist,
  tracks,
  isLoadingTracks,
  currentTrack,
  isPlaying,
  loadingTrackId,
  onPlayPlaylist,
  onShufflePlaylist,
  isPinned = false,
  onTogglePin,
  onPlayTrack,
  onTogglePlayPause,
  onEditPlaylist,
  onDeletePlaylist,
  onReorderTrack,
  onRemoveDuplicateTracks,
  scrollRef,
  error,
  onRetry,
}: PlaylistDetailViewProps) {
  const [hasImageError, setHasImageError] = useState(false);
  const {
    total: totalDownloadable,
    downloaded: downloadedCount,
    isAllDownloaded,
    isDownloading: isPlaylistDownloading,
    batchInfo,
    startDownload: handleStartPlaylistDownload,
    cancelDownload: handleCancelPlaylistDownload,
    removeDownloads: handleRemovePlaylistDownloads,
  } = usePlaylistDownload(playlist.id, tracks);

  const [downloadFeedback, setDownloadFeedback] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!downloadFeedback) return;
    const t = setTimeout(() => setDownloadFeedback(null), 5000);
    return () => clearTimeout(t);
  }, [downloadFeedback]);

  const onStartDownloadWithFeedback = async () => {
    try {
      const res = await handleStartPlaylistDownload();
      if (res) {
        if (res.completed > 0 && res.failed === 0) {
          setDownloadFeedback({
            type: "success",
            message: `Todas as ${res.completed} músicas de "${playlist.title}" foram salvas para ouvir offline!`,
          });
        } else if (res.completed > 0 && res.failed > 0) {
          setDownloadFeedback({
            type: "info",
            message: `Download finalizado: ${res.completed} salvas com sucesso, ${res.failed} falharam.`,
          });
        } else if (res.failed > 0) {
          setDownloadFeedback({
            type: "error",
            message: `Não foi possível baixar as músicas desta playlist. Verifique sua conexão.`,
          });
        }
      }
    } catch (err) {
      setDownloadFeedback({
        type: "error",
        message: `Erro ao baixar: ${String(err)}`,
      });
    }
  };

  const isRemovingDownloadsRef = useRef(false);

  const onRemoveDownloadsWithFeedback = async () => {
    if (isRemovingDownloadsRef.current) return;
    isRemovingDownloadsRef.current = true;
    try {
      const removed = await handleRemovePlaylistDownloads();
      if (removed > 0) {
        setDownloadFeedback({
          type: "info",
          message: `Downloads offline de "${playlist.title}" removidos do disco.`,
        });
      }
    } catch {
      // ignore
    } finally {
      isRemovingDownloadsRef.current = false;
    }
  };

  const [searchFilter, setSearchFilter] = useState("");
  const [sortBy, setSortBy] = useState<PlaylistSortOption>("original");
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [isRemovingDuplicates, setIsRemovingDuplicates] = useState(false);
  const filterInputRef = useRef<HTMLInputElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const heroHeaderRef = useRef<HTMLDivElement>(null);

  // Reseta busca e ordenação quando o usuário muda de playlist
  useEffect(() => {
    setHasImageError(false);
    setSearchFilter("");
    setSortBy("original");
    setIsSortOpen(false);
  }, [playlist.id]);

  // Fecha dropdown de ordenação ao clicar fora ou apertar Escape
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setIsSortOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsSortOpen(false);
      }
    }
    if (isSortOpen) {
      window.addEventListener("mousedown", handleClickOutside);
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSortOpen]);

  // Atalho global Ctrl+F / Cmd+F para focar imediatamente o campo de filtro (#91)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        if (
          filterInputRef.current?.closest("[inert]") ||
          document.querySelector("[role='dialog']")
        ) {
          return;
        }
        e.preventDefault();
        filterInputRef.current?.focus();
        filterInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Filtragem e ordenação em tempo real (Sugestão 2.2)
  const displayedTracks = useMemo(() => {
    let result = tracks;

    if (searchFilter.trim()) {
      const q = searchFilter.trim().toLowerCase();
      result = result.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          (t.album && t.album.toLowerCase().includes(q))
      );
    }

    if (sortBy === "original") return result;

    const sorted = [...result];
    if (sortBy === "title") {
      sorted.sort((a, b) =>
        a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" })
      );
    } else if (sortBy === "artist") {
      sorted.sort((a, b) =>
        a.artist.localeCompare(b.artist, "pt-BR", { sensitivity: "base" })
      );
    } else if (sortBy === "duration_desc") {
      sorted.sort(
        (a, b) =>
          parseDurationToSeconds(b.duration, b.duration_seconds) -
          parseDurationToSeconds(a.duration, a.duration_seconds)
      );
    } else if (sortBy === "duration_asc") {
      sorted.sort(
        (a, b) =>
          parseDurationToSeconds(a.duration, a.duration_seconds) -
          parseDurationToSeconds(b.duration, b.duration_seconds)
      );
    }
    return sorted;
  }, [tracks, searchFilter, sortBy]);

  const isVirtualCollection = playlist.id === "VLLM" || playlist.id === "OFFLINE_DOWNLOADS";

  // Detector de faixas duplicadas em playlists editáveis (Item 5.3)
  const duplicateTracks = useMemo(() => {
    if (isVirtualCollection || tracks.length < 2) return [];
    return findDuplicatePlaylistTracks(tracks);
  }, [isVirtualCollection, tracks]);

  const removableDuplicateTracks = useMemo(
    () => duplicateTracks.filter((t) => Boolean(t.set_video_id)),
    [duplicateTracks]
  );

  const handleRemoveDuplicatesClick = useCallback(async () => {
    if (!onRemoveDuplicateTracks || removableDuplicateTracks.length === 0 || isRemovingDuplicates) {
      return;
    }
    setIsRemovingDuplicates(true);
    try {
      await onRemoveDuplicateTracks(removableDuplicateTracks);
    } finally {
      setIsRemovingDuplicates(false);
    }
  }, [onRemoveDuplicateTracks, removableDuplicateTracks, isRemovingDuplicates]);

  const isCurrentPlaylistPlaying = useMemo(() => {
    if (!currentTrack || tracks.length === 0) return false;
    return tracks.some((t) => t.id === currentTrack.id);
  }, [currentTrack, tracks]);

  const isFilteringOrSorting = Boolean(searchFilter.trim() || sortBy !== "original");

  const handlePlayDisplayedTrack = useCallback(
    (track: Track, idx: number) => {
      onPlayTrack(track, idx, displayedTracks);
    },
    [onPlayTrack, displayedTracks]
  );

  const totalDurationText = useMemo(() => {
    if (tracks.length === 0) return "";
    const totalSecs = tracks.reduce(
      (acc, t) => acc + parseDurationToSeconds(t.duration, t.duration_seconds),
      0
    );
    return formatCollectionDuration(totalSecs);
  }, [tracks]);

  const cleanAuthorSubtitle = useMemo(
    () => extractCleanAuthorFromSubtitle(playlist.subtitle),
    [playlist.subtitle]
  );

  const handleShuffleClick = useCallback(() => {
    if (displayedTracks.length === 0) return;
    if (onShufflePlaylist) {
      onShufflePlaylist(displayedTracks);
      return;
    }
    const shuffled = [...displayedTracks];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    onPlayPlaylist(shuffled);
  }, [displayedTracks, onShufflePlaylist, onPlayPlaylist]);

  const handleStickyPlayToggle = useCallback(() => {
    if (displayedTracks.length === 0) return;
    if (isCurrentPlaylistPlaying && onTogglePlayPause && !isFilteringOrSorting) {
      onTogglePlayPause();
    } else {
      onPlayPlaylist(displayedTracks);
    }
  }, [
    displayedTracks,
    isCurrentPlaylistPlaying,
    onTogglePlayPause,
    isFilteringOrSorting,
    onPlayPlaylist,
  ]);

  return (
    <div className="space-y-4">
      <StickyCollectionHeader
        heroRef={heroHeaderRef}
        scrollContainerRef={scrollRef}
        title={playlist.title}
        subtitle={formatTrackCount(tracks.length)}
        artworkUrl={!hasImageError ? playlist.artwork_url : null}
        fallbackIcon="playlist"
        isPlayingCollection={isCurrentPlaylistPlaying && !isFilteringOrSorting}
        isPlayingAudio={isPlaying}
        disabledPlay={displayedTracks.length === 0}
        onPlayToggle={handleStickyPlayToggle}
        onShuffle={handleShuffleClick}
        searchValue={searchFilter}
        onSearchChange={setSearchFilter}
        searchPlaceholder="Filtrar na playlist..."
      />

      {/* Header Clean Unificado da Playlist (Seção 6.5.B) */}
      <div
        ref={heroHeaderRef}
        className="!mt-0 flex flex-col sm:flex-row items-center sm:items-start gap-6 bg-gradient-to-r from-[var(--accent-subtle)] via-[#161824]/92 to-[#0e1017]/92 p-6 rounded-2xl border border-white/[0.08] shadow-xl"
      >
        <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-2xl bg-[#161925] overflow-hidden shrink-0 shadow-2xl border border-white/[0.08] flex items-center justify-center">
          {playlist.artwork_url && !hasImageError ? (
            <img
              src={upgradeArtworkQuality(playlist.artwork_url)}
              alt={playlist.title}
              referrerPolicy="no-referrer"
              onError={() => setHasImageError(true)}
              className="w-full h-full object-cover"
            />
          ) : playlist.id === "VLLM" ? (
            <Flame className="w-14 h-14 text-orange-400" />
          ) : (
            <Music className="w-14 h-14 text-white/40" />
          )}
        </div>

        <div className="flex-1 space-y-2 text-center sm:text-left min-w-0">
          <div className="flex items-center justify-center sm:justify-start">
            <span
              className={`text-[11px] font-bold uppercase tracking-widest ${
                playlist.id === "OFFLINE_DOWNLOADS"
                  ? "text-emerald-400"
                  : "text-white/50"
              }`}
            >
              {playlist.id === "OFFLINE_DOWNLOADS"
                ? "Armazenamento Offline"
                : playlist.id === "VLLM"
                ? "Playlist Automática"
                : "Playlist"}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight truncate">
            {playlist.title}
          </h2>

          {/* Linha Única de Metadados Unificada sem duplicação de itens */}
          <p className="text-xs sm:text-sm text-[#8c91a4] truncate font-medium">
            {cleanAuthorSubtitle ? `${cleanAuthorSubtitle} • ` : ""}
            {formatTrackCount(tracks.length)}
            {totalDurationText ? ` • ${totalDurationText}` : ""}
            {downloadedCount > 0 && !isAllDownloaded
              ? ` • ${downloadedCount} offline`
              : ""}
          </p>

          {playlist.description && (
            <p className="text-xs text-[#8c91a4] line-clamp-2">
              {playlist.description}
            </p>
          )}

          {/* Barra de Ações + Busca/Ordenação Integradas na Mesma Linha */}
          <div className="pt-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                onClick={() => {
                  if (isCurrentPlaylistPlaying && onTogglePlayPause && !isFilteringOrSorting) {
                    onTogglePlayPause();
                  } else {
                    onPlayPlaylist(displayedTracks);
                  }
                }}
                disabled={displayedTracks.length === 0}
                aria-label={
                  isCurrentPlaylistPlaying && isPlaying && !isFilteringOrSorting
                    ? "Pausar playlist"
                    : "Reproduzir playlist"
                }
                className="bg-[var(--accent)] hover:opacity-90 active:scale-95 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider px-6 h-10 rounded-full shadow-lg shadow-[var(--accent-glow)]/30 flex items-center gap-2 transition-[transform,opacity,background-color,border-color,color] cursor-pointer"
              >
                {isCurrentPlaylistPlaying && isPlaying && !isFilteringOrSorting ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" />
                    Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                    {isFilteringOrSorting
                      ? `Reproduzir (${displayedTracks.length})`
                      : "Reproduzir"}
                  </>
                )}
              </button>

              {/* Ação Secundária: Aleatório (unificada com Álbum e Artista — Seção 6.5.B) */}
              {tracks.length > 0 && (
                <button
                  type="button"
                  onClick={handleShuffleClick}
                  disabled={displayedTracks.length === 0}
                  title="Reproduzir playlist em ordem aleatória"
                  aria-label="Reproduzir playlist aleatoriamente"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.04] hover:bg-white/[0.09] active:scale-95 border border-white/[0.08] text-white transition-[color,background-color,transform] cursor-pointer disabled:opacity-50"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              )}

              {/* Ação Secundária: Fixar na Coleção (Seção 6.5.B) */}
              {onTogglePin && playlist.id !== "OFFLINE_DOWNLOADS" && (
                <button
                  type="button"
                  onClick={onTogglePin}
                  title={isPinned ? "Desafixar playlist da barra lateral" : "Fixar playlist na barra lateral"}
                  aria-label={isPinned ? "Desafixar playlist" : "Fixar playlist"}
                  className={`w-10 h-10 flex items-center justify-center rounded-full active:scale-95 border transition-[color,background-color,border-color,transform] cursor-pointer ${
                    isPinned
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)] shadow-sm"
                      : "bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.08] text-[#c4c8d8] hover:text-white"
                  }`}
                >
                  <Pin className={`w-4 h-4 ${isPinned ? "fill-current text-[var(--accent-text)]" : ""}`} />
                </button>
              )}

              {/* Ação Secundária: Download Offline (Somente-Ícone c/ Tooltip e Semântica) */}
              {tracks.length > 0 &&
                (isPlaylistDownloading ? (
                  <div
                    title={
                      batchInfo?.currentTrackTitle
                        ? `Baixando faixa ${batchInfo.currentTrackIndex ?? 1} de ${batchInfo.total}: ${batchInfo.currentTrackTitle}`
                        : "Baixando playlist offline..."
                    }
                    className="flex items-center gap-2 bg-white/[0.05] border border-[var(--accent)]/40 text-white text-xs font-semibold px-3.5 h-10 rounded-full shadow-md"
                  >
                    <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
                    <span className="font-mono text-[11px]">
                      {batchInfo
                        ? `${batchInfo.completed}/${batchInfo.total}${batchInfo.failed > 0 ? ` (${batchInfo.failed} falha${batchInfo.failed > 1 ? "s" : ""})` : ""}`
                        : `${downloadedCount}/${totalDownloadable}`}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelPlaylistDownload}
                      title="Cancelar download da playlist"
                      aria-label="Cancelar download da playlist"
                      className="p-0.5 hover:bg-white/10 text-[#8c91a4] hover:text-white rounded-full transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : isAllDownloaded ? (
                  <button
                    type="button"
                    onClick={onRemoveDownloadsWithFeedback}
                    title="Playlist baixada para reprodução offline (Clique para remover downloads do disco)"
                    aria-label="Remover downloads desta playlist"
                    className="w-10 h-10 flex items-center justify-center bg-emerald-950/50 hover:bg-red-950/50 border border-emerald-500/35 hover:border-red-500/40 text-emerald-400 hover:text-red-400 rounded-full shadow-sm transition-[transform,opacity,background-color,border-color,color] cursor-pointer group"
                  >
                    <Check className="w-4 h-4 group-hover:hidden" />
                    <Trash2 className="w-4 h-4 hidden group-hover:block" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartDownloadWithFeedback}
                    aria-label="Baixar playlist"
                    title={
                      downloadedCount > 0
                        ? `Baixar as ${totalDownloadable - downloadedCount} músicas restantes para ouvir offline`
                        : "Baixar playlist para ouvir offline"
                    }
                    className="w-10 h-10 flex items-center justify-center bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] hover:border-[var(--accent-border)] text-[#c4c8d8] hover:text-white rounded-full transition-[transform,opacity,background-color,border-color,color] cursor-pointer shadow-sm group"
                  >
                    <Download className="w-4 h-4 text-[var(--accent-text)] group-hover:scale-110 transition-transform" />
                  </button>
                ))}

              {/* Ações da Playlist (Editar e Excluir) como Ícones Circulares Minimalistas */}
              {!isVirtualCollection && onEditPlaylist && (
                <button
                  type="button"
                  onClick={() => onEditPlaylist(playlist)}
                  title="Editar título e descrição da playlist"
                  aria-label="Editar playlist"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[#8c91a4] hover:text-white transition-colors cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}
              {!isVirtualCollection && onDeletePlaylist && (
                <button
                  type="button"
                  onClick={() => onDeletePlaylist(playlist)}
                  title="Excluir playlist do YouTube Music"
                  aria-label="Excluir playlist"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/[0.04] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-[#8c91a4] hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Busca (Ctrl+F) e Ordenação Integradas na Mesma Linha dos Botões de Ação (6.2.D.4) */}
            {tracks.length > 0 && (
              <div className="relative z-30 flex items-center gap-2 flex-wrap sm:flex-nowrap w-full sm:w-auto justify-center sm:justify-end">
                <div className="relative flex-1 sm:w-56 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-[#6c7287] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={filterInputRef}
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Filtrar na playlist..."
                    aria-label="Filtrar músicas na playlist"
                    className={`w-full h-10 bg-[#181c28]/90 text-xs text-white placeholder-[#6c7287] pl-8 rounded-xl border border-[#272d40] hover:border-[#384056] focus:border-[var(--accent)] focus:outline-none transition-colors ${
                      searchFilter ? "pr-7" : "pr-3 sm:pr-14"
                    }`}
                  />
                  {!searchFilter && (
                    <kbd
                      aria-hidden="true"
                      className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-[#6c7287] bg-white/[0.04] border border-white/[0.08] rounded-md absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none select-none"
                    >
                      Ctrl+F
                    </kbd>
                  )}
                  {searchFilter && (
                    <button
                      onClick={() => setSearchFilter("")}
                      title="Limpar filtro"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8c91a4] hover:text-white p-0.5 rounded transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div ref={sortRef} className="relative flex items-center text-xs text-[#8c91a4] shrink-0">
                  <select
                    id="playlist-sort-select"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as PlaylistSortOption)}
                    aria-label="Ordenar músicas da playlist"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    {sortOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => setIsSortOpen((prev) => !prev)}
                    title="Ordenar músicas da playlist"
                    className={`flex items-center gap-1.5 h-10 bg-[#181c28]/90 text-[#d1d5db] hover:text-white border rounded-xl px-3 text-xs font-medium transition-[transform,opacity,background-color,border-color,color] cursor-pointer select-none ${
                      isSortOpen
                        ? "border-[var(--accent)] shadow-md shadow-[var(--accent-glow)] bg-[#1e2334]"
                        : "border-[#272d40] hover:border-[#384056] hover:bg-[#1c202e]"
                    }`}
                    aria-haspopup="listbox"
                    aria-expanded={isSortOpen}
                  >
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#8c91a4] shrink-0" />
                    <span className="hidden md:inline">{sortOptionLabels[sortBy]}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#8c91a4] transition-transform duration-200 ${
                        isSortOpen ? "rotate-180 text-[var(--accent-text)]" : ""
                      }`}
                    />
                  </button>

                  {isSortOpen && (
                    <div
                      role="listbox"
                      aria-label="Opções de ordenação"
                      className="absolute right-0 top-full mt-1.5 z-50 min-w-[195px] bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-1.5 flex flex-col gap-0.5 select-none animate-modal-in"
                    >
                      {sortOptions.map((opt) => {
                        const isSelected = sortBy === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSortBy(opt.value);
                              setIsSortOpen(false);
                            }}
                            className={`flex items-center justify-between gap-3 px-3 py-1.5 rounded-xl text-xs font-medium transition-[transform,opacity,background-color,border-color,color] cursor-pointer text-left ${
                              isSelected
                                ? "bg-[var(--accent-subtle)] text-white border border-[var(--accent-border)] font-semibold shadow-sm"
                                : "text-[#c4c8d8] hover:text-white hover:bg-white/5 border border-transparent"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {isSelected && (
                              <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {searchFilter.trim() && (
                  <span className="text-xs text-[#8c91a4] font-mono shrink-0">
                    {`${displayedTracks.length} de ${tracks.length}`}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Aviso Discreto de Duplicatas Detectadas em Playlists Editáveis (Item 5.3) */}
      {!isVirtualCollection && duplicateTracks.length > 0 && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 animate-view-fade"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Copy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              <strong>
                {duplicateTracks.length}{" "}
                {duplicateTracks.length === 1 ? "faixa duplicada" : "faixas duplicadas"}
              </strong>{" "}
              {duplicateTracks.length === 1 ? "encontrada" : "encontradas"} nesta playlist.
            </span>
          </div>
          {onRemoveDuplicateTracks && removableDuplicateTracks.length > 0 && (
            <button
              type="button"
              onClick={handleRemoveDuplicatesClick}
              disabled={isRemovingDuplicates}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-100 font-semibold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              {isRemovingDuplicates ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isRemovingDuplicates ? "Removendo..." : "Remover duplicatas"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Lista de Faixas com Virtualização */}
      <div className="relative z-10 space-y-2">
        {isLoadingTracks && tracks.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center gap-2 text-[#71778c]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
            <p className="text-xs">Carregando músicas da playlist...</p>
          </div>
        ) : error && tracks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center text-[#71778c] bg-rose-950/15 border border-rose-500/25 rounded-xl p-6 animate-view-fade">
            <AlertCircle className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-semibold text-white">Erro ao carregar playlist</p>
            <p className="text-xs text-[#8c91a4] max-w-sm">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            )}
          </div>
        ) : tracks.length === 0 ? (
          <div className="h-32 flex flex-col items-center justify-center gap-2 text-[#71778c] border border-dashed border-[#1f232e] rounded-xl">
            <Music className="w-6 h-6 text-[#343a4e]" />
            <p className="text-xs">Nenhuma faixa encontrada nesta playlist.</p>
          </div>
        ) : displayedTracks.length === 0 ? (
          <div className="h-40 flex flex-col items-center justify-center gap-3 text-[#71778c] border border-dashed border-[#1f232e] rounded-xl p-4">
            <SearchX className="w-8 h-8 text-[var(--accent)]" />
            <div className="text-center">
              <p className="text-sm font-semibold text-white">Nenhuma música encontrada</p>
              <p className="text-xs text-[#8c91a4] mt-0.5">
                Nenhum resultado corresponde a "{searchFilter}".
              </p>
            </div>
            <button
              onClick={() => setSearchFilter("")}
              className="text-xs bg-[#1f232e] hover:bg-[#2b3040] text-white px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              Limpar busca
            </button>
          </div>
        ) : (
          <VirtualizedTrackList
            tracks={displayedTracks}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            loadingTrackId={loadingTrackId}
            playlistId={playlist.id}
            canReorder={
              !isVirtualCollection &&
              sortBy === "original" &&
              !searchFilter.trim() &&
              !!onReorderTrack
            }
            onReorderTrack={onReorderTrack}
            onPlayTrack={handlePlayDisplayedTrack}
            onTogglePlayPause={onTogglePlayPause}
            parentRef={scrollRef}
          />
        )}
      </div>

      {/* Toast de Confirmação Visual de Download */}
      {downloadFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-24 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-medium animate-view-fade ${
            downloadFeedback.type === "success"
              ? "bg-emerald-950/95 border-emerald-500/50 text-emerald-200 shadow-emerald-950/50"
              : downloadFeedback.type === "error"
              ? "bg-red-950/95 border-red-500/50 text-red-200 shadow-red-950/50"
              : "bg-[#181c2b]/95 border-[#2b3248] text-[#c4c8d8]"
          }`}
        >
          {downloadFeedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : downloadFeedback.type === "error" ? (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          ) : (
            <Download className="w-4 h-4 text-[var(--accent)] shrink-0" />
          )}
          <span>{downloadFeedback.message}</span>
          <button
            type="button"
            onClick={() => setDownloadFeedback(null)}
            className="ml-2 text-white/50 hover:text-white p-0.5 rounded cursor-pointer"
            title="Fechar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
});
