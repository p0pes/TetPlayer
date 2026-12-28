export type ShortcutActionId =
  | "playPause"
  | "prevTrack"
  | "nextTrack"
  | "seekBackward"
  | "seekForward"
  | "volumeUp"
  | "volumeDown"
  | "toggleMute"
  | "toggleShuffle"
  | "cycleRepeat"
  | "toggleQueue"
  | "toggleLyrics"
  | "toggleDrawer"
  | "toggleMiniPlayer"
  | "toggleSidebar"
  | "openCommandPalette"
  | "openSettings"
  | "openShortcutsHelp";

export type ShortcutCategory = "playback" | "drawer" | "navigation";

export interface ShortcutDefinition {
  id: ShortcutActionId;
  label: string;
  description: string;
  category: ShortcutCategory;
  defaultBinding: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  {
    id: "playPause",
    label: "Reproduzir / Pausar",
    description: "Inicia ou pausa a faixa atual",
    category: "playback",
    defaultBinding: "Space",
  },
  {
    id: "prevTrack",
    label: "Faixa Anterior",
    description: "Volta ao início ou toca a música anterior",
    category: "playback",
    defaultBinding: "KeyJ",
  },
  {
    id: "nextTrack",
    label: "Próxima Faixa",
    description: "Avança para a próxima música da fila",
    category: "playback",
    defaultBinding: "KeyK",
  },
  {
    id: "seekBackward",
    label: "Retroceder 5s",
    description: "Volta 5 segundos na música atual",
    category: "playback",
    defaultBinding: "ArrowLeft",
  },
  {
    id: "seekForward",
    label: "Avançar 5s",
    description: "Avança 5 segundos na música atual",
    category: "playback",
    defaultBinding: "ArrowRight",
  },
  {
    id: "volumeUp",
    label: "Aumentar Volume",
    description: "Sobe o volume em +5%",
    category: "playback",
    defaultBinding: "ArrowUp",
  },
  {
    id: "volumeDown",
    label: "Diminuir Volume",
    description: "Reduz o volume em -5%",
    category: "playback",
    defaultBinding: "ArrowDown",
  },
  {
    id: "toggleMute",
    label: "Silenciar (Mudo)",
    description: "Ativa ou desativa o mudo instantaneamente",
    category: "playback",
    defaultBinding: "KeyM",
  },
  {
    id: "toggleShuffle",
    label: "Modo Aleatório",
    description: "Alterna o embaralhamento da fila",
    category: "playback",
    defaultBinding: "KeyS",
  },
  {
    id: "cycleRepeat",
    label: "Modo Repetição",
    description: "Alterna entre Desligado, Fila e Faixa Atual",
    category: "playback",
    defaultBinding: "KeyR",
  },
  {
    id: "toggleQueue",
    label: "Fila de Reprodução",
    description: "Abre ou fecha a aba de Fila na gaveta",
    category: "drawer",
    defaultBinding: "KeyQ",
  },
  {
    id: "toggleLyrics",
    label: "Letras Sincronizadas",
    description: "Abre ou fecha a aba de Letras na gaveta",
    category: "drawer",
    defaultBinding: "KeyL",
  },
  {
    id: "toggleDrawer",
    label: "Expandir / Recolher Gaveta",
    description: "Alterna a gaveta de reprodução atual",
    category: "drawer",
    defaultBinding: "Shift+ArrowUp",
  },
  {
    id: "toggleMiniPlayer",
    label: "Mini Player Flutuante",
    description: "Alterna a minijanela sempre visível",
    category: "navigation",
    defaultBinding: "Ctrl+KeyM",
  },
  {
    id: "toggleSidebar",
    label: "Recolher / Expandir Barra Lateral",
    description: "Alterna entre barra completa e compacta",
    category: "navigation",
    defaultBinding: "Ctrl+KeyB",
  },
  {
    id: "openCommandPalette",
    label: "Paleta de Comandos",
    description: "Abre a busca rápida universal",
    category: "navigation",
    defaultBinding: "Ctrl+KeyK",
  },
  {
    id: "openSettings",
    label: "Configurações",
    description: "Abre o painel de preferências do TetPlayer",
    category: "navigation",
    defaultBinding: "Ctrl+Comma",
  },
  {
    id: "openShortcutsHelp",
    label: "Guia de Atalhos",
    description: "Exibe o guia rápido de todos os atalhos",
    category: "navigation",
    defaultBinding: "Shift+Slash",
  },
];

const DEFAULT_BINDING_MAP: Record<ShortcutActionId, string> = SHORTCUT_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.id] = def.defaultBinding;
    return acc;
  },
  {} as Record<ShortcutActionId, string>
);

const MODIFIER_CODES = new Set([
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

/**
 * Converte um `KeyboardEvent` em string canônica de binding (ex: `"Ctrl+KeyB"`, `"Shift+ArrowUp"`).
 * Retorna `null` se apenas teclas modificadoras foram pressionadas.
 */
export function eventToShortcutBinding(
  e: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">
): string | null {
  const code = e.code || "";
  if (!code || MODIFIER_CODES.has(code)) return null;
  if (e.key === "Shift" || e.key === "Control" || e.key === "Alt" || e.key === "Meta") {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(code);
  return parts.join("+");
}

export function getEffectiveBinding(
  actionId: ShortcutActionId,
  customShortcuts?: Record<string, string> | null
): string {
  const custom = customShortcuts?.[actionId];
  if (typeof custom === "string" && custom.trim().length > 0) {
    return custom.trim();
  }
  return DEFAULT_BINDING_MAP[actionId];
}

/**
 * Verifica se o evento de teclado corresponde ao atalho configurado para `actionId`.
 * Inclui compatibilidade nativa com teclados ABNT2 para o atalho padrão `?`.
 */
export function matchesShortcut(
  e: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  actionId: ShortcutActionId,
  customShortcuts?: Record<string, string> | null
): boolean {
  const targetBinding = getEffectiveBinding(actionId, customShortcuts);

  // Suporte universal a "?" em teclados US (`Shift+Slash`) e ABNT2 (`Shift+IntlRo` ou `AltGr+W`)
  if (targetBinding === "Shift+Slash" && e.key === "?") {
    const isPlainQuestionMark = !e.ctrlKey && !e.metaKey && !e.altKey;
    const isAltGrQuestionMark = e.ctrlKey && e.altKey && !e.metaKey;
    if (isPlainQuestionMark || isAltGrQuestionMark) {
      return true;
    }
  }

  const current = eventToShortcutBinding(e);
  return current !== null && current === targetBinding;
}

const CODE_DISPLAY_LABELS: Record<string, string> = {
  Space: "Espaço",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Comma: ",",
  Period: ".",
  Slash: "/",
  IntlRo: "/",
  Semicolon: ";",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  Enter: "Enter",
  Escape: "Esc",
  Backspace: "Backspace",
  Tab: "Tab",
};

/**
 * Formata um binding canônico para exibição amigável em `<kbd>` (ex: `"Ctrl+KeyB"` -> `"Ctrl + B"`).
 */
export function formatShortcutBinding(binding: string): string {
  if (!binding) return "";
  if (binding === "Shift+Slash") return "?";

  const parts = binding.split("+");
  const formatted = parts.map((part) => {
    if (part === "Ctrl" || part === "Alt" || part === "Shift") return part;
    if (CODE_DISPLAY_LABELS[part]) return CODE_DISPLAY_LABELS[part];
    if (part.startsWith("Key") && part.length === 4) return part.slice(3).toUpperCase();
    if (part.startsWith("Digit") && part.length === 6) return part.slice(5);
    return part;
  });

  return formatted.join(" + ");
}
