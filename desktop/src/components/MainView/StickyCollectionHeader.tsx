import React, { memo, useEffect, useState } from "react";
import { Disc3, Mic2, Music, Pause, Play, Search, Shuffle, X } from "lucide-react";
import { upgradeArtworkQuality } from "../../utils/artwork";

export interface StickyCollectionHeaderProps {
  heroRef: React.RefObject<HTMLElement | null>;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  title: string;
  subtitle?: string;
  artworkUrl?: string | null;
  fallbackIcon?: "playlist" | "album" | "artist";
  isPlayingCollection: boolean;
  isPlayingAudio: boolean;
  disabledPlay?: boolean;
  onPlayToggle: () => void;
  onShuffle?: () => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
}

export const StickyCollectionHeader = memo(function StickyCollectionHeader({
  heroRef,
  scrollContainerRef,
  title,
  subtitle,
  artworkUrl,
  fallbackIcon = "playlist",
  isPlayingCollection,
  isPlayingAudio,
  disabledPlay = false,
  onPlayToggle,
  onShuffle,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Filtrar faixas...",
}: StickyCollectionHeaderProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [artworkUrl, title]);

  useEffect(() => {
    const heroEl = heroRef.current;
    const scrollEl =
      scrollContainerRef?.current ??
      (heroEl?.closest("main") as HTMLElement | null);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined" && heroEl) {
      try {
        observer = new IntersectionObserver(
          (entries) => {
            const entry = entries[0];
            if (entry) {
              setIsVisible(!entry.isIntersecting && entry.boundingClientRect.top < 40);
            }
          },
          {
            root: scrollEl || null,
            threshold: 0.08,
          }
        );
        observer.observe(heroEl);
      } catch {
        observer = null;
      }
    }

    const onScroll = () => {
      if (!scrollEl) return;
      const shouldShow = scrollEl.scrollTop > 160;
      setIsVisible((prev) => (prev === shouldShow ? prev : shouldShow));
    };

    if (scrollEl) {
      scrollEl.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    return () => {
      observer?.disconnect();
      if (scrollEl) {
        scrollEl.removeEventListener("scroll", onScroll);
      }
    };
  }, [heroRef, scrollContainerRef, title]);

  const showPause = isPlayingCollection && isPlayingAudio;

  return (
    <div className="sticky -top-6 z-30 h-0 overflow-visible pointer-events-none select-none">
      <div
        data-testid="sticky-collection-header"
        data-visible={String(isVisible)}
        aria-hidden={!isVisible}
        className={`-mx-6 px-5 h-[52px] bg-[#0c0e16]/92 backdrop-blur-xl border-b border-white/[0.08] shadow-[0_10px_28px_rgba(0,0,0,0.58)] flex items-center justify-between gap-3 transition-[opacity,transform] duration-200 ease-out will-change-[opacity,transform] ${
          isVisible
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-2 pointer-events-none"
        }`}
      >
        {/* Esquerda: Mini-capa 32px + Título + Subtítulo (montado apenas quando visível: zero DOM duplicado no topo) */}
        {isVisible && (
          <>
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-lg overflow-hidden bg-[#171a26] border border-white/[0.08] shrink-0 flex items-center justify-center shadow-sm">
                {artworkUrl && !imgErr ? (
                  <img
                    src={upgradeArtworkQuality(artworkUrl, undefined, "thumb")}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setImgErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : fallbackIcon === "artist" ? (
                  <Mic2 className="w-4 h-4 text-[#71778c]" />
                ) : fallbackIcon === "album" ? (
                  <Disc3 className="w-4 h-4 text-[#71778c]" />
                ) : (
                  <Music className="w-4 h-4 text-[#71778c]" />
                )}
              </div>

              <div className="min-w-0 flex items-baseline gap-2">
                <span className="text-sm font-bold text-white truncate">{title}</span>
                {subtitle && (
                  <span className="hidden md:inline text-[11px] text-[#7f869e] truncate">
                    {subtitle}
                  </span>
                )}
              </div>
            </div>

            {/* Direita: Filtro Rápido (quando suportado) + Shuffle + Play/Pause */}
            <div className="flex items-center gap-2 shrink-0">
              {typeof searchValue === "string" && onSearchChange && (
                <div className="relative hidden sm:block w-44 md:w-52">
                  <Search className="w-3.5 h-3.5 text-[#687089] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={`${searchPlaceholder} (barra fixa)`}
                    className="w-full h-8 pl-8 pr-7 rounded-full bg-white/[0.05] border border-white/[0.08] focus:border-[var(--accent)] text-xs text-white placeholder-[#687089] outline-none transition-colors"
                  />
                  {searchValue && (
                    <button
                      type="button"
                      onClick={() => onSearchChange("")}
                      aria-label="Limpar filtro rápido"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7f869e] hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {onShuffle && (
                <button
                  type="button"
                  onClick={onShuffle}
                  disabled={disabledPlay}
                  title="Reproduzir em ordem aleatória"
                  aria-label="Embaralhar coleção"
                  className="w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-[#c4c8d8] hover:text-white flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onPlayToggle}
                disabled={disabledPlay}
                aria-label={showPause ? `Pausar ${title}` : `Reproduzir ${title}`}
                className="h-8 px-4 rounded-full bg-[var(--accent)] hover:opacity-90 active:scale-95 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[var(--accent-glow)]/25 transition-[opacity,transform] cursor-pointer"
              >
                {showPause ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Pausar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    <span>Reproduzir</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
});
