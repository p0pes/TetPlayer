import { useState, useEffect, useRef, useCallback } from "react";
import { SettingsService } from "../services/settings";
import { nativeAudioEngine } from "../services/audioEngine";
import { fetchStreamInfoCached, getCachedStreamInfo } from "../services/streamCache";
import { DownloadsService } from "../services/downloads";
import { PerformanceTelemetry } from "../services/telemetry";
import { NetworkService } from "../services/network";
import { PlaybackSyncEvent, YouTubePlayerEvent, YouTubePlayerInstance } from "../types";

export const PLAYER_TIME_STORAGE_KEY = "tetplayer_player_time";

function readInitialPlayerTimes(): { currentTime: number; duration: number } {
  let currentTime = 0;
  let duration = 0;
  try {
    const rawSession = localStorage.getItem("tetplayer_player_session");
    if (rawSession) {
      const s = JSON.parse(rawSession);
      if (typeof s?.currentTime === "number" && s.currentTime > 0) {
        currentTime = s.currentTime;
      }
      if (typeof s?.duration === "number" && s.duration > 0) {
        duration = s.duration;
      }
    }
    const rawTime = localStorage.getItem(PLAYER_TIME_STORAGE_KEY);
    if (rawTime) {
      const t = JSON.parse(rawTime);
      if (typeof t?.currentTime === "number" && t.currentTime >= 0) {
        currentTime = t.currentTime;
      }
      if (typeof t?.duration === "number" && t.duration > 0) {
        duration = t.duration;
      }
    }
  } catch {
    // ignore
  }
  return { currentTime, duration };
}

interface UseYouTubePlayerProps {
  crossfadeSeconds: number;
  outputRoute?: "LOCAL_PC" | "MOBILE_PHONE";
  onRemoteCommand?: (cmd: {
    action: "PLAY" | "PAUSE" | "SEEK" | "STOP" | "SET_VOLUME";
    positionMs?: number;
    volume?: number;
  }) => void;
  onTrackEnded: () => void;
  onTrackError: (msg: string) => void;
}

export function useYouTubePlayer({
  crossfadeSeconds,
  outputRoute = "LOCAL_PC",
  onRemoteCommand,
  onTrackEnded,
  onTrackError,
}: UseYouTubePlayerProps) {
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const activeEngineRef = useRef<"native" | "iframe" | "remote">("iframe");
  const outputRouteRef = useRef<"LOCAL_PC" | "MOBILE_PHONE">(outputRoute);
  outputRouteRef.current = outputRoute;
  const onRemoteCommandRef = useRef(onRemoteCommand);
  onRemoteCommandRef.current = onRemoteCommand;
  const currentVideoIdRef = useRef<string | null>(null);
  const activeLoadedVideoIdRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef<number>(0);
  const iframeCheckTimerRef = useRef<number | null>(null);
  const shouldFadeInCurrentTrackRef = useRef<boolean>(false);

  const initialTimesRef = useRef<{ currentTime: number; duration: number } | null>(null);
  if (initialTimesRef.current === null) {
    initialTimesRef.current = readInitialPlayerTimes();
  }

  const [isPlayerReady, setIsPlayerReady] = useState(false);
  const isPlayerReadyRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => initialTimesRef.current!.currentTime);
  const [duration, setDuration] = useState(() => initialTimesRef.current!.duration);
  const [buffered, setBuffered] = useState(0);

  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("tetplayer_volume");
      return saved !== null && !isNaN(parseFloat(saved)) ? parseFloat(saved) : 0.8;
    } catch {
      return 0.8;
    }
  });

  const [isMuted, setIsMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tetplayer_muted") === "true";
    } catch {
      return false;
    }
  });

  const [loadingTrackId, setLoadingTrackId] = useState<string | null>(null);

  // Refs para acesso dentro do loop de sincronização sem stale closures
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const isSeekingRef = useRef(false);
  const seekTimeoutRef = useRef<number | null>(null);
  // Evita flicker Play -> Pause -> Play durante transição de faixa ou fallback de motor
  const isTransitioningTrackRef = useRef(false);
  const transitionTimeoutRef = useRef<number | null>(null);

  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const crossfadeSecondsRef = useRef(crossfadeSeconds);
  const normalizeVolumeRef = useRef<boolean>(SettingsService.getSetting("normalizeVolume"));
  const onTrackEndedRef = useRef(onTrackEnded);
  const onTrackErrorRef = useRef(onTrackError);
  const syncListenersRef = useRef<Set<(event: PlaybackSyncEvent) => void>>(new Set());

  const getExactPlaybackTime = useCallback((): number => {
    if (
      isSeekingRef.current ||
      activeLoadedVideoIdRef.current !== currentVideoIdRef.current
    ) {
      return currentTimeRef.current;
    }
    if (activeEngineRef.current === "native") {
      const t = nativeAudioEngine.getCurrentTime();
      if (typeof t === "number" && Number.isFinite(t) && t >= 0) {
        return t;
      }
      return currentTimeRef.current;
    }
    if (activeEngineRef.current === "iframe" && ytPlayerRef.current && isPlayerReadyRef.current) {
      try {
        const t = ytPlayerRef.current.getCurrentTime();
        if (typeof t === "number" && Number.isFinite(t) && t >= 0) {
          return t;
        }
      } catch {
        // ignore
      }
    }
    return currentTimeRef.current;
  }, []);

  const emitPlaybackSync = useCallback((event: PlaybackSyncEvent) => {
    syncListenersRef.current.forEach((listener) => {
      try {
        listener(event);
      } catch {
        // ignore
      }
    });
  }, []);

  const subscribePlaybackSync = useCallback(
    (listener: (event: PlaybackSyncEvent) => void) => {
      syncListenersRef.current.add(listener);
      return () => {
        syncListenersRef.current.delete(listener);
      };
    },
    []
  );
  // Sentinela para evitar flooding de postMessage de volume a cada 80ms (Item #3)
  const lastAppliedVolumeRef = useRef<number>(-1);
  // Sentinela para evitar flooding de automação no Web Audio a cada 80ms (Item 69)
  const lastAppliedNativeVolumeRef = useRef<number>(-1);

  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  crossfadeSecondsRef.current = crossfadeSeconds;
  onTrackEndedRef.current = onTrackEnded;
  onTrackErrorRef.current = onTrackError;

  // Assina mudanças de normalizeVolume e audioOutputDeviceId (inclui MiniPlayer e resetSettings)
  useEffect(() => {
    nativeAudioEngine.setNormalizeVolume(normalizeVolumeRef.current);
    const initialDeviceId = SettingsService.getSetting("audioOutputDeviceId") || "";
    if (initialDeviceId) {
      nativeAudioEngine.setOutputDevice(initialDeviceId).catch(() => {});
    }
    return SettingsService.subscribe((settings, key) => {
      if (!key || key === "normalizeVolume") {
        normalizeVolumeRef.current = settings.normalizeVolume;
        nativeAudioEngine.setNormalizeVolume(settings.normalizeVolume);
      }
      if (!key || key === "audioOutputDeviceId") {
        nativeAudioEngine.setOutputDevice(settings.audioOutputDeviceId || "").catch(() => {});
      }
    });
  }, []);

  const clearTransitionGuard = useCallback(() => {
    isTransitioningTrackRef.current = false;
    if (transitionTimeoutRef.current !== null) {
      window.clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
  }, []);

  const startTransitionGuard = useCallback(() => {
    isTransitioningTrackRef.current = true;
    if (transitionTimeoutRef.current !== null) {
      window.clearTimeout(transitionTimeoutRef.current);
    }
    transitionTimeoutRef.current = window.setTimeout(() => {
      isTransitioningTrackRef.current = false;
      transitionTimeoutRef.current = null;
    }, 3500);
  }, []);

  const playIframeVideo = useCallback(
    (videoId: string, seekSec = 0, isManual = false, autoPlay = true) => {
      if (currentVideoIdRef.current !== videoId) return;

      if (iframeCheckTimerRef.current !== null) {
        window.clearInterval(iframeCheckTimerRef.current);
        iframeCheckTimerRef.current = null;
      }

      startTransitionGuard();
      isPlayingRef.current = autoPlay;
      setIsPlaying(autoPlay);
      setLoadingTrackId(videoId);

      if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
        if (isMutedRef.current) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
        }
        const userVol = Math.round(volumeRef.current * 100);
        const targetVol = isManual || seekSec > 0 || crossfadeSecondsRef.current <= 0 ? userVol : 0;
        ytPlayerRef.current.setVolume(targetVol);
        lastAppliedVolumeRef.current = targetVol;
        ytPlayerRef.current.loadVideoById(videoId, seekSec);
        ytPlayerRef.current.setPlaybackRate(1.0);
        if (autoPlay) {
          ytPlayerRef.current.playVideo();
        } else {
          ytPlayerRef.current.pauseVideo();
          activeLoadedVideoIdRef.current = videoId;
          clearTransitionGuard();
          setLoadingTrackId(null);
        }
      } else {
        // Polling resiliente de até 3.5 segundos aguardando o IFrame estar pronto
        let attempts = 0;
        const maxAttempts = 35; // 35 * 100ms = 3.5s
        iframeCheckTimerRef.current = window.setInterval(() => {
          attempts++;
          if (currentVideoIdRef.current !== videoId) {
            if (iframeCheckTimerRef.current !== null) {
              window.clearInterval(iframeCheckTimerRef.current);
              iframeCheckTimerRef.current = null;
            }
            return;
          }

          if (ytPlayerRef.current && typeof ytPlayerRef.current.loadVideoById === "function") {
            if (iframeCheckTimerRef.current !== null) {
              window.clearInterval(iframeCheckTimerRef.current);
              iframeCheckTimerRef.current = null;
            }
            startTransitionGuard();
            if (isMutedRef.current) {
              ytPlayerRef.current.mute();
            } else {
              ytPlayerRef.current.unMute();
            }
            const userVol = Math.round(volumeRef.current * 100);
            const targetVol = isManual || seekSec > 0 || crossfadeSecondsRef.current <= 0 ? userVol : 0;
            ytPlayerRef.current.setVolume(targetVol);
            lastAppliedVolumeRef.current = targetVol;
            ytPlayerRef.current.loadVideoById(videoId, seekSec);
            ytPlayerRef.current.setPlaybackRate(1.0);
            if (autoPlay) {
              ytPlayerRef.current.playVideo();
            } else {
              ytPlayerRef.current.pauseVideo();
              activeLoadedVideoIdRef.current = videoId;
              clearTransitionGuard();
              setLoadingTrackId(null);
            }
            isPlayingRef.current = autoPlay;
            setIsPlaying(autoPlay);
          } else if (attempts >= maxAttempts) {
            if (iframeCheckTimerRef.current !== null) {
              window.clearInterval(iframeCheckTimerRef.current);
              iframeCheckTimerRef.current = null;
            }
            clearTransitionGuard();
            setLoadingTrackId(null);
            onTrackErrorRef.current("Não foi possível inicializar o reprodutor de vídeo. Tentando próxima faixa...");
            onTrackEndedRef.current();
          }
        }, 100);
      }
    },
    [clearTransitionGuard, startTransitionGuard]
  );

  // Inicializa callbacks do motor de áudio nativo e sincronizador de timeline
  useEffect(() => {
    function createPlayerInstance() {
      if (ytPlayerRef.current || !window.YT?.Player) return;

      ytPlayerRef.current = new window.YT.Player("yt-player-frame", {
        height: "200",
        width: "200",
        videoId: "",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            isPlayerReadyRef.current = true;
            setIsPlayerReady(true);
            const player = ytPlayerRef.current;
            if (!player) return;
            const initialVol = Math.round(volumeRef.current * 100);
            player.setVolume(initialVol);
            lastAppliedVolumeRef.current = initialVol;
            if (isMutedRef.current) {
              player.mute();
            } else {
              player.unMute();
            }
            player.setPlaybackRate(1.0);

            if (currentVideoIdRef.current && isPlayingRef.current && activeEngineRef.current === "iframe") {
              playIframeVideo(currentVideoIdRef.current, currentTimeRef.current, true);
            }
          },
          onStateChange: (event: YouTubePlayerEvent) => {
            if (activeEngineRef.current !== "iframe") return;
            const player = ytPlayerRef.current;

            if (event.data === 1) { // PLAYING
              isSeekingRef.current = false;
              clearTransitionGuard();
              activeLoadedVideoIdRef.current = currentVideoIdRef.current;
              isPlayingRef.current = true;
              setIsPlaying(true);
              setLoadingTrackId(null);
              player?.setPlaybackRate(1.0);
              const dur = player?.getDuration();
              if (dur) setDuration(dur);
              if (currentVideoIdRef.current) {
                PerformanceTelemetry.endTrackTransition(currentVideoIdRef.current);
              }
              emitPlaybackSync({
                type: "play",
                time: getExactPlaybackTime(),
                isPlaying: true,
              });
            } else if (event.data === 2) { // PAUSED
              if ((isSeekingRef.current || isTransitioningTrackRef.current) && isPlayingRef.current) {
                try {
                  player?.playVideo();
                } catch {
                  // ignore
                }
                return;
              }
              isPlayingRef.current = false;
              setIsPlaying(false);
              emitPlaybackSync({
                type: "pause",
                time: getExactPlaybackTime(),
                isPlaying: false,
              });
            } else if (event.data === 0) { // ENDED -> Autoplay next
              isSeekingRef.current = false;
              clearTransitionGuard();
              isPlayingRef.current = false;
              setIsPlaying(false);
              onTrackEndedRef.current();
            }
          },
          onError: (err: YouTubePlayerEvent) => {
            if (activeEngineRef.current !== "iframe") return;
            console.error("YouTube Player Error:", err);
            clearTransitionGuard();
            setLoadingTrackId(null);
            isPlayingRef.current = false;
            setIsPlaying(false);
            onTrackErrorRef.current("Não foi possível reproduzir esta faixa. Avançando para a próxima...");
            onTrackEndedRef.current();
          },
        },
      });
    }

    if (!window.YT) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      if (firstScriptTag && firstScriptTag.parentNode) {
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      } else if (document.head) {
        document.head.appendChild(tag);
      }
    }

    window.onYouTubeIframeAPIReady = () => {
      createPlayerInstance();
    };

    if (window.YT && window.YT.Player) {
      createPlayerInstance();
    }

    // Callbacks do AudioEngine nativo (Item 1.1)
    nativeAudioEngine.onEnded = () => {
      if (activeEngineRef.current === "native") {
        clearTransitionGuard();
        isPlayingRef.current = false;
        setIsPlaying(false);
        onTrackEndedRef.current();
      }
    };

    nativeAudioEngine.onPlay = () => {
      if (activeEngineRef.current === "native") {
        activeLoadedVideoIdRef.current = currentVideoIdRef.current;
        isPlayingRef.current = true;
        setIsPlaying(true);
        emitPlaybackSync({
          type: "play",
          time: getExactPlaybackTime(),
          isPlaying: true,
        });
      }
    };

    nativeAudioEngine.onPause = () => {
      if (activeEngineRef.current === "native" && !isTransitioningTrackRef.current) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        emitPlaybackSync({
          type: "pause",
          time: getExactPlaybackTime(),
          isPlaying: false,
        });
      }
    };

    nativeAudioEngine.onError = (err) => {
      console.warn("[Player] Erro no stream direto nativo:", err);
      if (activeEngineRef.current === "native" && currentVideoIdRef.current) {
        if (!NetworkService.isOnline()) {
          clearTransitionGuard();
          isPlayingRef.current = false;
          setIsPlaying(false);
          setLoadingTrackId(null);
          nativeAudioEngine.stop();
          return;
        }
        const fallbackVid = currentVideoIdRef.current;
        const seekPos = currentTimeRef.current;
        startTransitionGuard();
        activeEngineRef.current = "iframe";
        nativeAudioEngine.stop();
        playIframeVideo(fallbackVid, seekPos, true);
      }
    };

    // Sincronizador unificado de timeline (80ms para sincronia de letras e scrubber)
    const interval = setInterval(() => {
      if (activeEngineRef.current === "remote") {
        return;
      }
      // Impede leitura da posição da faixa antiga (ex: 10s) enquanto a nova faixa está carregando
      if (activeLoadedVideoIdRef.current !== currentVideoIdRef.current) {
        return;
      }

      if (activeEngineRef.current === "native") {
        if (!isPlayingRef.current) return;

        const curr = nativeAudioEngine.getCurrentTime();
        const dur = nativeAudioEngine.getDuration();
        if (typeof curr === "number" && !isNaN(curr)) {
          setCurrentTime(curr);
        }
        if (typeof dur === "number" && dur > 0 && !isNaN(dur)) {
          setDuration(dur);
        }
        try {
          const ranges = nativeAudioEngine.getBufferedRanges();
          if (ranges && ranges.length > 0) {
            const bufEnd = ranges.end(ranges.length - 1);
            if (Number.isFinite(bufEnd) && bufEnd >= 0) {
              setBuffered((prev) => (Math.abs(prev - bufEnd) > 0.25 ? bufEnd : prev));
            }
          }
        } catch {
          // ignore
        }

        // Crossfade no motor nativo (fade-in apenas em transições automáticas iniciadas em 0s)
        const cf = crossfadeSecondsRef.current;
        const baseVol = isMutedRef.current ? 0 : volumeRef.current;
        let target = baseVol;

        if (cf > 0 && dur > 0 && typeof curr === "number" && !isNaN(curr)) {
          const remaining = dur - curr;
          if (remaining <= cf && remaining >= 0) {
            target = baseVol * Math.max(0, remaining / cf);
          } else if (curr <= cf && shouldFadeInCurrentTrackRef.current) {
            target = baseVol * Math.min(1, Math.max(0, curr / cf));
          } else if (curr > cf && shouldFadeInCurrentTrackRef.current) {
            shouldFadeInCurrentTrackRef.current = false;
          }
        }

        if (Math.abs(lastAppliedNativeVolumeRef.current - target) > 0.001) {
          nativeAudioEngine.setVolume(target);
          lastAppliedNativeVolumeRef.current = target;
        }
      } else if (ytPlayerRef.current && isPlayerReadyRef.current) {
        try {
          const state = ytPlayerRef.current.getPlayerState();
          if (state === 1) { // PLAYING
            const curr = ytPlayerRef.current.getCurrentTime();
            const dur = ytPlayerRef.current.getDuration();
            if (typeof curr === "number" && !isNaN(curr)) {
              setCurrentTime(curr);
            }
            if (typeof dur === "number" && dur > 0 && !isNaN(dur)) {
              setDuration(dur);
              const frac = (
                ytPlayerRef.current as unknown as { getVideoLoadedFraction?: () => number }
              ).getVideoLoadedFraction?.();
              if (typeof frac === "number" && Number.isFinite(frac) && frac >= 0) {
                const bufSec = Math.min(dur, frac * dur);
                setBuffered((prev) => (Math.abs(prev - bufSec) > 0.25 ? bufSec : prev));
              }
            }

            // Crossfade suave de volume com verificação de sentinela
            const cf = crossfadeSecondsRef.current;
            const baseVol = isMutedRef.current ? 0 : volumeRef.current * 100;

            let target = Math.round(baseVol);
            if (cf > 0 && dur > 0 && typeof curr === "number" && !isNaN(curr)) {
              const remaining = dur - curr;
              if (remaining <= cf && remaining >= 0) {
                const factor = Math.max(0, remaining / cf);
                target = Math.round(baseVol * factor);
              } else if (curr <= cf && shouldFadeInCurrentTrackRef.current) {
                const factor = Math.min(1, Math.max(0, curr / cf));
                target = Math.round(baseVol * factor);
              } else if (curr > cf && shouldFadeInCurrentTrackRef.current) {
                shouldFadeInCurrentTrackRef.current = false;
              }
            }

            // Normalização inteligente de volume (ReplayGain / Anti-Clipping) usando ref em memória
            if (normalizeVolumeRef.current && target > 85) {
              target = Math.round(85 + (target - 85) * 0.5);
            }

            // Apenas despacha chamada IPC se o volume efetivo tiver sofrido alteração
            if (lastAppliedVolumeRef.current !== target) {
              ytPlayerRef.current.setVolume(target);
              lastAppliedVolumeRef.current = target;
            }
          }
        } catch {
          // ignore
        }
      }
    }, 80);

    return () => {
      clearInterval(interval);
      if (seekTimeoutRef.current !== null) {
        window.clearTimeout(seekTimeoutRef.current);
        seekTimeoutRef.current = null;
      }
      isSeekingRef.current = false;
      clearTransitionGuard();
      if (iframeCheckTimerRef.current !== null) {
        window.clearInterval(iframeCheckTimerRef.current);
        iframeCheckTimerRef.current = null;
      }
      nativeAudioEngine.onEnded = null;
      nativeAudioEngine.onPlay = null;
      nativeAudioEngine.onPause = null;
      nativeAudioEngine.onError = null;
    };
  }, [clearTransitionGuard, startTransitionGuard, playIframeVideo, emitPlaybackSync, getExactPlaybackTime]);

  const loadAndPlayVideo = useCallback(
    async (videoId: string, seekSec = 0, isManual = false, autoPlay = true) => {
      const requestId = ++loadRequestIdRef.current;
      shouldFadeInCurrentTrackRef.current =
        autoPlay && !isManual && seekSec === 0 && crossfadeSecondsRef.current > 0;
      setLoadingTrackId(videoId);
      PerformanceTelemetry.startTrackTransition(videoId, currentVideoIdRef.current);
      currentVideoIdRef.current = videoId;

      // Reseta imediatamente o progresso no milissegundo do clique (elimina a barra congelada no tempo anterior)
      activeLoadedVideoIdRef.current = null;
      setCurrentTime(seekSec);
      currentTimeRef.current = seekSec;
      setDuration(0);
      setBuffered(0);

      // Feedback otimista imediato sem oscilar Play -> Pause -> Play
      startTransitionGuard();
      isPlayingRef.current = autoPlay;
      setIsPlaying(autoPlay);

      // Rota Remota (TetPlayer Mobile): pausa motores locais e delega o streaming ao celular
      if (outputRouteRef.current === "MOBILE_PHONE") {
        activeEngineRef.current = "remote";
        nativeAudioEngine.stop();
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
            ytPlayerRef.current.mute();
          } catch {
            // ignore
          }
        }
        activeLoadedVideoIdRef.current = videoId;
        PerformanceTelemetry.endTrackTransition(videoId);
        clearTransitionGuard();
        setLoadingTrackId(null);
        return;
      }

      // 0. Modo Offline / Híbrido Local: Se a faixa está baixada em disco, toca instantaneamente com fallback defensivo
      if (DownloadsService.isDownloaded(videoId)) {
        try {
          const offlineUrl = await DownloadsService.getOfflineAudioUrl(videoId);
          if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
            return;
          }
          if (offlineUrl) {
            activeEngineRef.current = "native";
            if (ytPlayerRef.current) {
              try {
                ytPlayerRef.current.pauseVideo();
                ytPlayerRef.current.mute();
              } catch {
                // ignore
              }
            }

            nativeAudioEngine.setNormalizeVolume(normalizeVolumeRef.current);
            nativeAudioEngine.load(offlineUrl, videoId, null);
            if (seekSec > 0) {
              nativeAudioEngine.seek(seekSec);
            }
            const userVol = isMutedRef.current ? 0 : volumeRef.current;
            const initialVol = !shouldFadeInCurrentTrackRef.current ? userVol : 0;
            nativeAudioEngine.setVolume(initialVol);
            lastAppliedNativeVolumeRef.current = initialVol;

            if (autoPlay) {
              await nativeAudioEngine.play();
              if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
                return;
              }
            }
            activeLoadedVideoIdRef.current = videoId;
            PerformanceTelemetry.endTrackTransition(videoId);
            clearTransitionGuard();
            isPlayingRef.current = autoPlay;
            setIsPlaying(autoPlay);
            setLoadingTrackId(null);
            // Se estiver online, aquece o streamCache em background para troca instantânea Música -> Vídeo
            if (NetworkService.isOnline()) {
              fetchStreamInfoCached(videoId, 5000).catch(() => {});
            }
            return;
          }
        } catch (err) {
          if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
            return;
          }
          console.warn(`[useYouTubePlayer] Falha ao reproduzir áudio offline para ${videoId}, caindo em fallback online:`, err);
          DownloadsService.revokeOfflineAudioUrl?.(videoId);
        }
      }

      if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
        return;
      }

      // Se a aplicação está sem conexão com a internet (real ou simulada) e a faixa não está baixada:
      if (!NetworkService.isOnline()) {
        clearTransitionGuard();
        isPlayingRef.current = false;
        setIsPlaying(false);
        setLoadingTrackId(null);
        if (activeEngineRef.current === "native") {
          nativeAudioEngine.stop();
        } else if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.stopVideo();
          } catch {
            // ignore
          }
        }
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("tetplayer:toast", {
              detail: {
                message: "Faixa indisponível offline: Baixe a música para ouvir sem conexão.",
              },
            })
          );
        }
        return;
      }

      // 1. Resolução Síncrona Imediata (0ms) se o stream nativo já estiver em cache
      const instantCached = getCachedStreamInfo(videoId);
      if (instantCached && instantCached.stream_url) {
        activeEngineRef.current = "native";
        if (ytPlayerRef.current) {
          try {
            ytPlayerRef.current.pauseVideo();
            ytPlayerRef.current.mute();
          } catch {
            // ignore
          }
        }

        nativeAudioEngine.setNormalizeVolume(normalizeVolumeRef.current);
        nativeAudioEngine.load(instantCached.stream_url, videoId, instantCached.loudness_db);
        if (seekSec > 0) {
          nativeAudioEngine.seek(seekSec);
        }
        const userVol = isMutedRef.current ? 0 : volumeRef.current;
        const initialVol = !shouldFadeInCurrentTrackRef.current ? userVol : 0;
        nativeAudioEngine.setVolume(initialVol);
        lastAppliedNativeVolumeRef.current = initialVol;
        if (instantCached.duration_seconds) {
          setDuration(instantCached.duration_seconds);
        }

        try {
          if (autoPlay) {
            await nativeAudioEngine.play();
            if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
              return;
            }
          }
          activeLoadedVideoIdRef.current = videoId;
          PerformanceTelemetry.endTrackTransition(videoId);
          clearTransitionGuard();
          isPlayingRef.current = autoPlay;
          setIsPlaying(autoPlay);
          setLoadingTrackId(null);
          return;
        } catch (err) {
          if (requestId !== loadRequestIdRef.current || currentVideoIdRef.current !== videoId) {
            return;
          }
          console.warn("[useYouTubePlayer] Falha no stream nativo em cache, acionando fallback para IFrame:", err);
          nativeAudioEngine.stop();
        }
      }

      // 2. Se o stream nativo não está em cache e o motor anterior era nativo, encerra o áudio nativo
      if (activeEngineRef.current === "native") {
        nativeAudioEngine.stop();
      }

      // 3. Fallback Instantâneo para o IFrame Player do YouTube:
      activeEngineRef.current = "iframe";
      playIframeVideo(videoId, seekSec, isManual, autoPlay);

      // 4. Em background, busca os dados da faixa (áudio + vídeo) para troca instantânea Música -> Vídeo
      fetchStreamInfoCached(videoId, 5000).catch(() => {});
    },
    [clearTransitionGuard, startTransitionGuard, playIframeVideo]
  );

  const playPlayback = useCallback(() => {
    clearTransitionGuard();
    if (activeEngineRef.current === "remote") {
      isPlayingRef.current = true;
      setIsPlaying(true);
      emitPlaybackSync({ type: "play", time: currentTimeRef.current, isPlaying: true });
      onRemoteCommandRef.current?.({ action: "PLAY" });
      return;
    }
    if (activeEngineRef.current === "native") {
      nativeAudioEngine.play().catch(console.error);
      isPlayingRef.current = true;
      setIsPlaying(true);
      emitPlaybackSync({ type: "play", time: getExactPlaybackTime(), isPlaying: true });
      return;
    }
    if (!ytPlayerRef.current) return;
    ytPlayerRef.current.playVideo();
    isPlayingRef.current = true;
    setIsPlaying(true);
    emitPlaybackSync({ type: "play", time: getExactPlaybackTime(), isPlaying: true });
  }, [clearTransitionGuard, emitPlaybackSync, getExactPlaybackTime]);

  const pausePlayback = useCallback(() => {
    clearTransitionGuard();
    if (activeEngineRef.current === "remote") {
      isPlayingRef.current = false;
      setIsPlaying(false);
      emitPlaybackSync({ type: "pause", time: currentTimeRef.current, isPlaying: false });
      onRemoteCommandRef.current?.({ action: "PAUSE" });
      return;
    }
    if (activeEngineRef.current === "native") {
      nativeAudioEngine.pause();
      isPlayingRef.current = false;
      setIsPlaying(false);
      emitPlaybackSync({ type: "pause", time: getExactPlaybackTime(), isPlaying: false });
      return;
    }
    if (!ytPlayerRef.current) return;
    ytPlayerRef.current.pauseVideo();
    isPlayingRef.current = false;
    setIsPlaying(false);
    emitPlaybackSync({ type: "pause", time: getExactPlaybackTime(), isPlaying: false });
  }, [clearTransitionGuard, emitPlaybackSync, getExactPlaybackTime]);

  const stopPlayback = useCallback(() => {
    loadRequestIdRef.current += 1;
    clearTransitionGuard();
    shouldFadeInCurrentTrackRef.current = false;
    const wasRemote = activeEngineRef.current === "remote";
    currentVideoIdRef.current = null;
    activeLoadedVideoIdRef.current = null;
    if (iframeCheckTimerRef.current !== null) {
      window.clearInterval(iframeCheckTimerRef.current);
      iframeCheckTimerRef.current = null;
    }
    if (wasRemote) {
      onRemoteCommandRef.current?.({ action: "STOP" });
    }
    nativeAudioEngine.stop();
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo();
      } catch {
        // ignore
      }
    }
    isPlayingRef.current = false;
    setIsPlaying(false);
    setLoadingTrackId(null);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    setDuration(0);
    setBuffered(0);
  }, [clearTransitionGuard]);

  const togglePlayPause = useCallback(() => {
    if (isPlayingRef.current) {
      pausePlayback();
    } else {
      playPlayback();
    }
  }, [pausePlayback, playPlayback]);

  const seekTo = useCallback((seconds: number) => {
    shouldFadeInCurrentTrackRef.current = false;
    const dur = durationRef.current;
    const clamped = Math.max(0, Math.min(seconds, dur || 99999));
    setCurrentTime(clamped);
    currentTimeRef.current = clamped;
    emitPlaybackSync({ type: "seek", time: clamped, isPlaying: isPlayingRef.current });

    if (activeEngineRef.current === "remote") {
      onRemoteCommandRef.current?.({
        action: "SEEK",
        positionMs: Math.round(clamped * 1000),
      });
      return;
    }

    if (activeEngineRef.current === "native") {
      nativeAudioEngine.seek(clamped);
      if (isPlayingRef.current) {
        nativeAudioEngine.play().catch(console.error);
        setIsPlaying(true);
      }
      return;
    }

    if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === "function") {
      const wasPlaying = isPlayingRef.current;
      isSeekingRef.current = true;
      if (seekTimeoutRef.current) window.clearTimeout(seekTimeoutRef.current);
      seekTimeoutRef.current = window.setTimeout(() => {
        isSeekingRef.current = false;
      }, 1200);

      ytPlayerRef.current.seekTo(clamped, true);

      if (wasPlaying) {
        try {
          ytPlayerRef.current.playVideo();
        } catch {
          // ignore
        }
        setIsPlaying(true);
      }
    }
  }, [emitPlaybackSync]);

  const changeVolume = useCallback(
    (newVolume: number, options?: { persist?: boolean }) => {
      const clamped = Math.max(0, Math.min(1, newVolume));
      const shouldPersist = options?.persist !== false;
      volumeRef.current = clamped;
      isMutedRef.current = false;
      setVolume(clamped);
      setIsMuted(false);
      if (shouldPersist) {
        try {
          localStorage.setItem("tetplayer_volume", String(clamped));
          localStorage.setItem("tetplayer_muted", "false");
        } catch {
          // ignore
        }
      }

      if (activeEngineRef.current === "remote") {
        onRemoteCommandRef.current?.({ action: "SET_VOLUME", volume: clamped });
        return;
      }

      if (activeEngineRef.current === "native") {
        nativeAudioEngine.setVolume(clamped);
        lastAppliedNativeVolumeRef.current = clamped;
      } else {
        const targetVol = Math.round(clamped * 100);
        if (ytPlayerRef.current && typeof ytPlayerRef.current.setVolume === "function") {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(targetVol);
          lastAppliedVolumeRef.current = targetVol;
        }
      }
    },
    []
  );

  const toggleMute = useCallback(() => {
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
      try {
        localStorage.setItem("tetplayer_muted", "false");
      } catch {
        // ignore
      }
      if (activeEngineRef.current === "remote") {
        onRemoteCommandRef.current?.({ action: "SET_VOLUME", volume: volumeRef.current });
      } else if (activeEngineRef.current === "native") {
        nativeAudioEngine.setVolume(volumeRef.current);
        lastAppliedNativeVolumeRef.current = volumeRef.current;
      } else if (ytPlayerRef.current) {
        ytPlayerRef.current.unMute();
        const target = Math.round(volumeRef.current * 100);
        ytPlayerRef.current.setVolume(target);
        lastAppliedVolumeRef.current = target;
      }
    } else {
      isMutedRef.current = true;
      setIsMuted(true);
      try {
        localStorage.setItem("tetplayer_muted", "true");
      } catch {
        // ignore
      }
      if (activeEngineRef.current === "remote") {
        onRemoteCommandRef.current?.({ action: "SET_VOLUME", volume: 0 });
      } else if (activeEngineRef.current === "native") {
        nativeAudioEngine.setVolume(0);
        lastAppliedNativeVolumeRef.current = 0;
      } else if (ytPlayerRef.current) {
        ytPlayerRef.current.mute();
        lastAppliedVolumeRef.current = 0;
      }
    }
  }, []);

  const restartCurrentTrack = useCallback(() => {
    shouldFadeInCurrentTrackRef.current = false;
    setCurrentTime(0);
    currentTimeRef.current = 0;
    emitPlaybackSync({ type: "seek", time: 0, isPlaying: true });
    if (activeEngineRef.current === "remote") {
      isPlayingRef.current = true;
      setIsPlaying(true);
      onRemoteCommandRef.current?.({ action: "SEEK", positionMs: 0 });
      onRemoteCommandRef.current?.({ action: "PLAY" });
      return;
    }
    if (activeEngineRef.current === "native") {
      nativeAudioEngine.seek(0);
      nativeAudioEngine.play().catch(console.error);
      isPlayingRef.current = true;
      setIsPlaying(true);
    } else if (ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === "function") {
      ytPlayerRef.current.seekTo(0, true);
      ytPlayerRef.current.playVideo();
      isPlayingRef.current = true;
      setIsPlaying(true);
    }
  }, [emitPlaybackSync]);

  const silenceLocalForRemote = useCallback(
    (videoId: string | null) => {
      clearTransitionGuard();
      activeEngineRef.current = "remote";
      if (videoId) {
        currentVideoIdRef.current = videoId;
        activeLoadedVideoIdRef.current = videoId;
      }
      nativeAudioEngine.stop();
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.pauseVideo();
          ytPlayerRef.current.mute();
        } catch {
          // ignore
        }
      }
      setLoadingTrackId(null);
    },
    [clearTransitionGuard]
  );

  const applyRemoteProgress = useCallback(
    (videoId: string, positionSec: number, durationSec: number, remoteIsPlaying: boolean) => {
      if (outputRouteRef.current !== "MOBILE_PHONE") return;
      if (currentVideoIdRef.current && currentVideoIdRef.current !== videoId) return;
      currentVideoIdRef.current = videoId;
      activeLoadedVideoIdRef.current = videoId;
      setLoadingTrackId(null);
      if (typeof positionSec === "number" && !isNaN(positionSec) && positionSec >= 0) {
        currentTimeRef.current = positionSec;
        setCurrentTime(positionSec);
      }
      if (typeof durationSec === "number" && !isNaN(durationSec) && durationSec > 0) {
        durationRef.current = durationSec;
        setDuration(durationSec);
      }
      if (isPlayingRef.current !== remoteIsPlaying) {
        isPlayingRef.current = remoteIsPlaying;
        setIsPlaying(remoteIsPlaying);
      }
    },
    []
  );

  return {
    ytPlayerRef,
    isPlayerReady,
    isPlaying,
    currentTime,
    duration,
    buffered,
    volume,
    isMuted,
    loadingTrackId,
    loadAndPlayVideo,
    playPlayback,
    pausePlayback,
    stopPlayback,
    togglePlayPause,
    seekTo,
    changeVolume,
    toggleMute,
    restartCurrentTrack,
    silenceLocalForRemote,
    applyRemoteProgress,
    getExactPlaybackTime,
    subscribePlaybackSync,
  };
}
