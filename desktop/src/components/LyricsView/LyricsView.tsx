import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  Mic2,
  Loader2,
  AlertCircle,
  RefreshCw,
  Languages,
} from "lucide-react";
import { usePlayer, usePlaybackProgress } from "../../context/PlayerContext";
import { useLyrics } from "../../hooks/useLyrics";
import { LyricLine } from "../../types";
import { LyricsFontSize, SettingsService } from "../../services/settings";
import {
  fetchRomajiLyrics,
  getCachedRomajiLines,
  hasCjkOrKana,
} from "../../services/romaji";
import { mapCounterpartTimestamp } from "../../services/streamCache";

const FONT_SIZE_ORDER: LyricsFontSize[] = ["sm", "md", "lg", "xl"];
const FONT_SIZE_LABELS: Record<LyricsFontSize, string> = {
  sm: "Pequeno",
  md: "Médio",
  lg: "Grande",
  xl: "Extra grande",
};

interface LyricTypographyScale {
  syncedLine: string;
  romajiLine: string;
  plainLine: string;
  plainRomaji: string;
}

/**
 * Escala tipográfica uniforme por nível (`sm`..`xl`):
 * Todas as linhas sincronizadas mantêm o MESMO `font-size` e `font-weight` fixos,
 * evitando mudança de altura/quebra de linha (zero efeito de "pop" ao trocar de verso).
 * A linha ativa é destacada suavemente apenas via GPU (`opacity`, `color` e `translate3d`).
 */
function getLyricTypography(
  fontSize: LyricsFontSize,
  isFocusMode: boolean,
  isVideoMode: boolean
): LyricTypographyScale {
  if (isFocusMode) {
    switch (fontSize) {
      case "sm":
        return {
          syncedLine: "text-xl sm:text-2xl xl:text-[1.65rem]",
          romajiLine: "text-sm sm:text-[15px]",
          plainLine: "text-lg sm:text-xl xl:text-[1.45rem]",
          plainRomaji: "text-sm sm:text-[15px]",
        };
      case "lg":
        return {
          syncedLine: "text-3xl sm:text-[2.2rem] xl:text-[2.5rem]",
          romajiLine: "text-base sm:text-lg",
          plainLine: "text-2xl sm:text-[1.7rem] xl:text-[1.9rem]",
          plainRomaji: "text-base sm:text-lg",
        };
      case "xl":
        return {
          syncedLine: "text-[2.1rem] sm:text-[2.55rem] xl:text-[2.9rem]",
          romajiLine: "text-lg sm:text-xl",
          plainLine: "text-[1.7rem] sm:text-[2rem] xl:text-[2.2rem]",
          plainRomaji: "text-lg sm:text-xl",
        };
      case "md":
      default:
        return {
          syncedLine: "text-2xl sm:text-3xl xl:text-[2.05rem]",
          romajiLine: "text-[15px] sm:text-base",
          plainLine: "text-xl sm:text-2xl xl:text-[1.65rem]",
          plainRomaji: "text-[15px] sm:text-base",
        };
    }
  }

  if (isVideoMode) {
    switch (fontSize) {
      case "sm":
        return {
          syncedLine: "text-base sm:text-[1.08rem] xl:text-[1.2rem]",
          romajiLine: "text-xs sm:text-[13px]",
          plainLine: "text-[15px] sm:text-base xl:text-[1.1rem]",
          plainRomaji: "text-xs sm:text-[13px]",
        };
      case "lg":
        return {
          syncedLine: "text-xl sm:text-[1.42rem] xl:text-[1.62rem]",
          romajiLine: "text-sm sm:text-[15px]",
          plainLine: "text-lg sm:text-xl xl:text-[1.38rem]",
          plainRomaji: "text-[15px]",
        };
      case "xl":
        return {
          syncedLine: "text-[1.42rem] sm:text-[1.65rem] xl:text-[1.88rem]",
          romajiLine: "text-[15px] sm:text-base",
          plainLine: "text-xl sm:text-[1.38rem] xl:text-[1.55rem]",
          plainRomaji: "text-base",
        };
      case "md":
      default:
        return {
          syncedLine: "text-lg sm:text-[1.25rem] xl:text-[1.42rem]",
          romajiLine: "text-[13px] sm:text-sm",
          plainLine: "text-[17px] sm:text-lg xl:text-[1.22rem]",
          plainRomaji: "text-sm",
        };
    }
  }

  // Modo Música + Letras (painel amplo 52–56%)
  switch (fontSize) {
    case "sm":
      return {
        syncedLine: "text-lg sm:text-xl xl:text-[1.35rem]",
        romajiLine: "text-xs sm:text-[13px]",
        plainLine: "text-base sm:text-[1.08rem] xl:text-[1.16rem]",
        plainRomaji: "text-xs sm:text-[13px]",
      };
    case "lg":
      return {
        syncedLine: "text-2xl sm:text-[1.72rem] xl:text-[1.95rem]",
        romajiLine: "text-[15px] sm:text-base",
        plainLine: "text-xl sm:text-[1.4rem] xl:text-[1.55rem]",
        plainRomaji: "text-[15px] sm:text-base",
      };
    case "xl":
      return {
        syncedLine: "text-[1.7rem] sm:text-[2rem] xl:text-[2.25rem]",
        romajiLine: "text-base sm:text-lg",
        plainLine: "text-[1.35rem] sm:text-[1.6rem] xl:text-[1.75rem]",
        plainRomaji: "text-base sm:text-lg",
      };
    case "md":
    default:
      return {
        syncedLine: "text-xl sm:text-[1.45rem] xl:text-[1.65rem]",
        romajiLine: "text-[13px] sm:text-[15px]",
        plainLine: "text-lg sm:text-[1.25rem] xl:text-[1.35rem]",
        plainRomaji: "text-sm sm:text-[15px]",
      };
  }
}

interface LyricLineRowProps {
  index: number;
  line: LyricLine;
  romaji?: string;
  isActive: boolean;
  distance: number;
  isPast: boolean;
  hasActiveLine: boolean;
  isFastScrolling: boolean;
  fontSize: LyricsFontSize;
  isFocusMode: boolean;
  isVideoMode: boolean;
  activeLyricRef?: React.RefObject<HTMLDivElement | null>;
  onSelect: (index: number, time: number) => void;
}

// Componente memoizado para evitar re-renderização de todas as estrofes a cada 80ms (Item 70)
const LyricLineRow = React.memo(
  function LyricLineRow({
    index,
    line,
    romaji,
    isActive,
    distance,
    isPast,
    hasActiveLine,
    isFastScrolling: _isFastScrolling,
    fontSize,
    isFocusMode,
    isVideoMode,
    activeLyricRef,
    onSelect,
  }: LyricLineRowProps) {
    const scale = getLyricTypography(fontSize, isFocusMode, isVideoMode);

    // Transição fluida sem "pop": mesmo tamanho/peso de fonte em todas as linhas;
    // apenas opacidade, cor e leve deslize horizontal GPU (`translate3d`) mudam suavemente.
    let visualStateClass = "";
    if (isActive) {
      visualStateClass =
        "text-white opacity-100 translate-x-2 [text-shadow:0_0_18px_rgba(255,255,255,0.22)]";
    } else if (!hasActiveLine) {
      visualStateClass =
        index <= 2
          ? "text-[#e2e8f0] opacity-80 translate-x-0 hover:text-white hover:opacity-100"
          : "text-[#cbd5e1] opacity-50 translate-x-0 hover:text-white hover:opacity-90";
    } else if (distance === 1) {
      visualStateClass = isPast
        ? "text-[#cbd5e1] opacity-52 translate-x-0 hover:text-white hover:opacity-95"
        : "text-[#e2e8f0] opacity-70 translate-x-0 hover:text-white hover:opacity-100";
    } else if (distance <= 3) {
      visualStateClass = isPast
        ? "text-[#94a3b8] opacity-32 translate-x-0 hover:text-[#cbd5e1] hover:opacity-80"
        : "text-[#cbd5e1] opacity-45 translate-x-0 hover:text-white hover:opacity-85";
    } else {
      visualStateClass = isPast
        ? "text-[#64748b] opacity-22 translate-x-0 hover:text-[#94a3b8] hover:opacity-70"
        : "text-[#94a3b8] opacity-30 translate-x-0 hover:text-[#e2e8f0] hover:opacity-75";
    }

    // Sem blur em dezenas de linhas de texto simultaneamente (evita queda para ~30 FPS no WebView2)
    return (
      <div
        data-lyric-time={line.time}
        ref={isActive ? activeLyricRef : null}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(index, line.time)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(index, line.time);
          }
        }}
        className={`relative py-2 pl-4 pr-3 -ml-1 rounded-xl cursor-pointer select-none will-change-[transform,opacity] max-w-full text-left leading-relaxed font-bold tracking-[-0.012em] hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] transition-[transform,opacity,color,background-color] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${scale.syncedLine} ${visualStateClass}`}
      >
        {/* Indicador lateral luminoso suave na linha ativa (100% GPU opacity + scaleY, zero reflow) */}
        <span
          aria-hidden="true"
          className={`absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent-glow)] transition-[opacity,transform] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none ${
            isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-50"
          }`}
        />
        <div>{line.text}</div>
        {romaji && (
          <span
            className={`block mt-1 font-medium tracking-normal [text-shadow:none] leading-snug transition-colors duration-350 ${scale.romajiLine} ${
              isActive
                ? "text-[var(--accent-text)] opacity-95"
                : "text-[#94a3b8] opacity-80"
            }`}
          >
            {romaji}
          </span>
        )}
      </div>
    );
  },
  (prev, next) => {
    return (
      prev.index === next.index &&
      prev.isActive === next.isActive &&
      prev.distance === next.distance &&
      prev.isPast === next.isPast &&
      prev.hasActiveLine === next.hasActiveLine &&
      prev.isFastScrolling === next.isFastScrolling &&
      prev.fontSize === next.fontSize &&
      prev.isFocusMode === next.isFocusMode &&
      prev.isVideoMode === next.isVideoMode &&
      prev.line.time === next.line.time &&
      prev.line.text === next.line.text &&
      prev.romaji === next.romaji
    );
  }
);

export interface LyricsViewProps {
  isFocusMode?: boolean;
  isVideoMode?: boolean;
}

export function LyricsView({ isFocusMode = false, isVideoMode = false }: LyricsViewProps) {
  const {
    currentTrack,
    activeVideoId,
    currentTrackCounterpart,
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
    handleSeekTo,
  } = usePlayer();
  const { currentTime } = usePlaybackProgress();

  // Quando o modo Vídeo reproduz um clipe oficial (OMV) distinto da faixa de álbum (ATV),
  // traduz o timestamp OMV -> ATV para manter as letras 100% sincronizadas com o vídeo (incl. intros de clipe)
  const isPlayingDistinctVideoCounterpart = Boolean(
    currentTrackCounterpart?.has_distinct_counterpart &&
      activeVideoId &&
      currentTrack?.id &&
      activeVideoId !== currentTrack.id &&
      activeVideoId === currentTrackCounterpart.music_video_id
  );

  const syncedCurrentTime = isPlayingDistinctVideoCounterpart
    ? mapCounterpartTimestamp(currentTime, currentTrackCounterpart ?? null, "videoToAudio")
    : currentTime;

  const [romajiEnabled, setRomajiEnabled] = useState<boolean>(
    () => SettingsService.getSetting("romajiLyricsEnabled") ?? false
  );
  const [fontSize, setFontSize] = useState<LyricsFontSize>(
    () => SettingsService.getSetting("lyricsFontSize") ?? "md"
  );
  const [romajiLines, setRomajiLines] = useState<string[] | null>(null);
  const [isLoadingRomaji, setIsLoadingRomaji] = useState(false);

  useEffect(() => {
    return SettingsService.subscribe((settings) => {
      setRomajiEnabled(settings.romajiLyricsEnabled ?? false);
      setFontSize(settings.lyricsFontSize ?? "md");
    });
  }, []);

  const {
    lyricsData,
    parsedLyrics,
    isLoadingLyrics,
    lyricsError,
    activeLyricIndex,
    isUserScrolledAway,
    isFastScrolling,
    lyricsContainerRef,
    lyricsTrackRef,
    activeLyricRef,
    handleManualScrollIntent,
    handleLyricsContainerScroll,
    handleRecenterLyrics,
    recenterIfNotUserScrolling,
    suppressManualScrollDetection,
    handleLyricClick,
    retryLyrics,
  } = useLyrics({
    currentTrack,
    currentTime: syncedCurrentTime,
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
  });

  // Re-centraliza suavemente e suprime falsos disparos de scroll manual quando a geometria do painel muda (CORRECOES #10)
  useEffect(() => {
    suppressManualScrollDetection(450);
    if (activeLyricIndex === -1 || parsedLyrics.length === 0) return;
    const rafId = requestAnimationFrame(() => {
      recenterIfNotUserScrolling();
    });
    return () => cancelAnimationFrame(rafId);
  }, [
    isVideoMode,
    isFocusMode,
    fontSize,
    romajiEnabled,
    romajiLines,
    recenterIfNotUserScrolling,
    suppressManualScrollDetection,
    activeLyricIndex,
    parsedLyrics.length,
  ]);

  useEffect(() => {
    const el = lyricsContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? el.clientWidth;
      if (Math.abs(w - lastWidth) > 4) {
        lastWidth = w;
        suppressManualScrollDetection(420);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [lyricsContainerRef, suppressManualScrollDetection]);

  const plainLines = useMemo(() => {
    if (parsedLyrics.length > 0 || !lyricsData?.plain) return [];
    return lyricsData.plain.replace(/\r\n/g, "\n").split("\n");
  }, [parsedLyrics.length, lyricsData?.plain]);

  const activeSourceLines = useMemo(() => {
    if (parsedLyrics.length > 0) return parsedLyrics.map((l) => l.text);
    return plainLines;
  }, [parsedLyrics, plainLines]);

  const hasCjkLyrics = useMemo(
    () => activeSourceLines.some((line) => hasCjkOrKana(line)),
    [activeSourceLines]
  );

  const hasAnyLyrics = Boolean(lyricsData?.synced || lyricsData?.plain);
  const plainScale = useMemo(
    () => getLyricTypography(fontSize, isFocusMode, isVideoMode),
    [fontSize, isFocusMode, isVideoMode]
  );

  const toggleRomaji = useCallback(() => {
    setRomajiEnabled((prev) => {
      const next = !prev;
      SettingsService.updateSetting("romajiLyricsEnabled", next);
      return next;
    });
  }, []);

  const stepFontSize = useCallback((delta: -1 | 1) => {
    setFontSize((prev) => {
      const idx = FONT_SIZE_ORDER.indexOf(prev);
      const safeIdx = idx === -1 ? 1 : idx;
      const next =
        FONT_SIZE_ORDER[Math.max(0, Math.min(FONT_SIZE_ORDER.length - 1, safeIdx + delta))];
      if (next !== prev) {
        SettingsService.updateSetting("lyricsFontSize", next);
      }
      return next;
    });
  }, []);

  // Carrega Romaji sob demanda (com cache 0ms em memória + SQLite persistente) quando a música tem CJK/Kana
  useEffect(() => {
    const trackId = currentTrack?.id;
    if (!romajiEnabled || !hasCjkLyrics || !trackId || activeSourceLines.length === 0) {
      setRomajiLines(null);
      setIsLoadingRomaji(false);
      return;
    }

    const memCached = getCachedRomajiLines(trackId, activeSourceLines);
    if (memCached) {
      setRomajiLines(memCached);
      setIsLoadingRomaji(false);
      return;
    }

    let cancelled = false;
    setIsLoadingRomaji(true);
    setRomajiLines(null);

    fetchRomajiLyrics(trackId, activeSourceLines)
      .then((converted) => {
        if (cancelled) return;
        setRomajiLines(converted);
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn("[LyricsView] Falha ao romanizar letra:", err);
        setRomajiLines(null);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingRomaji(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [romajiEnabled, hasCjkLyrics, currentTrack?.id, activeSourceLines]);

  const handleLyricClickRef = useRef(handleLyricClick);
  handleLyricClickRef.current = handleLyricClick;
  const handleSeekToRef = useRef(handleSeekTo);
  handleSeekToRef.current = handleSeekTo;
  const counterpartStateRef = useRef({
    isDistinct: isPlayingDistinctVideoCounterpart,
    info: currentTrackCounterpart ?? null,
  });
  counterpartStateRef.current = {
    isDistinct: isPlayingDistinctVideoCounterpart,
    info: currentTrackCounterpart ?? null,
  };

  const handleSelectLine = useCallback((lineIndex: number, lineTime: number) => {
    const seekAdapter = (targetAudioTime: number) => {
      const { isDistinct, info } = counterpartStateRef.current;
      const mapped = isDistinct
        ? mapCounterpartTimestamp(targetAudioTime, info, "audioToVideo")
        : targetAudioTime;
      handleSeekToRef.current(mapped);
    };
    handleLyricClickRef.current(lineTime, seekAdapter, lineIndex);
  }, []);

  const fontSizeIndex = FONT_SIZE_ORDER.indexOf(fontSize);
  const canDecreaseFont = fontSizeIndex > 0;
  const canIncreaseFont = fontSizeIndex < FONT_SIZE_ORDER.length - 1;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
      {/* Barra limpa de leitura com scrim superior para contraste total de [あ→A Romaji] + A- / A+ (Seção 6.5.A) */}
      {hasAnyLyrics && !isLoadingLyrics && !lyricsError && (
        <div
          className={`${
            isFocusMode ? "px-6 sm:px-12 lg:px-16" : "px-6 lg:px-8"
          } pt-3 pb-2.5 shrink-0 z-20 bg-gradient-to-b from-[#0c0e15] via-[#0c0e15]/95 to-[#0c0e15]/80 border-b border-white/[0.04]`}
        >
          <div
            className={`${
              isFocusMode ? "max-w-4xl mx-auto" : ""
            } flex flex-wrap items-center justify-between gap-2`}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              {hasCjkLyrics && (
                <button
                  type="button"
                  onClick={toggleRomaji}
                  aria-pressed={romajiEnabled}
                  title={
                    romajiEnabled
                      ? "Ocultar pronúncia em Romaji"
                      : "Mostrar pronúncia em Romaji abaixo de cada verso"
                  }
                  className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer select-none ${
                    romajiEnabled
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-white shadow-sm"
                      : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-[#a0a5b8] hover:text-white"
                  }`}
                >
                  {isLoadingRomaji ? (
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-text)]" />
                  ) : (
                    <Languages className="w-3 h-3 text-[var(--accent-text)]" />
                  )}
                  <span>あ→A Romaji</span>
                </button>
              )}

              {isLoadingRomaji && (
                <span className="text-[11px] text-[#71778c] animate-view-fade">
                  Convertendo leitura...
                </span>
              )}
            </div>

            {/* Controle rápido de tamanho da fonte (A- / A+) */}
            <div
              className="inline-flex items-center h-7 rounded-full bg-white/[0.04] border border-white/[0.08] overflow-hidden shrink-0 ml-auto"
              role="group"
              aria-label={`Tamanho da fonte das letras: ${FONT_SIZE_LABELS[fontSize]}`}
            >
              <button
                type="button"
                onClick={() => stepFontSize(-1)}
                disabled={!canDecreaseFont}
                title={`Diminuir tamanho da letra (Atual: ${FONT_SIZE_LABELS[fontSize]})`}
                aria-label="Diminuir tamanho da letra"
                className="px-2.5 h-full text-[11px] font-bold text-[#c7ccdc] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer select-none"
              >
                A−
              </button>
              <span
                className="px-1.5 text-[10px] font-mono uppercase tracking-wider text-[#7f869e] border-x border-white/[0.06] select-none"
                title={`Tamanho atual: ${FONT_SIZE_LABELS[fontSize]}`}
              >
                {fontSize}
              </span>
              <button
                type="button"
                onClick={() => stepFontSize(1)}
                disabled={!canIncreaseFont}
                title={`Aumentar tamanho da letra (Atual: ${FONT_SIZE_LABELS[fontSize]})`}
                aria-label="Aumentar tamanho da letra"
                className="px-2.5 h-full text-[11px] font-bold text-[#c7ccdc] hover:text-white hover:bg-white/[0.08] disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors cursor-pointer select-none"
              >
                A+
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Container com Scroll das Letras + camada GPU translate3d (144 FPS reais) */}
      <div
        ref={lyricsContainerRef}
        onScroll={handleLyricsContainerScroll}
        onWheel={() => {
          if (parsedLyrics.length > 0) handleManualScrollIntent();
        }}
        onTouchStart={() => {
          if (parsedLyrics.length > 0) handleManualScrollIntent();
        }}
        onPointerDown={(e) => {
          // Clique na barra de rolagem nativa do container
          if (parsedLyrics.length > 0 && e.target === e.currentTarget) {
            handleManualScrollIntent();
          }
        }}
        className={`flex-1 overflow-y-auto overflow-x-hidden ${
          isFocusMode ? "px-6 sm:px-12 lg:px-16 py-8" : "px-6 lg:px-8 py-5"
        } text-left relative [contain:layout_style] scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_6%,black_90%,transparent_100%)]`}
      >
        {isLoadingLyrics ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 text-[#71778c] text-center animate-view-fade">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
            <p className="text-sm font-medium">Buscando letra sincronizada...</p>
          </div>
        ) : lyricsError ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 text-[#71778c] text-center animate-view-fade">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-rose-400" />
            </div>
            <p className="text-sm font-semibold text-white">Erro ao carregar letra</p>
            <p className="text-xs text-[#8c91a4] max-w-xs">{lyricsError}</p>
            <button
              type="button"
              onClick={retryLyrics}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Tentar novamente</span>
            </button>
          </div>
        ) : !lyricsData?.synced && !lyricsData?.plain ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center gap-3 text-[#71778c] text-center animate-view-fade">
            <div className="w-12 h-12 rounded-2xl bg-[#141722] border border-[#212638] flex items-center justify-center">
              <Mic2 className="w-6 h-6 text-[#4e556e]" />
            </div>
            <p className="text-sm font-semibold text-white">Nenhuma letra encontrada</p>
            <p className="text-xs text-[#71778c] max-w-xs">
              Não encontramos a letra desta faixa no LRCLIB, YouTube Music, NetEase ou KuGou Music.
            </p>
          </div>
        ) : parsedLyrics.length > 0 ? (
          <div
            ref={lyricsTrackRef}
            className={`${
              isFocusMode ? "max-w-4xl mx-auto py-14 space-y-3" : "py-10 space-y-2"
            } w-full will-change-transform`}
          >
            {parsedLyrics.map((line, idx) => {
              const isActive = idx === activeLyricIndex;
              const distance = activeLyricIndex !== -1 ? Math.abs(idx - activeLyricIndex) : 999;
              const isPast = activeLyricIndex !== -1 && idx < activeLyricIndex;

              return (
                <LyricLineRow
                  key={`lrc-${idx}`}
                  index={idx}
                  line={line}
                  romaji={romajiEnabled ? romajiLines?.[idx] || undefined : undefined}
                  isActive={isActive}
                  distance={distance}
                  isPast={isPast}
                  hasActiveLine={activeLyricIndex !== -1}
                  isFastScrolling={isFastScrolling}
                  fontSize={fontSize}
                  isFocusMode={isFocusMode}
                  isVideoMode={isVideoMode}
                  activeLyricRef={isActive ? activeLyricRef : undefined}
                  onSelect={handleSelectLine}
                />
              );
            })}

            <div className="pt-8 pb-4 flex items-center gap-1.5 text-[11px] font-medium text-[#5e6479]">
              <Sparkles className="w-3 h-3 text-[var(--accent-text)]/80" />
              <span>Letra sincronizada via {lyricsData?.source}</span>
            </div>
          </div>
        ) : lyricsData?.plain ? (
          <div
            className={`${
              isFocusMode ? "max-w-4xl mx-auto py-8" : "py-6"
            } w-full animate-view-fade`}
          >
            <div className={`space-y-3 ${plainScale.plainLine} text-[#dde1ee] leading-relaxed font-medium font-sans`}>
              {plainLines.map((line, idx) => {
                const romaji = romajiEnabled ? romajiLines?.[idx] : undefined;
                if (!line.trim()) {
                  return <div key={idx} className="h-3" aria-hidden="true" />;
                }
                return (
                  <div key={idx} className="leading-snug">
                    <div>{line}</div>
                    {romaji && (
                      <span
                        className={`block mt-1 ${plainScale.plainRomaji} text-[var(--accent-text)]/90 font-normal leading-snug`}
                      >
                        {romaji}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="pt-6 pb-2 text-[11px] font-medium text-[#5e6479]">
              Fonte: {lyricsData.source}
            </p>
          </div>
        ) : null}
      </div>

      {/* Botão Flutuante de Sincronização ao Rolar Manualmente (apenas em letras sincronizadas reais) */}
      {isUserScrolledAway && parsedLyrics.length > 0 && activeLyricIndex !== -1 && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={handleRecenterLyrics}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--accent)] hover:opacity-90 text-white text-xs font-semibold shadow-xl shadow-[var(--accent-glow)]/40 border border-[var(--accent-border)] transition-[opacity,transform] active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>Sincronizar com o áudio</span>
          </button>
        </div>
      )}
    </div>
  );
}
