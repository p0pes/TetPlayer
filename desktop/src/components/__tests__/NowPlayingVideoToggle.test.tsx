import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { NowPlayingDrawer } from "../NowPlayingDrawer/NowPlayingDrawer";
import { NowPlayingVideo } from "../NowPlayingDrawer/NowPlayingVideo";
import { NowPlayingMediaMode, PlaybackSyncEvent, Track } from "../../types";

const mockTrack: Track = {
  id: "vid_12345678",
  title: "Mesmerizer",
  artist: "32ki",
  album: "Single",
  artwork_url: "https://lh3.googleusercontent.com/cover",
  duration_seconds: 156,
};

let mockMediaMode: NowPlayingMediaMode = "music";
let mockPlaybackTime = 42.5;
const syncListeners = new Set<(event: PlaybackSyncEvent) => void>();

const setNowPlayingMediaModeMock = vi.fn((mode: NowPlayingMediaMode) => {
  mockMediaMode = mode;
});
const setNowPlayingTabMock = vi.fn();
const cycleCrossfadeMock = vi.fn();
const closeNowPlayingMock = vi.fn();
const subscribePlaybackSyncMock = vi.fn((listener: (event: PlaybackSyncEvent) => void) => {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
});

let mockIsOnline = true;
const getCachedStreamInfoMock = vi.fn();
const fetchStreamInfoCachedMock = vi.fn();

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: mockTrack,
    nowPlayingTab: "queue",
    setNowPlayingTab: setNowPlayingTabMock,
    nowPlayingMediaMode: mockMediaMode,
    setNowPlayingMediaMode: setNowPlayingMediaModeMock,
    getExactPlaybackTime: () => mockPlaybackTime,
    subscribePlaybackSync: subscribePlaybackSyncMock,
    activeQueue: [mockTrack],
    crossfadeSeconds: 0,
    cycleCrossfade: cycleCrossfadeMock,
    isPlaying: true,
    isDrawerClosing: false,
    closeNowPlaying: closeNowPlayingMock,
    currentTime: mockPlaybackTime,
    duration: 156,
  }),
}));

vi.mock("../QueueView/QueueView", () => ({
  QueueView: () => <div data-testid="queue-view-mock" />,
}));

vi.mock("../LyricsView/LyricsView", () => ({
  LyricsView: () => <div data-testid="lyrics-view-mock" />,
}));

vi.mock("../Visualizer/SpectrumVisualizer", () => ({
  SpectrumVisualizer: () => <div data-testid="spectrum-mock" />,
}));

vi.mock("../../services/streamCache", () => ({
  getCachedStreamInfo: (...args: unknown[]) => getCachedStreamInfoMock(...args),
  fetchStreamInfoCached: (...args: unknown[]) => fetchStreamInfoCachedMock(...args),
}));

vi.mock("../../services/network", () => ({
  useNetworkStatus: () => ({
    isOnline: mockIsOnline,
    isSimulatedOffline: false,
    showRestoredNotice: false,
    toggleSimulatedOffline: vi.fn(),
    setSimulatedOffline: vi.fn(),
  }),
}));

describe("NowPlayingDrawer & NowPlayingVideo — Alternância Música / Vídeo", () => {
  beforeEach(() => {
    mockMediaMode = "music";
    mockPlaybackTime = 42.5;
    mockIsOnline = true;
    syncListeners.clear();
    setNowPlayingMediaModeMock.mockClear();
    subscribePlaybackSyncMock.mockClear();
    getCachedStreamInfoMock.mockReset();
    fetchStreamInfoCachedMock.mockReset();
    getCachedStreamInfoMock.mockReturnValue(null);
    fetchStreamInfoCachedMock.mockResolvedValue({
      video_id: mockTrack.id,
      title: mockTrack.title,
      artist: mockTrack.artist,
      stream_url: "https://example.googlevideo.com/audio",
      video_stream_url: "https://example.googlevideo.com/video720.mp4",
      video_mime_type: 'video/mp4; codecs="avc1.4d401f"',
      video_width: 1280,
      video_height: 720,
    });
  });

  afterEach(() => {
    delete window.YT;
  });

  it("exibe o alternador Música / Vídeo com Música ativo por padrão, capa visível e suporte a setas do teclado", () => {
    render(<NowPlayingDrawer />);

    const tablist = screen.getByRole("tablist", { name: /Alternar entre música e vídeo/i });
    const musicTab = screen.getByRole("tab", { name: "Música" });
    const videoTab = screen.getByRole("tab", { name: "Vídeo" });

    expect(musicTab).toHaveAttribute("aria-selected", "true");
    expect(videoTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByAltText("Mesmerizer")).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();

    fireEvent.click(videoTab);
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledWith("video");

    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledTimes(2);
  });

  it("troca a capa pelo vídeo mudo sincronizado quando o modo Vídeo está ativo", async () => {
    mockMediaMode = "video";
    render(<NowPlayingDrawer />);

    const musicTab = screen.getByRole("tab", { name: "Música" });
    const videoTab = screen.getByRole("tab", { name: "Vídeo" });

    expect(videoTab).toHaveAttribute("aria-selected", "true");
    expect(musicTab).toHaveAttribute("aria-selected", "false");

    await waitFor(() => {
      const videoEl = document.querySelector("video") as HTMLVideoElement | null;
      expect(videoEl).not.toBeNull();
      expect(videoEl?.getAttribute("src")).toBe("https://example.googlevideo.com/video720.mp4");
      expect(videoEl?.muted).toBe(true);
    });

    fireEvent.click(musicTab);
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledWith("music");
  });

  it("sincroniza seek imediatamente via subscribePlaybackSync com latência zero", async () => {
    render(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={true}
        getExactPlaybackTime={() => mockPlaybackTime}
        subscribePlaybackSync={subscribePlaybackSyncMock}
      />
    );

    const videoEl = await waitFor(() => {
      const el = document.querySelector("video") as HTMLVideoElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    Object.defineProperty(videoEl, "readyState", { configurable: true, value: 4 });
    Object.defineProperty(videoEl, "duration", { configurable: true, value: 156 });
    const playSpy = vi.spyOn(videoEl, "play").mockResolvedValue(undefined);

    act(() => {
      syncListeners.forEach((fn) =>
        fn({ type: "seek", time: 88.4, isPlaying: true })
      );
    });

    expect(videoEl.currentTime).toBeCloseTo(88.4, 2);
    expect(playSpy).toHaveBeenCalled();
  });

  it("mantém o vídeo aquecido em pausa ao alternar para Música e retoma instantaneamente ao voltar para Vídeo", async () => {
    const { rerender } = render(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={true}
        getExactPlaybackTime={() => mockPlaybackTime}
        subscribePlaybackSync={subscribePlaybackSyncMock}
      />
    );

    const videoEl = await waitFor(() => {
      const el = document.querySelector("video") as HTMLVideoElement | null;
      expect(el).not.toBeNull();
      return el!;
    });

    expect(fetchStreamInfoCachedMock).toHaveBeenCalledTimes(1);
    Object.defineProperty(videoEl, "readyState", { configurable: true, value: 4 });
    Object.defineProperty(videoEl, "duration", { configurable: true, value: 156 });
    Object.defineProperty(videoEl, "paused", { configurable: true, value: false });
    const pauseSpy = vi.spyOn(videoEl, "pause").mockImplementation(() => {
      Object.defineProperty(videoEl, "paused", { configurable: true, value: true });
    });
    const playSpy = vi.spyOn(videoEl, "play").mockResolvedValue(undefined);

    // Alterna para Música (isActive = false): pausa sem destruir src nem refazer fetch
    rerender(
      <NowPlayingVideo
        track={mockTrack}
        isActive={false}
        isPlaying={true}
        getExactPlaybackTime={() => mockPlaybackTime}
        subscribePlaybackSync={subscribePlaybackSyncMock}
      />
    );

    expect(pauseSpy).toHaveBeenCalled();
    expect(videoEl.getAttribute("src")).toBe("https://example.googlevideo.com/video720.mp4");

    // Tempo avançou enquanto o usuário ouvia em modo Música
    mockPlaybackTime = 95.2;

    // Volta para Vídeo (isActive = true): sincroniza no novo tempo e retoma sem novo fetch
    rerender(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={true}
        getExactPlaybackTime={() => mockPlaybackTime}
        subscribePlaybackSync={subscribePlaybackSyncMock}
      />
    );

    expect(fetchStreamInfoCachedMock).toHaveBeenCalledTimes(1);
    expect(videoEl.currentTime).toBeCloseTo(95.2, 2);
    expect(playSpy).toHaveBeenCalled();
  });

  it("tenta 1 refresh de URL e depois aciona fallback resiliente para YouTube IFrame mudo se <video> falhar", async () => {
    const muteMock = vi.fn();
    const seekToMock = vi.fn();
    const playVideoMock = vi.fn();
    const destroyMock = vi.fn();

    window.YT = {
      Player: vi.fn(function (_id, opts) {
        const instance = {
          playVideo: playVideoMock,
          pauseVideo: vi.fn(),
          stopVideo: vi.fn(),
          loadVideoById: vi.fn(),
          seekTo: seekToMock,
          setVolume: vi.fn(),
          mute: muteMock,
          unMute: vi.fn(),
          setPlaybackRate: vi.fn(),
          getPlayerState: () => 1,
          getCurrentTime: () => 42.5,
          getDuration: () => 156,
          destroy: destroyMock,
        };
        setTimeout(() => opts.events?.onReady?.(), 0);
        return instance;
      }) as unknown as NonNullable<typeof window.YT>["Player"],
    };

    const { unmount } = render(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={true}
        getExactPlaybackTime={() => 42.5}
        subscribePlaybackSync={subscribePlaybackSyncMock}
      />
    );

    const videoEl = await waitFor(() => {
      const el = document.querySelector("video");
      expect(el).not.toBeNull();
      return el!;
    });

    fireEvent.error(videoEl);

    await waitFor(() => {
      expect(fetchStreamInfoCachedMock).toHaveBeenCalledWith(mockTrack.id, 4500, true);
      expect(window.YT?.Player).toHaveBeenCalledTimes(1);
      expect(muteMock).toHaveBeenCalled();
      expect(seekToMock).toHaveBeenCalledWith(42.5, true);
      expect(playVideoMock).toHaveBeenCalled();
    });

    unmount();
    expect(destroyMock).toHaveBeenCalled();
  });

  it("exibe estado offline claro com ação para retornar ao modo Música", () => {
    mockIsOnline = false;
    const onSwitchToMusic = vi.fn();

    render(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={true}
        getExactPlaybackTime={() => 10}
        subscribePlaybackSync={subscribePlaybackSyncMock}
        onSwitchToMusic={onSwitchToMusic}
      />
    );

    expect(screen.getByText(/Vídeo indisponível no modo offline/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Voltar para Música/i }));
    expect(onSwitchToMusic).toHaveBeenCalledTimes(1);
  });

  it("preserva o atributo src do elemento <video> sob React.StrictMode", async () => {
    render(
      <React.StrictMode>
        <NowPlayingVideo
          track={mockTrack}
          isActive={true}
          isPlaying={true}
          getExactPlaybackTime={() => 15}
          subscribePlaybackSync={subscribePlaybackSyncMock}
        />
      </React.StrictMode>
    );

    await waitFor(() => {
      const videoEl = document.querySelector("video") as HTMLVideoElement | null;
      expect(videoEl).not.toBeNull();
      expect(videoEl?.getAttribute("src")).toBe("https://example.googlevideo.com/video720.mp4");
      expect(videoEl?.muted).toBe(true);
    });
  });
});
