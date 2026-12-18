import { useEffect, useRef, useState, useCallback } from "react";
import { AlertCircle, Loader2, RefreshCw, VideoOff, WifiOff } from "lucide-react";
import {
  PlaybackSyncEvent,
  Track,
  YouTubePlayerEvent,
  YouTubePlayerInstance,
} from "../../types";
import { fetchStreamInfoCached, getCachedStreamInfo } from "../../services/streamCache";
import { useNetworkStatus } from "../../services/network";

interface NowPlayingVideoProps {
  track: Track | null;
  isActive: boolean;
  isPlaying: boolean;
  getExactPlaybackTime: () => number;
  subscribePlaybackSync: (listener: (event: PlaybackSyncEvent) => void) => () => void;
  onFrameReadyChange?: (ready: boolean) => void;
  onSwitchToMusic?: () => void;
  className?: string;
}

type VideoEngineMode = "resolving" | "native" | "iframe" | "error";

let visualIframeCounter = 0;

function clampVideoTarget(video: HTMLVideoElement, target: number): number {
  const safe = Math.max(0, Number.isFinite(target) ? target : 0);
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return Math.min(safe, Math.max(0, video.duration - 0.05));
  }
  return safe;
}

export function NowPlayingVideo({
  track,
  isActive,
  isPlaying,
  getExactPlaybackTime,
  subscribePlaybackSync,
  onFrameReadyChange,
  onSwitchToMusic,
  className = "",
}: NowPlayingVideoProps) {
  const { isOnline } = useNetworkStatus();

  const [engineMode, setEngineMode] = useState<VideoEngineMode>("resolving");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isFrameReady, setIsFrameReady] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iframeHostRef = useRef<HTMLDivElement | null>(null);
  const iframePlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const isIframeReadyRef = useRef(false);

  const requestIdRef = useRef(0);
  const hasTriedRefreshRef = useRef(false);
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const getExactTimeRef = useRef(getExactPlaybackTime);
  getExactTimeRef.current = getExactPlaybackTime;
  const onFrameReadyChangeRef = useRef(onFrameReadyChange);
  onFrameReadyChangeRef.current = onFrameReadyChange;

  const trackId = track?.id ?? null;

  const updateFrameReady = useCallback((ready: boolean) => {
    setIsFrameReady(ready);
    onFrameReadyChangeRef.current?.(ready);
  }, []);

  const handleRetry = useCallback(() => {
    hasTriedRefreshRef.current = false;
    setRetryCount((prev) => prev + 1);
  }, []);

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
    setVideoUrl(null);

    if (!trackId || !isOnline) {
      setEngineMode("resolving");
      return;
    }

    const cached = getCachedStreamInfo(trackId);
    if (cached?.video_stream_url) {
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
          setVideoUrl(info.video_stream_url);
          setEngineMode("native");
        } else {
          setEngineMode("iframe");
        }
      })
      .catch(() => {
        if (cancelled || reqId !== requestIdRef.current) return;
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
            setVideoUrl(fresh.video_stream_url);
            setEngineMode("native");
          } else {
            setEngineMode("iframe");
          }
        })
        .catch(() => {
          if (reqId !== requestIdRef.current) return;
          setEngineMode("iframe");
        });
      return;
    }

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
      const drift = target - video.currentTime; // positivo = vídeo atrasado; negativo = vídeo adiantado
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

    // Reativação quente (warm resume): sincroniza no frame exato sem recarregar rede!
    syncNativeVideo(true);
    if (video && video.readyState >= 2) {
      updateFrameReady(true);
    }

    // Loop leve por rAF (~120ms) que pausa automaticamente quando a janela está minimizada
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

      if (engineMode === "native") {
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
      } else if (engineMode === "iframe" && isIframeReadyRef.current) {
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
  }, [isActive, engineMode, subscribePlaybackSync, syncNativeVideo]);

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
              if (event.data === 1 || event.data === 2) {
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

  // Estado Empty: nenhuma faixa selecionada
  if (!track) {
    if (!isActive) return null;
    return (
      <div
        className={`relative z-20 w-full h-full max-w-[400px] aspect-video rounded-2xl overflow-hidden bg-[#141724] border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2 text-[#8c91a4] ${className}`}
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
        className={`relative z-20 w-full h-full max-w-[400px] aspect-video rounded-2xl overflow-hidden bg-[#141724]/95 backdrop-blur-md border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2.5 px-4 text-center ${className}`}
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
        className={`relative z-20 w-full h-full max-w-[400px] aspect-video rounded-2xl overflow-hidden bg-[#141724]/95 backdrop-blur-md border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] flex flex-col items-center justify-center gap-2.5 px-4 text-center ${className}`}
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

  return (
    <div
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

      {/* Superfície de vídeo com transição 100% GPU (opacity + transform) */}
      <div
        className={`relative z-20 w-full max-w-[400px] max-h-[32vh] aspect-video rounded-2xl overflow-hidden bg-black border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] shrink-0 select-none transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-[opacity,transform] ${
          isVisible
            ? "opacity-100 scale-100"
            : "opacity-0 scale-[0.97] pointer-events-none"
        }`}
      >
        {/* Motor Primário: <video muted> nativo acelerado por hardware */}
        {engineMode === "native" && videoUrl && (
          <video
            ref={videoRef}
            key={track.id}
            muted
            playsInline
            preload="auto"
            aria-label={`Vídeo de ${track.title}`}
            onLoadedMetadata={() => {
              syncNativeVideo(true);
              if ((videoRef.current?.readyState ?? 0) >= 2) {
                updateFrameReady(true);
              }
            }}
            onLoadedData={() => {
              syncNativeVideo(false);
              updateFrameReady(true);
            }}
            onCanPlay={() => {
              syncNativeVideo(false);
              updateFrameReady(true);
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
          <div
            ref={iframeHostRef}
            aria-label={`Vídeo de ${track.title}`}
            className="w-full h-full pointer-events-none"
          />
        )}
      </div>
    </div>
  );
}
