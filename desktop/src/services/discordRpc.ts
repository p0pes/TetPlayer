import { invoke } from "@tauri-apps/api/core";
import { Track } from "../types";
import { upgradeArtworkQuality } from "../utils/artwork";
import { SettingsService } from "./settings";

export interface DiscordPresenceSyncInput {
  track: Track | null;
  isPlaying: boolean;
  elapsedSeconds: number;
  durationSeconds: number;
  force?: boolean;
}

let lastSignature = "";
let lastSentStartEpoch = 0;
let isCurrentlyCleared = true;

function computeAnchorStartEpoch(elapsedSeconds: number): number {
  const safeElapsed = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  return Math.round(Date.now() / 1000 - safeElapsed);
}

export const DiscordRpcService = {
  async syncPresence({
    track,
    isPlaying,
    elapsedSeconds,
    durationSeconds,
    force = false,
  }: DiscordPresenceSyncInput): Promise<void> {
    const enabled = SettingsService.getSetting("discordRpcEnabled");
    if (!enabled || !track || !track.id) {
      await this.clearPresence();
      return;
    }

    const customClientId = SettingsService.getSetting("discordClientId")?.trim() || "";
    const resolvedDuration =
      Number.isFinite(durationSeconds) && durationSeconds > 1
        ? Math.round(durationSeconds)
        : track.duration_seconds && track.duration_seconds > 1
        ? Math.round(track.duration_seconds)
        : 0;

    const baseSig = `${track.id}|${track.title}|${track.artist}|${isPlaying ? "1" : "0"}|${resolvedDuration}|${customClientId}`;
    const anchorEpoch = computeAnchorStartEpoch(elapsedSeconds);
    const epochDrift = Math.abs(anchorEpoch - lastSentStartEpoch);

    // Evita tráfego IPC redundante: só reenvia se estado/faixa/clientId mudou ou se houve seek (> 3s de desvio)
    if (!force && baseSig === lastSignature && (!isPlaying || epochDrift <= 3)) {
      return;
    }

    lastSignature = baseSig;
    lastSentStartEpoch = anchorEpoch;
    isCurrentlyCleared = false;

    const artworkUrl =
      track.artwork_url || track.id
        ? upgradeArtworkQuality(track.artwork_url, track.id, "card")
        : null;

    try {
      await invoke("update_discord_presence", {
        payload: {
          title: track.title,
          artist: track.artist,
          album: track.album ?? null,
          videoId: track.id,
          artworkUrl: artworkUrl || null,
          isPlaying,
          elapsedSeconds: Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0),
          durationSeconds: resolvedDuration > 0 ? resolvedDuration : null,
          clientId: customClientId || null,
        },
      });
    } catch {
      // Falha silenciosa caso backend IPC não esteja disponível (ex: ambiente de testes / browser)
    }
  },

  async clearPresence(): Promise<void> {
    if (isCurrentlyCleared && !lastSignature) return;
    lastSignature = "";
    lastSentStartEpoch = 0;
    isCurrentlyCleared = true;

    try {
      await invoke("clear_discord_presence");
    } catch {
      // Ignora em ambiente sem runtime Tauri
    }
  },

  resetStateForTests(): void {
    lastSignature = "";
    lastSentStartEpoch = 0;
    isCurrentlyCleared = true;
  },
};
