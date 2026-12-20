import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  Mic2,
  Loader2,
  AlertCircle,
  RefreshCw,
  Languages,
  AlignLeft,
  RotateCcw,
  Check,
} from "lucide-react";
import { usePlayer, usePlaybackProgress } from "../../context/PlayerContext";
import { useLyrics } from "../../hooks/useLyrics";
import { LyricsFontSize, SettingsService } from "../../services/settings";
import { EstimatedLyricLine } from "../../services/estimatedLyrics";
import {
  fetchRomajiLyrics,
  getCachedRomajiLines,
  hasCjkOrKana,
} from "../../services/romaji";

const FONT_SIZE_ORDER: LyricsFontSize[] = ["sm", "md", "lg", "xl"];
const FONT_SIZE_LABELS: Record<LyricsFontSize, string> = {
  sm: "Pequeno",
  md: "Médio",
  lg: "Grande",
  xl: "Extra grande",
};

interface LyricTypographyScale {
  active: string;
  adjacent: string;
  near: string;
  far: string;
  romajiActive: string;
  romajiInactive: string;
  plain: string;
  plainRomaji: string;
}

function getLyricTypography(
  fontSize: LyricsFontSize,
  isFocusMode: boolean,
  isVideoMode: boolean
): LyricTypographyScale {
  if (isFocusMode) {
    switch (fontSize) {
      case "sm":
        return {
          active: "text-2xl sm:text-3xl xl:text-[2.15rem]",
          adjacent: "text-lg sm:text-xl xl:text-[1.4rem]",
          near: "text-base sm:text-lg xl:text-[1.18rem]",
          far: "text-[15px] sm:text-base xl:text-[1.05rem]",
          romajiActive: "text-sm sm:text-[15px]",
          romajiInactive: "text-[13px] sm:text-sm",
          plain: "text-lg sm:text-xl xl:text-[1.45rem]",
          plainRomaji: "text-sm sm:text-[15px]",
        };
      case "lg":
        return {
          active: "text-4xl sm:text-[2.75rem] xl:text-[3.1rem]",
          adjacent: "text-2xl sm:text-[1.75rem] xl:text-[1.95rem]",
          near: "text-xl sm:text-2xl xl:text-[1.55rem]",
          far: "text-lg sm:text-xl xl:text-[1.3rem]",
          romajiActive: "text-lg sm:text-xl",
          romajiInactive: "text-[15px] sm:text-base",
          plain: "text-2xl sm:text-[1.7rem] xl:text-[1.9rem]",
          plainRomaji: "text-base sm:text-lg",
        };
      case "xl":
        return {
          active: "text-[2.5rem] sm:text-[3.1rem] xl:text-[3.5rem]",
          adjacent: "text-[1.7rem] sm:text-[2rem] xl:text-[2.25rem]",
          near: "text-2xl sm:text-[1.65rem] xl:text-[1.8rem]",
          far: "text-xl sm:text-2xl xl:text-[1.48rem]",
          romajiActive: "text-xl sm:text-[1.35rem]",
          romajiInactive: "text-base sm:text-lg",
          plain: "text-[1.7rem] sm:text-[2rem] xl:text-[2.2rem]",
          plainRomaji: "text-lg sm:text-xl",
        };
      case "md":
      default:
        return {
          active: "text-3xl sm:text-4xl xl:text-[2.6rem]",
          adjacent: "text-xl sm:text-2xl xl:text-[1.65rem]",
          near: "text-lg sm:text-xl xl:text-[1.35rem]",
          far: "text-base sm:text-lg xl:text-xl",
          romajiActive: "text-base sm:text-lg",
          romajiInactive: "text-sm sm:text-[15px]",
          plain: "text-xl sm:text-2xl xl:text-[1.65rem]",
          plainRomaji: "text-[15px] sm:text-base",
        };
    }
  }

  if (isVideoMode) {
    switch (fontSize) {
      case "sm":
        return {
          active: "text-lg sm:text-xl xl:text-[1.4rem]",
          adjacent: "text-[15px] sm:text-base xl:text-[1.08rem]",
          near: "text-sm sm:text-[15px] xl:text-base",
          far: "text-sm xl:text-[15px]",
          romajiActive: "text-[13px]",
          romajiInactive: "text-xs",
          plain: "text-[15px] sm:text-base xl:text-[1.1rem]",
          plainRomaji: "text-xs sm:text-[13px]",
        };
      case "lg":
        return {
          active: "text-2xl sm:text-[1.65rem] xl:text-[1.95rem]",
          adjacent: "text-lg sm:text-xl xl:text-[1.32rem]",
          near: "text-base sm:text-lg xl:text-[1.15rem]",
          far: "text-[15px] sm:text-base xl:text-[1.05rem]",
          romajiActive: "text-[15px] sm:text-base",
          romajiInactive: "text-sm",
          plain: "text-lg sm:text-xl xl:text-[1.38rem]",
          plainRomaji: "text-[15px]",
        };
      case "xl":
        return {
          active: "text-[1.6rem] sm:text-[1.9rem] xl:text-[2.2rem]",
          adjacent: "text-xl sm:text-[1.3rem] xl:text-[1.48rem]",
          near: "text-lg sm:text-xl xl:text-[1.28rem]",
          far: "text-base sm:text-lg xl:text-[1.15rem]",
          romajiActive: "text-base sm:text-lg",
          romajiInactive: "text-[15px]",
          plain: "text-xl sm:text-[1.38rem] xl:text-[1.55rem]",
          plainRomaji: "text-base",
        };
      case "md":
      default:
        return {
          active: "text-xl sm:text-2xl xl:text-[1.7rem]",
          adjacent: "text-base sm:text-lg xl:text-[1.18rem]",
          near: "text-[15px] sm:text-base xl:text-[1.06rem]",
          far: "text-sm sm:text-[15px] xl:text-base",
          romajiActive: "text-sm sm:text-[15px]",
          romajiInactive: "text-[13px] sm:text-sm",
          plain: "text-[17px] sm:text-lg xl:text-[1.22rem]",
          plainRomaji: "text-sm",
        };
    }
  }

  // Modo Música + Letras (painel largo 52–56%)
  switch (fontSize) {
    case "sm":
      return {
        active: "text-xl sm:text-2xl xl:text-[1.65rem]",
        adjacent: "text-base sm:text-[1.08rem] xl:text-[1.18rem]",
        near: "text-[15px] sm:text-base",
        far: "text-sm sm:text-[15px]",
        romajiActive: "text-[13px] sm:text-sm",
        romajiInactive: "text-xs sm:text-[13px]",
        plain: "text-base sm:text-[1.08rem] xl:text-[1.16rem]",
        plainRomaji: "text-xs sm:text-[13px]",
      };
    case "lg":
      return {
        active: "text-[1.7rem] sm:text-[2rem] xl:text-[2.3rem]",
        adjacent: "text-xl sm:text-[1.38rem] xl:text-[1.55rem]",
        near: "text-lg sm:text-[1.22rem] xl:text-[1.35rem]",
        far: "text-base sm:text-lg xl:text-[1.2rem]",
        romajiActive: "text-[15px] sm:text-base",
        romajiInactive: "text-sm sm:text-[15px]",
        plain: "text-xl sm:text-[1.4rem] xl:text-[1.55rem]",
        plainRomaji: "text-[15px] sm:text-base",
      };
    case "xl":
      return {
        active: "text-[1.95rem] sm:text-[2.3rem] xl:text-[2.65rem]",
        adjacent: "text-[1.35rem] sm:text-[1.55rem] xl:text-[1.75rem]",
        near: "text-xl sm:text-[1.35rem] xl:text-[1.5rem]",
        far: "text-lg sm:text-xl xl:text-[1.32rem]",
        romajiActive: "text-base sm:text-lg",
        romajiInactive: "text-[15px] sm:text-base",
        plain: "text-[1.35rem] sm:text-[1.6rem] xl:text-[1.75rem]",
        plainRomaji: "text-base sm:text-lg",
      };
    case "md":
    default:
      return {
        active: "text-2xl sm:text-[1.75rem] xl:text-[2rem]",
        adjacent: "text-lg sm:text-[1.2rem] xl:text-[1.35rem]",
        near: "text-base sm:text-[1.08rem] xl:text-[1.18rem]",
        far: "text-[15px] sm:text-base xl:text-[1.08rem]",
        romajiActive: "text-sm sm:text-[15px]",
        romajiInactive: "text-[13px] sm:text-sm",
        plain: "text-lg sm:text-[1.25rem] xl:text-[1.35rem]",
        plainRomaji: "text-sm sm:text-[15px]",
      };
  }
}

interface LyricLineRowProps {
  index: number;
  line: EstimatedLyricLine;
  romaji?: string;
  isActive: boolean;
  distance: number;
  isPast: boolean;
  hasActiveLine: boolean;
  isEstimatedSync: boolean;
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
    isEstimatedSync,
    isFastScrolling,
    fontSize,
    isFocusMode,
    isVideoMode,
    activeLyricRef,
    onSelect,
  }: LyricLineRowProps) {
    const scale = getLyricTypography(fontSize, isFocusMode, isVideoMode);

    let depthStyle = "";
    if (isActive) {
      depthStyle = `${scale.active} font-extrabold text-white opacity-100 scale-[1.01] drop-shadow-[0_0_18px_var(--accent-glow)] [text-shadow:0_0_20px_rgba(255,255,255,0.42)] animate-lyric-bounce`;
    } else if (!hasActiveLine) {
      // Durante a introdução instrumental (antes do 1º verso), mantém os primeiros versos nítidos e legíveis
      depthStyle =
        index <= 2
          ? `${scale.adjacent} font-semibold text-[#e2e8f0] opacity-85 scale-100 hover:text-white hover:opacity-100`
          : `${scale.near} font-medium text-[#cbd5e1] opacity-55 scale-100 hover:text-white hover:opacity-90`;
    } else if (distance === 1) {
      depthStyle = isPast
        ? `${scale.adjacent} font-semibold text-[#cbd5e1] opacity-65 scale-100 hover:text-white hover:opacity-100`
        : `${scale.adjacent} font-semibold text-[#e2e8f0] opacity-82 scale-100 hover:text-white hover:opacity-100`;
    } else if (distance <= 3) {
      depthStyle = isPast
        ? `${scale.near} font-medium text-[#94a3b8] opacity-42 scale-100 hover:text-[#cbd5e1] hover:opacity-85`
        : `${scale.near} font-medium text-[#cbd5e1] opacity-58 scale-100 hover:text-white hover:opacity-90`;
    } else {
      depthStyle = isPast
        ? `${scale.far} font-medium text-[#64748b] opacity-28 scale-100 hover:text-[#94a3b8] hover:opacity-75`
        : `${scale.far} font-medium text-[#94a3b8] opacity-38 scale-100 hover:text-[#e2e8f0] hover:opacity-78`;
    }

    const blurStyle = isFastScrolling && !isActive ? "blur-[1px]" : "blur-0";
    const stanzaSpacing = line.stanzaBreakBefore
      ? isFocusMode
        ? "mt-7"
        : "mt-5"
      : "";

    return (
      <div
        data-lyric-time={line.time}
        ref={isActive ? activeLyricRef : null}
        onClick={() => onSelect(index, line.time)}
        title={
          isEstimatedSync
            ? "Clique quando este verso começar para sincronizar"
            : undefined
        }
        className={`${stanzaSpacing} py-2 px-3.5 -mx-3.5 rounded-xl cursor-pointer select-none origin-left will-change-transform max-w-full text-left leading-snug tracking-[-0.012em] hover:bg-white/[0.045] transition-[transform,opacity,filter,color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${depthStyle} ${blurStyle}`}
      >
        <div>{line.text}</div>
        {romaji && (
          <span
            className={`block mt-1 font-normal tracking-normal [text-shadow:none] drop-shadow-none leading-snug ${
              isActive
                ? `${scale.romajiActive} text-[var(--accent-text)] opacity-95`
                : `${scale.romajiInactive} text-[#94a3b8] opacity-85`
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
      prev.isEstimatedSync === next.isEstimatedSync &&
      prev.isFastScrolling === next.isFastScrolling &&
      prev.fontSize === next.fontSize &&
      prev.isFocusMode === next.isFocusMode &&
      prev.isVideoMode === next.isVideoMode &&
      prev.line.time === next.line.time &&
      prev.line.text === next.line.text &&
      prev.line.stanzaBreakBefore === next.line.stanzaBreakBefore &&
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
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
    handleSeekTo,
    getExactPlaybackTime,
  } = usePlayer();
  const { currentTime, duration } = usePlaybackProgress();

  const [romajiEnabled, setRomajiEnabled] = useState<boolean>(
    () => SettingsService.getSetting("romajiLyricsEnabled") ?? false
  );
  const [fontSize, setFontSize] = useState<LyricsFontSize>(
    () => SettingsService.getSetting("lyricsFontSize") ?? "md"
  );
  const [estimatedSyncEnabled, setEstimatedSyncEnabled] = useState<boolean>(
    () => SettingsService.getSetting("estimatedLyricsSyncEnabled") ?? true
  );
  const [romajiLines, setRomajiLines] = useState<string[] | null>(null);
  const [isLoadingRomaji, setIsLoadingRomaji] = useState(false);
  const [calibrationToast, setCalibrationToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return SettingsService.subscribe((settings) => {
      setRomajiEnabled(settings.romajiLyricsEnabled ?? false);
      setFontSize(settings.lyricsFontSize ?? "md");
      setEstimatedSyncEnabled(settings.estimatedLyricsSyncEnabled ?? true);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const {
    lyricsData,
    parsedLyrics,
    effectiveLyrics,
    isEstimatedSync,
    hasCalibration,
    syncOffsetSeconds,
    isLoadingLyrics,
    lyricsError,
    activeLyricIndex,
    isUserScrolledAway,
    isFastScrolling,
    lyricsContainerRef,
    activeLyricRef,
    handleLyricsContainerScroll,
    handleRecenterLyrics,
    handleLyricClick,
    calibrateAnchorAtLine,
    nudgeSyncOffset,
    resetCalibration,
    retryLyrics,
  } = useLyrics({
    currentTrack,
    currentTime,
    duration,
    estimatedSyncEnabled,
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
  });

  // Limpa feedback efêmero ao trocar de faixa
  useEffect(() => {
    setCalibrationToast(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, [currentTrack?.id]);

  const plainLines = useMemo(() => {
    if (effectiveLyrics.length > 0 || !lyricsData?.plain) return [];
    return lyricsData.plain.replace(/\r\n/g, "\n").split("\n");
  }, [effectiveLyrics.length, lyricsData?.plain]);

  const activeSourceLines = useMemo(() => {
    if (effectiveLyrics.length > 0) return effectiveLyrics.map((l) => l.text);
    return plainLines;
  }, [effectiveLyrics, plainLines]);

  const hasCjkLyrics = useMemo(
    () => activeSourceLines.some((line) => hasCjkOrKana(line)),
    [activeSourceLines]
  );

  const isPlainOnlyTrack = Boolean(!lyricsData?.synced && lyricsData?.plain);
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

  const toggleEstimatedSync = useCallback(() => {
    setEstimatedSyncEnabled((prev) => {
      const next = !prev;
      SettingsService.updateSetting("estimatedLyricsSyncEnabled", next);
      return next;
    });
  }, []);

  const stepFontSize = useCallback((delta: -1 | 1) => {
    setFontSize((prev) => {
      const idx = FONT_SIZE_ORDER.indexOf(prev);
      const safeIdx = idx === -1 ? 1 : idx;
      const next = FONT_SIZE_ORDER[Math.max(0, Math.min(FONT_SIZE_ORDER.length - 1, safeIdx + delta))];
      if (next !== prev) {
        SettingsService.updateSetting("lyricsFontSize", next);
      }
      return next;
    });
  }, []);

  const showCalibrationFeedback = useCallback((message: string) => {
    setCalibrationToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setCalibrationToast(null);
      toastTimerRef.current = null;
    }, 2400);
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

  // Refs para manter onSelect 100% estável no React.memo de LyricLineRow sem closures obsoletas de currentTime
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const isEstimatedSyncRef = useRef(isEstimatedSync);
  isEstimatedSyncRef.current = isEstimatedSync;
  const handleLyricClickRef = useRef(handleLyricClick);
  handleLyricClickRef.current = handleLyricClick;
  const calibrateAnchorRef = useRef(calibrateAnchorAtLine);
  calibrateAnchorRef.current = calibrateAnchorAtLine;
  const handleSeekToRef = useRef(handleSeekTo);
  handleSeekToRef.current = handleSeekTo;
  const getExactTimeRef = useRef(getExactPlaybackTime);
  getExactTimeRef.current = getExactPlaybackTime;

  const handleSelectLine = useCallback(
    (lineIndex: number, lineTime: number) => {
      if (isEstimatedSyncRef.current) {
        const liveTime = getExactTimeRef.current?.() ?? currentTimeRef.current;
        calibrateAnchorRef.current(lineIndex, liveTime);
        showCalibrationFeedback("Sincronizado neste verso — restante reajustado");
      } else {
        handleLyricClickRef.current(lineTime, handleSeekToRef.current, lineIndex);
      }
    },
    [showCalibrationFeedback]
  );

  const fontSizeIndex = FONT_SIZE_ORDER.indexOf(fontSize);
  const canDecreaseFont = fontSizeIndex > 0;
  const canIncreaseFont = fontSizeIndex < FONT_SIZE_ORDER.length - 1;
  const formattedOffset =
    syncOffsetSeconds > 0
      ? `+${syncOffsetSeconds}s`
      : syncOffsetSeconds < 0
      ? `${syncOffsetSeconds}s`
      : null;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
      {/* Barra compacta de leitura: Romaji, Sincronia Estimada + ajuste fino, e tamanho A- / A+ */}
      {hasAnyLyrics && !isLoadingLyrics && !lyricsError && (
        <div
          className={`${
            isFocusMode ? "px-6 sm:px-12 lg:px-16" : "px-6 lg:px-8"
          } pt-3 pb-1.5 shrink-0 z-10`}
        >
          <div
            className={`${
              isFocusMode ? "max-w-4xl mx-auto" : ""
            } flex flex-wrap items-center justify-between gap-2`}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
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

              {isPlainOnlyTrack && (
                <>
                  <button
                    type="button"
                    onClick={toggleEstimatedSync}
                    aria-pressed={estimatedSyncEnabled}
                    title={
                      estimatedSyncEnabled
                        ? "Alternar para texto fixo sem rolagem automática"
                        : "Ativar rolagem automática estimada com calibração em 1 clique"
                    }
                    className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer select-none ${
                      estimatedSyncEnabled
                        ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-white shadow-sm"
                        : "bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.08] text-[#a0a5b8] hover:text-white"
                    }`}
                  >
                    {estimatedSyncEnabled ? (
                      <Sparkles className="w-3 h-3 text-[var(--accent-text)]" />
                    ) : (
                      <AlignLeft className="w-3 h-3 text-[#8c91a4]" />
                    )}
                    <span>{estimatedSyncEnabled ? "Sincronia estimada" : "Texto fixo"}</span>
                  </button>

                  {isEstimatedSync && (
                    <div
                      className="inline-flex items-center h-7 rounded-full bg-white/[0.04] border border-white/[0.08] overflow-hidden"
                      role="group"
                      aria-label="Ajuste fino da sincronia estimada"
                    >
                      <button
                        type="button"
                        onClick={() => nudgeSyncOffset(-1)}
                        title="Adiantar letra em 1 segundo"
                        aria-label="Adiantar letra em 1 segundo"
                        className="px-2 h-full text-[11px] font-mono font-semibold text-[#a0a5b8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                      >
                        −1s
                      </button>
                      {formattedOffset && (
                        <span className="px-1.5 text-[10px] font-mono font-semibold text-[var(--accent-text)] select-none">
                          {formattedOffset}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => nudgeSyncOffset(1)}
                        title="Atrasar letra em 1 segundo"
                        aria-label="Atrasar letra em 1 segundo"
                        className="px-2 h-full text-[11px] font-mono font-semibold text-[#a0a5b8] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer border-l border-white/[0.06]"
                      >
                        +1s
                      </button>
                      {hasCalibration && (
                        <button
                          type="button"
                          onClick={() => {
                            resetCalibration();
                            showCalibrationFeedback("Calibração restaurada");
                          }}
                          title="Restaurar sincronia estimada padrão"
                          aria-label="Restaurar sincronia estimada padrão"
                          className="px-2 h-full text-[#8c91a4] hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer border-l border-white/[0.06] flex items-center justify-center"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {isLoadingRomaji && (
                <span className="text-[11px] text-[#71778c] animate-view-fade">
                  Convertendo leitura...
                </span>
              )}
            </div>

            {/* Controle rápido de tamanho da fonte (A- / A+) */}
            <div
              className="inline-flex items-center h-7 rounded-full bg-white/[0.04] border border-white/[0.08] overflow-hidden shrink-0"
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

          {/* Dica discreta / confirmação efêmera de calibração em 1 clique */}
          {isEstimatedSync && (
            <div className={`${isFocusMode ? "max-w-4xl mx-auto" : ""} mt-1.5 min-h-[16px]`}>
              {calibrationToast ? (
                <p className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-text)] animate-view-fade">
                  <Check className="w-3 h-3 shrink-0" />
                  <span>{calibrationToast}</span>
                </p>
              ) : (
                <p className="text-[11px] text-[#757c93]">
                  {hasCalibration
                    ? "Calibrado para esta faixa · clique em qualquer verso para reajustar"
                    : "Sem timestamps oficiais · clique no verso cantado agora para calibrar"}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Container com Scroll das Letras + máscara suave no topo e rodapé */}
      <div
        ref={lyricsContainerRef}
        onScroll={handleLyricsContainerScroll}
        className={`flex-1 overflow-y-auto overflow-x-hidden ${
          isFocusMode ? "px-6 sm:px-12 lg:px-16 py-8" : "px-6 lg:px-8 py-5"
        } text-left relative scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_6%,black_90%,transparent_100%)]`}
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
              Não encontramos a letra desta faixa no LRCLIB, YouTube Music ou NetEase.
            </p>
          </div>
        ) : effectiveLyrics.length > 0 ? (
          <div
            className={`${
              isFocusMode ? "max-w-4xl mx-auto py-14 space-y-5" : "py-10 space-y-3.5"
            } w-full animate-view-fade`}
          >
            {effectiveLyrics.map((line, idx) => {
              const isActive = idx === activeLyricIndex;
              const distance = activeLyricIndex !== -1 ? Math.abs(idx - activeLyricIndex) : 999;
              const isPast = activeLyricIndex !== -1 && idx < activeLyricIndex;

              return (
                <LyricLineRow
                  key={`${isEstimatedSync ? "est" : "lrc"}-${idx}`}
                  index={idx}
                  line={line}
                  romaji={romajiEnabled ? romajiLines?.[idx] || undefined : undefined}
                  isActive={isActive}
                  distance={distance}
                  isPast={isPast}
                  hasActiveLine={activeLyricIndex !== -1}
                  isEstimatedSync={isEstimatedSync}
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
              <span>
                {isEstimatedSync
                  ? `Fonte: ${lyricsData?.source} · Sincronia estimada`
                  : `Letra sincronizada via ${lyricsData?.source}`}
              </span>
            </div>
          </div>
        ) : lyricsData?.plain ? (
          <div
            className={`${
              isFocusMode ? "max-w-4xl mx-auto py-8" : "py-6"
            } w-full animate-view-fade`}
          >
            <div className={`space-y-3 ${plainScale.plain} text-[#dde1ee] leading-relaxed font-sans`}>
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

      {/* Botão Flutuante de Sincronização ao Rolar Manualmente */}
      {isUserScrolledAway && effectiveLyrics.length > 0 && activeLyricIndex !== -1 && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={handleRecenterLyrics}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--accent)] hover:opacity-90 text-white text-xs font-semibold shadow-xl shadow-[var(--accent-glow)] border border-[var(--accent-border)] backdrop-blur-md transition-[opacity,transform] active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>
              {parsedLyrics.length > 0
                ? "Sincronizar com o áudio"
                : "Voltar ao verso atual"}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
