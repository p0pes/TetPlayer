import { useEffect, useRef, useState } from "react";
import {
  PanelLeft,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SHORTCUT_OSD_EVENT, ShortcutOsdPayload } from "../../services/osd";

const OSD_DURATION_MS = 1100;

export function ShortcutOsd() {
  const [payload, setPayload] = useState<ShortcutOsdPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const hideTimerRef = useRef<number | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onOsd = (event: Event) => {
      const detail = (event as CustomEvent<ShortcutOsdPayload>).detail;
      if (!detail) return;

      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);

      setPayload(detail);
      setVisible(true);

      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        hideTimerRef.current = null;
        clearTimerRef.current = window.setTimeout(() => {
          setPayload(null);
          clearTimerRef.current = null;
        }, 180);
      }, OSD_DURATION_MS);
    };

    window.addEventListener(SHORTCUT_OSD_EVENT, onOsd);
    return () => {
      window.removeEventListener(SHORTCUT_OSD_EVENT, onOsd);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  if (!payload) return null;

  const renderIcon = () => {
    const cls = "w-4 h-4 text-[var(--accent-text)] shrink-0";
    switch (payload.icon) {
      case "mute":
        return <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />;
      case "volume":
        return <Volume2 className={cls} />;
      case "shuffle":
        return <Shuffle className={cls} />;
      case "repeat-one":
        return <Repeat1 className={cls} />;
      case "repeat":
        return <Repeat className={cls} />;
      case "play":
        return <Play className={cls} />;
      case "pause":
        return <Pause className={cls} />;
      case "sidebar":
      default:
        return <PanelLeft className={cls} />;
    }
  };

  return (
    <div
      data-testid="shortcut-micro-osd"
      aria-live="polite"
      className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[82] pointer-events-none select-none transition-[opacity,transform] duration-150 ease-out will-change-[opacity,transform] ${
        visible ? "opacity-100 scale-100 translate-y-0" : "opacity-0 scale-95 translate-y-1"
      }`}
    >
      <div className="px-3.5 py-2 rounded-full bg-[#10131d]/88 backdrop-blur-xl border border-white/[0.10] shadow-[0_14px_34px_rgba(0,0,0,0.72)] flex items-center gap-2.5">
        {renderIcon()}
        <span className="text-xs font-semibold text-white whitespace-nowrap">{payload.label}</span>
        {payload.badge && (
          <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-mono font-bold text-[var(--accent-text)]">
            {payload.badge}
          </span>
        )}
      </div>
    </div>
  );
}
