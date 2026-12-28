import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Mic2,
  Play,
  Pause,
  Shuffle,
  Loader2,
  Clock,
  MoreVertical,
  Check,
  Share2,
  ListPlus,
  Search,
  X,
  ArrowUpDown,
  ChevronDown,
  SearchX,
  Disc3,
  Heart,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { Album, ArtistDetail, Track } from "../../types";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import {
  formatCollectionDuration,
  formatTrackCount,
  parseDurationToSeconds,
} from "../../utils/formatters";
import { triggerTrackContextMenu, triggerPlayNext } from "../../context/PlayerContext";
import { useLikedTrack } from "../../services/likes";
import { useTrackDownload } from "../../services/downloads";
import { useNetworkStatus } from "../../services/network";
import { UiDensity } from "../../services/settings";
import { useUiDensity } from "../../hooks/useUiDensity";
import { AlbumCard } from "./AlbumCard";
import { StickyCollectionHeader } from "./StickyCollectionHeader";

const VIRTUALIZE_THRESHOLD = 40;

export type ArtistSortOption =
  | "popular"
  | "title"
  | "duration_desc"
  | "duration_asc";

const sortOptions: { value: ArtistSortOption; label: string }[] = [
  { value: "popular", label: "Populares / Padrão" },
  { value: "title", label: "Título (A-Z)" },
  { value: "duration_desc", label: "Duração (Mais longas)" },
  { value: "duration_asc", label: "Duração (Mais curtas)" },
];

const sortOptionLabels: Record<ArtistSortOption, string> = {
  popular: "Populares / Padrão",
  title: "Título (A-Z)",
  duration_desc: "Duração (Mais longas)",
  duration_asc: "Duração (Mais curtas)",
};

const SubtleWaveIndicator = React.memo(function SubtleWaveIndicator({
  isPlaying,
}: {
  isPlaying: boolean;
}) {
  return (
    <div
      className="flex items-end justify-center gap-[2.5px] h-3.5 w-5 px-0.5"
      aria-hidden="true"
      title={isPlaying ? "Reproduzindo faixa" : "Faixa pausada"}
    >
      {[
        { dur: "1.4s", delay: "0s" },
        { dur: "1.6s", delay: "0.35s" },
        { dur: "1.3s", delay: "0.7s" },
        { dur: "1.5s", delay: "1.05s" },
      ].map((b, i) => (
        <span
          key={i}
          className="w-[2.5px] h-full rounded-full bg-[var(--accent)] shadow-[0_0_5px_var(--accent-glow)] will-change-transform"
          style={{
            transformOrigin: "bottom",
            animation: isPlaying
              ? `subtle-equalizer-wave ${b.dur} ease-in-out infinite alternate`
              : "none",
            animationDelay: isPlaying ? b.delay : undefined,
            transform: isPlaying ? undefined : "scaleY(0.25)",
          }}
        />
      ))}
    </div>
  );
});

interface ArtistTrackRowProps {
  track: Track;
  idx: number;
  displayedTracks: Track[];
  displayName: string;
  isCurrent: boolean;
  isPlaying: boolean;
  isLoadingThis: boolean;
  density: UiDensity;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
}

const ArtistTrackRow = React.memo(function ArtistTrackRow({
  track,
  idx,
  displayedTracks,
  displayName,
  isCurrent,
  isPlaying,
  isLoadingThis,
  density,
  onPlayTrack,
  onTogglePlayPause,
}: ArtistTrackRowProps) {
  const { isLiked, toggleLike } = useLikedTrack(track);
  const { isDownloaded: isTrackDownloaded, isDownloading: isTrackDownloading } =
    useTrackDownload(track);
  const { isOnline } = useNetworkStatus();
  const [queuedFeedback, setQueuedFeedback] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const isUnavailableOffline = !isOnline && !isTrackDownloaded;

  const activateTrack = () => {
    if (isCurrent && onTogglePlayPause) {
      onTogglePlayPause();
    } else {
      onPlayTrack(track, idx, displayedTracks);
    }
  };

  const rowHeightClass =
    density === "compact"
      ? "h-[42px] px-2.5 rounded-lg"
      : density === "comfortable"
        ? "min-h-[62px] py-3 px-3.5 rounded-xl"
        : "min-h-[54px] py-2 px-3 rounded-xl";

  const thumbClass =
    density === "compact"
      ? "w-7 h-7 rounded-md"
      : density === "comfortable"
        ? "w-11 h-11 rounded-lg"
        : "w-10 h-10 rounded-lg";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Tocar ${track.title} de ${track.artist || displayName}`}
      onClick={activateTrack}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          activateTrack();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerTrackContextMenu(e, track);
      }}
      className={`flex items-center justify-between ${rowHeightClass} transition-colors cursor-pointer group focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] ${
        isCurrent
          ? "bg-[#181b28] text-[var(--accent-text)]"
          : "hover:bg-white/[0.04] text-zinc-300 hover:text-white"
      } ${isUnavailableOffline ? "opacity-45" : ""}`}
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        {/* Numeração / Indicador de Play */}
        <div className="w-6 text-center text-xs font-mono shrink-0 text-[#63697e] group-hover:text-white flex items-center justify-center">
          {isLoadingThis ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
          ) : isCurrent ? (
            <>
              <div className="group-hover:hidden flex items-center justify-center">
                <SubtleWaveIndicator isPlaying={isPlaying} />
              </div>
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5 fill-current hidden group-hover:block text-[var(--accent)]" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current hidden group-hover:block text-[var(--accent)]" />
              )}
            </>
          ) : (
            <>
              <span className="group-hover:hidden">{idx + 1}</span>
              <Play className="w-3.5 h-3.5 fill-current hidden group-hover:block" />
            </>
          )}
        </div>

        {/* Capa da Faixa */}
        <div className={`${thumbClass} overflow-hidden bg-[#161824] border border-white/5 shrink-0 flex items-center justify-center`}>
          {track.artwork_url ? (
            <img
              src={upgradeArtworkQuality(track.artwork_url, track.id, "thumb")}
              alt={track.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(e) => handleArtworkError(e, track.id)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Disc3 className="w-4 h-4 text-[#63697e]" />
          )}
        </div>

        {/* Título, Indicador Offline, Colaboradores e Álbum */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p
              className={`${density === "compact" ? "text-xs" : "text-xs sm:text-sm"} font-semibold truncate ${
                isCurrent ? "text-[var(--accent-text)]" : "text-white"
              }`}
            >
              {track.title}
            </p>
            {isTrackDownloading ? (
              <Loader2
                className="w-3.5 h-3.5 text-[var(--accent)] animate-spin shrink-0"
                aria-label="Baixando para reprodução offline..."
              />
            ) : isTrackDownloaded ? (
              <span title="Baixada para reprodução offline" className="shrink-0 inline-flex">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#8c91a4] truncate leading-tight">
            <span className="truncate">{track.artist || displayName}</span>
            {track.album && (
              <>
                <span className="text-[#63697e]">•</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    window.dispatchEvent(
                      new CustomEvent("tetplayer:open-album", {
                        detail: {
                          albumId: track.album_id,
                          albumTitle: track.album,
                          artist: track.artist || displayName,
                          artworkUrl: track.artwork_url,
                        },
                      })
                    );
                  }}
                  className="hover:text-white hover:underline cursor-pointer transition-colors truncate"
                  title={`Ir para o álbum ${track.album}`}
                >
                  {track.album}
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Curtir, Tocar a seguir (1 clique) + Duração e Menu de Contexto */}
      <div className="flex items-center gap-1.5 shrink-0 pl-3">
        <button
          type="button"
          onClick={toggleLike}
          title={isLiked ? "Remover dos Favoritos" : "Curtir música"}
          aria-label={isLiked ? "Remover dos Favoritos" : "Curtir música"}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            isLiked
              ? "text-rose-500 opacity-100 hover:bg-rose-500/10"
              : "text-[#71778c] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-400 hover:bg-white/10"
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-rose-500" : ""}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerPlayNext(track);
            setQueuedFeedback(true);
            if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = setTimeout(() => setQueuedFeedback(false), 1200);
          }}
          title={queuedFeedback ? "Adicionada para tocar a seguir!" : "Tocar a seguir"}
          aria-label={`Tocar a seguir: ${track.title}`}
          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
            queuedFeedback
              ? "text-emerald-400 bg-emerald-500/15 opacity-100"
              : "text-[#71778c] hover:text-[var(--accent-text)] hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100"
          }`}
        >
          {queuedFeedback ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <ListPlus className="w-3.5 h-3.5" />
          )}
        </button>

        <span className="text-xs font-mono text-[#71778c] w-10 text-right tabular-nums">
          {track.duration || ""}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerTrackContextMenu(e, track);
          }}
          aria-label="Mais opções"
          className="p-1.5 rounded-lg text-[#71778c] hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-colors cursor-pointer"
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

const VirtualizedArtistTrackList = React.memo(function VirtualizedArtistTrackList({
  tracks,
  displayName,
  currentTrackId,
  isPlaying,
  loadingTrackId,
  density,
  scrollRef,
  onPlayTrack,
  onTogglePlayPause,
}: {
  tracks: Track[];
  displayName: string;
  currentTrackId: string | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  density: UiDensity;
  scrollRef?: React.RefObject<HTMLElement | null>;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
}) {
  const listContainerRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);

  const rowHeight =
    density === "compact" ? 44 : density === "comfortable" ? 64 : 56;

  useEffect(() => {
    const updateMargin = () => {
      if (listContainerRef.current && scrollRef?.current) {
        const listRect = listContainerRef.current.getBoundingClientRect();
        const scrollRect = scrollRef.current.getBoundingClientRect();
        const offset = listRect.top - scrollRect.top + scrollRef.current.scrollTop;
        setScrollMargin(Math.max(0, offset));
      }
    };
    updateMargin();
    window.addEventListener("resize", updateMargin);
    return () => window.removeEventListener("resize", updateMargin);
  }, [scrollRef, tracks.length, density]);

  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => scrollRef?.current ?? listContainerRef.current,
    estimateSize: () => rowHeight,
    overscan: 8,
    scrollMargin: scrollRef?.current ? scrollMargin : 0,
  });

  useEffect(() => {
    virtualizer.measure();
  }, [density, virtualizer]);

  const virtualItems = virtualizer.getVirtualItems();
  const effectiveMargin = scrollRef?.current ? virtualizer.options.scrollMargin : 0;

  return (
    <div
      ref={listContainerRef}
      style={{
        height: `${virtualizer.getTotalSize()}px`,
        width: "100%",
        position: "relative",
      }}
      className="mt-1"
    >
      {virtualItems.map((virtualRow) => {
        const track = tracks[virtualRow.index];
        if (!track) return null;
        return (
          <div
            key={`${track.id}-${virtualRow.index}`}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: `${virtualRow.size}px`,
              transform: `translate3d(0, ${virtualRow.start - effectiveMargin}px, 0)`,
            }}
          >
            <ArtistTrackRow
              track={track}
              idx={virtualRow.index}
              displayedTracks={tracks}
              displayName={displayName}
              isCurrent={currentTrackId === track.id}
              isPlaying={currentTrackId === track.id && isPlaying}
              isLoadingThis={loadingTrackId === track.id}
              density={density}
              onPlayTrack={onPlayTrack}
              onTogglePlayPause={onTogglePlayPause}
            />
          </div>
        );
      })}
    </div>
  );
});

interface ArtistDetailViewProps {
  artistName: string;
  artistId?: string;
  artistDetail: ArtistDetail | null;
  isLoading: boolean;
  currentTrack: Track | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  onBack: () => void;
  onPlayArtistTracks: (tracks: Track[], startIndex?: number, shuffle?: boolean) => void;
  onPlayTrack: (track: Track, index: number, customQueue?: Track[]) => void;
  onTogglePlayPause?: () => void;
  onSelectAlbum?: (album: Album) => void;
  onPlayAlbumQuick?: (album: Album, e: React.MouseEvent) => void;
  pinnedAlbumIds?: string[];
  onTogglePinAlbum?: (albumId: string, e: React.MouseEvent) => void;
  scrollRef?: React.RefObject<HTMLElement | null>;
  error?: string | null;
  onRetry?: () => void;
}

export const ArtistDetailView = React.memo(function ArtistDetailView({
  artistName,
  artistId,
  artistDetail,
  isLoading,
  currentTrack,
  isPlaying,
  loadingTrackId,
  onPlayArtistTracks,
  onPlayTrack,
  onTogglePlayPause,
  onSelectAlbum,
  onPlayAlbumQuick,
  pinnedAlbumIds = [],
  onTogglePinAlbum,
  scrollRef,
  error,
  onRetry,
}: ArtistDetailViewProps) {
  const density = useUiDensity();
  const [hasImageError, setHasImageError] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isBioExpanded, setIsBioExpanded] = useState(false);
  const [searchFilter, setSearchFilter] = useState("");
  const [sortBy, setSortBy] = useState<ArtistSortOption>("popular");
  const [isSortOpen, setIsSortOpen] = useState(false);

  const filterInputRef = useRef<HTMLInputElement>(null);
  const sortRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heroHeaderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const displayName = artistDetail?.name || artistName;
  const effectiveId = artistDetail?.id || artistId || "";
  const tracks = useMemo(() => artistDetail?.tracks || [], [artistDetail]);
  const albums = useMemo(() => artistDetail?.albums || [], [artistDetail]);
  const artworkUrl = artistDetail?.artwork_url || tracks[0]?.artwork_url || albums[0]?.artwork_url;

  const pinnedSet = useMemo(() => new Set(pinnedAlbumIds), [pinnedAlbumIds]);

  useEffect(() => {
    setHasImageError(false);
    setIsBioExpanded(false);
    setSearchFilter("");
    setSortBy("popular");
    setIsSortOpen(false);
  }, [artistName, artistId, artistDetail?.id]);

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

  // Atalho global Ctrl+F / Cmd+F para focar o filtro de músicas do artista
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        if (
          filterInputRef.current?.closest("[inert]") ||
          document.querySelector("[role='dialog']")
        ) {
          return;
        }
        if (filterInputRef.current) {
          e.preventDefault();
          filterInputRef.current.focus();
          filterInputRef.current.select();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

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

    if (sortBy === "popular") return result;

    const sorted = [...result];
    if (sortBy === "title") {
      sorted.sort((a, b) =>
        a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" })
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

  const totalDurationText = useMemo(() => {
    const totalSec = tracks.reduce(
      (acc, t) => acc + parseDurationToSeconds(t.duration, t.duration_seconds),
      0
    );
    return formatCollectionDuration(totalSec);
  }, [tracks]);

  const isCurrentArtistPlaying = useMemo(() => {
    if (!currentTrack || tracks.length === 0) return false;
    return tracks.some((t) => t.id === currentTrack.id);
  }, [currentTrack, tracks]);

  const handlePlayAllClick = () => {
    const target = displayedTracks.length > 0 ? displayedTracks : tracks;
    if (target.length === 0) return;
    if (isCurrentArtistPlaying && onTogglePlayPause && !searchFilter.trim()) {
      onTogglePlayPause();
    } else {
      onPlayArtistTracks(target, 0, false);
    }
  };

  const handleShuffleClick = () => {
    const target = displayedTracks.length > 0 ? displayedTracks : tracks;
    if (target.length === 0) return;
    onPlayArtistTracks(target, 0, true);
  };

  const handleAddToPlaylist = () => {
    const target = displayedTracks.length > 0 ? displayedTracks : tracks;
    if (target.length === 0) return;
    window.dispatchEvent(
      new CustomEvent("tetplayer:open-add-tracks-to-playlist", {
        detail: {
          tracks: target,
          albumTitle: displayName,
        },
      })
    );
  };

  const handleCopyLink = () => {
    const url = effectiveId.startsWith("UC")
      ? `https://music.youtube.com/channel/${effectiveId}`
      : `https://music.youtube.com/search?q=${encodeURIComponent(displayName)}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setIsCopied(true);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setIsCopied(false), 2200);
      })
      .catch(() => {
        // Clipboard pode falhar sem foco
      });
  };

  const handleSelectAlbumCard = useCallback(
    (a: Album) => {
      onSelectAlbum?.(a);
    },
    [onSelectAlbum]
  );

  return (
    <div className="space-y-5 animate-view-fade">
      <StickyCollectionHeader
        heroRef={heroHeaderRef}
        title={displayName}
        subtitle={tracks.length > 0 ? formatTrackCount(tracks.length) : undefined}
        artworkUrl={!hasImageError ? artworkUrl : null}
        fallbackIcon="artist"
        isPlayingCollection={isCurrentArtistPlaying && !searchFilter.trim()}
        isPlayingAudio={isPlaying}
        disabledPlay={tracks.length === 0 && displayedTracks.length === 0}
        onPlayToggle={handlePlayAllClick}
        onShuffle={handleShuffleClick}
        searchValue={searchFilter}
        onSearchChange={setSearchFilter}
        searchPlaceholder="Filtrar artista..."
      />

      {/* Header Unificado do Artista (Mesma superfície e hierarquia de Playlist e Álbum) */}
      <div
        ref={heroHeaderRef}
        className="!mt-0 relative overflow-hidden rounded-2xl bg-gradient-to-r from-[var(--accent-subtle)] via-[#161824]/92 to-[#0e1017]/92 p-6 sm:p-7 border border-white/[0.08] shadow-xl"
      >
        {/* Glow difuso via radial-gradient puro (sem blur CSS) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-30"
          style={{
            background:
              "radial-gradient(circle at 12% 18%, var(--accent-glow) 0%, transparent 48%)",
          }}
        />

        <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-7">
          {/* Avatar / Foto do Artista */}
          <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-2xl overflow-hidden bg-[#161824] border border-white/10 shrink-0 shadow-2xl relative">
            {artworkUrl && !hasImageError ? (
              <img
                src={upgradeArtworkQuality(artworkUrl, undefined, "high")}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setHasImageError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1a1d2c] to-[#0f1118] text-[#63697e]">
                <Mic2 className="w-16 h-16" />
              </div>
            )}
          </div>

          {/* Metadados e Ações Principais */}
          <div className="flex-1 flex flex-col items-center md:items-start text-center md:text-left min-w-0 w-full">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent-text)] inline-block">
              ARTISTA
            </span>

            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1.5 text-balance leading-tight">
              {displayName}
            </h1>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs sm:text-sm text-[#8c91a4] mt-2 font-medium">
              {artistDetail?.monthly_listeners && (
                <span className="text-white font-semibold">
                  {artistDetail.monthly_listeners}
                </span>
              )}
              {artistDetail?.subscribers && (
                <span>
                  {artistDetail?.monthly_listeners ? "• " : ""}
                  {artistDetail.subscribers}
                </span>
              )}
              {tracks.length > 0 && (
                <span>
                  {artistDetail?.monthly_listeners || artistDetail?.subscribers ? "• " : ""}
                  {formatTrackCount(tracks.length)}
                </span>
              )}
              {totalDurationText && (
                <span className="text-[#71778c]">• {totalDurationText}</span>
              )}
              {albums.length > 0 && (
                <span>
                  • {albums.length} {albums.length === 1 ? "lançamento" : "lançamentos"}
                </span>
              )}
            </div>

            {artistDetail?.description && (
              <div className="mt-2.5 max-w-2xl">
                <p
                  key={isBioExpanded ? "bio-expanded" : "bio-collapsed"}
                  className={`text-xs text-[#a0a5b8] leading-relaxed animate-view-fade ${
                    isBioExpanded ? "" : "line-clamp-2"
                  }`}
                >
                  {artistDetail.description}
                </p>
                {artistDetail.description.length > 140 && (
                  <button
                    type="button"
                    onClick={() => setIsBioExpanded((prev) => !prev)}
                    className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline mt-1 cursor-pointer transition-colors block"
                  >
                    {isBioExpanded ? "Mostrar menos" : "Ler biografia completa"}
                  </button>
                )}
              </div>
            )}

            {/* Barra de Ações Unificada: Primário + Ícones + Busca Ctrl+F e Ordenação */}
            <div className="mt-5 pt-4 border-t border-white/[0.08] w-full flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap justify-center md:justify-start">
                <button
                  type="button"
                  onClick={handlePlayAllClick}
                  disabled={isLoading || tracks.length === 0}
                  aria-label={
                    isCurrentArtistPlaying && isPlaying && !searchFilter.trim()
                      ? "Pausar reprodução do artista"
                      : "Reproduzir músicas do artista"
                  }
                  className="flex items-center gap-2 px-5 h-10 rounded-full bg-[var(--accent)] hover:opacity-90 active:scale-95 text-white font-bold text-xs uppercase tracking-wider transition-[transform,opacity] shadow-lg shadow-[var(--accent-glow)]/30 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCurrentArtistPlaying && isPlaying && !searchFilter.trim() ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      Pausar
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                      Reproduzir
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleShuffleClick}
                  disabled={isLoading || tracks.length === 0}
                  title="Reproduzir músicas do artista em ordem aleatória"
                  aria-label="Reproduzir aleatoriamente"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-white transition-[background-color,transform] cursor-pointer disabled:opacity-50"
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleAddToPlaylist}
                  disabled={isLoading || tracks.length === 0}
                  title="Adicionar músicas deste artista a uma playlist"
                  aria-label="Adicionar músicas à playlist"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-[var(--accent-text)] hover:text-white transition-[background-color,color,transform] cursor-pointer disabled:opacity-50"
                >
                  <ListPlus className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  title="Copiar link do artista no YouTube Music"
                  aria-label="Copiar link do artista"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-[#8c91a4] hover:text-white transition-[background-color,color,transform] cursor-pointer"
                >
                  {isCopied ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Share2 className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Busca Ctrl+F e Ordenação integradas na mesma linha */}
              {!isLoading && tracks.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-center md:justify-end">
                  <div className="relative flex-1 sm:w-56">
                    <Search className="w-3.5 h-3.5 text-[#71778c] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={filterInputRef}
                      type="text"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filtrar músicas..."
                      aria-label="Filtrar músicas do artista"
                      className="w-full pl-8 pr-14 py-2 rounded-xl bg-black/25 border border-white/10 text-xs text-white placeholder-[#71778c] focus:outline-none focus:border-[var(--accent)] transition-colors"
                    />
                    {searchFilter ? (
                      <button
                        type="button"
                        onClick={() => setSearchFilter("")}
                        aria-label="Limpar filtro"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71778c] hover:text-white p-0.5 rounded cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-[10px] font-mono text-[#7f869e]">
                        Ctrl+F
                      </kbd>
                    )}
                  </div>

                  <div ref={sortRef} className="relative flex items-center shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsSortOpen((prev) => !prev)}
                      aria-haspopup="listbox"
                      aria-expanded={isSortOpen}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-black/25 hover:bg-white/10 border border-white/10 text-xs text-zinc-200 font-medium focus:outline-none focus:border-[var(--accent)] cursor-pointer transition-colors"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#71778c] shrink-0" />
                      <span className="truncate">{sortOptionLabels[sortBy]}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 text-[#71778c] shrink-0 transition-transform duration-200 ${
                          isSortOpen ? "rotate-180 text-white" : ""
                        }`}
                      />
                    </button>

                    {isSortOpen && (
                      <div
                        role="listbox"
                        aria-label="Ordenar faixas do artista"
                        className="absolute right-0 top-full mt-1.5 w-52 rounded-xl bg-[#161925]/95 backdrop-blur-xl border border-white/10 shadow-2xl py-1.5 z-50 animate-modal-in"
                      >
                        {sortOptions.map((option) => {
                          const isSelected = sortBy === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSortBy(option.value);
                                setIsSortOpen(false);
                              }}
                              className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-[var(--accent-subtle)] text-[var(--accent-text)] font-semibold"
                                  : "text-zinc-300 hover:bg-white/5 hover:text-white"
                              }`}
                            >
                              <span>{option.label}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lista de Músicas do Artista (Alinhada diretamente com Playlist e Álbum) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] text-[11px] font-bold text-[#63697e] uppercase tracking-wider px-3 select-none">
          <div className="flex items-center gap-4">
            <span className="w-6 text-center">#</span>
            <span>Músicas de {displayName}</span>
          </div>
          <div className="flex items-center gap-2 pr-8">
            <Clock className="w-3.5 h-3.5" />
            <span>Duração</span>
          </div>
        </div>

        {isLoading && tracks.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#71778c]">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
            <span className="text-xs font-medium">
              Carregando perfil e músicas de {displayName}...
            </span>
          </div>
        ) : error && tracks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-center text-[#71778c] animate-view-fade">
            <AlertCircle className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-semibold text-white">Erro ao carregar artista</p>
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
          <div className="py-12 text-center text-[#71778c] text-xs">
            Nenhuma música encontrada para este artista.
          </div>
        ) : displayedTracks.length === 0 ? (
          <div className="py-14 flex flex-col items-center justify-center gap-3 text-[#8c91a4]">
            <SearchX className="w-10 h-10 text-[#63697e]" />
            <p className="text-sm font-medium text-zinc-300">
              Nenhuma música encontrada para &ldquo;{searchFilter}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchFilter("")}
              className="mt-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-white transition-colors cursor-pointer"
            >
              Limpar filtro
            </button>
          </div>
        ) : displayedTracks.length > VIRTUALIZE_THRESHOLD ? (
          <VirtualizedArtistTrackList
            tracks={displayedTracks}
            displayName={displayName}
            currentTrackId={currentTrack?.id ?? null}
            isPlaying={isPlaying}
            loadingTrackId={loadingTrackId}
            density={density}
            scrollRef={scrollRef}
            onPlayTrack={onPlayTrack}
            onTogglePlayPause={onTogglePlayPause}
          />
        ) : (
          <div className="divide-y divide-white/[0.03] mt-1">
            {displayedTracks.map((track, idx) => (
              <ArtistTrackRow
                key={`${track.id}-${idx}`}
                track={track}
                idx={idx}
                displayedTracks={displayedTracks}
                displayName={displayName}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={currentTrack?.id === track.id && isPlaying}
                isLoadingThis={loadingTrackId === track.id}
                density={density}
                onPlayTrack={onPlayTrack}
                onTogglePlayPause={onTogglePlayPause}
              />
            ))}
          </div>
        )}
      </div>

      {/* Discografia: Álbuns, Singles e EPs do Artista */}
      {albums.length > 0 && (
        <div className="space-y-4 pt-4 pb-6 border-t border-[#1f232e]">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <span>Discografia & Lançamentos de {displayName}</span>
            <span className="text-[11px] font-mono text-[#71778c]">({albums.length})</span>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {albums.map((albumItem) => (
              <AlbumCard
                key={albumItem.id}
                album={albumItem}
                onSelect={handleSelectAlbumCard}
                onPlay={onPlayAlbumQuick}
                isPinned={pinnedSet.has(albumItem.id)}
                onTogglePin={onTogglePinAlbum}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
});
