import { invoke } from "@tauri-apps/api/core";
import { Track } from "../types";

export type OutputRoute = "LOCAL_PC" | "MOBILE_PHONE";

export interface ConnectedMobileClient {
  id: number;
  deviceName: string;
  remoteIp: string;
  connectedAt: number;
}

export interface MobileHubInfo {
  running: boolean;
  port: number;
  discoveryPort: number;
  hostName: string;
  primaryIp: string;
  pairingToken: string;
  pairingUri: string;
  qrSvg: string;
  connectedClients: ConnectedMobileClient[];
  outputRoute: OutputRoute;
}

export interface HubPlaybackSnapshotPayload {
  track: Track | null;
  queue: Track[];
  currentQueueIndex: number;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: string;
  accentTheme: string;
  outputRoute: OutputRoute;
  triggerPlayTrack?: boolean;
}

export type MobileIncomingEvent =
  | {
      eventType: "PLAYBACK_COMMAND";
      action: string;
      positionMs?: number | null;
      volume?: number | null;
      queueIndex?: number | null;
    }
  | {
      eventType: "OUTPUT_ROUTE";
      route: OutputRoute;
    }
  | {
      eventType: "MOBILE_PROGRESS";
      videoId: string;
      positionMs: number;
      durationMs: number;
      isPlaying: boolean;
    }
  | {
      eventType: "MOBILE_TRACK_ENDED";
      videoId: string;
    }
  | {
      eventType: "MOBILE_STREAM_ERROR";
      videoId: string;
      message: string;
    }
  | {
      eventType: "ALL_CLIENTS_DISCONNECTED";
    };

function isTauriAvailable(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const MobileHubService = {
  async getHubInfo(): Promise<MobileHubInfo | null> {
    if (!isTauriAvailable()) return null;
    return await invoke<MobileHubInfo>("get_mobile_hub_info");
  },

  async regeneratePairingToken(): Promise<MobileHubInfo | null> {
    if (!isTauriAvailable()) return null;
    return await invoke<MobileHubInfo>("regenerate_mobile_pairing_token");
  },

  syncState(snapshot: HubPlaybackSnapshotPayload): void {
    if (!isTauriAvailable()) return;
    invoke("sync_mobile_hub_state", { snapshot }).catch(() => {});
  },

  sendRemoteCommand(command: {
    action: "PLAY" | "PAUSE" | "SEEK" | "STOP" | "SET_VOLUME";
    positionMs?: number;
    volume?: number;
  }): void {
    if (!isTauriAvailable()) return;
    invoke("send_mobile_remote_command", { command }).catch(() => {});
  },
};
