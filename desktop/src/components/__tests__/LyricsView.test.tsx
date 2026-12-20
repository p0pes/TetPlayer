import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { LyricsView } from "../LyricsView/LyricsView";
import { clearLyricsCache } from "../../hooks/useLyrics";
import { SettingsService } from "../../services/settings";
import { Track } from "../../types";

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
const handleSeekToMock = vi.fn();

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: mockTrack,
    isNowPlayingOpen: true,
    nowPlayingTab: "lyrics",
    showLyrics: true,
    handleSeekTo: handleSeekToMock,
    getExactPlaybackTime: () => mockCurrentTime,
  }),
  usePlaybackProgress: () => ({
    currentTime: mockCurrentTime,
    duration: mockDuration,
    buffered: 0,
  }),
}));

describe("LyricsView — Tipografia A-/A+, Sincronia Estimada e Calibração em 1 Clique", () => {
  beforeEach(() => {
    localStorage.clear();
    clearLyricsCache();
    SettingsService.resetSettings();
    invokeMock.mockReset();
    handleSeekToMock.mockClear();
    mockCurrentTime = 18.4;
    mockDuration = 135;
  });

  it("ativa sincronia estimada para letra sem timestamps, calibra verso em 1 clique e alterna para texto fixo", async () => {
    invokeMock.mockResolvedValueOnce({
      synced: null,
      plain: "Verso um\nVerso dois\n\nVerso três\nVerso quatro",
      source: "YouTube Music",
    });

    render(<LyricsView />);

    await waitFor(() => {
      expect(screen.getByText("Verso um")).toBeInTheDocument();
    });

    // Sincronia estimada ativa por padrão
    const syncToggle = screen.getByRole("button", { name: /Sincronia estimada/i });
    expect(syncToggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Fonte: YouTube Music · Sincronia estimada/i)).toBeInTheDocument();

    // Calibração em 1 clique no "Verso três" trava o verso no tempo atual sem acionar seek de áudio
    fireEvent.click(screen.getByText("Verso três"));
    expect(handleSeekToMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Sincronizado neste verso — restante reajustado/i)
    ).toBeInTheDocument();

    // Ajuste fino +1s (2 cliques -> +2s) aparece e exibe deslocamento acumulado
    const delayBtn = screen.getByRole("button", { name: /Atrasar letra em 1 segundo/i });
    fireEvent.click(delayBtn);
    fireEvent.click(delayBtn);
    expect(screen.getByText("+2s")).toBeInTheDocument();

    // Restaurar calibração
    fireEvent.click(screen.getByRole("button", { name: /Restaurar sincronia estimada padrão/i }));
    expect(screen.queryByText("+2s")).not.toBeInTheDocument();

    // Alternar para Texto fixo
    fireEvent.click(syncToggle);
    expect(SettingsService.getSetting("estimatedLyricsSyncEnabled")).toBe(false);
    expect(screen.getByRole("button", { name: /Texto fixo/i })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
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
});
