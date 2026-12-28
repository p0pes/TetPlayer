import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Search,
  Loader2,
  Music,
  X,
  SearchX,
  Disc3,
  LayoutGrid,
  AlertCircle,
  RefreshCw,
  Clock,
  Flame,
  Trash2,
} from "lucide-react";
import { Track, Album, Playlist, PlaybackStats } from "../../types";
import { VirtualizedTrackList } from "./VirtualizedTrackList";
import { AlbumCard } from "./AlbumCard";
import { buildLibraryTrackMap } from "../../services/libraryIndex";

const RECENT_SEARCHES_KEY = "tetplayer_recent_searches";
const MAX_RECENT_SEARCHES = 8;

function loadRecentSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]): void {
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // ignore storage quota errors
  }
}

export type SearchFilterSection = "all" | "tracks" | "albums";

interface SearchViewProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  onSearch: (e?: React.FormEvent, customQuery?: string) => void;
  onQuickSearch?: (query: string) => void;
  isSearching: boolean;
  searchResults: Track[];
  searchAlbums?: Album[];
  currentTrack: Track | null;
  isPlaying: boolean;
  loadingTrackId: string | null;
  onPlayTrack: (track: Track, index: number) => void;
  onTogglePlayPause?: () => void;
  onSelectAlbum?: (album: Album) => void;
  onPlayAlbumQuick?: (album: Album, e: React.MouseEvent) => void;
  pinnedAlbumIds?: string[];
  onTogglePinAlbum?: (albumId: string, e: React.MouseEvent) => void;
  playlists?: Playlist[];
  scrollRef: React.RefObject<HTMLElement | null>;
  hasSearched?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export const SearchView = React.memo(function SearchView({
  searchQuery,
  setSearchQuery,
  onSearch,
  onQuickSearch,
  isSearching,
  searchResults,
  searchAlbums = [],
  currentTrack,
  isPlaying,
  loadingTrackId,
  onPlayTrack,
  onTogglePlayPause,
  onSelectAlbum,
  onPlayAlbumQuick,
  pinnedAlbumIds = [],
  onTogglePinAlbum,
  playlists = [],
  scrollRef,
  hasSearched = false,
  error,
  onRetry,
}: SearchViewProps) {
  const [filterSection, setFilterSection] = useState<SearchFilterSection>("all");
  const [lastSubmittedQuery, setLastSubmittedQuery] = useState(searchQuery);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());
  const [topArtists, setTopArtists] = useState<string[]>([]);
  const [libraryRevision, setLibraryRevision] = useState(0);
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  // Atualiza crachás "Na biblioteca" em 0ms quando o usuário curte ou altera playlists
  useEffect(() => {
    const bump = () => setLibraryRevision((v) => v + 1);
    window.addEventListener("tetplayer:likes-updated", bump);
    window.addEventListener("tetplayer:library-tracks-changed", bump);
    return () => {
      window.removeEventListener("tetplayer:likes-updated", bump);
      window.removeEventListener("tetplayer:library-tracks-changed", bump);
    };
  }, []);

  const pinnedSet = useMemo(() => new Set(pinnedAlbumIds), [pinnedAlbumIds]);
  const savedTrackMap = useMemo(
    () => (playlists.length > 0 ? buildLibraryTrackMap(playlists) : undefined),
    [playlists, searchResults, libraryRevision]
  );

  const recordRecentSearch = useCallback((rawTerm: string) => {
    const cleaned = rawTerm.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => {
      const next = [
        cleaned,
        ...prev.filter((item) => item.toLowerCase() !== cleaned.toLowerCase()),
      ].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleRemoveRecentSearch = useCallback((termToRemove: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== termToRemove);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleClearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    saveRecentSearches([]);
  }, []);

  const triggerChipSearch = useCallback(
    (term: string) => {
      const cleaned = term.trim();
      if (!cleaned) return;
      recordRecentSearch(cleaned);
      setLastSubmittedQuery(cleaned);
      if (onQuickSearch) {
        onQuickSearch(cleaned);
      } else {
        setSearchQuery(cleaned);
        onSearch(undefined, cleaned);
      }
    },
    [onQuickSearch, setSearchQuery, onSearch, recordRecentSearch]
  );

  // Carrega top artistas locais do SQLite para sugestões rápidas no estado inicial (silencioso fora do Tauri)
  useEffect(() => {
    let cancelled = false;
    invoke<PlaybackStats>("get_playback_stats", { timeframeDays: null })
      .then((stats) => {
        if (cancelled || !stats?.top_artists) return;
        const names = stats.top_artists
          .map((a) => a.artist?.trim())
          .filter((name): name is string => Boolean(name))
          .slice(0, 8);
        setTopArtists(names);
      })
      .catch(() => {
        // Ambiente web/teste sem IPC Tauri
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectAlbumCard = useCallback(
    (al: Album) => {
      onSelectAlbum?.(al);
    },
    [onSelectAlbum]
  );

  const handlePlayAlbumCard = useCallback(
    (al: Album, e: React.MouseEvent) => {
      onPlayAlbumQuick?.(al, e);
    },
    [onPlayAlbumQuick]
  );

  const handleFormSubmit = useCallback(
    (e?: React.FormEvent) => {
      const submitted = searchQueryRef.current.trim();
      if (submitted) {
        recordRecentSearch(submitted);
      }
      setLastSubmittedQuery(searchQueryRef.current);
      onSearch(e);
    },
    [onSearch, recordRecentSearch]
  );

  // Reseta filtro ativo ao iniciar nova busca ou quando a aba filtrada ficar sem resultados tendo resultados em outra categoria
  useEffect(() => {
    if (isSearching) {
      setFilterSection("all");
      setLastSubmittedQuery(searchQueryRef.current);
    }
  }, [isSearching]);

  useEffect(() => {
    if (filterSection === "albums" && searchAlbums.length === 0 && searchResults.length > 0) {
      setFilterSection("all");
    } else if (filterSection === "tracks" && searchResults.length === 0 && searchAlbums.length > 0) {
      setFilterSection("all");
    }
  }, [filterSection, searchAlbums.length, searchResults.length]);

  const totalResults = searchResults.length + searchAlbums.length;
  const filterIdx = filterSection === "all" ? 0 : filterSection === "tracks" ? 1 : 2;

  const isInitialEmptyState = !hasSearched && !isSearching && !error && totalResults === 0;

  return (
    <div className="space-y-6">
      {/* Campo de Busca (centralizado em monitores largos no estado vazio estilo Spotlight — Seção 6.5.C) */}
      <form
        onSubmit={handleFormSubmit}
        className={`flex gap-2 ${
          isInitialEmptyState ? "max-w-3xl mx-auto pt-3 sm:pt-6" : "max-w-2xl"
        }`}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5e6479]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar músicas, artistas ou álbuns..."
            className="w-full bg-[#12141c] border border-[#232733] rounded-xl pl-10 pr-9 py-2.5 text-sm text-white placeholder-[#5e6479] focus:outline-none focus:border-[var(--accent)] transition-colors"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              title="Limpar pesquisa"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71778c] hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={isSearching}
          className="bg-[var(--accent)] hover:opacity-90 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl shadow-lg shadow-[var(--accent-glow)] flex items-center gap-2 transition-[transform,opacity,background-color,color] cursor-pointer"
        >
          {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Buscar
        </button>
      </form>

      {/* Segmented Control de Filtro de Busca (largura fluida para contadores de 3+ dígitos) */}
      {hasSearched && totalResults > 0 && !isSearching && (
        <div className="relative inline-grid grid-cols-3 items-center p-1 bg-[#12141f] border border-[#272c3f] rounded-xl select-none self-start animate-view-fade">
          <div
            className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[var(--accent)] shadow-md shadow-[var(--accent-glow)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none will-change-transform"
            style={{
              transform: `translate3d(${filterIdx * 100}%, 0, 0)`,
            }}
          />

          <button
            type="button"
            onClick={() => setFilterSection("all")}
            className={`relative z-10 min-w-[112px] px-3 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              filterSection === "all" ? "text-white font-bold" : "text-[#8c91a4] hover:text-white"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Tudo</span>
            <span className="text-[10px] opacity-75 font-mono">({totalResults})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterSection("tracks")}
            className={`relative z-10 min-w-[112px] px-3 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              filterSection === "tracks" ? "text-white font-bold" : "text-[#8c91a4] hover:text-white"
            }`}
          >
            <Music className="w-3.5 h-3.5 shrink-0" />
            <span>Músicas</span>
            <span className="text-[10px] opacity-75 font-mono">({searchResults.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterSection("albums")}
            className={`relative z-10 min-w-[112px] px-3 flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap ${
              filterSection === "albums" ? "text-white font-bold" : "text-[#8c91a4] hover:text-white"
            }`}
          >
            <Disc3 className="w-3.5 h-3.5 shrink-0" />
            <span>Álbuns</span>
            <span className="text-[10px] opacity-75 font-mono">({searchAlbums.length})</span>
          </button>
        </div>
      )}

      {/* Resultados da Busca */}
      <div className="space-y-6">
        {isSearching ? (
          <div className="h-48 flex flex-col items-center justify-center gap-2 text-[#71778c]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
            <p className="text-xs">Buscando músicas e álbuns no YouTube Music...</p>
          </div>
        ) : error && totalResults === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#71778c] bg-rose-950/15 border border-rose-500/25 rounded-xl p-6 text-center animate-view-fade">
            <AlertCircle className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-semibold text-white">Erro ao realizar busca</p>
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
        ) : totalResults === 0 ? (
          hasSearched ? (
            <div className="h-48 flex flex-col items-center justify-center gap-2.5 text-[#71778c] border border-dashed border-[#232838] rounded-xl p-6 text-center animate-view-fade">
              <SearchX className="w-8 h-8 text-[#5e6479]" />
              <p className="text-sm font-semibold text-white">
                Nenhum resultado encontrado para &ldquo;{lastSubmittedQuery || searchQuery}&rdquo;
              </p>
              <p className="text-xs text-[#8c91a4] max-w-sm">
                Verifique se o nome está correto ou tente buscar por termos mais genéricos, outros artistas ou álbuns.
              </p>
            </div>
          ) : (
            <div className="space-y-6 max-w-3xl mx-auto animate-view-fade">
              {/* Buscas Recentes (Item 4.5) */}
              {recentSearches.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#9ca2b8] uppercase tracking-wider flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      <span>Buscas Recentes</span>
                    </h3>
                    <button
                      type="button"
                      onClick={handleClearRecentSearches}
                      className="inline-flex items-center gap-1 text-[11px] text-[#71778c] hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Limpar</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 max-w-3xl">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="group inline-flex items-center bg-[#141724] hover:bg-[#1a1f30] border border-[#23283a] hover:border-[var(--accent-border)] rounded-full transition-colors overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => triggerChipSearch(term)}
                          className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-xs font-medium text-[#d1d5db] group-hover:text-white cursor-pointer"
                        >
                          <Clock className="w-3 h-3 text-[#63697e] group-hover:text-[var(--accent-text)] shrink-0" />
                          <span>{term}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRecentSearch(term)}
                          title={`Remover "${term}" do histórico`}
                          aria-label={`Remover "${term}" das buscas recentes`}
                          className="pr-2.5 pl-1 py-1.5 text-[#5e6479] hover:text-white cursor-pointer transition-colors"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Top Artistas do Histórico Local (SQLite) */}
              {topArtists.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-xs font-bold text-[#9ca2b8] uppercase tracking-wider flex items-center gap-2">
                    <Flame className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Seus Artistas Mais Ouvidos</span>
                  </h3>
                  <div className="flex flex-wrap gap-2 max-w-3xl">
                    {topArtists.map((artist) => (
                      <button
                        key={artist}
                        type="button"
                        onClick={() => triggerChipSearch(artist)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent-subtle)]/60 hover:bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        <Search className="w-3 h-3 text-[var(--accent-text)] shrink-0" />
                        <span>{artist}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Estado inicial limpo quando ainda não há histórico nem artistas no SQLite */}
              {recentSearches.length === 0 && topArtists.length === 0 && (
                <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-[#71778c] bg-[#12141c]/50 border border-white/[0.06] rounded-2xl text-center px-6">
                  <div className="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center justify-center">
                    <Search className="w-5 h-5 text-[var(--accent-text)]" />
                  </div>
                  <p className="text-sm font-semibold text-white">Explore o catálogo do YouTube Music</p>
                  <p className="text-xs text-[#8c91a4] max-w-sm">
                    Pesquise por músicas, artistas ou álbuns acima — suas buscas recentes aparecerão aqui automaticamente.
                  </p>
                </div>
              )}
            </div>
          )
        ) : (
          <div className="space-y-6 animate-view-fade">
            {/* Seção de Álbuns (quando na aba Tudo ou Álbuns) */}
            {(filterSection === "all" || filterSection === "albums") && searchAlbums.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-white/5">
                  <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                    <Disc3 className="w-4 h-4 text-[var(--accent-text)]" />
                    <span>Álbuns Encontrados ({searchAlbums.length})</span>
                  </h3>
                  {filterSection === "all" && searchAlbums.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setFilterSection("albums")}
                      className="text-xs text-[var(--accent-text)] hover:underline cursor-pointer font-medium"
                    >
                      Ver todos os álbuns ({searchAlbums.length}) →
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
                  {(filterSection === "all" ? searchAlbums.slice(0, 6) : searchAlbums).map((album) => (
                    <AlbumCard
                      key={album.id}
                      album={album}
                      onSelect={handleSelectAlbumCard}
                      onPlay={handlePlayAlbumCard}
                      isPinned={pinnedSet.has(album.id)}
                      onTogglePin={onTogglePinAlbum}
                      density="compact"
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Seção de Músicas (quando na aba Tudo ou Músicas) */}
            {(filterSection === "all" || filterSection === "tracks") && searchResults.length > 0 && (
              <div className="space-y-3">
                {filterSection === "all" && searchAlbums.length > 0 && (
                  <div className="flex items-center justify-between pb-1 border-b border-white/5">
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Music className="w-4 h-4 text-[var(--accent-text)]" />
                      <span>Músicas ({searchResults.length})</span>
                    </h3>
                  </div>
                )}
                <VirtualizedTrackList
                  tracks={searchResults}
                  currentTrack={currentTrack}
                  isPlaying={isPlaying}
                  loadingTrackId={loadingTrackId}
                  savedTrackMap={savedTrackMap}
                  onPlayTrack={onPlayTrack}
                  onTogglePlayPause={onTogglePlayPause}
                  parentRef={scrollRef}
                />
              </div>
            )}

            {/* Mensagens de aba vazia */}
            {filterSection === "albums" && searchAlbums.length === 0 && (
              <div className="py-12 text-center text-[#71778c]">
                <p className="text-sm">Nenhum álbum encontrado para esta pesquisa.</p>
              </div>
            )}
            {filterSection === "tracks" && searchResults.length === 0 && (
              <div className="py-12 text-center text-[#71778c]">
                <p className="text-sm">Nenhuma música encontrada para esta pesquisa.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
