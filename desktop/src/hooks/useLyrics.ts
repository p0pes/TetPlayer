import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Track, LyricsData, LyricLine } from "../types";
import { retryWithBackoff } from "../services/network";
import { SettingsService } from "../services/settings";

export const MAX_LYRICS_CACHE_ENTRIES = 80;
const globalLyricsCache = new Map<string, LyricsData>();
const lyricsCacheListeners = new Set<() => void>();

function notifyLyricsCacheListeners(): void {
  lyricsCacheListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export function subscribeLyricsCache(listener: () => void): () => void {
  lyricsCacheListeners.add(listener);
  return () => {
    lyricsCacheListeners.delete(listener);
  };
}

export function getCachedLyrics(trackId: string): LyricsData | undefined {
  const item = globalLyricsCache.get(trackId);
  if (item) {
    // Reinsere para manter a ordem de acesso mais recente (LRU)
    globalLyricsCache.delete(trackId);
    globalLyricsCache.set(trackId, item);
  }
  return item;
}

export function setCachedLyrics(trackId: string, data: LyricsData): void {
  if (globalLyricsCache.has(trackId)) {
    globalLyricsCache.delete(trackId);
  } else if (globalLyricsCache.size >= MAX_LYRICS_CACHE_ENTRIES) {
    const oldestKey = globalLyricsCache.keys().next().value;
    if (oldestKey) {
      globalLyricsCache.delete(oldestKey);
    }
  }
  globalLyricsCache.set(trackId, data);
  notifyLyricsCacheListeners();
}

export function clearLyricsCache(): void {
  globalLyricsCache.clear();
  notifyLyricsCacheListeners();
}

/**
 * Pré-carregamento assíncrono antecipado de letras para próxima faixa (Gapless)
 */
export async function prefetchTrackLyrics(track: Track): Promise<LyricsData | null> {
  if (!track || !track.id) return null;
  const cached = getCachedLyrics(track.id);
  if (cached) return cached;

  try {
    const data = await retryWithBackoff(() =>
      invoke<LyricsData>("get_track_lyrics", {
        title: track.title,
        artist: track.artist,
        videoId: track.id,
        durationSeconds: track.duration_seconds ?? null,
      })
    );
    setCachedLyrics(track.id, data);
    return data;
  } catch {
    return null;
  }
}

export function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

/**
 * Curva de amortecimento cúbico contínuo sem overshoot (deslizamento suave e linear na desaceleração).
 */
export function kineticEaseOut(t: number): number {
  const p = 1 - Math.max(0, Math.min(1, t));
  return 1 - p * p * p;
}

/**
 * Curva elástica legada preservada para compatibilidade de utilitários/testes.
 */
export function kineticSpringBounce(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped <= 0) return 0;
  if (clamped >= 1) return 1;
  const s = 0.85;
  const p = clamped - 1;
  return 1 + (s + 1) * p * p * p + s * p * p;
}

/**
 * Calcula a duração ideal (ms) baseada na distância física em pixels do scroll.
 */
export function calculateScrollDuration(distance: number, isDirectSeek: boolean): number {
  const absDist = Math.abs(distance);
  if (isDirectSeek) {
    return Math.min(800, Math.max(400, 360 + Math.sqrt(absDist) * 10));
  }
  return Math.min(540, Math.max(380, 330 + Math.sqrt(absDist) * 8));
}

export function parseLrc(lrcText: string): LyricLine[] {
  const lines = lrcText.split("\n");
  const result: LyricLine[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{2,3}))?\]/g;
    const matches = Array.from(line.matchAll(timeRegex));
    if (matches.length === 0) continue;

    const rawText = line.replace(timeRegex, "").trim();
    const text = rawText || "♪";

    for (const match of matches) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const millis = match[3] ? parseInt(match[3].padEnd(3, "0"), 10) : 0;
      const time = minutes * 60 + seconds + millis / 1000;
      result.push({ time, text });
    }
  }

  return result.sort((a, b) => a.time - b.time);
}

interface UseLyricsProps {
  currentTrack: Track | null;
  currentTime: number;
  isNowPlayingOpen: boolean;
  nowPlayingTab: "queue" | "lyrics";
  showLyrics: boolean;
}

export function useLyrics({
  currentTrack,
  currentTime,
  isNowPlayingOpen,
  nowPlayingTab,
  showLyrics,
}: UseLyricsProps) {
  const [lyricsData, setLyricsData] = useState<LyricsData | null>(null);
  const [parsedLyrics, setParsedLyrics] = useState<LyricLine[]>([]);
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [activeLyricIndex, setActiveLyricIndex] = useState<number>(-1);
  const [isUserScrolledAway, setIsUserScrolledAway] = useState(false);

  const forceRefreshRef = useRef(false);

  const retryLyrics = useCallback(() => {
    forceRefreshRef.current = true;
    setRetryCount((c) => c + 1);
  }, []);

  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const lyricsTrackRef = useRef<HTMLDivElement>(null);
  const activeLyricRef = useRef<HTMLDivElement>(null);
  const userScrollingLyricsRef = useRef(false);
  const userScrollTimeoutRef = useRef<number | null>(null);
  const lastActiveIndexRef = useRef<number>(-1);
  const gpuTranslateYRef = useRef<number>(0);
  const isGpuModeRef = useRef<boolean>(false);

  // Carregamento de Letras Sincronizadas com Resiliência e Cache Global
  useEffect(() => {
    lastActiveIndexRef.current = -1;
    setActiveLyricIndex(-1);

    if (!currentTrack) {
      setLyricsData(null);
      setParsedLyrics([]);
      setLyricsError(null);
      setIsLoadingLyrics(false);
      return;
    }

    const trackId = currentTrack.id;
    const shouldForceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const cached = !shouldForceRefresh ? getCachedLyrics(trackId) : null;
    if (cached) {
      setLyricsData(cached);
      if (cached.synced) {
        setParsedLyrics(parseLrc(cached.synced));
      } else {
        setParsedLyrics([]);
      }
      setLyricsError(null);
      setIsLoadingLyrics(false);
      return;
    }

    let isMounted = true;
    setIsLoadingLyrics(true);
    setLyricsError(null);

    retryWithBackoff(() =>
      invoke<LyricsData>("get_track_lyrics", {
        title: currentTrack.title,
        artist: currentTrack.artist,
        videoId: currentTrack.id,
        durationSeconds: currentTrack.duration_seconds ?? null,
        forceRefresh: shouldForceRefresh,
      })
    )
      .then((data) => {
        if (!isMounted) return;
        setCachedLyrics(trackId, data);
        setLyricsData(data);
        if (data.synced) {
          const parsed = parseLrc(data.synced);
          setParsedLyrics(parsed);
        } else {
          setParsedLyrics([]);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error("Erro ao carregar letra:", err);
        setLyricsError("Não foi possível carregar a letra desta música.");
      })
      .finally(() => {
        if (isMounted) setIsLoadingLyrics(false);
      });

    return () => {
      isMounted = false;
    };
  }, [currentTrack?.id, retryCount]);

  // Sincronização da Linha Ativa (apenas quando há letra sincronizada real)
  useEffect(() => {
    if (parsedLyrics.length === 0) {
      setActiveLyricIndex(-1);
      return;
    }

    let activeIdx = -1;
    for (let i = 0; i < parsedLyrics.length; i++) {
      if (currentTime >= parsedLyrics[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    setActiveLyricIndex((prev) => (prev === activeIdx ? prev : activeIdx));
  }, [currentTime, parsedLyrics]);

  const [isFastScrolling, setIsFastScrolling] = useState(false);
  const rafIdRef = useRef<number | null>(null);
  const seekDebounceTimerRef = useRef<number | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollGenRef = useRef(0);
  const programmaticScrollTimeoutRef = useRef<number | null>(null);
  const suppressNextAutoScrollRef = useRef(false);

  // Lê o deslocamento Y atual (incluindo durante uma transição CSS em andamento) para bake sem salto
  const readCurrentGpuOffsetY = useCallback((): number => {
    const track = lyricsTrackRef.current;
    if (!track) return Math.max(0, gpuTranslateYRef.current);
    try {
      const style = window.getComputedStyle(track);
      const t = style.transform;
      if (t && t !== "none") {
        if (typeof DOMMatrixReadOnly !== "undefined") {
          const mat = new DOMMatrixReadOnly(t);
          if (Number.isFinite(mat.m42)) {
            return Math.max(0, -mat.m42);
          }
        }
        const match = t.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)\)/);
        if (match) {
          const val = parseFloat(match[1]);
          if (Number.isFinite(val)) return Math.max(0, -val);
        }
      }
    } catch {
      // Fallback seguro em ambientes sem DOMMatrix (ex.: jsdom)
    }
    return Math.max(0, gpuTranslateYRef.current);
  }, []);

  // Converte o deslocamento GPU de volta para scrollTop nativo (ao iniciar rolagem manual)
  const bakeGpuOffsetToScrollTop = useCallback(() => {
    const container = lyricsContainerRef.current;
    const track = lyricsTrackRef.current;
    if (!container || !track || !isGpuModeRef.current) return;

    const currentY = readCurrentGpuOffsetY();
    isProgrammaticScrollRef.current = true;
    track.style.transition = "none";
    track.style.transform = "translate3d(0, 0, 0)";
    gpuTranslateYRef.current = 0;
    isGpuModeRef.current = false;

    if (currentY > 0.5) {
      container.scrollTop = currentY;
    }

    if (programmaticScrollTimeoutRef.current !== null) {
      window.clearTimeout(programmaticScrollTimeoutRef.current);
    }
    const myGen = ++programmaticScrollGenRef.current;
    programmaticScrollTimeoutRef.current = window.setTimeout(() => {
      if (programmaticScrollGenRef.current === myGen) {
        isProgrammaticScrollRef.current = false;
        programmaticScrollTimeoutRef.current = null;
      }
    }, 80);
  }, [readCurrentGpuOffsetY]);

  // Motor de Deslizamento 100% GPU (translate3d no compositor — 144 FPS reais, zero rAF em scrollTop)
  const scrollToTargetKinetic = useCallback(
    (targetScroll: number, isDirectSeek: boolean) => {
      const container = lyricsContainerRef.current;
      const track = lyricsTrackRef.current;
      if (!container) return;

      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      const clampedTarget = Math.max(0, Math.min(targetScroll, maxScroll));

      const myGen = ++programmaticScrollGenRef.current;
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (programmaticScrollTimeoutRef.current !== null) {
        window.clearTimeout(programmaticScrollTimeoutRef.current);
        programmaticScrollTimeoutRef.current = null;
      }

      // Fallback para ambientes onde o wrapper interno não está montado
      if (!track) {
        isProgrammaticScrollRef.current = true;
        container.scrollTop = clampedTarget;
        setIsFastScrolling(false);
        programmaticScrollTimeoutRef.current = window.setTimeout(() => {
          if (programmaticScrollGenRef.current === myGen) {
            isProgrammaticScrollRef.current = false;
            programmaticScrollTimeoutRef.current = null;
          }
        }, 120);
        return;
      }

      const isReduced = SettingsService.getSetting("reducedMotion");
      const currentVisualY = isGpuModeRef.current
        ? readCurrentGpuOffsetY()
        : container.scrollTop;
      const distance = clampedTarget - currentVisualY;

      isProgrammaticScrollRef.current = true;

      // Se estava em modo manual (scrollTop > 0), transfere o estado atual para GPU antes de animar
      if (!isGpuModeRef.current && container.scrollTop > 0.5) {
        track.style.transition = "none";
        track.style.transform = `translate3d(0, ${-currentVisualY}px, 0)`;
        container.scrollTop = 0;
        gpuTranslateYRef.current = currentVisualY;
        isGpuModeRef.current = true;
        // Força flush de layout único para a transição CSS partir exatamente de currentVisualY
        void track.offsetHeight;
      } else {
        isGpuModeRef.current = true;
      }

      const releaseGuard = (ms: number) => {
        programmaticScrollTimeoutRef.current = window.setTimeout(() => {
          if (programmaticScrollGenRef.current === myGen) {
            isProgrammaticScrollRef.current = false;
            programmaticScrollTimeoutRef.current = null;
          }
        }, ms);
      };

      if (Math.abs(distance) < 1 || isReduced) {
        track.style.transition = "none";
        track.style.transform = `translate3d(0, ${-clampedTarget}px, 0)`;
        gpuTranslateYRef.current = clampedTarget;
        setIsFastScrolling(false);
        releaseGuard(80);
        return;
      }

      const duration = Math.min(580, Math.max(240, calculateScrollDuration(distance, isDirectSeek)));
      track.style.transition = `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      track.style.transform = `translate3d(0, ${-clampedTarget}px, 0)`;
      gpuTranslateYRef.current = clampedTarget;
      setIsFastScrolling(false);
      releaseGuard(duration + 60);
    },
    [readCurrentGpuOffsetY]
  );

  // Reseta offset GPU ao trocar de música
  useEffect(() => {
    gpuTranslateYRef.current = 0;
    isGpuModeRef.current = false;
    if (lyricsTrackRef.current) {
      lyricsTrackRef.current.style.transition = "none";
      lyricsTrackRef.current.style.transform = "translate3d(0, 0, 0)";
    }
    if (lyricsContainerRef.current) {
      lyricsContainerRef.current.scrollTop = 0;
    }
  }, [currentTrack?.id]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      if (seekDebounceTimerRef.current !== null) window.clearTimeout(seekDebounceTimerRef.current);
      if (programmaticScrollTimeoutRef.current) window.clearTimeout(programmaticScrollTimeoutRef.current);
      if (userScrollTimeoutRef.current) window.clearTimeout(userScrollTimeoutRef.current);
    };
  }, []);

  // Autoscroll Contínuo da Linha Ativa
  useEffect(() => {
    const isLyricsActive = (isNowPlayingOpen && nowPlayingTab === "lyrics") || showLyrics;
    if (!isLyricsActive || activeLyricIndex === -1 || userScrollingLyricsRef.current) return;

    if (suppressNextAutoScrollRef.current) {
      suppressNextAutoScrollRef.current = false;
      lastActiveIndexRef.current = activeLyricIndex;
      return;
    }

    const prevIndex = lastActiveIndexRef.current;
    lastActiveIndexRef.current = activeLyricIndex;

    const isSeekJump = prevIndex !== -1 && Math.abs(activeLyricIndex - prevIndex) > 1;

    const executeScroll = () => {
      if (activeLyricRef.current && lyricsContainerRef.current) {
        const container = lyricsContainerRef.current;
        const activeEl = activeLyricRef.current;
        const targetScroll = Math.max(
          0,
          activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
        );
        scrollToTargetKinetic(targetScroll, isSeekJump);
        setIsUserScrolledAway(false);
      }
    };

    if (seekDebounceTimerRef.current !== null) {
      window.clearTimeout(seekDebounceTimerRef.current);
      seekDebounceTimerRef.current = null;
    }

    if (isSeekJump) {
      seekDebounceTimerRef.current = window.setTimeout(executeScroll, 90);
    } else {
      executeScroll();
    }
  }, [activeLyricIndex, isNowPlayingOpen, nowPlayingTab, showLyrics, scrollToTargetKinetic]);

  const suppressManualScrollDetection = useCallback((durationMs = 380) => {
    const myGen = ++programmaticScrollGenRef.current;
    isProgrammaticScrollRef.current = true;
    if (programmaticScrollTimeoutRef.current !== null) {
      window.clearTimeout(programmaticScrollTimeoutRef.current);
    }
    programmaticScrollTimeoutRef.current = window.setTimeout(() => {
      if (programmaticScrollGenRef.current === myGen) {
        isProgrammaticScrollRef.current = false;
        programmaticScrollTimeoutRef.current = null;
      }
    }, durationMs);
  }, []);

  const recenterIfNotUserScrolling = useCallback(() => {
    suppressManualScrollDetection(420);
    if (userScrollingLyricsRef.current) return;
    if (activeLyricRef.current && lyricsContainerRef.current) {
      const container = lyricsContainerRef.current;
      const activeEl = activeLyricRef.current;
      const targetScroll = Math.max(
        0,
        activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
      );
      scrollToTargetKinetic(targetScroll, false);
    }
  }, [scrollToTargetKinetic, suppressManualScrollDetection]);

  const handleManualScrollIntent = useCallback(() => {
    if (isGpuModeRef.current) {
      bakeGpuOffsetToScrollTop();
    }
    userScrollingLyricsRef.current = true;
    setIsUserScrolledAway(true);
    if (userScrollTimeoutRef.current) window.clearTimeout(userScrollTimeoutRef.current);
    userScrollTimeoutRef.current = window.setTimeout(() => {
      userScrollingLyricsRef.current = false;
      setIsUserScrolledAway(false);
      if (activeLyricRef.current && lyricsContainerRef.current) {
        const container = lyricsContainerRef.current;
        const activeEl = activeLyricRef.current;
        const targetScroll = Math.max(
          0,
          activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
        );
        scrollToTargetKinetic(targetScroll, false);
      }
    }, 4500);
  }, [bakeGpuOffsetToScrollTop, scrollToTargetKinetic]);

  function handleLyricsContainerScroll() {
    if (isProgrammaticScrollRef.current) return;

    if (isGpuModeRef.current) {
      bakeGpuOffsetToScrollTop();
    }

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
      setIsFastScrolling(false);
    }

    userScrollingLyricsRef.current = true;
    setIsUserScrolledAway(true);
    if (userScrollTimeoutRef.current) window.clearTimeout(userScrollTimeoutRef.current);
    userScrollTimeoutRef.current = window.setTimeout(() => {
      userScrollingLyricsRef.current = false;
      setIsUserScrolledAway(false);
      if (activeLyricRef.current && lyricsContainerRef.current) {
        const container = lyricsContainerRef.current;
        const activeEl = activeLyricRef.current;
        const targetScroll = Math.max(
          0,
          activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
        );
        scrollToTargetKinetic(targetScroll, false);
      }
    }, 4500);
  }

  function handleRecenterLyrics() {
    userScrollingLyricsRef.current = false;
    setIsUserScrolledAway(false);
    if (userScrollTimeoutRef.current) window.clearTimeout(userScrollTimeoutRef.current);
    if (activeLyricRef.current && lyricsContainerRef.current) {
      const container = lyricsContainerRef.current;
      const activeEl = activeLyricRef.current;
      const targetScroll = Math.max(
        0,
        activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
      );
      scrollToTargetKinetic(targetScroll, true);
    }
  }

  function handleLyricClick(time: number, onSeek: (time: number) => void, lineIndex?: number) {
    userScrollingLyricsRef.current = false;
    setIsUserScrolledAway(false);
    if (userScrollTimeoutRef.current) window.clearTimeout(userScrollTimeoutRef.current);

    onSeek(time);

    const targetIdx =
      typeof lineIndex === "number" && lineIndex >= 0 && lineIndex < parsedLyrics.length
        ? lineIndex
        : parsedLyrics.findIndex((l) => l.time === time);
    if (targetIdx !== -1) {
      suppressNextAutoScrollRef.current = true;
      lastActiveIndexRef.current = targetIdx;
      setActiveLyricIndex(targetIdx);
      if (lyricsContainerRef.current) {
        const container = lyricsContainerRef.current;
        const lineElements = container.querySelectorAll<HTMLElement>("[data-lyric-time]");
        const targetEl = lineElements[targetIdx];
        if (targetEl) {
          const targetScroll = Math.max(
            0,
            targetEl.offsetTop - container.clientHeight / 2 + targetEl.clientHeight / 2
          );
          scrollToTargetKinetic(targetScroll, true);
        }
      }
    }
  }

  return {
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
  };
}
