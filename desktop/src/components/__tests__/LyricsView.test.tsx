import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LyricsView } from "../LyricsView/LyricsView";
import { clearLyricsCache } from "../../hooks/useLyrics";
import { SettingsService } from "../../services/settings";
import { Track, VideoCounterpartInfo } from "../../types";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

const mockTrack: Track = {
  id: "mimi_dear_everyday",
  title: "私、日常 - Dear Everyday (part. ChimaMachita)",
  artist: "MIMI",
  duration_seconds: 135,
};

let mockCurrentTime = 18.4;
let mockDuration = 135;
let mockActiveVideoId: string | null = mockTrack.id;
let mockCounterpart: VideoCounterpartInfo | null = null;
const handleSeekToMock = vi.fn();

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: mockTrack,
    activeVideoId: mockActiveVideoId,
    currentTrackCounterpart: mockCounterpart,
    isNowPlayingOpen: true,
    nowPlayingTab: "lyrics",
    showLyrics: true,
    handleSeekTo: handleSeekToMock,
  }),
  usePlaybackProgress: () => ({
    currentTime: mockCurrentTime,
    duration: mockDuration,
    buffered: 0,
  }),
}));

describe("LyricsView — Tipografia A-/A+, Transição Suave e Texto Limpo sem Sync Manual", () => {
  beforeEach(() => {
    localStorage.clear();
    clearLyricsCache();
    SettingsService.resetSettings();
    invokeMock.mockReset();
    handleSeekToMock.mockClear();
    mockCurrentTime = 18.4;
    mockDuration = 135;
    mockActiveVideoId = mockTrack.id;
    mockCounterpart = null;
  });

  it("exibe letra sem timestamps diretamente em texto limpo para leitura rápida, sem controles manuais de sincronia", async () => {
    invokeMock.mockResolvedValueOnce({
      synced: null,
      plain: "Verso um\nVerso dois\n\nVerso três\nVerso quatro",
      source: "YouTube Music",
    });

    render(<LyricsView />);

    await waitFor(() => {
      expect(screen.getByText("Verso um")).toBeInTheDocument();
      expect(screen.getByText("Verso quatro")).toBeInTheDocument();
    });

    expect(screen.getByText("Fonte: YouTube Music")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sincronia estimada/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Adiantar letra/i })).not.toBeInTheDocument();

    // Clicar em texto simples não aciona seek
    fireEvent.click(screen.getByText("Verso três"));
    expect(handleSeekToMock).not.toHaveBeenCalled();
  });

  it("permite ajustar o tamanho da fonte A- / A+ com persistência em SettingsService", async () => {
    invokeMock.mockResolvedValueOnce({
      synced: "[00:10.00]Primeira linha\n[00:20.00]Segunda linha",
      plain: "Primeira linha\nSegunda linha",
      source: "LRCLIB",
    });

    render(<LyricsView />);

    await waitFor(() => {
      expect(screen.getByText("Primeira linha")).toBeInTheDocument();
    });

    expect(SettingsService.getSetting("lyricsFontSize")).toBe("md");

    const increaseBtn = screen.getByRole("button", { name: /Aumentar tamanho da letra/i });
    const decreaseBtn = screen.getByRole("button", { name: /Diminuir tamanho da letra/i });

    fireEvent.click(increaseBtn);
    expect(SettingsService.getSetting("lyricsFontSize")).toBe("lg");

    fireEvent.click(increaseBtn);
    expect(SettingsService.getSetting("lyricsFontSize")).toBe("xl");
    expect(increaseBtn).toBeDisabled();

    fireEvent.click(decreaseBtn);
    fireEvent.click(decreaseBtn);
    fireEvent.click(decreaseBtn);
    expect(SettingsService.getSetting("lyricsFontSize")).toBe("sm");
    expect(decreaseBtn).toBeDisabled();
  });

  it("aciona seek normal ao clicar em verso de letra sincronizada oficial", async () => {
    invokeMock.mockResolvedValueOnce({
      synced: "[00:10.50]Primeira linha\n[00:25.00]Segunda linha",
      plain: "Primeira linha\nSegunda linha",
      source: "LRCLIB",
    });

    render(<LyricsView />);

    await waitFor(() => {
      expect(screen.getByText("Segunda linha")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Segunda linha"));
    expect(handleSeekToMock).toHaveBeenCalledWith(25);
  });

  it("traduz timestamp OMV <-> ATV no modo Vídeo com intro cinematográfica mantendo letra e clique sincronizados", async () => {
    mockActiveVideoId = "omv_clip_with_intro";
    mockCurrentTime = 24; // 24s no OMV = 12s na ATV (intro de 12s)
    mockCounterpart = {
      source_video_id: mockTrack.id,
      audio_video_id: mockTrack.id,
      music_video_id: "omv_clip_with_intro",
      has_distinct_counterpart: true,
      source_type: "atv",
      resolution_source: "next_counterpart",
      audio_duration_seconds: 135,
      video_duration_seconds: 147,
      segments: [
        {
          audio_start_ms: 0,
          video_start_ms: 12000,
          duration_ms: 135000,
        },
      ],
    };

    invokeMock.mockResolvedValueOnce({
      synced: "[00:10.50]Primeira linha\n[00:20.00]Segunda linha\n[00:25.00]Terceira linha",
      plain: "Primeira linha\nSegunda linha\nTerceira linha",
      source: "LRCLIB",
    });

    render(<LyricsView isVideoMode={true} />);

    await waitFor(() => {
      const firstRow = screen.getByText("Primeira linha").closest("[data-lyric-time]");
      const secondRow = screen.getByText("Segunda linha").closest("[data-lyric-time]");
      expect(firstRow?.classList.contains("text-white")).toBe(true);
      expect(firstRow?.classList.contains("translate-x-2")).toBe(true);
      expect(secondRow?.classList.contains("text-white")).toBe(false);
      expect(secondRow?.classList.contains("translate-x-0")).toBe(true);
    });

    // Clicar na Terceira linha (25s ATV) deve fazer seek para 37s no OMV (25 + 12)
    fireEvent.click(screen.getByText("Terceira linha"));
    expect(handleSeekToMock).toHaveBeenCalledWith(37);
  });
});
