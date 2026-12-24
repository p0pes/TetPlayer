import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Heart,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePlayer, usePlaybackProgress } from "../../context/PlayerContext";
import { formatTime } from "../../hooks/useLyrics";
import { useLikedTrack } from "../../services/likes";
import { SettingsService } from "../../services/settings";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";

const HUD_IDLE_TIMEOUT_MS = 4000;
const TARGET_ANGULAR_VELOCITY_DEG_PER_MS = 0.2; // 33.333 RPM = 200 deg/s = 0.2 deg/ms
const TONEARM_REST_DEG = 1.5;
const TONEARM_OUTER_GROOVE_DEG = 18;
const TONEARM_INNER_GROOVE_DEG = 35.5;
const SCRUB_SECONDS_PER_REVOLUTION = 36;
const WHEEL_SCRUB_SECONDS = 3;
const LIVE_SCRUB_THROTTLE_MS = 100;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

/**
 * Subcomponente isolado para o Braço Mecânico 2D:
 * Consome `usePlaybackProgress` sem jamais re-renderizar o deck `VinylStage` a cada 80ms.
 */
const VinylTonearm = memo(function VinylTonearm({
  isPlaying,
  fallbackDuration,
  previewTime,
}: {
  isPlaying: boolean;
  fallbackDuration?: number;
  previewTime: number | null;
}) {
  const { currentTime, duration } = usePlaybackProgress();
  const effectiveDuration =
    duration > 0 ? duration : fallbackDuration && fallbackDuration > 0 ? fallbackDuration : 0;
  const shownTime = previewTime !== null ? previewTime : currentTime;
  const ratio =
    effectiveDuration > 0 ? clamp(shownTime / effectiveDuration, 0, 1) : 0;

  const isEngaged = isPlaying || previewTime !== null;
  const angleDeg = isEngaged
    ? TONEARM_OUTER_GROOVE_DEG +
      ratio * (TONEARM_INNER_GROOVE_DEG - TONEARM_OUTER_GROOVE_DEG)
    : TONEARM_REST_DEG;

  return (
    <svg
      viewBox="0 0 420 420"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
    >
      <defs>
        <linearGradient id="vinyl-arm-tube" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#8d95ab" />
          <stop offset="50%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#646d84" />
        </linearGradient>
      </defs>

      {/* Base minimalista 2D do mancal (Gimbal) estilo Braun TP-1 */}
      <circle
        cx="356"
        cy="76"
        r="28"
        fill="#151822"
        stroke="rgba(255,255,255,0.10)"
        strokeWidth="1.2"
      />
      <circle
        cx="356"
        cy="76"
        r="19"
        fill="#0c0e15"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
      />

      {/* Suporte de descanso lateral (armrest) */}
      <rect
        x="351"
        y="174"
        width="10"
        height="16"
        rx="2.5"
        fill="#181c28"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1"
      />

      {/* Conjunto móvel do braço (pivota em 356, 76 exclusivamente via GPU transform) */}
      <g
        data-testid="vinyl-stage-tonearm"
        data-arm-angle={angleDeg.toFixed(2)}
        style={{
          transformOrigin: "356px 76px",
          transform: `rotate(${angleDeg.toFixed(2)}deg)`,
          transition: isPlaying
            ? "transform 280ms linear"
            : "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Contrapeso cilíndrico fosco */}
        <rect
          x="346"
          y="30"
          width="20"
          height="24"
          rx="3"
          fill="#262b3c"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
        />
        <line
          x1="356"
          y1="54"
          x2="356"
          y2="76"
          stroke="url(#vinyl-arm-tube)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Haste reta minimalista com curva final estilo Dieter Rams */}
        <path
          d="M 356 76 L 356 238 Q 356 262 338 286 L 325 304"
          fill="none"
          stroke="url(#vinyl-arm-tube)"
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {/* Alça de elevação minimalista (finger lift) */}
        <path
          d="M 332 296 L 344 298"
          fill="none"
          stroke="#cbd5e1"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Headshell geométrico 2D + Cápsula com filete var(--accent) */}
        <g transform="translate(323, 306) rotate(36)">
          <rect
            x="-7"
            y="-3"
            width="14"
            height="26"
            rx="2.5"
            fill="#12151e"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.1"
          />
          <rect x="-1.5" y="3" width="3" height="13" rx="1.5" fill="var(--accent)" />
          {isPlaying && (
            <circle cx="0" cy="23" r="2.2" fill="var(--accent)" opacity="0.95" />
          )}
        </g>

        {/* Pino central do pivô */}
        <circle
          cx="356"
          cy="76"
          r="9"
          fill="#2a3042"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
        />
        <circle cx="356" cy="76" r="2.5" fill="#0b0d13" />
      </g>
    </svg>
  );
});

/**
 * Ponte silenciosa que mantém a duração real decodificada acessível ao arrasto do disco
 * sem forçar re-render do gabinete `VinylStage` a cada tick de 80ms.
 */
const VinylDurationSync = memo(function VinylDurationSync({
  durationRef,
}: {
  durationRef: React.MutableRefObject<number>;
}) {
  const { duration } = usePlaybackProgress();
  durationRef.current = duration > 0 ? duration : 0;
  return null;
});

/**
 * Subcomponente isolado para o Visor de Tempo + Trilha Tátil de Seek:
 * Evita que ticks de 80ms provoquem re-render no gabinete da vitrola.
 */
const VinylTimeDisplay = memo(function VinylTimeDisplay({
  fallbackDuration,
  previewTime,
  onSeek,
}: {
  fallbackDuration?: number;
  previewTime: number | null;
  onSeek: (seconds: number) => void;
}) {
  const { currentTime, duration } = usePlaybackProgress();
  const effectiveDuration =
    duration > 0 ? duration : fallbackDuration && fallbackDuration > 0 ? fallbackDuration : 0;
  const shownTime = previewTime !== null ? previewTime : currentTime;
  const progressRatio =
    effectiveDuration > 0 ? clamp(shownTime / effectiveDuration, 0, 1) : 0;

  const handleTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (effectiveDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    onSeek(ratio * effectiveDuration);
  };

  return (
    <div className="mt-4 pt-3.5 border-t border-white/[0.06]">
      <div className="flex items-center justify-between text-[11px] font-mono tracking-wider">
        <span className={previewTime !== null ? "text-[var(--accent-text)] font-bold" : "text-[#d5dae8]"}>
          {formatTime(shownTime)}
        </span>
        <span className="text-[#687089]">
          {effectiveDuration > 0 ? formatTime(effectiveDuration) : "--:--"}
        </span>
      </div>

      {/* Trilha de Progresso Tátil Minimalista (100% GPU scaleX) */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="Progresso da faixa no modo vinil"
        aria-valuemin={0}
        aria-valuemax={Math.round(effectiveDuration)}
        aria-valuenow={Math.round(shownTime)}
        onClick={handleTrackClick}
        onKeyDown={(e) => {
          if (effectiveDuration <= 0) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            onSeek(clamp(currentTime + 5, 0, effectiveDuration));
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            e.stopPropagation();
            onSeek(clamp(currentTime - 5, 0, effectiveDuration));
          }
        }}
        className="mt-2 h-2 rounded-full bg-[#07090e] border border-white/[0.06] shadow-inner relative overflow-hidden cursor-pointer group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
      >
        <div
          className="absolute inset-y-0 left-0 w-full bg-[var(--accent)] origin-left will-change-transform transition-transform duration-100 ease-linear"
          style={{
            transform: `scaleX(${progressRatio.toFixed(4)})`,
          }}
        />
      </div>
    </div>
  );
});

export interface VinylStageProps {
  mediaModeSwitcher: React.ReactNode;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExitFullscreen: () => void;
  onCloseDrawer: () => void;
}

export function VinylStage({
  mediaModeSwitcher,
  isFullscreen,
  onToggleFullscreen,
  onExitFullscreen,
  onCloseDrawer,
}: VinylStageProps) {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    handlePrevTrack,
    handleNextTrack,
    handleSeekTo,
    getExactPlaybackTime,
    isShuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    volume,
    isMuted,
    setVolume,
    toggleMute,
  } = usePlayer();

  const { isLiked, toggleLike } = useLikedTrack(currentTrack);

  const [isHudVisible, setIsHudVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    SettingsService.getSetting("reducedMotion")
  );
  const [scrubPreviewTime, setScrubPreviewTime] = useState<number | null>(null);

  const hudTimerRef = useRef<number | null>(null);
  const platterRef = useRef<HTMLDivElement | null>(null);
  const vinylRotorRef = useRef<HTMLDivElement | null>(null);
  const volumeZoneRef = useRef<HTMLDivElement | null>(null);
  const decodedDurationRef = useRef<number>(0);

  // Refs físicos do rotor LP (manipulados em rAF direto no DOM: 0 re-renders React)
  const angleRef = useRef<number>(0);
  const velocityRef = useRef<number>(isPlaying ? TARGET_ANGULAR_VELOCITY_DEG_PER_MS : 0);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  // Refs de arrasto angular (Turntable Scrub)
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    cx: number;
    cy: number;
    lastPointerAngle: number;
    accumulatedDeltaDeg: number;
    maxAbsDeltaDeg: number;
    basePlaybackTime: number;
    trackDuration: number;
    lastLiveSeekAt: number;
    lastSeekTarget: number | null;
  } | null>(null);

  const scrubActionsRef = useRef({
    handleSeekTo,
    togglePlayPause,
    getExactPlaybackTime,
    currentTrackDuration: currentTrack?.duration_seconds,
  });
  scrubActionsRef.current = {
    handleSeekTo,
    togglePlayPause,
    getExactPlaybackTime,
    currentTrackDuration: currentTrack?.duration_seconds,
  };

  const volumeStateRef = useRef({ volume, isMuted, setVolume });
  volumeStateRef.current = { volume, isMuted, setVolume };

  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  useEffect(() => {
    return SettingsService.subscribe((s, key) => {
      if (!key || key === "reducedMotion") {
        setReducedMotion(s.reducedMotion);
      }
    });
  }, []);

  // Auto-hide HUD após 4 segundos sem interação para modo ambiente puro
  const revealHud = useCallback(() => {
    setIsHudVisible(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setIsHudVisible(false);
      hudTimerRef.current = null;
    }, HUD_IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    revealHud();
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, [revealHud]);

  // Teclas F11 (Tela Cheia) e Escape (sai primeiro da Tela Cheia antes de fechar a gaveta)
  useEffect(() => {
    const onCaptureKeyDown = (e: KeyboardEvent) => {
      const hasOpenDialog =
        typeof document !== "undefined" && Boolean(document.querySelector('[role="dialog"]'));
      if (e.key === "F11") {
        if (hasOpenDialog) return;
        revealHud();
        e.preventDefault();
        e.stopPropagation();
        onToggleFullscreen();
        return;
      }
      if (e.key === "Escape") {
        // Se há modal aberto acima do Vinil (ex.: Configurações ou CommandPalette), deixa o modal tratar o Escape
        if (hasOpenDialog) return;
        revealHud();
        if (isFullscreenRef.current) {
          e.preventDefault();
          e.stopImmediatePropagation();
          onExitFullscreen();
        }
        return;
      }
      if (e.key === "Tab" && !hasOpenDialog) {
        revealHud();
      }
    };

    window.addEventListener("keydown", onCaptureKeyDown, true);
    return () => window.removeEventListener("keydown", onCaptureKeyDown, true);
  }, [onToggleFullscreen, onExitFullscreen, revealHud]);

  // Cancela qualquer arrasto em andamento se a faixa mudar durante o scrub no disco
  useEffect(() => {
    dragStateRef.current = null;
    setScrubPreviewTime(null);
  }, [currentTrack?.id]);

  // Motor Físico 2D de Inércia do Prato (spin-up orgânico e spin-down por atrito, 0% CPU quando parado)
  const startRotorLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (reducedMotionRef.current) return;

    lastFrameTimeRef.current = null;

    const tick = (now: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        rafRef.current = null;
        return;
      }
      if (reducedMotionRef.current) {
        rafRef.current = null;
        return;
      }

      const prev = lastFrameTimeRef.current ?? now;
      const dt = Math.min(64, Math.max(0, now - prev));
      lastFrameTimeRef.current = now;

      const isDragging = Boolean(dragStateRef.current?.active);

      if (!isDragging) {
        if (isPlayingRef.current) {
          // Aceleração suave do motor direct-drive até 33⅓ RPM
          const accel = 1 - Math.exp(-dt / 260);
          velocityRef.current +=
            (TARGET_ANGULAR_VELOCITY_DEG_PER_MS - velocityRef.current) * accel;
        } else {
          // Desaceleração natural por inércia mecânica ao pausar
          const friction = Math.pow(0.955, dt / 16.67);
          velocityRef.current *= friction;
        }

        angleRef.current = (angleRef.current + velocityRef.current * dt) % 360;
        if (vinylRotorRef.current) {
          vinylRotorRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
      }

      // Quando pausado e o prato já parou completamente, encerra o loop rAF (0.0% CPU!)
      if (!isPlayingRef.current && !isDragging && Math.abs(velocityRef.current) < 0.0004) {
        velocityRef.current = 0;
        rafRef.current = null;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    if (!reducedMotion && (isPlaying || velocityRef.current > 0.0004)) {
      startRotorLoop();
    }
  }, [isPlaying, reducedMotion, startRotorLoop]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      } else if (isPlayingRef.current && !reducedMotionRef.current) {
        startRotorLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [startRotorLoop]);

  // Suporte a roda do mouse no controle de volume tátil
  useEffect(() => {
    const el = volumeZoneRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      revealHud();
      const { volume: curVol, isMuted: curMuted, setVolume: applyVol } = volumeStateRef.current;
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const base = curMuted ? 0 : curVol;
      applyVol(clamp(Number((base + delta).toFixed(2)), 0, 1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [revealHud]);

  // Suporte a roda do mouse sobre o disco LP para girar e avançar/retroceder a música
  useEffect(() => {
    const el = platterRef.current;
    if (!el) return;
    const onDiscWheel = (e: WheelEvent) => {
      e.preventDefault();
      revealHud();
      const {
        handleSeekTo: applySeek,
        getExactPlaybackTime: getExactTime,
        currentTrackDuration,
      } = scrubActionsRef.current;
      const dur =
        currentTrackDuration && currentTrackDuration > 0
          ? currentTrackDuration
          : decodedDurationRef.current;
      if (dur <= 0) return;

      const direction = e.deltaY < 0 ? 1 : -1;
      const deltaDeg = direction * 18;
      angleRef.current = (angleRef.current + deltaDeg) % 360;
      if (vinylRotorRef.current) {
        vinylRotorRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
      }

      const targetSec = clamp(getExactTime() + direction * WHEEL_SCRUB_SECONDS, 0, dur);
      applySeek(targetSec);
      startRotorLoop();
    };
    el.addEventListener("wheel", onDiscWheel, { passive: false });
    return () => el.removeEventListener("wheel", onDiscWheel);
  }, [revealHud, startRotorLoop]);

  const computeAngleFromCenter = (clientX: number, clientY: number, cx: number, cy: number): number => {
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const applyDragMove = useCallback((pointerId: number, clientX: number, clientY: number) => {
    const st = dragStateRef.current;
    if (!st || !st.active || st.pointerId !== pointerId) return;

    const currentPointerAngle = computeAngleFromCenter(clientX, clientY, st.cx, st.cy);
    let delta = currentPointerAngle - st.lastPointerAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    st.lastPointerAngle = currentPointerAngle;
    st.accumulatedDeltaDeg += delta;
    st.maxAbsDeltaDeg = Math.max(st.maxAbsDeltaDeg, Math.abs(st.accumulatedDeltaDeg));

    angleRef.current = (angleRef.current + delta) % 360;
    if (vinylRotorRef.current) {
      vinylRotorRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
    }

    if (st.maxAbsDeltaDeg >= 5 && st.trackDuration > 0) {
      const deltaSec = (st.accumulatedDeltaDeg / 360) * SCRUB_SECONDS_PER_REVOLUTION;
      const targetSec = clamp(st.basePlaybackTime + deltaSec, 0, st.trackDuration);
      setScrubPreviewTime(targetSec);

      // Aplica seek em tempo real (com throttle leve) para a música avançar/voltar enquanto gira o disco
      const now = performance.now();
      if (
        now - st.lastLiveSeekAt >= LIVE_SCRUB_THROTTLE_MS &&
        (st.lastSeekTarget === null || Math.abs(targetSec - st.lastSeekTarget) >= 0.35)
      ) {
        st.lastLiveSeekAt = now;
        st.lastSeekTarget = targetSec;
        scrubActionsRef.current.handleSeekTo(targetSec);
      }
    }
  }, []);

  const finishDrag = useCallback(
    (pointerId: number, isCancel: boolean) => {
      const st = dragStateRef.current;
      if (!st || st.pointerId !== pointerId) return;
      dragStateRef.current = null;
      setScrubPreviewTime(null);

      if (st.maxAbsDeltaDeg < 5) {
        // Toque curto no vinil -> alterna Play / Pause (nunca em pointercancel)
        if (!isCancel) {
          scrubActionsRef.current.togglePlayPause();
        }
      } else if (st.trackDuration > 0) {
        const deltaSec = (st.accumulatedDeltaDeg / 360) * SCRUB_SECONDS_PER_REVOLUTION;
        const targetSec = clamp(st.basePlaybackTime + deltaSec, 0, st.trackDuration);
        scrubActionsRef.current.handleSeekTo(targetSec);
        startRotorLoop();
      }
    },
    [startRotorLoop]
  );

  // Listeners globais de fallback garantem que girar o disco rápido fora dos limites continue funcionando
  useEffect(() => {
    const onWinPointerMove = (e: PointerEvent) => {
      if (dragStateRef.current?.active && dragStateRef.current.pointerId === e.pointerId) {
        applyDragMove(e.pointerId, e.clientX, e.clientY);
      }
    };
    const onWinPointerUp = (e: PointerEvent) => {
      if (dragStateRef.current?.active && dragStateRef.current.pointerId === e.pointerId) {
        finishDrag(e.pointerId, false);
      }
    };
    const onWinPointerCancel = (e: PointerEvent) => {
      if (dragStateRef.current?.active && dragStateRef.current.pointerId === e.pointerId) {
        finishDrag(e.pointerId, true);
      }
    };

    window.addEventListener("pointermove", onWinPointerMove);
    window.addEventListener("pointerup", onWinPointerUp);
    window.addEventListener("pointercancel", onWinPointerCancel);
    return () => {
      window.removeEventListener("pointermove", onWinPointerMove);
      window.removeEventListener("pointerup", onWinPointerUp);
      window.removeEventListener("pointercancel", onWinPointerCancel);
    };
  }, [applyDragMove, finishDrag]);

  const handleDiscPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    revealHud();
    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore in synthetic test environments
    }

    const rect = (platterRef.current ?? el).getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const dur =
      currentTrack?.duration_seconds && currentTrack.duration_seconds > 0
        ? currentTrack.duration_seconds
        : decodedDurationRef.current;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      cx,
      cy,
      lastPointerAngle: computeAngleFromCenter(e.clientX, e.clientY, cx, cy),
      accumulatedDeltaDeg: 0,
      maxAbsDeltaDeg: 0,
      basePlaybackTime: getExactPlaybackTime(),
      trackDuration: dur,
      lastLiveSeekAt: 0,
      lastSeekTarget: null,
    };
  };

  const handleDiscPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    applyDragMove(e.pointerId, e.clientX, e.clientY);
  };

  const handleDiscPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    finishDrag(e.pointerId, false);
  };

  const handleDiscPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    finishDrag(e.pointerId, true);
  };

  const artworkUrl =
    currentTrack?.artwork_url || currentTrack?.id
      ? upgradeArtworkQuality(currentTrack?.artwork_url, currentTrack?.id)
      : null;

  const effectiveVolume = isMuted ? 0 : volume;
  const volumePercent = Math.round(effectiveVolume * 100);

  return (
    <div
      data-testid="vinyl-immersive-stage"
      data-hud-visible={String(isHudVisible)}
      onMouseMove={revealHud}
      onPointerDown={revealHud}
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#07080c] select-none px-4 py-6 sm:px-8 ${
        !isHudVisible ? "cursor-none" : ""
      }`}
    >
      <VinylDurationSync durationRef={decodedDurationRef} />
      {/* Atmosfera Ambiente Suave (ideal para deixar o monitor ligado ao fundo) */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
        <div className="w-[460px] h-[460px] sm:w-[620px] sm:h-[620px] rounded-full aurora-cover-aura-1 blur-[120px] opacity-35 pointer-events-none" />
        <div className="w-[620px] h-[620px] sm:w-[820px] sm:h-[820px] rounded-full aurora-cover-aura-2 blur-[150px] opacity-25 pointer-events-none" />
      </div>

      {/* HUD Superior Flutuante com Auto-Hide após 4s de inatividade */}
      <div
        data-testid="vinyl-top-hud"
        className={`absolute top-4 inset-x-5 z-30 flex items-center justify-between gap-3 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isHudVisible
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-2 pointer-events-none"
        }`}
      >
        <div className="w-20 hidden sm:block" aria-hidden="true" />

        {/* Alternador central [ Música | Vídeo | Vinil ] */}
        <div className="mx-auto">{mediaModeSwitcher}</div>

        {/* Ações de Tela Cheia (F11) e Fechar (Esc) */}
        <div className="flex items-center gap-1.5 bg-[#12151f]/90 backdrop-blur-md border border-white/[0.08] p-1 h-9 rounded-full shadow-xl shrink-0">
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={isFullscreen}
            aria-label={isFullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}
            title={isFullscreen ? "Sair da Tela Cheia (F11 ou Esc)" : "Tela Cheia Imersiva (F11)"}
            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              isFullscreen
                ? "bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                : "text-[#9ca3ba] hover:text-white hover:bg-white/10"
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isFullscreen) {
                onExitFullscreen();
              }
              onCloseDrawer();
            }}
            aria-label="Fechar modo vinil"
            title="Fechar gaveta de reprodução"
            className="w-7 h-7 rounded-full text-[#9ca3ba] hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* CHASSIS NEO-ESQUEUMÓRFICO MINIMALISTA 2D — Disco LP protagonista gigante + controles distribuídos na lateral direita / base */}
      <div className="relative z-10 w-full max-w-[1220px] rounded-[28px] bg-[#11131b] border border-white/[0.08] shadow-[0_36px_90px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.08)] p-5 sm:p-7 lg:p-8">
        {/* Bisel interno técnico 2D */}
        <div
          aria-hidden="true"
          className="absolute inset-2.5 rounded-[20px] border border-white/[0.03] pointer-events-none"
        />

        {/* Sub-placa superior de identificação minimalista */}
        <div className="flex items-center justify-between mb-3 sm:mb-4 px-1 text-[10px] font-mono uppercase tracking-[0.2em] text-[#5e657d]">
          <span>TP-01 // DIRECT DRIVE TURNTABLE</span>
          <span className="inline-flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                isPlaying
                  ? "bg-[var(--accent)] shadow-[0_0_8px_var(--accent-glow)]"
                  : "bg-[#383e52]"
              }`}
            />
            <span className={isPlaying ? "text-[#c7cde0]" : "text-[#5e657d]"}>
              {isPlaying ? "33.3 RPM LOCKED" : "STANDBY"}
            </span>
          </span>
        </div>

        {/* Grid Proporcional: ~72% Disco LP Gigante | ~28% Controles Táteis Esbeltos na Direita (ou na base em telas menores) */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_296px] xl:grid-cols-[1fr_316px] gap-5 lg:gap-8 items-center">
          {/* ZONA PRINCIPAL: Cavidade do Prato + Vinil LP Gigante + Braço Mecânico 2D */}
          <div className="relative w-[min(52vh,82vw,440px)] h-[min(52vh,82vw,440px)] lg:w-[min(62vh,56vw,600px)] lg:h-[min(62vh,56vw,600px)] mx-auto flex items-center justify-center">
            {/* Cavidade circular recuada do prato (Platter Well) */}
            <div
              ref={platterRef}
              className="relative w-[90%] h-[90%] mr-5 sm:mr-7 rounded-full bg-[#090b10] p-[7px] border border-white/[0.06] shadow-[inset_0_5px_16px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.05)] flex items-center justify-center"
            >
              {/* Anel estroboscópico discreto */}
              <div
                aria-hidden="true"
                className="absolute inset-[3px] rounded-full opacity-35 pointer-events-none"
                style={{
                  background:
                    "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.34) 0deg 1.2deg, transparent 1.2deg 4deg)",
                }}
              />

              {/* Rotor do Disco LP 2D (interativo: clique = Play/Pause, girar ou scroll = avançar/retroceder) */}
              <div
                ref={vinylRotorRef}
                data-testid="vinyl-interactive-disc"
                onPointerDown={handleDiscPointerDown}
                onPointerMove={handleDiscPointerMove}
                onPointerUp={handleDiscPointerUp}
                onPointerCancel={handleDiscPointerCancel}
                onDragStart={(e) => e.preventDefault()}
                title="Clique para reproduzir/pausar, gire o disco ou use o scroll para avançar/voltar"
                style={{
                  background:
                    "radial-gradient(circle, #0c0e14 0%, #0a0b10 36%, #141722 37%, #0a0c11 53%, #151824 54%, #090b10 71%, #161a26 72%, #080a0e 94%, #202536 100%)",
                }}
                className="relative w-full h-full rounded-full overflow-hidden cursor-grab active:cursor-grabbing touch-none will-change-transform shadow-[0_8px_24px_rgba(0,0,0,0.75)]"
              >
                {/* Microssulcos concêntricos 2D */}
                <div
                  aria-hidden="true"
                  className="absolute inset-[4%] rounded-full opacity-45 pointer-events-none"
                  style={{
                    background:
                      "repeating-radial-gradient(circle at center, rgba(255,255,255,0.065) 0px, rgba(255,255,255,0.065) 1px, transparent 1.5px, transparent 3.5px)",
                  }}
                />

                {/* Selo Central Minimalista (Record Label com a arte da faixa) */}
                <div className="absolute inset-[29.5%] rounded-full overflow-hidden border-[3px] border-[#0b0d13] shadow-[0_0_0_1px_rgba(255,255,255,0.14)] bg-[#171a26]">
                  {artworkUrl ? (
                    <img
                      src={artworkUrl}
                      alt={currentTrack?.title || "Selo do vinil"}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={(e) => handleArtworkError(e, currentTrack?.id)}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Music className="w-10 h-10 text-[#5e6479]" />
                    </div>
                  )}

                  <div
                    aria-hidden="true"
                    className="absolute inset-[15%] rounded-full border border-black/35 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] pointer-events-none"
                  />
                </div>

                {/* Pino Central Metálico Usinado (Spindle) */}
                <div
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-gradient-to-br from-zinc-200 via-zinc-400 to-zinc-700 border border-black/80 flex items-center justify-center pointer-events-none"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#090b10]" />
                </div>
              </div>

              {/* Reflexo Especular Anisotrópico Estático (luz de estúdio fixa sobre os sulcos) */}
              <div
                aria-hidden="true"
                className="absolute inset-[7px] rounded-full pointer-events-none mix-blend-screen opacity-75"
                style={{
                  background:
                    "conic-gradient(from 34deg at 50% 50%, transparent 0deg, rgba(255,255,255,0.14) 22deg, rgba(255,255,255,0.02) 44deg, transparent 86deg, transparent 180deg, rgba(255,255,255,0.12) 204deg, rgba(255,255,255,0.02) 226deg, transparent 266deg, transparent 360deg)",
                }}
              />
            </div>

            {/* Braço Vetorial 2D sincronizado ao progresso real da música */}
            <VinylTonearm
              isPlaying={isPlaying}
              fallbackDuration={currentTrack?.duration_seconds}
              previewTime={scrubPreviewTime}
            />

            {/* Indicador flutuante de CUE ao girar o disco */}
            {scrubPreviewTime !== null && (
              <div
                data-testid="vinyl-scrub-cue-badge"
                className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-[#0d1018]/92 border border-[var(--accent-border)] text-[11px] font-mono font-bold tracking-wider text-white shadow-xl pointer-events-none"
              >
                CUE {formatTime(scrubPreviewTime)}
              </div>
            )}
          </div>

          {/* ZONA DE CONTROLES: Coluna esbelta à direita em telas largas / faixa compacta na base em telas menores */}
          <div className="flex flex-col justify-between gap-4 lg:gap-6 lg:h-full lg:py-4 lg:border-l lg:border-white/[0.05] lg:pl-7">
            {/* 1. Visor OLED/LCD Recuado */}
            <div className="rounded-2xl bg-[#090b10] border border-white/[0.07] shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)] p-4">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.16em] text-[#5e657d]">
                <span>SIDE A // STEREO</span>
                <span className="text-[var(--accent-text)]">
                  {scrubPreviewTime !== null ? "CUEING" : isPlaying ? "PLAY" : "PAUSE"}
                </span>
              </div>

              <h2 className="mt-2 text-base sm:text-lg font-extrabold text-white tracking-tight leading-snug line-clamp-2">
                {currentTrack?.title || "Nenhuma faixa selecionada"}
              </h2>

              <div className="mt-1 flex items-center gap-1.5 text-xs min-w-0">
                <span className="font-semibold text-[var(--accent-text)] truncate">
                  {currentTrack?.artist || "TetPlayer"}
                </span>
                {currentTrack?.album && (
                  <>
                    <span className="text-[#4a5066] shrink-0" aria-hidden="true">
                      •
                    </span>
                    <span className="text-[11px] text-[#7d859e] truncate">
                      {currentTrack.album}
                    </span>
                  </>
                )}
              </div>

              {/* Cronômetro e barra de progresso embutida isolada */}
              <VinylTimeDisplay
                fallbackDuration={currentTrack?.duration_seconds}
                previewTime={scrubPreviewTime}
                onSeek={handleSeekTo}
              />
            </div>

            {/* 2. Bloco Inferior de Hardware: Teclas Mecânicas + Shuffle/Repeat + Volume Tátil */}
            <div className="flex flex-col gap-3">
              {/* Fileira Principal de Teclas Mecânicas Táteis 2D */}
              <div className="grid grid-cols-[1fr_1.45fr_1fr_auto] gap-2">
                <button
                  type="button"
                  onClick={handlePrevTrack}
                  aria-label="Faixa anterior"
                  title="Faixa Anterior (J)"
                  className="h-11 rounded-xl bg-[#171a25] hover:bg-[#1c202e] border border-white/[0.09] shadow-[0_3px_0_#080a0f,inset_0_1px_0_rgba(255,255,255,0.08)] active:translate-y-[2px] active:shadow-[0_1px_0_#080a0f,inset_0_2px_4px_rgba(0,0,0,0.55)] text-[#c7cde0] hover:text-white flex items-center justify-center transition-[transform,background-color,color] duration-100 cursor-pointer"
                >
                  <SkipBack className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  aria-label={isPlaying ? "Pausar reprodução" : "Iniciar reprodução"}
                  title={isPlaying ? "Pausar (Espaço)" : "Reproduzir (Espaço)"}
                  className="relative h-11 rounded-xl bg-[#1b1f2d] hover:bg-[#212637] border border-white/[0.12] shadow-[0_3px_0_#080a0f,inset_0_1px_0_rgba(255,255,255,0.12)] active:translate-y-[2px] active:shadow-[0_1px_0_#080a0f,inset_0_2px_4px_rgba(0,0,0,0.55)] text-white flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-wider transition-[transform,background-color] duration-100 cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-1.5 w-6 h-[2.5px] rounded-full transition-colors duration-300 ${
                      isPlaying
                        ? "bg-[var(--accent)] shadow-[0_0_8px_var(--accent-glow)]"
                        : "bg-white/15"
                    }`}
                  />
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current mt-0.5" />
                  ) : (
                    <Play className="w-4 h-4 fill-current mt-0.5 ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextTrack}
                  aria-label="Próxima faixa"
                  title="Próxima Faixa (K)"
                  className="h-11 rounded-xl bg-[#171a25] hover:bg-[#1c202e] border border-white/[0.09] shadow-[0_3px_0_#080a0f,inset_0_1px_0_rgba(255,255,255,0.08)] active:translate-y-[2px] active:shadow-[0_1px_0_#080a0f,inset_0_2px_4px_rgba(0,0,0,0.55)] text-[#c7cde0] hover:text-white flex items-center justify-center transition-[transform,background-color,color] duration-100 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4 fill-current" />
                </button>

                <button
                  type="button"
                  onClick={() => toggleLike()}
                  disabled={!currentTrack}
                  aria-pressed={isLiked}
                  aria-label={isLiked ? "Remover das curtidas" : "Curtir faixa"}
                  title={isLiked ? "Remover das Músicas Curtidas" : "Adicionar às Músicas Curtidas"}
                  className={`w-11 h-11 rounded-xl border shadow-[0_3px_0_#080a0f,inset_0_1px_0_rgba(255,255,255,0.08)] active:translate-y-[2px] active:shadow-[0_1px_0_#080a0f,inset_0_2px_4px_rgba(0,0,0,0.55)] flex items-center justify-center transition-[transform,background-color,color,border-color] duration-100 cursor-pointer disabled:opacity-40 ${
                    isLiked
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                      : "bg-[#171a25] hover:bg-[#1c202e] border-white/[0.09] text-[#9ca3ba] hover:text-white"
                  }`}
                >
                  <Heart className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`} />
                </button>
              </div>

              {/* Controles Secundários + Fader de Volume Tátil */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-pressed={isShuffle}
                  aria-label="Modo aleatório"
                  title="Alternar Aleatório (S)"
                  className={`h-9 w-9 shrink-0 rounded-lg border text-xs font-mono flex items-center justify-center transition-colors cursor-pointer ${
                    isShuffle
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                      : "bg-[#151822] border-white/[0.07] text-[#7f87a1] hover:text-white"
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={cycleRepeatMode}
                  aria-pressed={repeatMode !== "off"}
                  aria-label="Modo repetição"
                  title="Alternar Repetição (R)"
                  className={`h-9 w-9 shrink-0 rounded-lg border text-xs font-mono flex items-center justify-center transition-colors cursor-pointer ${
                    repeatMode !== "off"
                      ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                      : "bg-[#151822] border-white/[0.07] text-[#7f87a1] hover:text-white"
                  }`}
                >
                  {repeatMode === "one" ? (
                    <Repeat1 className="w-3.5 h-3.5" />
                  ) : (
                    <Repeat className="w-3.5 h-3.5" />
                  )}
                </button>

                {/* Fader Tátil de Volume (responde também à roda do mouse) */}
                <div
                  ref={volumeZoneRef}
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[#0c0e15] border border-white/[0.06] shadow-inner flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? "Ativar som" : "Silenciar"}
                    title={isMuted ? "Ativar Som (M)" : "Silenciar (M)"}
                    className="text-[#8c93ab] hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    aria-label="Volume do modo vinil"
                    value={effectiveVolume}
                    onChange={(e) => setVolume(parseFloat(e.target.value))}
                    className="flex-1 min-w-0 h-1 bg-[#1f2434] rounded-full accent-[var(--accent)] cursor-pointer"
                  />

                  <span className="w-7 text-right text-[10px] font-mono text-[#7f87a1] shrink-0">
                    {volumePercent}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
