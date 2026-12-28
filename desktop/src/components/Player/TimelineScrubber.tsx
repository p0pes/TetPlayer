import { memo, useCallback, useState, useRef, useEffect, useMemo } from "react";
import { usePlaybackProgress } from "../../context/PlayerContext";
import { formatTime, getCachedLyrics, parseLrc, subscribeLyricsCache } from "../../hooks/useLyrics";
import { Track, LyricLine } from "../../types";

export interface TimelineScrubberProps {
  disabled?: boolean;
  onSeek: (seconds: number) => void;
  currentTrack?: Track | null;
}

/**
 * Busca binária O(log N) para encontrar a estrofe correspondente ao timestamp
 */
function findLyricSnippetForTime(lyrics: LyricLine[], time: number): string | null {
  if (!lyrics || lyrics.length === 0) return null;

  let low = 0;
  let high = lyrics.length - 1;
  let bestIdx = -1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lyrics[mid].time <= time) {
      bestIdx = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (bestIdx >= 0) {
    const line = lyrics[bestIdx];
    // Se a estrofe for muito antiga em relação ao ponto (ex: intro sem letra nos primeiros 30s), ignora
    if (time - line.time < 12 && line.text.trim()) {
      return line.text.trim();
    }
  }
  return null;
}

/**
 * Formata o delta relativo (`+0:42` / `-0:18`) entre o ponto sob o mouse e a posição atual (Item 2.16).
 */
export function formatRelativeTimeDelta(targetSec: number, currentSec: number): string | null {
  const diff = Math.round(targetSec - currentSec);
  if (!Number.isFinite(diff) || Math.abs(diff) < 1) return null;
  const sign = diff > 0 ? "+" : "-";
  return `${sign}${formatTime(Math.abs(diff))}`;
}

/**
 * Componente atômico e memoizado para a linha do tempo / scrubber de reprodução.
 * Consome isoladamente o PlaybackProgressContext para impedir que o PlayerBar
 * e seus elementos filhos (botões centrais, capa, volume) re-renderizem nos ticks de áudio.
 *
 * Mantém a barra reta e contínua com tooltip informativo de letras no hover.
 */
export const TimelineScrubber = memo(function TimelineScrubber({
  disabled = false,
  onSeek,
  currentTrack,
}: TimelineScrubberProps) {
  const { currentTime, duration, buffered } = usePlaybackProgress();
  const [isDragging, setIsDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);

  // Tooltip flutuante no Hover (Timestamp + Trecho da Letra)
  const [hoverState, setHoverState] = useState<{
    x: number;
    time: number;
    lyric: string | null;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const dragValueRef = useRef(0);
  const [lyricsCacheVersion, setLyricsCacheVersion] = useState(0);

  const isDisabled = disabled || duration <= 0;
  const displayTime = isDragging ? dragValue : currentTime;
  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, displayTime / duration)) : 0;
  const bufferedRatio =
    duration > 0 ? Math.max(progressRatio, Math.min(1, (buffered || 0) / duration)) : 0;
  const hoverDeltaText =
    hoverState && !isDisabled ? formatRelativeTimeDelta(hoverState.time, displayTime) : null;

  useEffect(() => {
    const trackId = currentTrack?.id;
    if (!trackId) return;
    return subscribeLyricsCache(() => {
      setLyricsCacheVersion((v) => v + 1);
    });
  }, [currentTrack?.id]);

  // Letras em cache para o tooltip do hover (reage automaticamente ao carregamento assíncrono)
  const parsedLyrics = useMemo<LyricLine[]>(() => {
    if (!currentTrack?.id) return [];
    const cached = getCachedLyrics(currentTrack.id);
    if (cached?.synced) {
      return parseLrc(cached.synced);
    }
    return [];
  }, [currentTrack?.id, lyricsCacheVersion]);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (isDisabled) return;
      const val = parseFloat(e.target.value);
      dragValueRef.current = val;
      hasDraggedRef.current = true;
      setDragValue(val);

      if (!isDraggingRef.current) {
        onSeek(val);
      }
    },
    [isDisabled, onSeek]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLInputElement>) => {
      if (isDisabled) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignorado em ambientes de teste sem suporte
      }
      isDraggingRef.current = true;
      hasDraggedRef.current = false;
      dragValueRef.current = currentTime;
      setIsDragging(true);
      setDragValue(currentTime);
    },
    [isDisabled, currentTime]
  );

  const handlePointerUp = useCallback(() => {
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      const shouldCommit = hasDraggedRef.current;
      hasDraggedRef.current = false;
      setIsDragging(false);
      if (shouldCommit) {
        onSeek(dragValueRef.current);
      }
    }
  }, [onSeek]);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (isDisabled || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const relativeX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const ratio = rect.width > 0 ? relativeX / rect.width : 0;
      const targetSec = ratio * duration;
      const pad = Math.min(84, rect.width / 2);
      const clampedX = rect.width > 0 ? Math.max(pad, Math.min(rect.width - pad, relativeX)) : relativeX;

      const snippet = findLyricSnippetForTime(parsedLyrics, targetSec);
      setHoverState({
        x: clampedX,
        time: targetSec,
        lyric: snippet,
      });
    },
    [isDisabled, duration, parsedLyrics]
  );

  const handleMouseLeave = useCallback(() => {
    setHoverState(null);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handleWindowPointerUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        const shouldCommit = hasDraggedRef.current;
        hasDraggedRef.current = false;
        setIsDragging(false);
        if (shouldCommit) {
          onSeek(dragValueRef.current);
        }
      }
    };
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerUp);
    return () => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerUp);
    };
  }, [isDragging, onSeek]);

  return (
    <div
      data-testid="timeline-scrubber"
      className="w-full flex items-center gap-3 text-[10px] text-[#71778c] font-mono select-none"
    >
      <span data-testid="scrubber-current-time" className="w-8 text-right">
        {formatTime(displayTime)}
      </span>

      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="relative flex-1 py-2 flex items-center group cursor-pointer"
      >
        {/* Tooltip de Preview no Hover (elevado acima da PlayerBar para não colidir com Play/Pause — CORRECOES #08) */}
        {hoverState && !isDisabled && (
          <div
            data-testid="scrubber-hover-tooltip"
            className="absolute left-0 bottom-full mb-12 z-50 pointer-events-none flex flex-col items-center animate-view-fade will-change-transform"
            style={{ transform: `translate3d(${hoverState.x}px, 0, 0) translateX(-50%)` }}
          >
            <div className="bg-[#12141c]/95 border border-[#2b3042] text-white px-2.5 py-1.5 rounded-lg shadow-xl shadow-black/60 flex flex-col items-center gap-1 max-w-[215px] text-center backdrop-blur-md">
              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <span className="font-bold text-[var(--accent-text)]">
                  {formatTime(hoverState.time)}
                </span>
                {hoverDeltaText && (
                  <span
                    data-testid="scrubber-hover-delta"
                    className="px-1.5 py-0.2 rounded bg-white/[0.08] text-[10px] font-semibold text-[#c7cde0]"
                  >
                    {hoverDeltaText}
                  </span>
                )}
              </div>
              {hoverState.lyric && (
                <span className="text-[10px] text-[#d1d5db] font-sans leading-tight line-clamp-2">
                  &ldquo;{hoverState.lyric}&rdquo;
                </span>
              )}
            </div>
            {/* Triângulo indicador do balão */}
            <div className="w-2 h-2 bg-[#12141c] border-r border-b border-[#2b3042] transform rotate-45 -mt-1" />
          </div>
        )}

        {/* Trilha Composta com Indicador de Buffer GPU (scaleX) + Barra Linear (Item 2.16) */}
        <div className="relative w-full flex items-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-[#1d212e] overflow-hidden group-hover:scale-y-150 transition-transform duration-150 ease-out origin-center"
          >
            <div
              data-testid="scrubber-buffer-bar"
              className="h-full w-full origin-left bg-white/[0.22] will-change-transform transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${bufferedRatio.toFixed(4)})` }}
            />
          </div>

          <input
            type="range"
            min={0}
            max={duration || 100}
            value={displayTime}
            onChange={handleInputChange}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            disabled={isDisabled}
            aria-label="Posição da música na linha do tempo"
            aria-valuemin={0}
            aria-valuemax={duration || 100}
            aria-valuenow={displayTime}
            data-testid="scrubber-range-input"
            className="relative z-10 w-full h-1 bg-transparent rounded-full accent-[var(--accent)] cursor-pointer disabled:cursor-not-allowed origin-center hover:scale-y-150 transition-transform duration-150 ease-out will-change-transform"
          />
        </div>
      </div>

      <span data-testid="scrubber-duration" className="w-8 text-left">
        {formatTime(duration)}
      </span>
    </div>
  );
});
