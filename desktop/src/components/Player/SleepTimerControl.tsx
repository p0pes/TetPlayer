import React, { useState, useEffect, useRef } from "react";
import { Moon, Check, X } from "lucide-react";
import { SleepTimerMode } from "../../types";

interface SleepTimerControlProps {
  mode: SleepTimerMode;
  endAt: number | null;
  disabled?: boolean;
  onStart: (option: number | "end_of_track") => void;
  onCancel: () => void;
}

const SLEEP_PRESETS = [15, 30, 45, 60] as const;

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export const SleepTimerControl = React.memo(function SleepTimerControl({
  mode,
  endAt,
  disabled = false,
  onStart,
  onCancel,
}: SleepTimerControlProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  // Tick local de 1s apenas quando o temporizador por minutos está ativo (zero re-render no PlayerContext/PlayerBar)
  useEffect(() => {
    if (mode !== "minutes" || endAt === null) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, endAt]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen]);

  const isActive = mode !== "off";
  const remainingLabel =
    mode === "end_of_track"
      ? "Fim"
      : mode === "minutes" && endAt !== null
      ? formatRemaining(endAt - nowMs)
      : null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled && !isActive}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Temporizador de suspensão"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-pressed={isActive}
        title={
          isActive
            ? `Temporizador ativo (${mode === "end_of_track" ? "Fim da música atual" : remainingLabel})`
            : "Temporizador de Suspensão"
        }
        className={`flex items-center gap-1 px-1.5 sm:px-2 py-1.5 sm:py-2 rounded-lg transition-colors cursor-pointer relative disabled:opacity-30 shrink-0 ${
          isActive || isOpen
            ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)]"
            : "text-[#8c91a4] hover:text-white hover:bg-[#1a1d28] border border-transparent"
        }`}
      >
        <Moon className="w-4 h-4 shrink-0" />
        {remainingLabel && (
          <span className="text-[10px] font-mono font-bold leading-none">
            {remainingLabel}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Opções do temporizador de suspensão"
          className="absolute bottom-full right-0 mb-2.5 w-60 bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-2 z-50 animate-modal-in select-none space-y-1"
        >
          <div className="px-2.5 py-1.5 border-b border-white/[0.06] flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9ca2b8] flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Temporizador
            </span>
            {remainingLabel && (
              <span className="text-[10px] font-mono font-bold text-[var(--accent-text)]">
                {remainingLabel}
              </span>
            )}
          </div>

          <div className="space-y-0.5">
            {SLEEP_PRESETS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                role="menuitem"
                onClick={() => {
                  onStart(minutes);
                  setIsOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#c4c8d8] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer text-left"
              >
                <span>{minutes} minutos</span>
                <span className="text-[10px] text-[#63697e]">redução gradual 20s</span>
              </button>
            ))}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onStart("end_of_track");
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                mode === "end_of_track"
                  ? "bg-[var(--accent-subtle)] text-white border border-[var(--accent-border)] font-semibold"
                  : "text-[#c4c8d8] hover:text-white hover:bg-white/[0.06] border border-transparent"
              }`}
            >
              <span>Fim da música atual</span>
              {mode === "end_of_track" && (
                <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
              )}
            </button>
          </div>

          {isActive && (
            <div className="pt-1 border-t border-white/[0.06]">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCancel();
                  setIsOpen(false);
                }}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-rose-300 hover:text-white hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar temporizador</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
