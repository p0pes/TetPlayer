import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { StatsView } from "../StatsView/StatsView";
import { StatsShareModal } from "../StatsView/StatsShareModal";
import { Sidebar } from "../Sidebar/Sidebar";
import { TitleBar } from "../TitleBar/TitleBar";
import { TrackRow } from "../MainView/TrackRow";
import { TimelineScrubber } from "../Player/TimelineScrubber";
import { SettingsModal } from "../SettingsModal/SettingsModal";
import { SettingsService } from "../../services/settings";
import {
  formatTrackCount,
  formatCollectionDuration,
  formatPlaylistSubtitle,
} from "../../utils/formatters";
import { PlaybackStats, Track } from "../../types";

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    isMaximized: vi.fn().mockResolvedValue(false),
    onResized: vi.fn().mockResolvedValue(() => {}),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
    hide: vi.fn(),
  }),
}));

const sampleTrack: Track = {
  id: "trk_1",
  title: "Mystery",
  artist: "MIMI",
  album: "Single",
  duration: "",
  duration_seconds: 185,
};

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: sampleTrack,
    isPlaying: true,
    togglePlayPause: vi.fn(),
    handlePrevTrack: vi.fn(),
    handleNextTrack: vi.fn(),
    handleSeekTo: vi.fn(),
    getExactPlaybackTime: () => 60,
    isShuffle: false,
    toggleShuffle: vi.fn(),
    repeatMode: "off",
    cycleRepeatMode: vi.fn(),
    volume: 0.8,
    isMuted: false,
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    upcomingTracks: [],
  }),
  usePlaybackProgress: () => ({
    currentTime: 60,
    duration: 180,
    buffered: 120,
  }),
  triggerTrackContextMenu: vi.fn(),
  triggerPlayNext: vi.fn(),
}));

vi.mock("../../services/likes", () => ({
  useLikedTrack: () => ({
    isLiked: false,
    toggleLike: vi.fn(),
  }),
}));

vi.mock("../../services/downloads", () => ({
  useTrackDownload: () => ({
    isDownloaded: false,
    isDownloading: false,
  }),
  DownloadsService: {
    getDownloadedCount: () => 0,
    subscribe: () => () => {},
  },
}));

const sampleWrappedStats: PlaybackStats = {
  total_plays: 142,
  total_time_seconds: 28800,
  unique_artists: 24,
  unique_tracks: 58,
  top_tracks: [
    {
      track_id: "trk_top",
      title: "Override",
      artist: "Yoshida Yasei",
      album: "Override",
      artwork_url: "https://example.com/override.jpg",
      play_count: 34,
      last_played: 1700000100,
    },
  ],
  top_artists: [
    {
      artist: "MIMI",
      play_count: 105,
      track_count: 14,
    },
  ],
  recent_tracks: [],
  favorite_period: {
    id: "night",
    label: "Noite",
    range_label: "18h – 00h",
    play_count: 88,
    share_percent: 62,
    peak_hour: 22,
  },
  active_days: 12,
  current_streak_days: 5,
  longest_streak_days: 7,
  period_discovery: {
    track_id: "trk_disc",
    title: "Lagtrain",
    artist: "inabakumori",
    album: "Anticyclone",
    artwork_url: "https://example.com/lagtrain.jpg",
    play_count: 9,
    last_played: 1700000200,
  },
  milestones: [
    {
      id: "fan_100",
      title: "Top Fã: 100 plays",
      subtitle: "MIMI • 105 reproduções",
      badge: "100+",
      kind: "artist_fan",
    },
    {
      id: "streak_7",
      title: "Sequência de 7 dias",
      subtitle: "12 dias ativos ouvindo música",
      badge: "7d",
      kind: "streak",
    },
  ],
};

describe("Bateria de Correções (#01–#11), Padronização Visual (6.5), Densidade (2.7) e Offline Wrapped (6.9)", () => {
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    localStorage.clear();
    SettingsService.resetSettings();
    invokeMock.mockReset();
    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === "get_playback_stats") return Promise.resolve(sampleWrappedStats);
      return Promise.resolve(null);
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
  });

  it("padroniza formatadores de contagem/duração preservando o autor na Sidebar (Seção 6.5.B)", () => {
    expect(formatTrackCount(1)).toBe("1 música");
    expect(formatTrackCount(113)).toBe("113 músicas");
    expect(formatCollectionDuration(1027)).toBe("17 min");
    expect(formatCollectionDuration(3725)).toBe("1h 2m");

    expect(
      formatPlaylistSubtitle({
        id: "VLPL123",
        title: "Miku + Teto",
        subtitle: "P0pes • 114 itens",
        track_count: "113 músicas",
      })
    ).toBe("P0pes • 113 músicas");

    expect(
      formatPlaylistSubtitle({
        id: "VLLM",
        title: "Músicas Curtidas",
        subtitle: "Auto-playlist",
      })
    ).toBe("Playlist automática");
  });

  it("#04 & 6.9: renderiza StatsShareModal via createPortal em document.body com z-[70], ARIA dialog e alternador Resumo/Retrospectiva", () => {
    const wrapper = document.createElement("div");
    render(
      <StatsShareModal
        stats={sampleWrappedStats}
        timeframe={30}
        isOpen={true}
        initialMode="wrapped"
        onClose={vi.fn()}
      />,
      { container: wrapper }
    );

    // Portalizado diretamente em document.body (fora do container local)
    expect(wrapper.querySelector("[data-testid='stats-share-modal']")).toBeNull();
    const dialog = screen.getByTestId("stats-share-modal");
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.className).toContain("z-[70]");
    expect(screen.getByText("Compartilhar Retrospectiva Musical")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Resumo/i }));
    expect(screen.getByText("Compartilhar Resumo Mensal")).toBeInTheDocument();
  });

  it("6.9 & 6.5.A: renderiza Offline Wrapped (carrossel de stories + conquistas locais) sem jargão SQLite e toca a Descoberta do Período", async () => {
    const onPlayTrack = vi.fn();
    render(<StatsView onPlayTrack={onPlayTrack} />);

    await waitFor(() => {
      expect(screen.getByTestId("offline-wrapped-section")).toBeInTheDocument();
    });

    expect(screen.queryByText(/SQLite/i)).toBeNull();
    expect(screen.getByTestId("wrapped-slide-period")).toHaveTextContent("Noite (18h – 00h)");
    expect(screen.getByTestId("listening-milestones-grid")).toHaveTextContent("Top Fã: 100 plays");
    expect(screen.getByTestId("listening-milestones-grid")).toHaveTextContent("Sequência de 7 dias");

    const playDiscoveryBtn = screen.getByTestId("play-discovery-track-btn");
    fireEvent.click(playDiscoveryBtn);
    expect(onPlayTrack).toHaveBeenCalledWith(
      expect.objectContaining({ id: "trk_disc", title: "Lagtrain" }),
      expect.any(Array),
      0
    );
  });

  it("#05: auto-recolhe a Sidebar abaixo de 960px sem sobrescrever a preferência manual salva", () => {
    expect(SettingsService.getSetting("sidebarCollapsed")).toBe(false);

    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 820,
    });

    const { container } = render(
      <Sidebar
        activeTab="library"
        setActiveTab={vi.fn()}
        playlists={[]}
        isLoadingPlaylists={false}
        onRefreshPlaylists={vi.fn()}
        selectedPlaylist={null}
        onSelectPlaylist={vi.fn()}
        albums={[]}
        isLoadingAlbums={false}
        onRefreshAlbums={vi.fn()}
        selectedAlbum={null}
        onSelectAlbum={vi.fn()}
        auth={null}
        isCheckingAuth={false}
        onRefreshAuth={vi.fn()}
        onOpenSettings={vi.fn()}
        playlistHistory={{}}
        pinnedPlaylistIds={[]}
        setPinnedPlaylistIds={vi.fn()}
        hideCollectionFilterPills={true}
      />
    );

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    const aside = container.querySelector("aside");
    expect(aside?.style.width).toBe("72px");
    // Preferência persistida do usuário permanece intacta (false)
    expect(SettingsService.getSetting("sidebarCollapsed")).toBe(false);
  });

  it("#08, #10, #11 & 2.7: eleva tooltip do TimelineScrubber, mantém coluna fixa w-10 na TrackRow, aplica Densidade Compacta (42px) e exibe Modo Vinil na TitleBar", () => {
    // #08 TimelineScrubber tooltip elevado (mb-12)
    render(<TimelineScrubber onSeek={vi.fn()} />);
    const scrubberRoot = screen.getByTestId("timeline-scrubber");
    const interactiveTrack = scrubberRoot.children[1] as HTMLElement;
    vi.spyOn(interactiveTrack, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 20,
      width: 200,
      height: 20,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.mouseMove(interactiveTrack, { clientX: 100 });
    const tooltip = screen.getByTestId("scrubber-hover-tooltip");
    expect(tooltip.className).toContain("mb-12");

    // 2.7 Seleciona Densidade Compacta nas Configurações > Aparência
    render(
      <SettingsModal
        isOpen={true}
        initialTab="appearance"
        onClose={vi.fn()}
        auth={null}
        isCheckingAuth={false}
        onRefreshAuth={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId("ui-density-compact"));
    expect(SettingsService.getSetting("uiDensity")).toBe("compact");
    expect(document.documentElement.getAttribute("data-density")).toBe("compact");

    // #10 + 2.7 TrackRow com altura compacta h-[42px] e coluna fixa w-10 mesmo sem duração
    const { container: rowContainer } = render(
      <TrackRow
        track={sampleTrack}
        index={0}
        isCurrent={false}
        isPlaying={false}
        isLoadingThis={false}
        savedInPlaylists={["Favoritas"]}
        onPlay={vi.fn()}
      />
    );
    const rowEl = rowContainer.firstElementChild as HTMLElement;
    expect(rowEl.className).toContain("h-[42px]");
    expect(rowEl.getAttribute("role")).toBe("button");
    expect(rowContainer.querySelector(".w-10")).not.toBeNull();

    // #11 TitleBar breadcrumb exibe "Modo Vinil" quando gaveta aberta em modo vinyl
    render(
      <TitleBar
        activeTab="library"
        selectedPlaylist={null}
        isNowPlayingOpen={true}
        nowPlayingTab="queue"
        nowPlayingMediaMode="vinyl"
        showLyrics={false}
      />
    );
    expect(screen.getByText("Modo Vinil")).toBeInTheDocument();
  });
});
