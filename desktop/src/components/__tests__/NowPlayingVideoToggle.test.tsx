import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { NowPlayingDrawer } from "../NowPlayingDrawer/NowPlayingDrawer";
import { NowPlayingVideo } from "../NowPlayingDrawer/NowPlayingVideo";
import { NowPlayingMediaMode, NowPlayingTab, PlaybackSyncEvent, Track } from "../../types";

const mockTrack: Track = {
  id: "vid_12345678",
  title: "Mesmerizer",
  artist: "32ki",
  album: "Single",
  artwork_url: "https://lh3.googleusercontent.com/cover",
  duration_seconds: 156,
};

let mockMediaMode: NowPlayingMediaMode = "music";
let mockNowPlayingTab: NowPlayingTab = "queue";
let mockActiveVideoId: string | null = mockTrack.id;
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
    nowPlayingTab: mockNowPlayingTab,
    setNowPlayingTab: setNowPlayingTabMock,
    nowPlayingMediaMode: mockMediaMode,
    setNowPlayingMediaMode: setNowPlayingMediaModeMock,
    activeVideoId: mockActiveVideoId,
    getExactPlaybackTime: () => mockPlaybackTime,
    subscribePlaybackSync: subscribePlaybackSyncMock,
    activeQueue: [mockTrack],
    crossfadeSeconds: 0,
    cycleCrossfade: cycleCrossfadeMock,
    isPlaying: true,
    togglePlayPause: vi.fn(),
    handlePrevTrack: vi.fn(),
    handleNextTrack: vi.fn(),
    handleSeekTo: vi.fn(),
    isShuffle: false,
    toggleShuffle: vi.fn(),
    repeatMode: "off",
    cycleRepeatMode: vi.fn(),
    volume: 0.8,
    isMuted: false,
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    isDrawerClosing: false,
    closeNowPlaying: closeNowPlayingMock,
    currentTime: mockPlaybackTime,
    duration: 156,
  }),
  usePlaybackProgress: () => ({
    currentTime: mockPlaybackTime,
    duration: 156,
    buffered: 0,
  }),
}));

vi.mock("../QueueView/QueueView", () => ({
  QueueView: () => <div data-testid="queue-view-mock" />,
}));

vi.mock("../LyricsView/LyricsView", () => ({
  LyricsView: ({ isFocusMode }: { isFocusMode?: boolean }) => (
    <div data-testid="lyrics-view-mock" data-focus-mode={String(Boolean(isFocusMode))} />
  ),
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
    mockNowPlayingTab = "queue";
    mockActiveVideoId = mockTrack.id;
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

  it("exibe o alternador Música / Vídeo / Vinil com Música ativo por padrão, capa limpa visível e suporte a setas do teclado", () => {
    render(<NowPlayingDrawer />);

    const tablist = screen.getByRole("tablist", { name: /Alternar entre música, vídeo e vinil/i });
    const musicTab = screen.getByRole("tab", { name: "Música" });
    const videoTab = screen.getByRole("tab", { name: "Vídeo" });
    const vinylTab = screen.getByRole("tab", { name: "Vinil" });

    expect(musicTab).toHaveAttribute("aria-selected", "true");
    expect(videoTab).toHaveAttribute("aria-selected", "false");
    expect(vinylTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByAltText("Mesmerizer")).toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();

    fireEvent.click(videoTab);
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledWith("video");

    fireEvent.click(vinylTab);
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledWith("vinyl");

    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(setNowPlayingMediaModeMock).toHaveBeenCalledTimes(3);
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
      expect(el?.getAttribute("src")).toBe("https://example.googlevideo.com/video720.mp4");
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
      const el = document.querySelector("video") as HTMLVideoElement | null;
      expect(el).not.toBeNull();
      expect(el?.getAttribute("src")).toBe("https://example.googlevideo.com/video720.mp4");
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

  it("ajusta dinamicamente o aspect ratio do vídeo (ex: 1:1 sem tarjas pretas) e oculta SpectrumVisualizer no modo Vídeo", async () => {
    fetchStreamInfoCachedMock.mockResolvedValue({
      video_id: mockTrack.id,
      title: mockTrack.title,
      artist: mockTrack.artist,
      stream_url: "https://example.googlevideo.com/audio",
      video_stream_url: "https://example.googlevideo.com/square720.mp4",
      video_width: 720,
      video_height: 720,
    });

    mockMediaMode = "music";
    const { rerender } = render(<NowPlayingDrawer />);
    expect(screen.getByTestId("spectrum-mock")).toBeInTheDocument();

    mockMediaMode = "video";
    rerender(<NowPlayingDrawer />);
    expect(screen.queryByTestId("spectrum-mock")).not.toBeInTheDocument();

    await waitFor(() => {
      const frame = screen.getByTestId("video-aspect-frame");
      expect(frame).toHaveAttribute("data-aspect-ratio", "1.000");
    });
  });

  it("permite alternar o Modo Teatro ocultando o painel lateral e reabre ao selecionar Fila ou Letras", () => {
    render(<NowPlayingDrawer />);

    expect(screen.getByTestId("queue-view-mock")).toBeInTheDocument();

    const theaterBtn = screen.getByRole("button", {
      name: /Modo teatro: ocultar painel de fila e letras/i,
    });
    fireEvent.click(theaterBtn);

    expect(screen.queryByTestId("queue-view-mock")).not.toBeInTheDocument();

    const lyricsBtn = screen.getByTitle(/Abrir Letras/i);
    fireEvent.click(lyricsBtn);

    expect(setNowPlayingTabMock).toHaveBeenCalledWith("lyrics");
    expect(screen.getByTestId("queue-view-mock")).toBeInTheDocument();
  });

  it("reproduz o videoId da contraparte oficial (OMV) quando activeVideoId difere da faixa de álbum (ATV)", async () => {
    mockMediaMode = "video";
    mockActiveVideoId = "omv_official_clip";
    fetchStreamInfoCachedMock.mockResolvedValue({
      video_id: "omv_official_clip",
      title: mockTrack.title,
      artist: mockTrack.artist,
      stream_url: "https://example.googlevideo.com/omv_audio",
      video_stream_url: "https://example.googlevideo.com/omv_official.mp4",
      video_width: 1280,
      video_height: 720,
    });

    render(<NowPlayingDrawer />);

    await waitFor(() => {
      expect(fetchStreamInfoCachedMock).toHaveBeenCalledWith("omv_official_clip", 4500);
      const videoEl = document.querySelector("video") as HTMLVideoElement | null;
      expect(videoEl?.getAttribute("src")).toBe("https://example.googlevideo.com/omv_official.mp4");
    });
  });

  it("exibe capa com botão Play em vez de retângulo preto quando IFrame está pausado antes do primeiro frame", async () => {
    fetchStreamInfoCachedMock.mockResolvedValue({
      video_id: mockTrack.id,
      title: mockTrack.title,
      artist: mockTrack.artist,
      stream_url: "https://example.googlevideo.com/audio",
      video_stream_url: null,
    });

    const togglePlayMock = vi.fn();
    let capturedOnReady: (() => void) | undefined;
    window.YT = {
      Player: vi.fn(function (_el: string, opts: { events?: { onReady?: () => void } }) {
        capturedOnReady = opts.events?.onReady;
        return {
          mute: vi.fn(),
          unMute: vi.fn(),
          playVideo: vi.fn(),
          pauseVideo: vi.fn(),
          stopVideo: vi.fn(),
          seekTo: vi.fn(),
          getCurrentTime: vi.fn(() => 4),
          getDuration: vi.fn(() => 156),
          getPlayerState: vi.fn(() => 2),
          setVolume: vi.fn(),
          loadVideoById: vi.fn(),
          destroy: vi.fn(),
        };
      }),
    } as unknown as typeof window.YT;

    render(
      <NowPlayingVideo
        track={mockTrack}
        isActive={true}
        isPlaying={false}
        getExactPlaybackTime={() => 4}
        subscribePlaybackSync={subscribePlaybackSyncMock}
        onTogglePlayPause={togglePlayMock}
      />
    );

    await waitFor(() => {
      expect(capturedOnReady).toBeDefined();
    });

    act(() => {
      capturedOnReady?.();
    });

    expect(screen.getByTestId("video-paused-poster")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Reproduzir vídeo de Mesmerizer/i }));
    expect(togglePlayMock).toHaveBeenCalledTimes(1);
  });

  it("ativa e desativa o Modo Foco nas Letras ocultando o palco de mídia lateral", () => {
    mockNowPlayingTab = "lyrics";
    render(<NowPlayingDrawer />);

    expect(screen.getByTestId("lyrics-view-mock")).toHaveAttribute("data-focus-mode", "false");
    expect(
      screen.getByRole("tablist", { name: /Alternar entre música, vídeo e vinil/i })
    ).toBeInTheDocument();

    const focusBtn = screen.getByRole("button", { name: /Modo foco nas letras/i });
    fireEvent.click(focusBtn);

    expect(screen.getByTestId("lyrics-view-mock")).toHaveAttribute("data-focus-mode", "true");
    expect(
      screen.queryByRole("tablist", { name: /Alternar entre música, vídeo e vinil/i })
    ).not.toBeInTheDocument();

    const exitFocusBtn = screen.getByRole("button", { name: /Sair do modo foco nas letras/i });
    fireEvent.click(exitFocusBtn);

    expect(screen.getByTestId("lyrics-view-mock")).toHaveAttribute("data-focus-mode", "false");
    expect(
      screen.getByRole("tablist", { name: /Alternar entre música, vídeo e vinil/i })
    ).toBeInTheDocument();
  });

  it("renderiza o Modo Vinil imersivo em tela inteira sem painel de letras ou fila lateral", () => {
    mockMediaMode = "vinyl";
    mockNowPlayingTab = "lyrics";
    render(<NowPlayingDrawer />);

    expect(screen.getByTestId("vinyl-immersive-stage")).toBeInTheDocument();
    expect(screen.queryByTestId("lyrics-view-mock")).not.toBeInTheDocument();
    expect(screen.queryByTestId("queue-view-mock")).not.toBeInTheDocument();
    expect(document.querySelector("video")).toBeNull();
  });
});
