import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Disc3,
  Heart,
  Maximize2,
  Mic2,
  Minimize2,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { usePlayer, usePlaybackProgress } from "../../context/PlayerContext";
import {
  formatTime,
  getCachedLyrics,
  parseLrc,
  prefetchTrackLyrics,
  subscribeLyricsCache,
} from "../../hooks/useLyrics";
import { nativeAudioEngine } from "../../services/audioEngine";
import { useLikedTrack } from "../../services/likes";
import {
  fetchRomajiLyrics,
  getCachedRomajiLines,
  hasCjkOrKana,
} from "../../services/romaji";
import {
  SettingsService,
  VinylChassisFinish,
  VinylDiscFinish,
  VinylLedColor,
  VinylTonearmFinish,
} from "../../services/settings";
import {
  VINYL_CHASSIS_FINISHES,
  VINYL_DISC_FINISHES,
  VINYL_LED_COLORS,
  VINYL_TONEARM_FINISHES,
  buildVinylLedCssVars,
  getDiscBackgroundStyle,
  getVinylChassisFinishOption,
  getVinylDiscFinishOption,
  getVinylTonearmFinishOption,
} from "../../services/vinylThemes";
import { LyricLine, Track } from "../../types";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";

const HUD_IDLE_TIMEOUT_MS = 4000;
const TARGET_ANGULAR_VELOCITY_DEG_PER_MS = 0.2; // 33.333 RPM = 200 deg/s = 0.2 deg/ms
const TONEARM_REST_DEG = 1.5;
const TONEARM_OUTER_GROOVE_DEG = 18;
const TONEARM_INNER_GROOVE_DEG = 35.5;
const SCRUB_SECONDS_PER_REVOLUTION = 36;
const WHEEL_SCRUB_SECONDS = 3;
const LIVE_SCRUB_THROTTLE_MS = 100;

const KNOB_MIN_DEG = -135;
const KNOB_MAX_DEG = 135;
const KNOB_SWEEP_DEG = KNOB_MAX_DEG - KNOB_MIN_DEG; // 270°
const KNOB_TICK_COUNT = 25;

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function polarToCartesian(cx: number, cy: number, r: number, angleInDegrees: number) {
  const rad = ((angleInDegrees - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSvgArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  if (endAngle - startAngle <= 0.5) return "";
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(
    2
  )} ${end.y.toFixed(2)}`;
}

/** Parafuso sextavado minimalista 2D nos cantos dos módulos */
const HardwareCornerScrew = memo(function HardwareCornerScrew({
  className,
}: {
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`absolute w-2.5 h-2.5 rounded-full bg-black/45 border border-white/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.85)] flex items-center justify-center pointer-events-none ${className}`}
    >
      <span className="w-1 h-1 rounded-full bg-white/[0.12]" />
    </span>
  );
});

/**
 * Subcomponente isolado para o Braço Mecânico 2D:
 * Consome `usePlaybackProgress` sem jamais re-renderizar o deck `VinylStage` a cada 80ms.
 */
const VinylTonearm = memo(function VinylTonearm({
  isPlaying,
  isLifted = false,
  fallbackDuration,
  previewTime,
  tonearmFinish,
}: {
  isPlaying: boolean;
  isLifted?: boolean;
  fallbackDuration?: number;
  previewTime: number | null;
  tonearmFinish: VinylTonearmFinish;
}) {
  const { currentTime, duration } = usePlaybackProgress();
  const effectiveDuration =
    duration > 0 ? duration : fallbackDuration && fallbackDuration > 0 ? fallbackDuration : 0;
  const shownTime = previewTime !== null ? previewTime : currentTime;
  const ratio =
    effectiveDuration > 0 ? clamp(shownTime / effectiveDuration, 0, 1) : 0;

  const isEngaged = !isLifted && (isPlaying || previewTime !== null);
  const angleDeg = isEngaged
    ? TONEARM_OUTER_GROOVE_DEG +
      ratio * (TONEARM_INNER_GROOVE_DEG - TONEARM_OUTER_GROOVE_DEG)
    : TONEARM_REST_DEG;

  const metal = getVinylTonearmFinishOption(tonearmFinish);

  return (
    <svg
      viewBox="0 0 420 420"
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
    >
      <defs>
        <linearGradient id="vinyl-arm-tube" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={metal.armStops[0]} />
          <stop offset="50%" stopColor={metal.armStops[1]} />
          <stop offset="100%" stopColor={metal.armStops[2]} />
        </linearGradient>
      </defs>

      {/* Base usinada 2D do mancal (Gimbal) */}
      <circle
        cx="356"
        cy="76"
        r="31"
        fill={metal.gimbalOuter}
        stroke="rgba(255,255,255,0.11)"
        strokeWidth="1.2"
      />
      <circle
        cx="356"
        cy="76"
        r="21"
        fill={metal.gimbalInner}
        stroke="rgba(255,255,255,0.08)"
        strokeWidth="1"
      />
      <circle
        cx="374"
        cy="92"
        r="3.2"
        fill="#1e222f"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="0.8"
      />

      {/* Suporte de descanso lateral */}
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
        {/* Contrapeso cilíndrico escalonado */}
        <rect
          x="351"
          y="23"
          width="10"
          height="8"
          rx="2"
          fill={metal.armStops[0]}
          stroke="rgba(255,255,255,0.15)"
          strokeWidth="0.8"
        />
        <rect
          x="345"
          y="30"
          width="22"
          height="24"
          rx="3.5"
          fill={metal.gimbalOuter}
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1"
        />
        <line
          x1="356"
          y1="54"
          x2="356"
          y2="76"
          stroke="url(#vinyl-arm-tube)"
          strokeWidth="5.5"
          strokeLinecap="round"
        />

        {/* Haste tubular com curva final suave */}
        <path
          d="M 356 76 L 356 238 Q 356 264 338 286 L 325 304"
          fill="none"
          stroke="url(#vinyl-arm-tube)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Alça de elevação minimalista */}
        <path
          d="M 331 296 L 344 301"
          fill="none"
          stroke={metal.armStops[1]}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        {/* Cápsula geométrica 2D + ponto LED luminoso */}
        <g transform="translate(323, 306) rotate(36)">
          <rect
            x="-7.5"
            y="-4"
            width="15"
            height="28"
            rx="2.5"
            fill="#11141c"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.1"
          />
          <circle cx="-3.5" cy="18" r="1" fill="rgba(255,255,255,0.32)" />
          <circle cx="3.5" cy="18" r="1" fill="rgba(255,255,255,0.32)" />
          <circle
            cx="0"
            cy="7"
            r="2.4"
            fill={isPlaying ? "var(--vinyl-led)" : "#3a4054"}
          />
        </g>

        {/* Disco superior usinado do pivô */}
        <circle
          cx="356"
          cy="76"
          r="11.5"
          fill={metal.armStops[0]}
          stroke="rgba(255,255,255,0.24)"
          strokeWidth="1"
        />
        <circle cx="356" cy="76" r="3" fill="#0b0d13" />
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
 * Relógio Ambiente Minimalista (Item 2.12):
 * Permanece visível de forma discreta mesmo com o HUD oculto. Atualiza apenas 1x a cada 15s.
 */
const VinylAmbientClock = memo(function VinylAmbientClock({
  isHudVisible,
}: {
  isHudVisible: boolean;
}) {
  const [timeStr, setTimeStr] = useState(() =>
    new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
  );

  useEffect(() => {
    const update = () => {
      setTimeStr(
        new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      );
    };
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      data-testid="vinyl-ambient-clock"
      aria-label={`Relógio ambiente ${timeStr}`}
      className={`absolute top-5 left-6 z-20 font-mono text-xs tracking-[0.22em] pointer-events-none transition-opacity duration-500 ${
        isHudVisible ? "opacity-70 text-[#c7cde0]" : "opacity-35 text-[#9ca3ba]"
      }`}
    >
      {timeStr}
    </div>
  );
});

/**
 * Micro Medidor VU Estéreo Segmentado L/R dentro do Visor LED:
 * Usa máscara CSS de micro-segmentos verticais + `scaleX` direto em `ref` (0 re-renders React!).
 */
const VU_SEGMENT_MASK_STYLE: React.CSSProperties = {
  maskImage:
    "repeating-linear-gradient(90deg, #000 0px, #000 2px, transparent 2px, transparent 4px)",
  WebkitMaskImage:
    "repeating-linear-gradient(90deg, #000 0px, #000 2px, transparent 2px, transparent 4px)",
};

const VinylLedVuMeter = memo(function VinylLedVuMeter({
  isPlaying,
  reducedMotion,
}: {
  isPlaying: boolean;
  reducedMotion: boolean;
}) {
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isPlaying || reducedMotion) {
      if (leftRef.current) leftRef.current.style.transform = "scaleX(0.05)";
      if (rightRef.current) rightRef.current.style.transform = "scaleX(0.05)";
      return;
    }

    let rafId: number | null = null;
    let smoothL = 0.14;
    let smoothR = 0.14;

    const tick = (now: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        rafId = null;
        return;
      }
      const spec = nativeAudioEngine.getSpectrumData(8);
      let targetL: number;
      let targetR: number;
      if (spec && spec.length >= 6) {
        targetL = clamp((spec[0] * 0.45 + spec[1] * 0.35 + spec[2] * 0.2) * 1.15, 0.08, 1);
        targetR = clamp((spec[1] * 0.3 + spec[3] * 0.4 + spec[5] * 0.3) * 1.15, 0.08, 1);
      } else {
        targetL = 0.3 + 0.24 * Math.abs(Math.sin(now * 0.0043));
        targetR = 0.28 + 0.26 * Math.abs(Math.cos(now * 0.0037 + 0.6));
      }

      smoothL += (targetL - smoothL) * 0.28;
      smoothR += (targetR - smoothR) * 0.28;

      if (leftRef.current) {
        leftRef.current.style.transform = `scaleX(${smoothL.toFixed(3)})`;
      }
      if (rightRef.current) {
        rightRef.current.style.transform = `scaleX(${smoothR.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    const onVis = () => {
      if (document.hidden && rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, reducedMotion]);

  return (
    <div
      data-testid="vinyl-oled-vu-meter"
      aria-hidden="true"
      className="mt-4"
    >
      <div className="grid grid-cols-[14px_1fr] gap-x-2.5 gap-y-2 items-center text-[10px] font-mono text-[#6a728c]">
        <span>E</span>
        <div className="relative h-2.5 overflow-hidden" style={VU_SEGMENT_MASK_STYLE}>
          <div className="absolute inset-0 bg-white/[0.1]" />
          <div
            ref={leftRef}
            style={{
              transform: "scaleX(0.05)",
              background:
                "linear-gradient(90deg, #cbd5e1 0%, #e2e8f0 68%, var(--vinyl-led) 100%)",
            }}
            className="relative h-full w-full origin-left will-change-transform"
          />
        </div>

        <span>D</span>
        <div className="relative h-2.5 overflow-hidden" style={VU_SEGMENT_MASK_STYLE}>
          <div className="absolute inset-0 bg-white/[0.1]" />
          <div
            ref={rightRef}
            style={{
              transform: "scaleX(0.05)",
              background:
                "linear-gradient(90deg, #cbd5e1 0%, #e2e8f0 68%, var(--vinyl-led) 100%)",
            }}
            className="relative h-full w-full origin-left will-change-transform"
          />
        </div>
      </div>

      {/* Escala discreta de nível de sinal */}
      <div className="mt-1.5 pl-6 flex items-center justify-between text-[8.5px] font-mono tracking-wider text-[#4b536b]">
        <span>-36</span>
        <span>-24</span>
        <span>-12</span>
        <span>-6</span>
        <span style={{ color: "var(--vinyl-led-text)" }} className="opacity-75">
          0 dB
        </span>
      </div>
    </div>
  );
});

/**
 * Sussurro de Letra Sincronizada de 1 Linha no Modo Vinil (Item 2.11):
 * Consome `usePlaybackProgress` isoladamente sem re-renderizar o deck `VinylStage`.
 */
const VinylLyricWhisper = memo(function VinylLyricWhisper({
  track,
  romajiEnabled,
}: {
  track: Track | null;
  romajiEnabled: boolean;
}) {
  const { currentTime } = usePlaybackProgress();
  const [cacheTick, setCacheTick] = useState(0);
  const [romajiLines, setRomajiLines] = useState<string[] | null>(null);

  useEffect(() => {
    return subscribeLyricsCache(() => setCacheTick((t) => t + 1));
  }, []);

  useEffect(() => {
    if (!track?.id) return;
    if (!getCachedLyrics(track.id)) {
      void prefetchTrackLyrics(track);
    }
  }, [track?.id]);

  const parsedLines = useMemo<LyricLine[]>(() => {
    if (!track?.id) return [];
    const cached = getCachedLyrics(track.id);
    if (cached?.synced) {
      return parseLrc(cached.synced);
    }
    return [];
  }, [track?.id, cacheTick]);

  useEffect(() => {
    if (!romajiEnabled || !track?.id || parsedLines.length === 0) {
      setRomajiLines(null);
      return;
    }
    const texts = parsedLines.map((l) => l.text);
    if (!texts.some((line) => hasCjkOrKana(line))) {
      setRomajiLines(null);
      return;
    }
    const mem = getCachedRomajiLines(track.id, texts);
    if (mem) {
      setRomajiLines(mem);
      return;
    }
    let cancelled = false;
    fetchRomajiLyrics(track.id, texts)
      .then((res) => {
        if (!cancelled) setRomajiLines(res);
      })
      .catch(() => {
        if (!cancelled) setRomajiLines(null);
      });
    return () => {
      cancelled = true;
    };
  }, [romajiEnabled, track?.id, parsedLines]);

  const activeIdx = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    let low = 0;
    let high = parsedLines.length - 1;
    let best = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (parsedLines[mid].time <= currentTime) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return best;
  }, [parsedLines, currentTime]);

  if (activeIdx < 0 || !parsedLines[activeIdx]) return null;
  const activeText = parsedLines[activeIdx].text;
  const activeRomaji = romajiEnabled ? romajiLines?.[activeIdx] : undefined;

  return (
    <div
      data-testid="vinyl-lyric-whisper"
      className="absolute bottom-3 inset-x-6 z-20 flex flex-col items-center justify-center text-center pointer-events-none"
    >
      <div
        key={`${track?.id}-${activeIdx}`}
        className="max-w-2xl px-4 py-1.5 rounded-full bg-[#090b10]/78 backdrop-blur-md border border-white/[0.07] animate-view-fade"
      >
        <p className="text-xs sm:text-sm font-semibold text-white/92 tracking-tight truncate">
          {activeText}
        </p>
        {activeRomaji && (
          <p
            style={{ color: "var(--vinyl-led-text)" }}
            className="text-[11px] opacity-85 truncate mt-0.5"
          >
            {activeRomaji}
          </p>
        )}
      </div>
    </div>
  );
});

/**
 * Subcomponente isolado para o Visor de Tempo (`01:42 / 03:30`) + Trilha Luminosa LED:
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
    <div className="mt-5">
      <div className="flex items-baseline gap-2 font-mono tabular-nums tracking-wider">
        <span
          style={previewTime !== null ? { color: "var(--vinyl-led-text)" } : undefined}
          className={`text-base sm:text-lg font-semibold ${
            previewTime !== null ? "" : "text-[#e5e9f5]"
          }`}
        >
          {formatTime(shownTime)}
        </span>
        <span className="text-xs text-[#545c74]">/</span>
        <span className="text-xs sm:text-sm text-[#7c85a2]">
          {effectiveDuration > 0 ? formatTime(effectiveDuration) : "--:--"}
        </span>
      </div>

      {/* Trilha de Progresso Minimalista Luminosa (100% GPU scaleX) */}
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
        className="mt-2.5 h-2 rounded-full bg-white/[0.08] relative overflow-hidden cursor-pointer group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--vinyl-led)]"
      >
        <div
          className="absolute inset-y-0 left-0 w-full origin-left will-change-transform transition-transform duration-100 ease-linear"
          style={{
            backgroundColor: "var(--vinyl-led)",
            boxShadow: "0 0 10px var(--vinyl-led-glow)",
            transform: `scaleX(${progressRatio.toFixed(4)})`,
          }}
        />
      </div>
    </div>
  );
});

/**
 * Potenciômetro Giratório Usinado 2D de Volume com Rotação Circular Real:
 * - Gira naturalmente para os lados (sentido horário / anti-horário ao redor do eixo central via `atan2`,
 *   além de aceitar arrasto horizontal para direita/esquerda quando puxado pelo centro).
 * - Também aceita clique direto no anel externo de escala, roda do mouse (±5%) e duplo clique para Mudo.
 */
const VinylRotaryVolumeKnob = memo(function VinylRotaryVolumeKnob({
  volume,
  isMuted,
  tonearmFinish,
  subTextClass,
  onChangeVolume,
  onToggleMute,
  onInteract,
}: {
  volume: number;
  isMuted: boolean;
  tonearmFinish: VinylTonearmFinish;
  subTextClass: string;
  onChangeVolume: (val: number) => void;
  onToggleMute: () => void;
  onInteract: () => void;
}) {
  const knobZoneRef = useRef<HTMLDivElement | null>(null);
  const knobDialRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    cx: number;
    cy: number;
    lastX: number;
    lastY: number;
    lastAngleDeg: number | null;
    accumVol: number;
  } | null>(null);

  const effectiveVol = isMuted ? 0 : clamp(volume, 0, 1);
  const currentDeg = KNOB_MIN_DEG + effectiveVol * KNOB_SWEEP_DEG;
  const metal = getVinylTonearmFinishOption(tonearmFinish);

  const volStateRef = useRef({ volume, isMuted, onChangeVolume, onInteract });
  volStateRef.current = { volume, isMuted, onChangeVolume, onInteract };

  // Roda do mouse ajusta o potenciômetro em passos suaves de 5%
  useEffect(() => {
    const el = knobZoneRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      volStateRef.current.onInteract();
      const { volume: curVol, isMuted: curMuted, onChangeVolume: applyVol } = volStateRef.current;
      const delta = e.deltaY < 0 ? 0.05 : -0.05;
      const base = curMuted ? 0 : curVol;
      applyVol(clamp(Number((base + delta).toFixed(2)), 0, 1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Rotação circular real ao redor do eixo (horário = aumenta, anti-horário = diminui)
  // + fallback de arrasto lateral direita/esquerda quando o cursor passa bem no centro do botão
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const st = dragRef.current;
      if (!st || st.pointerId !== e.pointerId) return;

      const dxFromCenter = e.clientX - st.cx;
      const dyFromCenter = e.clientY - st.cy;
      const dist = Math.hypot(dxFromCenter, dyFromCenter);

      let deltaVol = 0;
      if (dist >= 7) {
        const curAngle = (Math.atan2(dyFromCenter, dxFromCenter) * 180) / Math.PI;
        if (st.lastAngleDeg !== null) {
          let dAngle = curAngle - st.lastAngleDeg;
          if (dAngle > 180) dAngle -= 360;
          if (dAngle < -180) dAngle += 360;
          deltaVol = dAngle / KNOB_SWEEP_DEG;
        } else {
          const moveDx = e.clientX - st.lastX;
          deltaVol = moveDx / 140;
        }
        st.lastAngleDeg = curAngle;
      } else {
        // Quando o cursor cruza muito perto do pino central, arrastar para a direita/esquerda gira suavemente
        const moveDx = e.clientX - st.lastX;
        deltaVol = moveDx / 130;
        st.lastAngleDeg = null;
      }

      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.accumVol = clamp(st.accumVol + deltaVol, 0, 1);
      volStateRef.current.onChangeVolume(Number(st.accumVol.toFixed(2)));
    };

    const onUp = (e: PointerEvent) => {
      if (dragRef.current?.pointerId === e.pointerId) {
        dragRef.current = null;
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const handleKnobPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onInteract();
    const el = knobDialRef.current ?? e.currentTarget;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);

    let initialVol = effectiveVol;
    // Se clicou diretamente sobre o anel externo de escala LED, aponta o botão para aquele ângulo
    if (dist > rect.width * 0.52) {
      // Em coordenadas com 0° no topo (12h), horário positivo (-180..+180)
      const topClockDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      if (topClockDeg >= -155 && topClockDeg <= 155) {
        const clampedDeg = clamp(topClockDeg, KNOB_MIN_DEG, KNOB_MAX_DEG);
        initialVol = Number(((clampedDeg - KNOB_MIN_DEG) / KNOB_SWEEP_DEG).toFixed(2));
        onChangeVolume(initialVol);
      }
    }

    dragRef.current = {
      pointerId: e.pointerId,
      cx,
      cy,
      lastX: e.clientX,
      lastY: e.clientY,
      lastAngleDeg: dist >= 7 ? (Math.atan2(dy, dx) * 180) / Math.PI : null,
      accumVol: initialVol,
    };
  };

  const trackArc = useMemo(
    () => describeSvgArc(60, 60, 46, KNOB_MIN_DEG, KNOB_MAX_DEG),
    []
  );
  const activeArc = useMemo(
    () => describeSvgArc(60, 60, 46, KNOB_MIN_DEG, currentDeg),
    [currentDeg]
  );

  const ticks = useMemo(() => {
    return Array.from({ length: KNOB_TICK_COUNT }, (_, idx) => {
      const ratio = idx / (KNOB_TICK_COUNT - 1);
      const deg = KNOB_MIN_DEG + ratio * KNOB_SWEEP_DEG;
      const isMajor = idx % 6 === 0;
      const p1 = polarToCartesian(60, 60, 52, deg);
      const p2 = polarToCartesian(60, 60, isMajor ? 57.8 : 55.2, deg);
      return { idx, ratio, isMajor, p1, p2 };
    });
  }, []);

  return (
    <div ref={knobZoneRef} className="w-[148px] shrink-0 flex flex-col items-center select-none">
      <div
        onPointerDown={handleKnobPointerDown}
        className="relative w-[132px] h-[132px] flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
      >
        {/* Escala radial serigrafada + Arco LED luminoso */}
        <svg
          viewBox="0 0 120 120"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          {ticks.map((t) => {
            const lit = effectiveVol > 0 && t.ratio <= effectiveVol + 0.005;
            return (
              <line
                key={t.idx}
                x1={t.p1.x}
                y1={t.p1.y}
                x2={t.p2.x}
                y2={t.p2.y}
                stroke={lit ? "var(--vinyl-led)" : "rgba(255,255,255,0.22)"}
                strokeOpacity={lit ? 0.92 : t.isMajor ? 0.48 : 0.25}
                strokeWidth={t.isMajor ? "1.35" : "0.95"}
                strokeLinecap="round"
              />
            );
          })}

          <path
            d={trackArc}
            fill="none"
            stroke="rgba(0,0,0,0.6)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          {activeArc && (
            <path
              d={activeArc}
              fill="none"
              stroke="var(--vinyl-led)"
              strokeWidth="3.4"
              strokeLinecap="round"
              style={{
                filter: "drop-shadow(0 0 5px var(--vinyl-led-glow))",
              }}
            />
          )}
        </svg>

        {/* Cavidade escura usinada + Corpo Serrilhado (Knurled) Giratório do Potenciômetro */}
        <div
          ref={knobDialRef}
          role="slider"
          tabIndex={0}
          data-testid="vinyl-volume-knob"
          aria-label="Volume do modo vinil"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(effectiveVol * 100)}
          onDoubleClick={onToggleMute}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              e.preventDefault();
              e.stopPropagation();
              onChangeVolume(clamp(Number((effectiveVol + 0.05).toFixed(2)), 0, 1));
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              e.preventDefault();
              e.stopPropagation();
              onChangeVolume(clamp(Number((effectiveVol - 0.05).toFixed(2)), 0, 1));
            } else if (e.key === "m" || e.key === "M") {
              e.preventDefault();
              onToggleMute();
            }
          }}
          title={`Volume ${Math.round(effectiveVol * 100)}% • Gire o botão para os lados, use o scroll ou dê duplo clique para Mudo`}
          className="relative w-[88px] h-[88px] rounded-full bg-[#07090e] p-[5px] border border-white/[0.08] shadow-[inset_0_4px_10px_rgba(0,0,0,0.96),0_3px_8px_rgba(0,0,0,0.8)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vinyl-led)]"
        >
          {/* Rotor com borda serrilhada usinada + prato côncavo central */}
          <div
            style={{
              transform: `rotate(${currentDeg.toFixed(1)}deg)`,
              background:
                "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.16) 0deg 2deg, rgba(0,0,0,0.55) 2deg 5deg)",
            }}
            className="w-full h-full rounded-full p-[3px] shadow-[0_5px_14px_rgba(0,0,0,0.88)] relative will-change-transform"
          >
            <div
              style={{
                background: metal.knobSurface,
                borderColor: metal.knobRim,
              }}
              className="w-full h-full rounded-full border shadow-[inset_0_1px_1px_rgba(255,255,255,0.24),inset_0_-3px_6px_rgba(0,0,0,0.65)] relative flex items-center justify-center"
            >
              {/* Calota côncava central usinada */}
              <span
                aria-hidden="true"
                className="w-[56%] h-[56%] rounded-full border border-white/[0.1] bg-black/20 shadow-[inset_0_2px_5px_rgba(0,0,0,0.65)]"
              />

              {/* Entalhe luminoso LED na borda do potenciômetro */}
              <span
                style={{
                  backgroundColor:
                    isMuted || effectiveVol === 0 ? "#64748b" : "var(--vinyl-led)",
                  boxShadow:
                    isMuted || effectiveVol === 0 ? "none" : "0 0 7px var(--vinyl-led-glow)",
                }}
                className="absolute top-1.5 left-1/2 -translate-x-1/2 w-[3px] h-3.5 rounded-full"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Indicador de largura fixa (nunca desloca o botão quando muda entre 0%, 39% e 100%) */}
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={isMuted ? "Ativar som" : "Silenciar"}
        title={isMuted ? "Ativar Som (M)" : "Silenciar (M)"}
        className={`w-[136px] -mt-0.5 py-0.5 rounded-md flex items-center justify-center gap-1.5 text-[10px] font-mono tabular-nums uppercase tracking-[0.14em] whitespace-nowrap transition-colors cursor-pointer hover:text-white ${subTextClass}`}
      >
        {isMuted || effectiveVol === 0 ? (
          <>
            <VolumeX className="w-3 h-3 text-rose-400 shrink-0" />
            <span className="text-rose-400 font-bold">MUDO</span>
          </>
        ) : (
          <>
            <Volume2 className="w-3 h-3 opacity-80 shrink-0" />
            <span className="w-[4ch] text-left">{Math.round(effectiveVol * 100)}%</span>
          </>
        )}
      </button>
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
    upcomingTracks = [],
    currentQueueIndex = 0,
    handlePlayFromQueue,
  } = usePlayer();

  const { isLiked, toggleLike } = useLikedTrack(currentTrack);

  const [isHudVisible, setIsHudVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    SettingsService.getSetting("reducedMotion")
  );
  const [discFinish, setDiscFinish] = useState<VinylDiscFinish>(() =>
    SettingsService.getSetting("vinylDiscFinish")
  );
  const [chassisFinish, setChassisFinish] = useState<VinylChassisFinish>(() =>
    SettingsService.getSetting("vinylChassisFinish")
  );
  const [ledColor, setLedColor] = useState<VinylLedColor>(() =>
    SettingsService.getSetting("vinylLedColor")
  );
  const [tonearmFinish, setTonearmFinish] = useState<VinylTonearmFinish>(() =>
    SettingsService.getSetting("vinylTonearmFinish")
  );
  const [lyricWhisperEnabled, setLyricWhisperEnabled] = useState<boolean>(() =>
    SettingsService.getSetting("vinylLyricWhisper")
  );
  const [ambientClockEnabled, setAmbientClockEnabled] = useState<boolean>(() =>
    SettingsService.getSetting("vinylAmbientClock")
  );
  const [romajiEnabled, setRomajiEnabled] = useState<boolean>(() =>
    SettingsService.getSetting("romajiLyricsEnabled")
  );
  const [isSwappingDisc, setIsSwappingDisc] = useState(false);
  const [scrubPreviewTime, setScrubPreviewTime] = useState<number | null>(null);

  // Estúdio Contextual de Personalização (com prévia ao vivo no hover)
  const [isStudioOpen, setIsStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<"disc" | "chassis">("disc");
  const [previewDisc, setPreviewDisc] = useState<VinylDiscFinish | null>(null);
  const [previewChassis, setPreviewChassis] = useState<VinylChassisFinish | null>(null);
  const [previewLed, setPreviewLed] = useState<VinylLedColor | null>(null);
  const [previewTonearm, setPreviewTonearm] = useState<VinylTonearmFinish | null>(null);

  const activeDiscFinish = previewDisc ?? discFinish;
  const activeChassisFinish = previewChassis ?? chassisFinish;
  const activeLedColor = previewLed ?? ledColor;
  const activeTonearmFinish = previewTonearm ?? tonearmFinish;

  const hudTimerRef = useRef<number | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const prevTrackIdRef = useRef<string | undefined>(currentTrack?.id);
  const customizerZoneRef = useRef<HTMLDivElement | null>(null);
  const platterRef = useRef<HTMLDivElement | null>(null);
  const vinylRotorRef = useRef<HTMLDivElement | null>(null);
  const decodedDurationRef = useRef<number>(0);
  const isStudioOpenRef = useRef<boolean>(isStudioOpen);
  isStudioOpenRef.current = isStudioOpen;

  // Refs físicos do rotor LP (manipulados em rAF direto no DOM: 0 re-renders React)
  const angleRef = useRef<number>(0);
  const velocityRef = useRef<number>(isPlaying ? TARGET_ANGULAR_VELOCITY_DEG_PER_MS : 0);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const reducedMotionRef = useRef<boolean>(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  // Refs de arrasto angular (Scrub no disco)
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

  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  useEffect(() => {
    return SettingsService.subscribe((s) => {
      setReducedMotion(s.reducedMotion);
      setDiscFinish(s.vinylDiscFinish);
      setChassisFinish(s.vinylChassisFinish);
      setLedColor(s.vinylLedColor);
      setTonearmFinish(s.vinylTonearmFinish);
      setLyricWhisperEnabled(s.vinylLyricWhisper);
      setAmbientClockEnabled(s.vinylAmbientClock);
      setRomajiEnabled(s.romajiLyricsEnabled);
    });
  }, []);

  // Troca animada de disco LP ao mudar de faixa (Item 2.8)
  useEffect(() => {
    const prevId = prevTrackIdRef.current;
    const nextId = currentTrack?.id;
    prevTrackIdRef.current = nextId;

    if (prevId && nextId && prevId !== nextId && !reducedMotionRef.current) {
      setIsSwappingDisc(true);
      if (swapTimerRef.current !== null) {
        window.clearTimeout(swapTimerRef.current);
      }
      swapTimerRef.current = window.setTimeout(() => {
        setIsSwappingDisc(false);
        swapTimerRef.current = null;
      }, 340);
    }
  }, [currentTrack?.id]);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current !== null) {
        window.clearTimeout(swapTimerRef.current);
      }
      window.dispatchEvent(new CustomEvent("tetplayer:vinyl-ambient-hide", { detail: false }));
    };
  }, []);

  const clearHoverPreviews = useCallback(() => {
    setPreviewDisc(null);
    setPreviewChassis(null);
    setPreviewLed(null);
    setPreviewTonearm(null);
  }, []);

  const closeStudio = useCallback(() => {
    clearHoverPreviews();
    setIsStudioOpen(false);
  }, [clearHoverPreviews]);

  const resetVinylCustomization = useCallback(() => {
    clearHoverPreviews();
    SettingsService.updateSetting("vinylDiscFinish", "classic");
    SettingsService.updateSetting("vinylChassisFinish", "anodized");
    SettingsService.updateSetting("vinylLedColor", "theme");
    SettingsService.updateSetting("vinylTonearmFinish", "stealth");
  }, [clearHoverPreviews]);

  useEffect(() => {
    if (!isStudioOpen) return;
    const onPointerDownOutside = (e: PointerEvent) => {
      const zone = customizerZoneRef.current;
      if (zone && !zone.contains(e.target as Node)) {
        closeStudio();
      }
    };
    window.addEventListener("pointerdown", onPointerDownOutside, true);
    return () => window.removeEventListener("pointerdown", onPointerDownOutside, true);
  }, [isStudioOpen, closeStudio]);

  const toggleLyricWhisper = useCallback(() => {
    SettingsService.updateSetting("vinylLyricWhisper", !lyricWhisperEnabled);
  }, [lyricWhisperEnabled]);

  const toggleAmbientClock = useCallback(() => {
    SettingsService.updateSetting("vinylAmbientClock", !ambientClockEnabled);
  }, [ambientClockEnabled]);

  // Auto-hide HUD (e TitleBar fora da vitrola) após 4 segundos sem movimento do mouse
  const revealHud = useCallback(() => {
    setIsHudVisible(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      if (isStudioOpenRef.current) {
        return;
      }
      setIsHudVisible(false);
      hudTimerRef.current = null;
    }, HUD_IDLE_TIMEOUT_MS);
  }, []);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("tetplayer:vinyl-ambient-hide", { detail: !isHudVisible })
    );
  }, [isHudVisible]);

  useEffect(() => {
    if (!isStudioOpen) {
      revealHud();
    } else if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
      setIsHudVisible(true);
    }
  }, [isStudioOpen, revealHud]);

  useEffect(() => {
    const onGlobalMouseMove = () => revealHud();
    window.addEventListener("mousemove", onGlobalMouseMove, { passive: true });
    return () => window.removeEventListener("mousemove", onGlobalMouseMove);
  }, [revealHud]);

  useEffect(() => {
    revealHud();
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, [revealHud]);

  // Teclas F11 (Tela Cheia) e Escape (fecha Estúdio primeiro -> sai da Tela Cheia -> fecha gaveta)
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
        if (hasOpenDialog) return;
        if (isStudioOpenRef.current) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeStudio();
          return;
        }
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
  }, [onToggleFullscreen, onExitFullscreen, revealHud, closeStudio]);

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
          const accel = 1 - Math.exp(-dt / 260);
          velocityRef.current +=
            (TARGET_ANGULAR_VELOCITY_DEG_PER_MS - velocityRef.current) * accel;
        } else {
          const friction = Math.pow(0.955, dt / 16.67);
          velocityRef.current *= friction;
        }

        angleRef.current = (angleRef.current + velocityRef.current * dt) % 360;
        if (vinylRotorRef.current) {
          vinylRotorRef.current.style.transform = `rotate(${angleRef.current.toFixed(2)}deg)`;
        }
      }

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

  const chassisOpt = getVinylChassisFinishOption(activeChassisFinish);
  const discOpt = getVinylDiscFinishOption(activeDiscFinish);
  const ledCssVars = useMemo(() => buildVinylLedCssVars(activeLedColor), [activeLedColor]);

  const isCustomized =
    discFinish !== "classic" ||
    chassisFinish !== "anodized" ||
    ledColor !== "theme" ||
    tonearmFinish !== "stealth";

  return (
    <div
      data-testid="vinyl-immersive-stage"
      data-hud-visible={String(isHudVisible)}
      style={ledCssVars}
      onMouseMove={revealHud}
      onPointerDown={revealHud}
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-x-hidden overflow-y-auto bg-[#07080c] select-none px-3 py-4 sm:px-6 lg:px-10 ${
        !isHudVisible ? "cursor-none" : ""
      }`}
    >
      <VinylDurationSync durationRef={decodedDurationRef} />

      {/* Halo Ambiente Suave atrás do Gabinete via radial-gradient puro (zero filtro blur WebView2 / zero arco branco serrilhado — CORRECOES #07) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          style={{
            background:
              "radial-gradient(circle at 46% 50%, var(--aurora-1-glow) 0%, transparent 56%), radial-gradient(ellipse at 54% 52%, var(--vinyl-led-glow) 0%, transparent 62%)",
          }}
          className="absolute inset-0 opacity-[0.22] pointer-events-none"
        />
      </div>

      {/* Relógio Ambiente Minimalista (Item 2.12 — permanece discreto no auto-hide) */}
      {ambientClockEnabled && <VinylAmbientClock isHudVisible={isHudVisible} />}

      {/* HUD Superior Flutuante: acabamento acetinado tátil, desaparece após 4s parado */}
      <div
        data-testid="vinyl-top-hud"
        className={`absolute top-3.5 inset-x-5 z-30 flex items-center justify-between gap-3 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isHudVisible
            ? "opacity-100 translate-y-0 pointer-events-auto"
            : "opacity-0 -translate-y-2.5 pointer-events-none"
        }`}
      >
        <div className="w-36 hidden md:block" aria-hidden="true" />

        {/* Alternador central [ Música | Vídeo | Vinil ] */}
        <div className="mx-auto">{mediaModeSwitcher}</div>

        {/* Cápsula Superior Direita Minimalista: superfície única sem bordas triplas aninhadas (Seção 6.5.A) */}
        <div
          ref={customizerZoneRef}
          className="relative flex items-center gap-0.5 bg-[#0e111b]/94 backdrop-blur-xl border border-white/[0.11] px-1.5 h-9 rounded-full shadow-[0_14px_34px_rgba(0,0,0,0.72)] shrink-0"
        >
          {/* Botão Único do Estúdio da Vitrola com Mini-Swatch Vivo (Disco + LED) */}
          <button
            type="button"
            data-testid="vinyl-studio-trigger"
            onClick={() => {
              clearHoverPreviews();
              setIsStudioOpen((prev) => !prev);
            }}
            aria-expanded={isStudioOpen}
            aria-haspopup="dialog"
            aria-label={`Personalizar vitrola e disco (${discOpt.label}, ${chassisOpt.label})`}
            title={
              isStudioOpen
                ? "Fechar Estúdio da Vitrola"
                : "Abrir Estúdio da Vitrola (Cores do Disco, Vitrola, LEDs e Metal)"
            }
            className={`h-7 pl-1.5 pr-2.5 rounded-full flex items-center gap-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
              isStudioOpen
                ? "bg-white/[0.16] text-white"
                : isCustomized
                ? "bg-white/[0.07] text-white hover:bg-white/[0.13]"
                : "text-[#c7cde0] hover:text-white hover:bg-white/[0.09]"
            }`}
          >
            <span
              aria-hidden="true"
              style={{ background: discOpt.previewBg }}
              className="w-4 h-4 rounded-full border border-white/30 relative flex items-center justify-center shrink-0 shadow-sm"
            >
              <span
                style={{
                  backgroundColor: "var(--vinyl-led)",
                  boxShadow: "0 0 5px var(--vinyl-led-glow)",
                }}
                className="w-1.5 h-1.5 rounded-full"
              />
            </span>
            <SlidersHorizontal className="w-3 h-3 opacity-85" />
            <span className="hidden sm:inline">Estúdio</span>
          </button>

          <div className="w-px h-4 bg-white/[0.09] mx-0.5" aria-hidden="true" />

          {/* Toggles Ambientes Rápidos (Letra 1-Linha & Relógio) */}
          <button
            type="button"
            onClick={toggleLyricWhisper}
            aria-pressed={lyricWhisperEnabled}
            aria-label="Sussurro de letra no modo vinil"
            title={
              lyricWhisperEnabled
                ? "Ocultar Sussurro de Letra (1 linha)"
                : "Exibir Sussurro de Letra Sincronizada (1 linha)"
            }
            style={
              lyricWhisperEnabled
                ? {
                    backgroundColor: "var(--vinyl-led-subtle)",
                    borderColor: "var(--vinyl-led-border)",
                    color: "var(--vinyl-led-text)",
                  }
                : undefined
            }
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              lyricWhisperEnabled
                ? ""
                : "border-transparent text-[#9ca3ba] hover:text-white hover:bg-white/10"
            }`}
          >
            <Mic2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleAmbientClock}
            aria-pressed={ambientClockEnabled}
            aria-label="Alternar relógio ambiente"
            title={ambientClockEnabled ? "Ocultar Relógio Ambiente" : "Exibir Relógio Ambiente"}
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              ambientClockEnabled
                ? "bg-white/[0.11] border-white/15 text-white"
                : "border-transparent text-[#9ca3ba] hover:text-white hover:bg-white/10"
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-white/[0.09] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-pressed={isFullscreen}
            aria-label={isFullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}
            title={isFullscreen ? "Sair da Tela Cheia (F11 ou Esc)" : "Tela Cheia (F11)"}
            style={
              isFullscreen
                ? {
                    backgroundColor: "var(--vinyl-led-subtle)",
                    borderColor: "var(--vinyl-led-border)",
                    color: "var(--vinyl-led-text)",
                  }
                : undefined
            }
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
              isFullscreen
                ? ""
                : "border-transparent text-[#9ca3ba] hover:text-white hover:bg-white/10"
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
            className="w-7 h-7 rounded-full border border-transparent text-[#9ca3ba] hover:text-white hover:bg-rose-500/20 hover:border-rose-400/30 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>

          {/* PAINEL CONTEXTUAL UNIFICADO — ESTÚDIO DE PERSONALIZAÇÃO DA VITROLA */}
          {isStudioOpen && (
            <div
              role="menu"
              data-testid="vinyl-customizer-studio"
              onMouseLeave={clearHoverPreviews}
              className="absolute right-0 top-11 z-40 w-[340px] sm:w-[396px] rounded-2xl bg-[#0e111a]/96 backdrop-blur-2xl border border-white/[0.11] shadow-[0_28px_80px_rgba(0,0,0,0.9)] p-3.5 animate-modal-in"
            >
              {/* Cabeçalho com Miniatura Ao Vivo da Vitrola Completa */}
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/[0.07]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    aria-hidden="true"
                    style={{
                      background: chassisOpt.previewSurface,
                      borderColor: chassisOpt.previewBorder,
                      boxShadow: chassisOpt.previewSideAccent
                        ? `inset 3px 0 0 ${chassisOpt.previewSideAccent}, inset -3px 0 0 ${chassisOpt.previewSideAccent}`
                        : undefined,
                    }}
                    className="w-12 h-8 rounded-lg border shrink-0 flex items-center justify-between px-1.5"
                  >
                    <span
                      style={{ background: discOpt.previewBg }}
                      className="w-5 h-5 rounded-full border border-white/20 flex items-center justify-center"
                    >
                      <span
                        style={{ backgroundColor: "var(--vinyl-led)" }}
                        className="w-1.5 h-1.5 rounded-full"
                      />
                    </span>
                    <span className="flex flex-col gap-1 items-end">
                      <span className="w-3 h-1.5 rounded-[2px] bg-[#07090d] border border-white/10" />
                      <span
                        style={{ backgroundColor: "var(--vinyl-led)" }}
                        className="w-2.5 h-[2px] rounded-full"
                      />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-tight">
                      Estúdio da Vitrola
                    </p>
                    <p className="text-[10px] text-[#7f869e] truncate">
                      {discOpt.shortLabel} • {chassisOpt.shortLabel}
                    </p>
                  </div>
                </div>

                {isCustomized && (
                  <button
                    type="button"
                    onClick={resetVinylCustomization}
                    title="Restaurar visual padrão Alumínio Escuro"
                    className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.09] text-[10px] font-semibold text-[#b6bdd3] hover:text-white flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Padrão</span>
                  </button>
                )}
              </div>

              {/* SEÇÃO 1: Cor dos LEDs & Visor (9 Cores com Prévia no Hover) */}
              <div className="mb-3">
                <div className="flex items-center justify-between mb-1.5 px-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#b6bdd3]">
                    Iluminação LED &amp; Visor
                  </span>
                  <span className="text-[10px] font-mono text-[#7c839c]">
                    {VINYL_LED_COLORS.find((c) => c.id === activeLedColor)?.label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 bg-white/[0.02] p-1.5 rounded-xl border border-white/[0.05]">
                  {VINYL_LED_COLORS.map((c) => {
                    const selected = ledColor === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        aria-label={`LED ${c.label}`}
                        title={`Cor dos LEDs: ${c.label}`}
                        onMouseEnter={() => setPreviewLed(c.id)}
                        onMouseLeave={() => setPreviewLed(null)}
                        onClick={() => {
                          setPreviewLed(null);
                          SettingsService.updateSetting("vinylLedColor", c.id);
                        }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                          selected
                            ? "scale-110 ring-2 ring-white/80 bg-white/[0.08]"
                            : "hover:scale-110 opacity-85 hover:opacity-100"
                        }`}
                      >
                        <span
                          style={{
                            background: c.swatch,
                            boxShadow: selected ? `0 0 8px ${c.glow}` : undefined,
                          }}
                          className="w-4 h-4 rounded-full border border-black/40"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SEÇÃO 2: Acabamento Metálico do Braço & Botão de Volume */}
              <div className="mb-3">
                <div className="flex items-center justify-between mb-1.5 px-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#b6bdd3]">
                    Metal do Braço &amp; Volume
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {VINYL_TONEARM_FINISHES.map((m) => {
                    const selected = tonearmFinish === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onMouseEnter={() => setPreviewTonearm(m.id)}
                        onMouseLeave={() => setPreviewTonearm(null)}
                        onClick={() => {
                          setPreviewTonearm(null);
                          SettingsService.updateSetting("vinylTonearmFinish", m.id);
                        }}
                        className={`px-2 py-1.5 rounded-xl border text-[10px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                          selected
                            ? "bg-white/[0.11] border-white/30 text-white"
                            : "bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.06] text-[#9ca3ba] hover:text-white"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          style={{ background: m.swatch }}
                          className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                        />
                        <span className="truncate">{m.label.split(" ")[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* SEÇÃO 3: Abas Visuais [ Disco (12) | Vitrola (9) ] */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#080a10] border border-white/[0.06] mb-2.5">
                <button
                  type="button"
                  data-testid="vinyl-studio-tab-disc"
                  onClick={() => setStudioTab("disc")}
                  className={`h-7 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    studioTab === "disc"
                      ? "bg-white/[0.13] text-white shadow-sm"
                      : "text-[#858da8] hover:text-white"
                  }`}
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  <span>Disco ({VINYL_DISC_FINISHES.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="vinyl-studio-tab-chassis"
                  onClick={() => setStudioTab("chassis")}
                  className={`h-7 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    studioTab === "chassis"
                      ? "bg-white/[0.13] text-white shadow-sm"
                      : "text-[#858da8] hover:text-white"
                  }`}
                >
                  <span>Vitrola ({VINYL_CHASSIS_FINISHES.length})</span>
                </button>
              </div>

              <div className="relative">
              {studioTab === "disc" ? (
                <div
                  data-testid="vinyl-disc-menu"
                  className="grid grid-cols-2 gap-1.5 max-h-[236px] overflow-y-auto pr-0.5 pb-4"
                >
                  {VINYL_DISC_FINISHES.map((opt) => {
                    const isActive = discFinish === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onMouseEnter={() => setPreviewDisc(opt.id)}
                        onMouseLeave={() => setPreviewDisc(null)}
                        onClick={() => {
                          setPreviewDisc(null);
                          SettingsService.updateSetting("vinylDiscFinish", opt.id);
                        }}
                        className={`p-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                          isActive
                            ? "bg-white/[0.1] border-white/30 text-white"
                            : "bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.05] text-[#c7cde0]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          style={{ background: opt.previewBg }}
                          className="w-8 h-8 rounded-full shrink-0 border border-white/15 shadow-inner relative overflow-hidden flex items-center justify-center"
                        >
                          {opt.id === "picture" && artworkUrl && (
                            <img
                              src={artworkUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 w-full h-full object-cover opacity-85"
                            />
                          )}
                          <span
                            style={{ background: opt.previewCenterBg }}
                            className="relative z-10 w-2.5 h-2.5 rounded-full border border-black/70"
                          />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-white truncate">
                              {opt.shortLabel}
                            </span>
                            {isActive && (
                              <Check
                                style={{ color: "var(--vinyl-led-text)" }}
                                className="w-3 h-3 shrink-0"
                              />
                            )}
                          </div>
                          <p className="text-[9px] text-[#7f869e] truncate mt-0.5">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  data-testid="vinyl-chassis-menu"
                  className="grid grid-cols-2 gap-1.5 max-h-[236px] overflow-y-auto pr-0.5 pb-4"
                >
                  {VINYL_CHASSIS_FINISHES.map((opt) => {
                    const isActive = chassisFinish === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        onMouseEnter={() => setPreviewChassis(opt.id)}
                        onMouseLeave={() => setPreviewChassis(null)}
                        onClick={() => {
                          setPreviewChassis(null);
                          SettingsService.updateSetting("vinylChassisFinish", opt.id);
                        }}
                        className={`p-2 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                          isActive
                            ? "bg-white/[0.1] border-white/30 text-white"
                            : "bg-white/[0.02] hover:bg-white/[0.06] border-white/[0.05] text-[#c7cde0]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          style={{
                            background: opt.previewSurface,
                            borderColor: opt.previewBorder,
                            boxShadow: opt.previewSideAccent
                              ? `inset 3px 0 0 ${opt.previewSideAccent}, inset -3px 0 0 ${opt.previewSideAccent}`
                              : undefined,
                          }}
                          className="w-10 h-7 rounded-md shrink-0 border relative flex items-center justify-start pl-1"
                        >
                          <span className="w-4 h-4 rounded-full bg-[#090b10] border border-white/15 flex items-center justify-center">
                            <span
                              style={{ backgroundColor: "var(--vinyl-led)" }}
                              className="w-1.5 h-1.5 rounded-full"
                            />
                          </span>
                          <span className="w-1.5 h-3.5 rounded-[2px] bg-[#080a0f]/80 border border-white/15 ml-auto mr-1" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-white truncate">
                              {opt.shortLabel}
                            </span>
                            {isActive && (
                              <Check
                                style={{ color: "var(--vinyl-led-text)" }}
                                className="w-3 h-3 shrink-0"
                              />
                            )}
                          </div>
                          <p className="text-[9px] text-[#7f869e] truncate mt-0.5">{opt.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#0e111a] via-[#0e111a]/80 to-transparent"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================================
          GABINETE WIDESCREEN CONCEITO A — VITROLA HI-FI 2D DE ALTA PRECISÃO
         ======================================================================== */}
      <div
        data-testid="vinyl-chassis"
        data-chassis-finish={activeChassisFinish}
        className={`relative z-10 w-full max-w-[1360px] 2xl:max-w-[1460px] rounded-[20px] border transition-colors duration-300 overflow-hidden ${chassisOpt.chassisClasses}`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_404px] xl:grid-cols-[1fr_436px] 2xl:grid-cols-[1fr_458px] lg:min-h-[min(78vh,740px)]">
          {/* MÓDULO ESQUERDO: Placa Serigrafada + Prato LP Monumental + Braço Usinado */}
          <div
            className={`relative p-5 sm:p-6 lg:p-8 flex flex-col items-center justify-center lg:border-r ${chassisOpt.dividerClasses}`}
          >
            <HardwareCornerScrew className="top-3.5 left-3.5" />
            <HardwareCornerScrew className="top-3.5 right-3.5" />
            <HardwareCornerScrew className="bottom-3.5 left-3.5" />
            <HardwareCornerScrew className="bottom-3.5 right-3.5" />

            {/* Serigrafia Industrial Superior Esquerda em Português */}
            <div className="w-full lg:absolute lg:top-7 lg:left-8 lg:w-auto mb-2 lg:mb-0 pointer-events-none z-10">
              <p
                className={`text-sm sm:text-base font-extrabold tracking-[0.18em] leading-none ${chassisOpt.titleTextClass}`}
              >
                TETPLAYER
              </p>
              <p
                className={`mt-1.5 text-[9.5px] font-mono uppercase tracking-[0.16em] leading-relaxed ${chassisOpt.subTextClass}`}
              >
                MODELO TP-01 // TRAÇÃO DIRETA
              </p>
              <div
                className={`mt-0.5 flex items-center gap-1.5 text-[9.5px] font-mono uppercase tracking-[0.16em] ${chassisOpt.subTextClass}`}
              >
                <span
                  style={
                    isPlaying
                      ? {
                          backgroundColor: "var(--vinyl-led)",
                          boxShadow: "0 0 8px var(--vinyl-led-glow)",
                        }
                      : undefined
                  }
                  className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                    isPlaying ? "" : "bg-black/45 border border-white/15"
                  }`}
                />
                <span>{isPlaying ? "33,3 RPM TRAVADO" : "EM ESPERA"}</span>
              </div>
            </div>

            {/* Palco do Prato LP + Marcações Angulares `33 — || — 45` + Braço 2D */}
            <div className="relative w-[min(56vh,84vw,470px)] h-[min(56vh,84vw,470px)] lg:w-[min(68vh,52vw,630px)] lg:h-[min(68vh,52vw,630px)] flex items-center justify-center">
              <svg
                viewBox="0 0 440 440"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
              >
                <circle
                  cx="206"
                  cy="220"
                  r="198"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.14"
                  strokeWidth="0.9"
                  className={chassisOpt.subTextClass}
                />
                <circle
                  cx="206"
                  cy="220"
                  r="193"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.28"
                  strokeWidth="3"
                  strokeDasharray="1.2 4.8"
                  pathLength={360}
                  className={chassisOpt.subTextClass}
                />
                <text
                  x="294"
                  y="394"
                  fontSize="8.5"
                  fontFamily="monospace"
                  letterSpacing="1.6"
                  fill="currentColor"
                  className={chassisOpt.subTextClass}
                  transform="rotate(-32 294 394)"
                >
                  33 ── || ── 45
                </text>
              </svg>

              {/* Cavidade circular recuada do prato */}
              <div
                ref={platterRef}
                data-testid="vinyl-platter-well"
                className={`relative w-[88%] h-[88%] mr-6 sm:mr-7 rounded-full bg-[#080a0f] p-[8px] border border-white/[0.08] shadow-[inset_0_6px_20px_rgba(0,0,0,0.95),0_2px_0_rgba(255,255,255,0.06)] flex items-center justify-center ${
                  isSwappingDisc ? "animate-vinyl-swap" : ""
                }`}
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-[3px] rounded-full border border-white/[0.07] pointer-events-none"
                />

                {/* Rotor do Disco LP 2D */}
                <div
                  ref={vinylRotorRef}
                  data-testid="vinyl-interactive-disc"
                  data-disc-finish={activeDiscFinish}
                  onPointerDown={handleDiscPointerDown}
                  onPointerMove={handleDiscPointerMove}
                  onPointerUp={handleDiscPointerUp}
                  onPointerCancel={handleDiscPointerCancel}
                  onDragStart={(e) => e.preventDefault()}
                  title="Clique para tocar/pausar, gire o disco ou use o scroll para avançar/voltar"
                  style={{
                    background: getDiscBackgroundStyle(activeDiscFinish),
                  }}
                  className="relative w-full h-full rounded-full overflow-hidden cursor-grab active:cursor-grabbing touch-none will-change-transform shadow-[0_10px_28px_rgba(0,0,0,0.82)]"
                >
                  {activeDiscFinish === "picture" && artworkUrl && (
                    <img
                      src={artworkUrl}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={(e) => handleArtworkError(e, currentTrack?.id)}
                      className="absolute inset-0 w-full h-full object-cover opacity-80 pointer-events-none"
                    />
                  )}

                  {/* Microssulcos concêntricos 2D */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-[3.5%] rounded-full opacity-50 pointer-events-none"
                    style={{
                      background:
                        "repeating-radial-gradient(circle at center, rgba(255,255,255,0.068) 0px, rgba(255,255,255,0.068) 1px, transparent 1.5px, transparent 3.4px)",
                    }}
                  />

                  {/* Selo Central Minimalista */}
                  <div className="absolute inset-[30%] rounded-full overflow-hidden border-[3px] border-[#0b0d13] shadow-[0_0_0_1px_rgba(255,255,255,0.16)] bg-[#171a26]">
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
                      className="absolute inset-[14%] rounded-full border border-black/35 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] pointer-events-none"
                    />
                  </div>

                  {/* Pino Central Metálico Usinado */}
                  <div
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-gradient-to-br from-zinc-100 via-zinc-400 to-zinc-700 border border-black/80 flex items-center justify-center pointer-events-none shadow-sm"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-[#090b10]" />
                  </div>
                </div>

                {/* Reflexo Especular Anisotrópico Estático de Estúdio */}
                <div
                  aria-hidden="true"
                  className="absolute inset-[8px] rounded-full pointer-events-none mix-blend-screen opacity-80"
                  style={{
                    background:
                      "conic-gradient(from 32deg at 50% 50%, transparent 0deg, rgba(255,255,255,0.16) 20deg, rgba(255,255,255,0.03) 42deg, transparent 84deg, transparent 180deg, rgba(255,255,255,0.14) 202deg, rgba(255,255,255,0.03) 224deg, transparent 266deg, transparent 360deg)",
                  }}
                />
              </div>

              {/* Braço Vetorial 2D sincronizado ao progresso real da música */}
              <VinylTonearm
                isPlaying={isPlaying}
                isLifted={isSwappingDisc}
                fallbackDuration={currentTrack?.duration_seconds}
                previewTime={scrubPreviewTime}
                tonearmFinish={activeTonearmFinish}
              />

              {/* Indicador flutuante de posição ao girar o disco */}
              {scrubPreviewTime !== null && (
                <div
                  data-testid="vinyl-scrub-cue-badge"
                  style={{ borderColor: "var(--vinyl-led-border)" }}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-1 rounded-full bg-[#0d1018]/94 border text-[11px] font-mono font-bold tracking-wider text-white shadow-xl pointer-events-none"
                >
                  POS {formatTime(scrubPreviewTime)}
                </div>
              )}
            </div>
          </div>

          {/* MÓDULO DIREITO: Console Equilibrado (Visor LED Expandido + Controles Táteis Limpos) */}
          <div className="relative p-5 sm:p-6 lg:p-7 flex flex-col gap-5">
            <HardwareCornerScrew className="top-3.5 left-3.5 hidden lg:flex" />
            <HardwareCornerScrew className="top-3.5 right-3.5" />
            <HardwareCornerScrew className="bottom-3.5 left-3.5 hidden lg:flex" />
            <HardwareCornerScrew className="bottom-3.5 right-3.5" />

            {/* ZONA 1 (Expandida): Visor de Vidro Escuro LED ocupando toda a área útil superior */}
            <div className="flex-1 flex flex-col p-1.5 rounded-2xl bg-[#07080c] border border-black/80 shadow-[inset_0_3px_10px_rgba(0,0,0,0.96),0_1px_0_rgba(255,255,255,0.1)]">
              <div className="relative flex-1 rounded-[11px] bg-gradient-to-b from-[#0e1118] via-[#0a0c12] to-[#080a0f] border border-white/[0.06] p-5 flex flex-col justify-between gap-4 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="absolute -top-12 -right-12 w-48 h-48 bg-gradient-to-br from-white/[0.05] to-transparent rotate-12 pointer-events-none"
                />

                {/* Parte Superior do Visor: Status + Título + Artista + Progresso + VU */}
                <div>
                  <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-[0.18em] text-[#5e657d] mb-2.5">
                    <span>FAIXA ATUAL</span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        style={
                          isPlaying
                            ? {
                                backgroundColor: "var(--vinyl-led)",
                                boxShadow: "0 0 7px var(--vinyl-led-glow)",
                              }
                            : undefined
                        }
                        className={`w-1.5 h-1.5 rounded-full ${isPlaying ? "" : "bg-white/20"}`}
                      />
                      <span
                        style={isPlaying ? { color: "var(--vinyl-led-text)" } : undefined}
                        className={isPlaying ? "font-semibold" : ""}
                      >
                        {scrubPreviewTime !== null
                          ? "PONTO"
                          : isPlaying
                          ? "TOCANDO"
                          : "PAUSADO"}
                      </span>
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-[22px] font-extrabold text-white tracking-tight leading-snug line-clamp-2">
                    {currentTrack?.title || "Nenhuma faixa selecionada"}
                  </h2>

                  <div className="mt-1.5 flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
                    <span
                      style={{ color: "var(--vinyl-led-text)" }}
                      className="font-semibold truncate"
                    >
                      {currentTrack?.artist || "TetPlayer"}
                    </span>
                    {currentTrack?.album && (
                      <>
                        <span className="text-[#4a5066] shrink-0" aria-hidden="true">
                          •
                        </span>
                        <span className="text-xs text-[#78809a] truncate">
                          {currentTrack.album}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Cronômetro + Trilha Luminosa LED */}
                  <VinylTimeDisplay
                    fallbackDuration={currentTrack?.duration_seconds}
                    previewTime={scrubPreviewTime}
                    onSeek={handleSeekTo}
                  />

                  {/* VU Estéreo Segmentado E/D com escala dB */}
                  <VinylLedVuMeter isPlaying={isPlaying} reducedMotion={reducedMotion} />
                </div>

                {/* Parte Inferior do Visor: Fila "A SEGUIR" (até 3 próximas faixas clicáveis) */}
                <div className="pt-3.5 border-t border-white/[0.07]">
                  <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-[0.18em] text-[#5e657d] mb-2">
                    <span>A SEGUIR</span>
                    {upcomingTracks.length > 0 && (
                      <span>{upcomingTracks.length} NA FILA</span>
                    )}
                  </div>

                  {upcomingTracks.length > 0 ? (
                    <div className="flex flex-col gap-1">
                      {upcomingTracks.slice(0, 3).map((nextItem, idx) => (
                        <button
                          key={`${nextItem.id}-${idx}`}
                          type="button"
                          data-testid={idx === 0 ? "vinyl-up-next-peek" : undefined}
                          onClick={() => {
                            if (idx === 0) {
                              handleNextTrack();
                            } else if (handlePlayFromQueue) {
                              handlePlayFromQueue(currentQueueIndex + 1 + idx);
                            }
                          }}
                          title={`Tocar: ${nextItem.title} — ${nextItem.artist}`}
                          className="w-full px-2 py-1.5 -mx-2 rounded-lg hover:bg-white/[0.05] flex items-center justify-between gap-2.5 text-left group transition-colors cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 flex items-center gap-2.5">
                            <span
                              style={idx === 0 ? { color: "var(--vinyl-led-text)" } : undefined}
                              className={`text-[10px] font-mono shrink-0 ${
                                idx === 0 ? "font-bold" : "text-[#545c74]"
                              }`}
                            >
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs truncate transition-colors ${
                                  idx === 0
                                    ? "text-[#e5e9f5] font-semibold group-hover:text-white"
                                    : "text-[#9ca3ba] font-medium group-hover:text-white"
                                }`}
                              >
                                {nextItem.title}
                              </p>
                              <p className="text-[10px] text-[#666e88] truncate">
                                {nextItem.artist}
                              </p>
                            </div>
                          </div>
                          <SkipForward className="w-3 h-3 text-[#545c74] group-hover:text-white shrink-0 transition-colors" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#545c74] py-1">
                      FIM DO LADO A
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* BLOCO INFERIOR COMPACTO: Potenciômetro Fixo + Chaves Circulares (Somente Ícones) + Transporte Limpo */}
            <div className="flex flex-col gap-5 shrink-0">
              {/* ZONA 2: Potenciômetro Giratório Circular + 3 Chaves Circulares Somente Ícones */}
              <div className="flex items-center justify-between gap-3 px-1">
                <VinylRotaryVolumeKnob
                  volume={volume}
                  isMuted={isMuted}
                  tonearmFinish={activeTonearmFinish}
                  subTextClass={chassisOpt.subTextClass}
                  onChangeVolume={setVolume}
                  onToggleMute={toggleMute}
                  onInteract={revealHud}
                />

                {/* Trio de Chaves Circulares Limpas (somente ícone + LED superior + tooltip no hover) */}
                <div className="flex items-center gap-3.5 pr-1">
                  {/* Aleatório */}
                  <div className="flex flex-col items-center gap-2">
                    <span
                      aria-hidden="true"
                      style={
                        isShuffle
                          ? {
                              backgroundColor: "var(--vinyl-led)",
                              boxShadow: "0 0 8px var(--vinyl-led-glow)",
                            }
                          : undefined
                      }
                      className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                        isShuffle ? "" : "bg-black/55 border border-white/[0.12]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={toggleShuffle}
                      aria-pressed={isShuffle}
                      aria-label="Modo aleatório"
                      title={isShuffle ? "Desativar Aleatório (S)" : "Ativar Aleatório (S)"}
                      style={
                        isShuffle
                          ? {
                              color: "var(--vinyl-led-text)",
                              borderColor: "var(--vinyl-led-border)",
                            }
                          : undefined
                      }
                      className={`w-11 h-11 rounded-full border shadow-[0_4px_10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-[1.5px] flex items-center justify-center transition-[transform,color,border-color] cursor-pointer ${chassisOpt.keyClasses}`}
                    >
                      <Shuffle className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Repetir */}
                  <div className="flex flex-col items-center gap-2">
                    <span
                      aria-hidden="true"
                      style={
                        repeatMode !== "off"
                          ? {
                              backgroundColor: "var(--vinyl-led)",
                              boxShadow: "0 0 8px var(--vinyl-led-glow)",
                            }
                          : undefined
                      }
                      className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                        repeatMode !== "off" ? "" : "bg-black/55 border border-white/[0.12]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={cycleRepeatMode}
                      aria-pressed={repeatMode !== "off"}
                      aria-label="Modo repetição"
                      title={
                        repeatMode === "one"
                          ? "Repetindo Faixa Atual (R)"
                          : repeatMode === "all"
                          ? "Repetindo Fila (R)"
                          : "Ativar Repetição (R)"
                      }
                      style={
                        repeatMode !== "off"
                          ? {
                              color: "var(--vinyl-led-text)",
                              borderColor: "var(--vinyl-led-border)",
                            }
                          : undefined
                      }
                      className={`w-11 h-11 rounded-full border shadow-[0_4px_10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-[1.5px] flex items-center justify-center transition-[transform,color,border-color] cursor-pointer ${chassisOpt.keyClasses}`}
                    >
                      {repeatMode === "one" ? (
                        <Repeat1 className="w-4 h-4" />
                      ) : (
                        <Repeat className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  {/* Curtir */}
                  <div className="flex flex-col items-center gap-2">
                    <span
                      aria-hidden="true"
                      style={
                        isLiked
                          ? {
                              backgroundColor: "var(--vinyl-led)",
                              boxShadow: "0 0 8px var(--vinyl-led-glow)",
                            }
                          : undefined
                      }
                      className={`w-1.5 h-1.5 rounded-full transition-colors duration-200 ${
                        isLiked ? "" : "bg-black/55 border border-white/[0.12]"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => toggleLike()}
                      disabled={!currentTrack}
                      aria-pressed={isLiked}
                      aria-label={isLiked ? "Remover das curtidas" : "Curtir faixa"}
                      title={
                        isLiked
                          ? "Remover das Músicas Curtidas"
                          : "Adicionar às Músicas Curtidas"
                      }
                      style={
                        isLiked
                          ? {
                              color: "var(--vinyl-led-text)",
                              borderColor: "var(--vinyl-led-border)",
                            }
                          : undefined
                      }
                      className={`w-11 h-11 rounded-full border shadow-[0_4px_10px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] active:translate-y-[1.5px] flex items-center justify-center transition-[transform,color,border-color] cursor-pointer disabled:opacity-40 ${chassisOpt.keyClasses}`}
                    >
                      <Heart className={`w-4 h-4 ${isLiked ? "fill-current" : ""}`} />
                    </button>
                  </div>
                </div>
              </div>

              {/* ZONA 3: Teclas de Transporte Limpas (Somente Ícones, Sem Linhas Internas, Sem Palavras) */}
              <div className="p-2 rounded-2xl bg-[#06080c] border border-black/85 shadow-[inset_0_4px_12px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.09)]">
                <div className="grid grid-cols-[1fr_1.85fr_1fr] gap-2.5">
                  <button
                    type="button"
                    onClick={handlePrevTrack}
                    aria-label="Faixa anterior"
                    title="Faixa Anterior"
                    className={`h-14 rounded-xl border shadow-[0_4px_0_#040508,0_6px_12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.2)] active:translate-y-[2.5px] active:shadow-[0_1.5px_0_#040508,inset_0_2px_6px_rgba(0,0,0,0.7)] flex items-center justify-center transition-[transform,color] duration-100 cursor-pointer ${chassisOpt.keyClasses}`}
                  >
                    <SkipBack className="w-5 h-5 fill-current" />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? "Pausar reprodução" : "Iniciar reprodução"}
                    title={isPlaying ? "Pausar (Espaço)" : "Tocar (Espaço)"}
                    style={
                      isPlaying
                        ? {
                            borderColor: "var(--vinyl-led-border)",
                          }
                        : undefined
                    }
                    className={`relative h-14 rounded-xl border shadow-[0_4px_0_#040508,0_6px_14px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.22)] active:translate-y-[2.5px] active:shadow-[0_1.5px_0_#040508,inset_0_2px_6px_rgba(0,0,0,0.7)] text-white flex items-center justify-center transition-[transform,border-color] duration-100 cursor-pointer overflow-hidden ${chassisOpt.keyClasses}`}
                  >
                    {/* Filete LED horizontal minimalista no topo da tecla principal */}
                    <span
                      aria-hidden="true"
                      style={
                        isPlaying
                          ? {
                              backgroundColor: "var(--vinyl-led)",
                              boxShadow: "0 0 12px var(--vinyl-led-glow)",
                            }
                          : undefined
                      }
                      className={`absolute top-2 inset-x-8 h-[3px] rounded-full transition-colors duration-300 ${
                        isPlaying ? "" : "bg-white/[0.12]"
                      }`}
                    />
                    {isPlaying ? (
                      <Pause
                        style={{ color: "var(--vinyl-led-text)" }}
                        className="w-5 h-5 fill-current mt-1"
                      />
                    ) : (
                      <Play className="w-5 h-5 fill-current ml-0.5 mt-1" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNextTrack}
                    aria-label="Próxima faixa"
                    title="Próxima Faixa"
                    className={`h-14 rounded-xl border shadow-[0_4px_0_#040508,0_6px_12px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.2)] active:translate-y-[2.5px] active:shadow-[0_1.5px_0_#040508,inset_0_2px_6px_rgba(0,0,0,0.7)] flex items-center justify-center transition-[transform,color] duration-100 cursor-pointer ${chassisOpt.keyClasses}`}
                  >
                    <SkipForward className="w-5 h-5 fill-current" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sussurro de Letra Sincronizada de 1 Linha na Base (Item 2.11 — opcional) */}
      {lyricWhisperEnabled && (
        <VinylLyricWhisper track={currentTrack} romajiEnabled={romajiEnabled} />
      )}
    </div>
  );
}
