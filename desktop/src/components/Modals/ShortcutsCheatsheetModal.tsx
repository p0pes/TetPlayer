import React, { useEffect, useRef, useState } from "react";
import { Command, SlidersHorizontal, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { useModalAnimation } from "../../hooks/useModalAnimation";
import { SettingsService } from "../../services/settings";
import {
  formatShortcutBinding,
  getEffectiveBinding,
  SHORTCUT_DEFINITIONS,
  ShortcutCategory,
} from "../../services/shortcuts";

interface ShortcutsCheatsheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCustomizeShortcuts?: () => void;
}

const CATEGORY_TITLES: Record<ShortcutCategory, string> = {
  playback: "Reprodução & Áudio",
  drawer: "Fila, Letras & Gaveta",
  navigation: "Navegação & Janela",
};

export const ShortcutsCheatsheetModal: React.FC<ShortcutsCheatsheetModalProps> = ({
  isOpen,
  onClose,
  onCustomizeShortcuts,
}) => {
  const { shouldRender, requestClose, backdropClassName, modalClassName } = useModalAnimation(
    isOpen,
    onClose,
    140
  );
  const [customShortcuts, setCustomShortcuts] = useState<Record<string, string>>(() =>
    SettingsService.getSetting("customShortcuts")
  );
  const backdropMouseDownRef = useRef(false);
  const modalBoxRef = useRef<HTMLDivElement>(null);
  useFocusTrap(isOpen, modalBoxRef);

  useEffect(() => {
    return SettingsService.subscribe((s, key) => {
      if (!key || key === "customShortcuts") {
        setCustomShortcuts(s.customShortcuts || {});
      }
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, requestClose]);

  if (!shouldRender) return null;

  const categories: ShortcutCategory[] = ["playback", "drawer", "navigation"];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Guia rápido de atalhos de teclado"
      data-testid="shortcuts-cheatsheet-modal"
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget) {
          requestClose();
        }
        backdropMouseDownRef.current = false;
      }}
      className={`fixed inset-0 z-[85] flex items-center justify-center p-4 bg-[#05060b]/86 backdrop-blur-xs select-none cursor-pointer ${backdropClassName}`}
    >
      <div
        ref={modalBoxRef}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[86vh] rounded-2xl bg-[#0e1018] border border-[#222738] shadow-2xl flex flex-col overflow-hidden cursor-default ${modalClassName}`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1d2232] flex items-center justify-between gap-3 shrink-0 bg-[#11141f]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center">
              <Command className="w-4 h-4 text-[var(--accent-text)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Guia de Atalhos do TetPlayer</h2>
              <p className="text-[11px] text-[#8c91a4]">
                Pressione <kbd className="px-1.5 py-0.2 rounded bg-white/[0.07] font-mono text-[10px] text-white">?</kbd> a qualquer momento para consultar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onCustomizeShortcuts && (
              <button
                type="button"
                onClick={() => {
                  requestClose();
                  onCustomizeShortcuts();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                <span>Personalizar</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              aria-label="Fechar guia de atalhos"
              className="w-8 h-8 rounded-xl bg-white/[0.04] hover:bg-white/[0.10] text-[#8c91a4] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {categories.map((cat) => {
            const items = SHORTCUT_DEFINITIONS.filter((d) => d.category === cat);
            return (
              <div key={cat}>
                <h3 className="text-[11px] font-bold uppercase tracking-widest text-[var(--accent-text)] mb-2.5">
                  {CATEGORY_TITLES[cat]}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((item) => {
                    const effective = getEffectiveBinding(item.id, customShortcuts);
                    const isCustom = Boolean(
                      customShortcuts?.[item.id] &&
                        customShortcuts[item.id] !== item.defaultBinding
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#141724] border border-[#202534]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{item.label}</p>
                          <p className="text-[10px] text-[#7f869e] truncate">{item.description}</p>
                        </div>
                        <kbd
                          className={`px-2 py-1 rounded-lg font-mono text-[10px] font-bold shrink-0 border ${
                            isCustom
                              ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                              : "bg-[#1e2334] border-[#2e354d] text-white"
                          }`}
                        >
                          {formatShortcutBinding(effective)}
                        </kbd>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="pt-2 border-t border-[#1d2232] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7f869e]">
            <span>Também disponíveis: Alt + ← / → (Histórico), Ctrl + F (Filtrar lista), F11 (Tela Cheia no Vinil).</span>
          </div>
        </div>
      </div>
    </div>
  );
};
