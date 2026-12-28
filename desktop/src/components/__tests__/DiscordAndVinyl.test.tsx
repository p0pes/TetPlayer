import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MotionCover } from "../NowPlayingDrawer/MotionCover";
import { VinylStage } from "../NowPlayingDrawer/VinylStage";
import { DiscordRpcService } from "../../services/discordRpc";
import { SettingsService } from "../../services/settings";
import { Track } from "../../types";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

const sampleTrack: Track = {
  id: "vid_teto_mystery",
  title: "ミステリー - Mystery",
  artist: "MIMI",
  album: "Single",
  artwork_url: "https://i.ytimg.com/vi/vid_teto_mystery/hqdefault.jpg",
  duration_seconds: 200,
};

let mockIsPlaying = true;
let mockCurrentTime = 100; // 50% de 200s
const togglePlayPauseMock = vi.fn();
const handlePrevTrackMock = vi.fn();
const handleNextTrackMock = vi.fn();
const handleSeekToMock = vi.fn();
const toggleShuffleMock = vi.fn();
const cycleRepeatModeMock = vi.fn();
const setVolumeMock = vi.fn();
const toggleMuteMock = vi.fn();

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: sampleTrack,
    isPlaying: mockIsPlaying,
    togglePlayPause: togglePlayPauseMock,
    handlePrevTrack: handlePrevTrackMock,
    handleNextTrack: handleNextTrackMock,
    handleSeekTo: handleSeekToMock,
    getExactPlaybackTime: () => mockCurrentTime,
    isShuffle: false,
    toggleShuffle: toggleShuffleMock,
    repeatMode: "off",
    cycleRepeatMode: cycleRepeatModeMock,
    volume: 0.75,
    isMuted: false,
    setVolume: setVolumeMock,
    toggleMute: toggleMuteMock,
  }),
  usePlaybackProgress: () => ({
    currentTime: mockCurrentTime,
    duration: 200,
    buffered: 0,
  }),
}));

vi.mock("../../services/likes", () => ({
  useLikedTrack: () => ({
    isLiked: false,
    toggleLike: vi.fn(),
  }),
}));

describe("DiscordRpcService (Item 6.1), MotionCover Limpo & VinylStage Imersivo 2D", () => {
  beforeEach(() => {
    localStorage.clear();
    SettingsService.resetSettings();
    DiscordRpcService.resetStateForTests();
    invokeMock.mockReset();
    invokeMock.mockResolvedValue(undefined);
    mockIsPlaying = true;
    mockCurrentTime = 100;
    togglePlayPauseMock.mockClear();
    handlePrevTrackMock.mockClear();
    handleNextTrackMock.mockClear();
    handleSeekToMock.mockClear();
    toggleShuffleMock.mockClear();
    cycleRepeatModeMock.mockClear();
    setVolumeMock.mockClear();
    toggleMuteMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("envia update_discord_presence deduplicado, reenvia em seek/force e limpa ao desativar discordRpcEnabled", async () => {
    await DiscordRpcService.syncPresence({
      track: sampleTrack,
      isPlaying: true,
      elapsedSeconds: 12,
      durationSeconds: 200,
    });

    expect(invokeMock).toHaveBeenCalledTimes(1);
    expect(invokeMock).toHaveBeenCalledWith(
      "update_discord_presence",
      expect.objectContaining({
        payload: expect.objectContaining({
          title: "ミステリー - Mystery",
          artist: "MIMI",
          videoId: "vid_teto_mystery",
          isPlaying: true,
        }),
      })
    );

    await DiscordRpcService.syncPresence({
      track: sampleTrack,
      isPlaying: true,
      elapsedSeconds: 12.1,
      durationSeconds: 200,
    });
    expect(invokeMock).toHaveBeenCalledTimes(1);

    await DiscordRpcService.syncPresence({
      track: sampleTrack,
      isPlaying: true,
      elapsedSeconds: 95,
      durationSeconds: 200,
      force: true,
    });
    expect(invokeMock).toHaveBeenCalledTimes(2);

    SettingsService.updateSetting("discordRpcEnabled", false);
    await DiscordRpcService.syncPresence({
      track: sampleTrack,
      isPlaying: true,
      elapsedSeconds: 96,
      durationSeconds: 200,
    });
    expect(invokeMock).toHaveBeenLastCalledWith("clear_discord_presence");
  });

  it("mantém MotionCover limpo sem pílulas ou botões sobrepostos na arte da capa", () => {
    render(<MotionCover track={sampleTrack} isPlaying={true} />);

    expect(screen.getByAltText("ミステリー - Mystery")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /Modo visual da capa/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Vitrola/i })).not.toBeInTheDocument();
  });

  it("renderiza VinylStage com controles táteis integrados, braço proporcional ao progresso e clique no disco", () => {
    const onToggleFs = vi.fn();
    const onExitFs = vi.fn();
    const onClose = vi.fn();

    const { rerender } = render(
      <VinylStage
        mediaModeSwitcher={<div data-testid="switcher-slot" />}
        isFullscreen={false}
        onToggleFullscreen={onToggleFs}
        onExitFullscreen={onExitFs}
        onCloseDrawer={onClose}
      />
    );

    expect(screen.getByText("ミステリー - Mystery")).toBeInTheDocument();
    expect(screen.getByText("33,3 RPM TRAVADO")).toBeInTheDocument();

    // Em 50% da música (100/200s), o braço fica no meio dos sulcos (~26.75deg)
    const tonearm = screen.getByTestId("vinyl-stage-tonearm");
    const playingAngle = parseFloat(tonearm.getAttribute("data-arm-angle") || "0");
    expect(playingAngle).toBeGreaterThan(25);
    expect(playingAngle).toBeLessThan(28);

    // Teclas táteis embutidas no gabinete
    fireEvent.click(screen.getByRole("button", { name: "Faixa anterior" }));
    expect(handlePrevTrackMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Próxima faixa" }));
    expect(handleNextTrackMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Pausar reprodução/i }));
    expect(togglePlayPauseMock).toHaveBeenCalledTimes(1);

    // Clique curto direto no disco LP também alterna Play/Pause
    const disc = screen.getByTestId("vinyl-interactive-disc");
    fireEvent.pointerDown(disc, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(disc, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    expect(togglePlayPauseMock).toHaveBeenCalledTimes(2);

    // Quando pausado, o braço recolhe para o descanso (1.5deg)
    mockIsPlaying = false;
    rerender(
      <VinylStage
        mediaModeSwitcher={<div data-testid="switcher-slot" />}
        isFullscreen={false}
        onToggleFullscreen={onToggleFs}
        onExitFullscreen={onExitFs}
        onCloseDrawer={onClose}
      />
    );
    expect(screen.getByText("EM ESPERA")).toBeInTheDocument();
    expect(screen.getByTestId("vinyl-stage-tonearm")).toHaveAttribute("data-arm-angle", "1.50");
  });

  it("oculta o HUD automaticamente após 4s de inatividade, restaura ao mover o mouse e trata F11/Escape na Tela Cheia", () => {
    vi.useFakeTimers();
    const onToggleFs = vi.fn();
    const onExitFs = vi.fn();
    const onClose = vi.fn();

    render(
      <VinylStage
        mediaModeSwitcher={<div data-testid="switcher-slot" />}
        isFullscreen={true}
        onToggleFullscreen={onToggleFs}
        onExitFullscreen={onExitFs}
        onCloseDrawer={onClose}
      />
    );

    const stage = screen.getByTestId("vinyl-immersive-stage");
    expect(stage).toHaveAttribute("data-hud-visible", "true");

    // Após 4s sem interação, o HUD faz auto-hide para modo ambiente
    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(stage).toHaveAttribute("data-hud-visible", "false");

    // Movimento do mouse restaura imediatamente o HUD
    fireEvent.mouseMove(stage);
    expect(stage).toHaveAttribute("data-hud-visible", "true");

    // F11 alterna Tela Cheia e Escape em Tela Cheia sai da Tela Cheia primeiro
    fireEvent.keyDown(window, { key: "F11" });
    expect(onToggleFs).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onExitFs).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("permite avançar e retroceder a música girando o disco LP (arrasto circular e roda do mouse)", () => {
    render(
      <VinylStage
        mediaModeSwitcher={<div data-testid="switcher-slot" />}
        isFullscreen={false}
        onToggleFullscreen={vi.fn()}
        onExitFullscreen={vi.fn()}
        onCloseDrawer={vi.fn()}
      />
    );

    const disc = screen.getByTestId("vinyl-interactive-disc");
    const platter = disc.parentElement as HTMLElement;
    vi.spyOn(platter, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 200,
      width: 200,
      height: 200,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Arrasto horário de 90° em torno do centro (100, 100): (200, 100) -> (100, 200) = +9s (36s/volta)
    fireEvent.pointerDown(disc, { button: 0, pointerId: 7, clientX: 200, clientY: 100 });
    fireEvent.pointerMove(disc, { pointerId: 7, clientX: 100, clientY: 200 });
    expect(screen.getByTestId("vinyl-scrub-cue-badge")).toHaveTextContent("POS 1:49");
    fireEvent.pointerUp(disc, { pointerId: 7, clientX: 100, clientY: 200 });

    expect(togglePlayPauseMock).not.toHaveBeenCalled();
    expect(handleSeekToMock).toHaveBeenLastCalledWith(109);

    // Roda do mouse sobre o disco também retrocede/avança (±3s)
    handleSeekToMock.mockClear();
    fireEvent.wheel(platter, { deltaY: 100 });
    expect(handleSeekToMock).toHaveBeenCalledWith(97);

    fireEvent.wheel(platter, { deltaY: -100 });
    expect(handleSeekToMock).toHaveBeenLastCalledWith(103);
  });
});
