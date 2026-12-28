export type ShortcutOsdIcon =
  | "volume"
  | "mute"
  | "shuffle"
  | "repeat"
  | "repeat-one"
  | "play"
  | "pause"
  | "sidebar";

export interface ShortcutOsdPayload {
  icon: ShortcutOsdIcon;
  label: string;
  badge?: string;
}

export const SHORTCUT_OSD_EVENT = "tetplayer:shortcut-osd";

export function triggerShortcutOsd(payload: ShortcutOsdPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent<ShortcutOsdPayload>(SHORTCUT_OSD_EVENT, { detail: payload }));
  } catch {
    // ignore in restricted environments
  }
}
