import { useEffect, useRef, useState, useCallback, CSSProperties } from "react";
import { AlertCircle, Loader2, Play, RefreshCw, VideoOff, WifiOff } from "lucide-react";
import {
  PlaybackSyncEvent,
  Track,
  YouTubePlayerEvent,
  YouTubePlayerInstance,
} from "../../types";
import { fetchStreamInfoCached, getCachedStreamInfo } from "../../services/streamCache";
import { useNetworkStatus } from "../../services/network";
import { handleArtworkError, upgradeArtworkQuality } from "../../utils/artwork";

interface NowPlayingVideoProps {
  track: Track | null;
  videoId?: string | null;
  isActive: boolean;
  isPlaying: boolean;
  getExactPlaybackTime: () => number;
  subscribePlaybackSync: (listener: (event: PlaybackSyncEvent) => void) => () => void;
  onFrameReadyChange?: (ready: boolean) => void;
  onSwitchToMusic?: () => void;
  onTogglePlayPause?: () => void;
  className?: string;
}

type VideoEngineMode = "resolving" | "native" | "iframe" | "error";

const DEFAULT_ASPECT_RATIO = 16 / 9;
const MIN_ASPECT_RATIO = 9 / 16;
const MAX_ASPECT_RATIO = 2.39;

let visualIframeCounter = 0;

function normalizeAspectRatio(width?: number | null, height?: number | null): number | null {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const ratio = width / height;
  if (!Number.isFinite(ratio)) return null;
  return Math.max(MIN_ASPECT_RATIO, Math.min(MAX_ASPECT_RATIO, ratio));
}

function clampVideoTarget(video: HTMLVideoElement, target: number): number {
  const safe = Math.max(0, Number.isFinite(target) ? target : 0);
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return Math.min(safe, Math.max(0, video.duration - 0.05));
  }
  return safe;
}

export function NowPlayingVideo({
  track,
  videoId,
  isActive,
  isPlaying,
  getExactPlaybackTime,
  subscribePlaybackSync,
  onFrameReadyChange,
  onSwitchToMusic,
  onTogglePlayPause,
  className = "",
}: NowPlayingVideoProps) {
  const { isOnline } = useNetworkStatus();

  const [engineMode, setEngineMode] = useState<VideoEngineMode>("resolving");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<number>(DEFAULT_ASPECT_RATIO);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const [isFrameReady, setIsFrameReady] = useState(false);
  const [hasIframePlayedFrame, setHasIframePlayedFrame] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeHostRef = useRef<HTMLDivElement | null>(null);
  const iframePlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const isIframeReadyRef = useRef(false);

  const requestIdRef = useRef(0);
  const hasTriedRefreshRef = useRef(false);
  const engineModeRef = useRef<VideoEngineMode>(engineMode);
  engineModeRef.current = engineMode;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const getExactTimeRef = useRef(getExactPlaybackTime);
  getExactTimeRef.current = getExactPlaybackTime;
  const onFrameReadyChangeRef = useRef(onFrameReadyChange);
  onFrameReadyChangeRef.current = onFrameReadyChange;

  const trackId = videoId ?? track?.id ?? null;

  const updateFrameReady = useCallback((ready: boolean) => {
    setIsFrameReady(ready);
    onFrameReadyChangeRef.current?.(ready);
  }, []);

  const handleRetry = useCallback(() => {
    hasTriedRefreshRef.current = false;
    setRetryCount((prev) => prev + 1);
  }, []);

  // Mede o palco disponível via ResizeObserver para encaixar qualquer proporção (16:9, 4:3, 1:1, vertical)
  // ocupando o máximo de área possível sem tarjas pretas e sem estourar a tela
  useEffect(() => {
    const node = stageRef.current;
    if (!node) return;

    const measure = () => {
      const rect = node.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w > 0 && h > 0) {
        setStageSize((prev) =>
          prev && prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };

    measure();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [trackId, isOnline, engineMode, isActive]);

  // Notifica reset ao desmontar
  useEffect(() => {
    return () => {
      onFrameReadyChangeRef.current?.(false);
    };
  }, []);

  // 1. Resolve o stream direto de vídeo (cache 0ms ou fetch sob demanda), com fallback para IFrame mudo
  useEffect(() => {
    const reqId = ++requestIdRef.current;
    hasTriedRefreshRef.current = false;
    updateFrameReady(false);
    setHasIframePlayedFrame(false);
    setVideoUrl(null);
    setAspectRatio(DEFAULT_ASPECT_RATIO);

    if (!trackId || !isOnline) {
      setEngineMode("resolving");
      return;
    }

    const cached = getCachedStreamInfo(trackId);
    if (cached?.video_stream_url) {
      const ratio = normalizeAspectRatio(cached.video_width, cached.video_height);
      if (ratio) setAspectRatio(ratio);
      setVideoUrl(cached.video_stream_url);
      setEngineMode("native");
      return;
    }

    setEngineMode("resolving");

    let cancelled = false;
    fetchStreamInfoCached(trackId, 4500)
      .then((info) => {
        if (cancelled || reqId !== requestIdRef.current) return;
        if (info?.video_stream_url) {
          const ratio = normalizeAspectRatio(info.video_width, info.video_height);
          if (ratio) setAspectRatio(ratio);
          setVideoUrl(info.video_stream_url);
          setEngineMode("native");
        } else {
          setAspectRatio(DEFAULT_ASPECT_RATIO);
          setEngineMode("iframe");
        }
      })
      .catch(() => {
        if (cancelled || reqId !== requestIdRef.current) return;
        setAspectRatio(DEFAULT_ASPECT_RATIO);
        setEngineMode("iframe");
      });

    return () => {
      cancelled = true;
    };
  }, [trackId, isOnline, retryCount, updateFrameReady]);

  // Fallback inteligente quando o stream nativo falha: tenta 1 refresh de URL antes de cair para IFrame
  const handleNativeStreamFailure = useCallback(() => {
    if (!trackId || !isOnline) {
      setEngineMode("error");
      return;
    }
    updateFrameReady(false);

    if (!hasTriedRefreshRef.current) {
      hasTriedRefreshRef.current = true;
      const reqId = ++requestIdRef.current;
      const failedUrl = videoUrl;
      setEngineMode("resolving");
      fetchStreamInfoCached(trackId, 4500, true)
        .then((fresh) => {
          if (reqId !== requestIdRef.current) return;
          if (fresh?.video_stream_url && fresh.video_stream_url !== failedUrl) {
            const ratio = normalizeAspectRatio(fresh.video_width, fresh.video_height);
            if (ratio) setAspectRatio(ratio);
            setVideoUrl(fresh.video_stream_url);
            setEngineMode("native");
          } else {
            setAspectRatio(DEFAULT_ASPECT_RATIO);
            setEngineMode("iframe");
          }
        })
        .catch(() => {
          if (reqId !== requestIdRef.current) return;
          setAspectRatio(DEFAULT_ASPECT_RATIO);
          setEngineMode("iframe");
        });
      return;
    }

    setAspectRatio(DEFAULT_ASPECT_RATIO);
    setEngineMode("iframe");
  }, [trackId, isOnline, videoUrl, updateFrameReady]);

  // 2. Gerenciamento simétrico de src no <video> (100% compatível com React.StrictMode)
  useEffect(() => {
    const video = videoRef.current;
    if (engineMode !== "native" || !videoUrl || !video) return;

    video.muted = true;
    video.playbackRate = 1.0;
    video.src = videoUrl;
    video.load();

    return () => {
      try {
        video.pause();
        video.playbackRate = 1.0;
        video.removeAttribute("src");
        video.load();
      } catch {
        // ignore
      }
    };
  }, [engineMode, videoUrl, trackId]);

  // 2b. Timeout de segurança para o motor nativo: nunca ficar travado em carregamento
  useEffect(() => {
    if (!isActive || engineMode !== "native" || !videoUrl || isFrameReady) return;
    const timeout = window.setTimeout(() => {
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        updateFrameReady(true);
        return;
      }
      handleNativeStreamFailure();
    }, 6000);
    return () => window.clearTimeout(timeout);
  }, [isActive, engineMode, videoUrl, isFrameReady, updateFrameReady, handleNativeStreamFailure]);

  // 3. Sincronização de alta precisão (Hard Seek + PLL por playbackRate sem stutter)
  const syncNativeVideo = useCallback(
    (forceSeek = false, explicitTarget?: number) => {
      const video = videoRef.current;
      if (!video || video.readyState < 1) return;

      video.muted = true;

      // Modo Warm-Pause: quando em modo Música, pausa o decodificador imediatamente (0% CPU)
      if (!isActiveRef.current) {
        if (!video.paused) {
          video.pause();
        }
        if (video.playbackRate !== 1.0) {
          video.playbackRate = 1.0;
        }
        return;
      }

      if (video.seeking && !forceSeek) return;

      const rawTarget = explicitTarget !== undefined ? explicitTarget : getExactTimeRef.current();
      const target = clampVideoTarget(video, rawTarget);
      const drift = target - video.currentTime;
      const absDrift = Math.abs(drift);

      if (isPlayingRef.current) {
        if (forceSeek || absDrift > 0.35) {
          try {
            video.playbackRate = 1.0;
            video.currentTime = target;
          } catch {
            // ignore
          }
        } else if (absDrift > 0.045) {
          // PLL suave: ajusta playbackRate em até ±6% para travar em < 30ms sem pulos de keyframe
          const nextRate = 1.0 + Math.max(-0.06, Math.min(0.06, drift * 0.25));
          if (Math.abs(video.playbackRate - nextRate) > 0.004) {
            video.playbackRate = nextRate;
          }
        } else if (Math.abs(video.playbackRate - 1.0) > 0.002) {
          video.playbackRate = 1.0;
        }

        if (video.paused && video.readyState >= 2) {
          video.play().catch(() => {});
        }
      } else {
        if (!video.paused) {
          video.pause();
        }
        if (video.playbackRate !== 1.0) {
          video.playbackRate = 1.0;
        }
        if (forceSeek || absDrift > 0.12) {
          try {
            video.currentTime = target;
          } catch {
            // ignore
          }
        }
      }
    },
    []
  );

  // Reage imediatamente quando alterna isActive (Música <-> Vídeo) ou isPlaying no modo nativo
  useEffect(() => {
    if (engineMode !== "native" || !videoUrl) return;
    const video = videoRef.current;

    if (!isActive) {
      if (video) {
        if (!video.paused) video.pause();
        video.playbackRate = 1.0;
      }
      return;
    }

    syncNativeVideo(true);
    if (video && !video.seeking && video.readyState >= 2) {
      updateFrameReady(true);
    }

    // Quando pausado, não agenda loop rAF contínuo (seek e play chegam em 0ms via subscribePlaybackSync)
    if (!isPlaying) {
      return;
    }

    let rafId = 0;
    let lastCheck = 0;
    const tick = (now: number) => {
      if (now - lastCheck >= 120) {
        lastCheck = now;
        syncNativeVideo(false);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [engineMode, videoUrl, isActive, isPlaying, syncNativeVideo, updateFrameReady]);

  // 4. Inscrição direta em eventos de seek/play/pause (0ms de latência, zero re-render React)
  useEffect(() => {
    if (!isActive) return;

    return subscribePlaybackSync((event) => {
      if (!isActiveRef.current) return;

      if (engineModeRef.current === "native") {
        const video = videoRef.current;
        if (!video || video.readyState < 1) return;
        video.muted = true;

        if (event.type === "seek") {
          const target = clampVideoTarget(video, event.time);
          try {
            video.playbackRate = 1.0;
            video.currentTime = target;
          } catch {
            // ignore
          }
          if (event.isPlaying && video.paused && video.readyState >= 2) {
            video.play().catch(() => {});
          } else if (!event.isPlaying && !video.paused) {
            video.pause();
          }
        } else if (event.type === "play") {
          syncNativeVideo(Math.abs(video.currentTime - event.time) > 0.25, event.time);
          if (video.paused && video.readyState >= 2) {
            video.play().catch(() => {});
          }
        } else if (event.type === "pause") {
          if (!video.paused) video.pause();
          video.playbackRate = 1.0;
          const target = clampVideoTarget(video, event.time);
          if (Math.abs(video.currentTime - target) > 0.12) {
            try {
              video.currentTime = target;
            } catch {
              // ignore
            }
          }
        }
      } else if (engineModeRef.current === "iframe" && isIframeReadyRef.current) {
        const player = iframePlayerRef.current;
        if (!player) return;
        try {
          player.mute();
          if (event.type === "seek") {
            player.seekTo(Math.max(0, event.time), true);
            if (event.isPlaying) {
              player.playVideo();
            } else {
              player.pauseVideo();
            }
          } else if (event.type === "play") {
            const curr = player.getCurrentTime();
            if (typeof curr === "number" && Math.abs(curr - event.time) > 0.35) {
              player.seekTo(Math.max(0, event.time), true);
            }
            player.playVideo();
          } else if (event.type === "pause") {
            player.pauseVideo();
            const curr = player.getCurrentTime();
            if (typeof curr === "number" && Math.abs(curr - event.time) > 0.25) {
              player.seekTo(Math.max(0, event.time), true);
            }
          }
        } catch {
          // ignore
        }
      }
    });
  }, [isActive, subscribePlaybackSync, syncNativeVideo]);

  // 5. Fallback resiliente: YouTube IFrame mudo sincronizado caso o stream direto falhe ou indisponível
  useEffect(() => {
    if (engineMode !== "iframe" || !trackId || !isOnline) return;

    let cancelled = false;
    let pollTimer: number | null = null;
    let syncTimer: number | null = null;
    let readyTimeout: number | null = null;
    isIframeReadyRef.current = false;

    const cleanupIframe = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (syncTimer !== null) {
        window.clearInterval(syncTimer);
        syncTimer = null;
      }
      if (readyTimeout !== null) {
        window.clearTimeout(readyTimeout);
        readyTimeout = null;
      }
      isIframeReadyRef.current = false;
      if (iframePlayerRef.current) {
        try {
          iframePlayerRef.current.stopVideo();
          iframePlayerRef.current.destroy?.();
        } catch {
          // ignore
        }
        iframePlayerRef.current = null;
      }
      if (iframeHostRef.current) {
        iframeHostRef.current.innerHTML = "";
      }
    };

    const mountIframePlayer = () => {
      if (cancelled || !iframeHostRef.current || !window.YT?.Player) return;

      iframeHostRef.current.innerHTML = "";
      const mountNode = document.createElement("div");
      const elementId = `yt-visual-video-frame-${++visualIframeCounter}`;
      mountNode.id = elementId;
      mountNode.style.width = "100%";
      mountNode.style.height = "100%";
      iframeHostRef.current.appendChild(mountNode);

      const startSec = Math.floor(Math.max(0, getExactTimeRef.current()));

      try {
        iframePlayerRef.current = new window.YT.Player(elementId, {
          height: "100%",
          width: "100%",
          videoId: trackId,
          playerVars: {
            autoplay: isActiveRef.current && isPlayingRef.current ? 1 : 0,
            mute: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            start: startSec,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              if (readyTimeout !== null) {
                window.clearTimeout(readyTimeout);
                readyTimeout = null;
              }
              const player = iframePlayerRef.current;
              if (!player) return;
              isIframeReadyRef.current = true;
              try {
                player.mute();
                const liveTarget = Math.max(0, getExactTimeRef.current());
                player.seekTo(liveTarget, true);
                if (isActiveRef.current && isPlayingRef.current) {
                  player.playVideo();
                } else {
                  player.pauseVideo();
                }
              } catch {
                // ignore
              }
              updateFrameReady(true);
            },
            onStateChange: (event: YouTubePlayerEvent) => {
              if (cancelled) return;
              if (event.data === 1) {
                setHasIframePlayedFrame(true);
                updateFrameReady(true);
              } else if (event.data === 2) {
                updateFrameReady(true);
              }
            },
            onError: () => {
              if (cancelled) return;
              updateFrameReady(false);
              setEngineMode("error");
            },
          },
        });
      } catch {
        updateFrameReady(false);
        setEngineMode("error");
        return;
      }

      readyTimeout = window.setTimeout(() => {
        if (!cancelled && !isIframeReadyRef.current) {
          updateFrameReady(false);
          setEngineMode("error");
        }
      }, 7000);

      syncTimer = window.setInterval(() => {
        const player = iframePlayerRef.current;
        if (!player || !isIframeReadyRef.current) return;
        try {
          player.mute();
          if (!isActiveRef.current) {
            if (player.getPlayerState() === 1) {
              player.pauseVideo();
            }
            return;
          }
          const target = Math.max(0, getExactTimeRef.current());
          const state = player.getPlayerState();
          const curr = player.getCurrentTime();
          const drift =
            typeof curr === "number" && !Number.isNaN(curr) ? Math.abs(curr - target) : 0;

          if (isPlayingRef.current) {
            if (drift > 0.55) {
              player.seekTo(target, true);
            }
            if (state !== 1 && state !== 3) {
              player.playVideo();
            }
          } else {
            if (state === 1) {
              player.pauseVideo();
            }
            if (drift > 0.35) {
              player.seekTo(target, true);
            }
          }
        } catch {
          // ignore
        }
      }, 250);
    };

    if (window.YT?.Player) {
      mountIframePlayer();
    } else {
      let attempts = 0;
      const maxAttempts = 30;
      pollTimer = window.setInterval(() => {
        if (cancelled) return;
        attempts += 1;
        if (window.YT?.Player) {
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }
          mountIframePlayer();
        } else if (attempts >= maxAttempts) {
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }
          updateFrameReady(false);
          setEngineMode("error");
        }
      }, 150);
    }

    return () => {
      cancelled = true;
      cleanupIframe();
    };
  }, [engineMode, trackId, isOnline, retryCount, updateFrameReady]);

  // Reage imediatamente a mudanças de isActive ou isPlaying no fallback IFrame
  useEffect(() => {
    if (engineMode !== "iframe" || !isIframeReadyRef.current) return;
    const player = iframePlayerRef.current;
    if (!player) return;
    try {
      player.mute();
      if (!isActive) {
        player.pauseVideo();
        return;
      }
      const target = Math.max(0, getExactTimeRef.current());
      player.seekTo(target, true);
      if (isPlaying) {
        player.playVideo();
      } else {
        player.pauseVideo();
      }
    } catch {
      // ignore
    }
  }, [engineMode, isActive, isPlaying]);

  // Calcula o maior retângulo com a proporção real do vídeo que cabe dentro do palco (zero tarjas pretas)
  const fittedFrameStyle: CSSProperties = (() => {
    if (stageSize && stageSize.width > 0 && stageSize.height > 0) {
      const stageRatio = stageSize.width / stageSize.height;
      if (stageRatio > aspectRatio) {
        const height = stageSize.height;
        const width = Math.max(1, Math.round(height * aspectRatio));
        return { width: `${width}px`, height: `${height}px` };
      }
      const width = stageSize.width;
      const height = Math.max(1, Math.round(width / aspectRatio));
      return { width: `${width}px`, height: `${height}px` };
    }
    return {
      aspectRatio: String(aspectRatio),
      width: "100%",
      maxWidth: "100%",
      maxHeight: "100%",
    };
  })();

  // Estado Empty: nenhuma faixa selecionada
  if (!track) {
    if (!isActive) return null;
    return (
      <div
        className={`relative z-20 w-full max-w-[560px] aspect-video rounded-2xl overflow-hidden bg-[#141724] border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2 text-[#8c91a4] ${className}`}
      >
        <VideoOff className="w-8 h-8 opacity-70" />
        <span className="text-xs font-medium">Nenhuma faixa selecionada</span>
      </div>
    );
  }

  // Estado Offline: vídeo requer conexão ativa
  if (!isOnline) {
    if (!isActive) return null;
    return (
      <div
        className={`relative z-20 w-full max-w-[560px] aspect-video rounded-2xl overflow-hidden bg-[#141724]/95 backdrop-blur-md border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2.5 px-4 text-center ${className}`}
      >
        <WifiOff className="w-7 h-7 text-[#8c91a4]" />
        <p className="text-xs font-medium text-zinc-300">
          Vídeo indisponível no modo offline
        </p>
        {onSwitchToMusic && (
          <button
            type="button"
            onClick={onSwitchToMusic}
            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Voltar para Música
          </button>
        )}
      </div>
    );
  }

  // Estado Error: falha tanto no stream direto quanto no fallback IFrame
  if (engineMode === "error") {
    if (!isActive) return null;
    return (
      <div
        className={`relative z-20 w-full max-w-[560px] aspect-video rounded-2xl overflow-hidden bg-[#141724]/95 backdrop-blur-md border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2.5 px-4 text-center ${className}`}
      >
        <AlertCircle className="w-7 h-7 text-amber-400/90" />
        <p className="text-xs font-medium text-zinc-200">
          Não foi possível carregar o vídeo desta faixa
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRetry}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
          {onSwitchToMusic && (
            <button
              type="button"
              onClick={onSwitchToMusic}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
            >
              Música
            </button>
          )}
        </div>
      </div>
    );
  }

  const isVisible = isActive && isFrameReady;
  const posterUrl = upgradeArtworkQuality(track.artwork_url, track.id);
  const showPausedIframePoster =
    engineMode === "iframe" && !isPlaying && !hasIframePlayedFrame;

  return (
    <div
      ref={stageRef}
      className={`relative w-full h-full flex items-center justify-center ${className}`}
    >
      {/* Pílula discreta de buffer sobre a capa (enquanto o primeiro frame sincroniza — zero flash preto) */}
      {isActive && !isFrameReady && (
        <div
          aria-live="polite"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-medium text-white shadow-lg pointer-events-none"
        >
          <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-text)]" />
          <span>Carregando vídeo...</span>
        </div>
      )}

      {/* Moldura dinâmica sem tarjas pretas com transição 100% GPU (opacity + transform) */}
      <div
        data-testid="video-aspect-frame"
        data-aspect-ratio={aspectRatio.toFixed(3)}
        style={fittedFrameStyle}
        className={`relative z-20 rounded-2xl overflow-hidden bg-black border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] shrink-0 select-none transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform] ${
          isVisible
            ? "opacity-100 scale-100"
            : "opacity-0 scale-[0.97] pointer-events-none"
        }`}
      >
        {/* Motor Primário: <video muted> nativo acelerado por hardware */}
        {engineMode === "native" && videoUrl && (
          <video
            ref={videoRef}
            key={trackId ?? track.id}
            muted
            playsInline
            preload="auto"
            poster={posterUrl}
            aria-label={`Vídeo de ${track.title}`}
            onLoadedMetadata={() => {
              const video = videoRef.current;
              if (video) {
                const realRatio = normalizeAspectRatio(video.videoWidth, video.videoHeight);
                if (realRatio) setAspectRatio(realRatio);
              }
              syncNativeVideo(true);
              const v = videoRef.current;
              if (v && !v.seeking && v.readyState >= 2) {
                updateFrameReady(true);
              }
            }}
            onLoadedData={() => {
              syncNativeVideo(false);
              const v = videoRef.current;
              if (v && !v.seeking && v.readyState >= 2) {
                updateFrameReady(true);
              }
            }}
            onCanPlay={() => {
              syncNativeVideo(false);
              const v = videoRef.current;
              if (v && !v.seeking && v.readyState >= 2) {
                updateFrameReady(true);
              }
            }}
            onSeeked={() => {
              if ((videoRef.current?.readyState ?? 0) >= 2) {
                updateFrameReady(true);
              }
            }}
            onPlaying={() => updateFrameReady(true)}
            onError={(e) => {
              if (!e.currentTarget.getAttribute("src")) return;
              handleNativeStreamFailure();
            }}
            className="w-full h-full object-contain"
          />
        )}

        {/* Fallback Resiliente: YouTube IFrame mudo */}
        {engineMode === "iframe" && (
          <>
            <div
              ref={iframeHostRef}
              aria-label={`Vídeo de ${track.title}`}
              className="w-full h-full pointer-events-none"
            />
            {/* Quando o IFrame ainda não decodificou o primeiro frame em pausa, exibe a capa com botão Play em vez de tela preta */}
            {showPausedIframePoster && (
              <div
                data-testid="video-paused-poster"
                className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d1018]"
              >
                {posterUrl && (
                  <img
                    src={posterUrl}
                    alt={track.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => handleArtworkError(e, track.id)}
                    className="w-full h-full object-cover opacity-80"
                  />
                )}
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                  {onTogglePlayPause && (
                    <button
                      type="button"
                      onClick={onTogglePlayPause}
                      aria-label={`Reproduzir vídeo de ${track.title}`}
                      className="w-14 h-14 rounded-full bg-black/70 hover:bg-[var(--accent)] border border-white/25 text-white flex items-center justify-center shadow-2xl transition-[transform,background-color,color] duration-200 hover:scale-105 active:scale-95 cursor-pointer"
                    >
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
