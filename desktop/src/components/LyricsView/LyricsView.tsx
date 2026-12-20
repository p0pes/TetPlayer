import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Sparkles, Mic2, Loader2, AlertCircle, RefreshCw, Languages } from "lucide-react";
import { usePlayer, usePlaybackProgress } from "../../context/PlayerContext";
import { useLyrics } from "../../hooks/useLyrics";
import { LyricLine } from "../../types";
import { SettingsService } from "../../services/settings";
import {
  fetchRomajiLyrics,
  getCachedRomajiLines,
  hasCjkOrKana,
} from "../../services/romaji";

interface LyricLineRowProps {
  line: LyricLine;
  romaji?: string;
  isActive: boolean;
  distance: number;
  isPast: boolean;
  isFastScrolling: boolean;
  activeLyricRef?: React.RefObject<HTMLDivElement | null>;
  onClick: () => void;
}

// Componente memoizado para evitar re-renderização de todas as estrofes a cada 80ms (Item 70)
const LyricLineRow = React.memo(
  function LyricLineRow({
    line,
    romaji,
    isActive,
    distance,
    isPast,
    isFastScrolling,
    activeLyricRef,
    onClick,
  }: LyricLineRowProps) {
    // Escala tipográfica calibrada para leitura confortável em painel lateral (estilo Apple Music / YT Music)
    let depthStyle = "";
    if (isActive) {
      depthStyle =
        "text-lg sm:text-xl lg:text-[1.45rem] font-extrabold text-white opacity-100 scale-[1.01] drop-shadow-[0_0_16px_var(--accent-glow)] [text-shadow:0_0_18px_rgba(255,255,255,0.45)] animate-lyric-bounce";
    } else if (distance === 1) {
      depthStyle = isPast
        ? "text-[15px] sm:text-base lg:text-[1.1rem] font-semibold text-[#cbd5e1] opacity-60 scale-100 hover:text-white hover:opacity-100"
        : "text-[15px] sm:text-base lg:text-[1.1rem] font-semibold text-[#e2e8f0] opacity-75 scale-100 hover:text-white hover:opacity-100";
    } else if (distance <= 3) {
      depthStyle = isPast
        ? "text-sm sm:text-[15px] lg:text-base font-medium text-[#94a3b8] opacity-35 scale-100 hover:text-[#cbd5e1] hover:opacity-80"
        : "text-sm sm:text-[15px] lg:text-base font-medium text-[#94a3b8] opacity-50 scale-100 hover:text-white hover:opacity-85";
    } else {
      depthStyle = isPast
        ? "text-sm lg:text-[15px] font-medium text-[#64748b] opacity-22 scale-100 hover:text-[#94a3b8] hover:opacity-65"
        : "text-sm lg:text-[15px] font-medium text-[#64748b] opacity-30 scale-100 hover:text-[#cbd5e1] hover:opacity-65";
    }

    const blurStyle = isFastScrolling && !isActive ? "blur-[1px]" : "blur-0";

    return (
      <div
        data-lyric-time={line.time}
        ref={isActive ? activeLyricRef : null}
        onClick={onClick}
        className={`py-1.5 px-3 -mx-3 rounded-xl cursor-pointer select-none origin-left will-change-transform max-w-full text-left leading-snug tracking-[-0.01em] hover:bg-white/[0.04] transition-[transform,opacity,filter,color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${depthStyle} ${blurStyle}`}
      >
        <div>{line.text}</div>
        {romaji && (
          <span
            className={`block mt-0.5 font-normal tracking-normal [text-shadow:none] drop-shadow-none leading-snug ${
              isActive
                ? "text-xs sm:text-[13px] text-[var(--accent-text)] opacity-95"
                : "text-[11px] sm:text-xs text-[#94a3b8] opacity-80"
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
      prev.isActive === next.isActive &&
      prev.distance === next.distance &&
      prev.isPast === next.isPast &&
      prev.isFastScrolling === next.isFastScrolling &&
      prev.line.time === next.line.time &&
      prev.line.text === next.line.text &&
      prev.romaji === next.romaji
    );
  }
);

export function LyricsView() {
  const { currentTrack, isNowPlayingOpen, nowPlayingTab, showLyrics, handleSeekTo } = usePlayer();
  const { currentTime } = usePlaybackProgress();

  const {
    lyricsData,
    parsedLyrics,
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
    retryLyrics,
  } = useLyrics({
    currentTrack,
    currentTime,
    isNowPlayingOpen,
    nowPlayingTab,
    showLyrics,
  });

  const [romajiEnabled, setRomajiEnabled] = useState<boolean>(
    () => SettingsService.getSetting("romajiLyricsEnabled") ?? false
  );
  const [romajiLines, setRomajiLines] = useState<string[] | null>(null);
  const [isLoadingRomaji, setIsLoadingRomaji] = useState(false);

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

  const toggleRomaji = useCallback(() => {
    setRomajiEnabled((prev) => {
      const next = !prev;
      SettingsService.updateSetting("romajiLyricsEnabled", next);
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

  const onLyricClick = useCallback(
    (time: number, lineIndex: number) => {
      handleLyricClick(time, handleSeekTo, lineIndex);
    },
    [handleLyricClick, handleSeekTo]
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
      {/* Barra discreta de Romanização (aparece apenas em músicas com Japonês/CJK/Coreano — Item 3.2) */}
      {hasCjkLyrics && !isLoadingLyrics && !lyricsError && (
        <div className="px-6 lg:px-8 pt-3 pb-1 flex items-center justify-between gap-2 shrink-0 z-10">
          <button
            type="button"
            onClick={toggleRomaji}
            aria-pressed={romajiEnabled}
            title={
              romajiEnabled
                ? "Ocultar pronúncia em Romaji"
                : "Mostrar pronúncia em Romaji abaixo de cada verso"
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer select-none ${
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
          {isLoadingRomaji && (
            <span className="text-[11px] text-[#71778c] animate-view-fade">
              Convertendo leitura...
            </span>
          )}
        </div>
      )}

      {/* Container com Scroll das Letras + máscara suave no topo e rodapé */}
      <div
        ref={lyricsContainerRef}
        onScroll={handleLyricsContainerScroll}
        className="flex-1 overflow-y-auto overflow-x-hidden px-6 lg:px-8 py-6 text-left relative scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_bottom,transparent_0%,black_7%,black_90%,transparent_100%)]"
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
              Não encontramos a letra desta faixa no LRCLIB ou no YouTube Music.
            </p>
          </div>
        ) : parsedLyrics.length > 0 ? (
          <div className="py-10 space-y-3.5 w-full animate-view-fade">
            {parsedLyrics.map((line, idx) => {
              const isActive = idx === activeLyricIndex;
              const distance = activeLyricIndex !== -1 ? Math.abs(idx - activeLyricIndex) : 999;
              const isPast = idx < activeLyricIndex;

              return (
                <LyricLineRow
                  key={`${line.time}-${idx}`}
                  line={line}
                  romaji={romajiEnabled ? romajiLines?.[idx] || undefined : undefined}
                  isActive={isActive}
                  distance={distance}
                  isPast={isPast}
                  isFastScrolling={isFastScrolling}
                  activeLyricRef={isActive ? activeLyricRef : undefined}
                  onClick={() => onLyricClick(line.time, idx)}
                />
              );
            })}

            <div className="pt-8 pb-4 flex items-center gap-1.5 text-[11px] font-medium text-[#5e6479]">
              <Sparkles className="w-3 h-3 text-[var(--accent-text)]/80" />
              <span>Letra sincronizada via {lyricsData?.source}</span>
            </div>
          </div>
        ) : lyricsData?.plain ? (
          <div className="py-6 w-full animate-view-fade">
            <div className="space-y-2.5 text-[15px] sm:text-base text-[#d2d6e4] leading-7 font-sans">
              {plainLines.map((line, idx) => {
                const romaji = romajiEnabled ? romajiLines?.[idx] : undefined;
                if (!line.trim()) {
                  return <div key={idx} className="h-2.5" aria-hidden="true" />;
                }
                return (
                  <div key={idx} className="leading-snug">
                    <div>{line}</div>
                    {romaji && (
                      <span className="block mt-0.5 text-xs text-[var(--accent-text)]/90 font-normal leading-snug">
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
      {isUserScrolledAway && parsedLyrics.length > 0 && activeLyricIndex !== -1 && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={handleRecenterLyrics}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--accent)] hover:opacity-90 text-white text-xs font-semibold shadow-xl shadow-[var(--accent-glow)] border border-[var(--accent-border)] backdrop-blur-md transition-[opacity,transform] active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-white" />
            <span>Sincronizar com o áudio</span>
          </button>
        </div>
      )}
    </div>
  );
}
