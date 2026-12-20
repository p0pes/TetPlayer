import React, { useState, useEffect, useRef, useCallback } from "react";
import { Headphones, Check, RefreshCw, Speaker } from "lucide-react";
import { nativeAudioEngine } from "../../services/audioEngine";
import { SettingsService } from "../../services/settings";

interface AudioOutputOption {
  deviceId: string;
  label: string;
}

export const AudioOutputControl = React.memo(function AudioOutputControl() {
  const [isOpen, setIsOpen] = useState(false);
  const [devices, setDevices] = useState<AudioOutputOption[]>([]);
  const [selectedId, setSelectedId] = useState<string>(
    () => SettingsService.getSetting("audioOutputDeviceId") || ""
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadDevices = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== "function"
    ) {
      setIsSupported(false);
      setDevices([]);
      return;
    }

    setIsLoading(true);
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const outputs = all
        .filter((d) => d.kind === "audiooutput" && d.deviceId !== "default" && d.deviceId !== "communications")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label?.trim() || `Saída de áudio ${idx + 1}`,
        }));

      // Deduplica por deviceId mantendo ordem do sistema
      const seen = new Set<string>();
      const unique: AudioOutputOption[] = [];
      for (const item of outputs) {
        if (!item.deviceId || seen.has(item.deviceId)) continue;
        seen.add(item.deviceId);
        unique.push(item);
      }
      setDevices(unique);
      setIsSupported(true);
    } catch {
      setDevices([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Acompanha alterações de settings (inclusive Restaurar Padrões; aplicação no AudioEngine ocorre em useYouTubePlayer)
  useEffect(() => {
    return SettingsService.subscribe((next, key) => {
      if (!key || key === "audioOutputDeviceId") {
        setSelectedId(next.audioOutputDeviceId || "");
      }
    });
  }, []);

  // Recarrega dispositivos ao abrir o popover e escuta plugs/unplugs de DAC/fone
  useEffect(() => {
    if (!isOpen) return;
    loadDevices();

    const handleDeviceChange = () => {
      loadDevices();
    };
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

    navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen, loadDevices]);

  const handleSelectDevice = async (deviceId: string, label: string) => {
    setSelectedId(deviceId);
    SettingsService.updateSetting("audioOutputDeviceId", deviceId);
    const applied = await nativeAudioEngine.setOutputDevice(deviceId);
    setIsOpen(false);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("tetplayer:toast", {
          detail: {
            message: applied
              ? `Saída de áudio alterada para: ${label}`
              : `Preferência de saída salva: ${label}`,
          },
        })
      );
    }
  };

  const hasCustomDevice = selectedId !== "";

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Selecionar dispositivo de saída de áudio"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        title="Saída de Áudio (Fone / DAC / Caixas)"
        className={`p-1.5 rounded-lg transition-colors cursor-pointer relative flex items-center justify-center ${
          isOpen || hasCustomDevice
            ? "text-[var(--accent-text)] bg-[var(--accent-subtle)] border border-[var(--accent-border)]"
            : "text-[#8c91a4] hover:text-white hover:bg-[#1a1d28] border border-transparent"
        }`}
      >
        <Headphones className="w-4 h-4 shrink-0" />
        {hasCustomDevice && (
          <span className="w-1 h-1 rounded-full bg-[var(--accent)] absolute bottom-0.5 left-1/2 -translate-x-1/2" />
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Dispositivos de saída de áudio"
          className="absolute bottom-full right-0 mb-2.5 w-64 bg-[#12141f]/95 backdrop-blur-2xl border border-[#272c3f] rounded-2xl shadow-2xl p-2 z-50 animate-modal-in select-none"
        >
          <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/[0.06] mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9ca2b8] flex items-center gap-1.5">
              <Speaker className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              Saída de Áudio
            </span>
            <button
              type="button"
              onClick={loadDevices}
              disabled={isLoading}
              title="Atualizar dispositivos"
              aria-label="Atualizar dispositivos de áudio"
              className="p-1 rounded-md text-[#71778c] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto space-y-0.5">
            <button
              type="button"
              role="menuitemradio"
              aria-checked={selectedId === ""}
              onClick={() => handleSelectDevice("", "Padrão do sistema")}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                selectedId === ""
                  ? "bg-[var(--accent-subtle)] text-white border border-[var(--accent-border)] font-semibold"
                  : "text-[#c4c8d8] hover:text-white hover:bg-white/[0.05] border border-transparent"
              }`}
            >
              <span className="truncate">Padrão do sistema</span>
              {selectedId === "" && (
                <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
              )}
            </button>

            {devices.map((dev) => {
              const active = selectedId === dev.deviceId;
              return (
                <button
                  key={dev.deviceId}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => handleSelectDevice(dev.deviceId, dev.label)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer text-left ${
                    active
                      ? "bg-[var(--accent-subtle)] text-white border border-[var(--accent-border)] font-semibold"
                      : "text-[#c4c8d8] hover:text-white hover:bg-white/[0.05] border border-transparent"
                  }`}
                >
                  <span className="truncate" title={dev.label}>
                    {dev.label}
                  </span>
                  {active && (
                    <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                  )}
                </button>
              );
            })}

            {!isSupported && (
              <p className="px-2.5 py-2 text-[11px] text-[#71778c]">
                Troca de dispositivo indisponível neste ambiente.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
});
