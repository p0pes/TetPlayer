import { useRef } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { VinylStage } from "../NowPlayingDrawer/VinylStage";
import { StickyCollectionHeader } from "../MainView/StickyCollectionHeader";
import { Sidebar } from "../Sidebar/Sidebar";
import { TimelineScrubber, formatRelativeTimeDelta } from "../Player/TimelineScrubber";
import { ShortcutOsd } from "../OSD/ShortcutOsd";
import { ShortcutsCheatsheetModal } from "../Modals/ShortcutsCheatsheetModal";
import { SettingsModal } from "../SettingsModal/SettingsModal";
import { triggerShortcutOsd } from "../../services/osd";
import { SettingsService, THEME_PALETTES } from "../../services/settings";
import {
  eventToShortcutBinding,
  formatShortcutBinding,
  matchesShortcut,
} from "../../services/shortcuts";
import { setCachedLyrics, clearLyricsCache } from "../../hooks/useLyrics";
import { Track } from "../../types";

const { invokeMock } = vi.hoisted(() => ({
  invokeMock: vi.fn().mockResolvedValue(false),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

const currentSample: Track = {
  id: "track_current",
  title: "Mystery",
  artist: "MIMI",
  album: "Single",
  duration_seconds: 180,
};

const nextSample: Track = {
  id: "track_next",
  title: "Lagtrain",
  artist: "inabakumori",
  duration_seconds: 250,
};

const handleNextTrackMock = vi.fn();
const handleSeekToMock = vi.fn();

vi.mock("../../context/PlayerContext", () => ({
  usePlayer: () => ({
    currentTrack: currentSample,
    isPlaying: true,
    togglePlayPause: vi.fn(),
    handlePrevTrack: vi.fn(),
    handleNextTrack: handleNextTrackMock,
    handleSeekTo: handleSeekToMock,
    getExactPlaybackTime: () => 45,
    isShuffle: false,
    toggleShuffle: vi.fn(),
    repeatMode: "off",
    cycleRepeatMode: vi.fn(),
    volume: 0.8,
    isMuted: false,
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    upcomingTracks: [nextSample],
  }),
  usePlaybackProgress: () => ({
    currentTime: 45,
    duration: 180,
    buffered: 135,
  }),
}));

vi.mock("../../services/likes", () => ({
  useLikedTrack: () => ({
    isLiked: false,
    toggleLike: vi.fn(),
  }),
}));

describe("Modo Vinil 2.0 (2.8–2.12), UI Polish (2.13–2.17) & Atalhos Customizáveis (4.6)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearLyricsCache();
    SettingsService.resetSettings();
    handleNextTrackMock.mockClear();
    handleSeekToMock.mockClear();
    invokeMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renderiza novidades do Modo Vinil 2.0 (Conceito A Braun Hi-Fi): OLED integrado NEXT, Knob de volume, Estúdio de cores/materiais, relógio, VU e lyric whisper", () => {
    setCachedLyrics("track_current", {
      synced: "[00:10.00]Primeiro verso\n[00:40.00]最新話がプロローグ\n[01:10.00]Verso futuro",
      plain: null,
      source: "LRCLIB",
    });

    render(
      <VinylStage
        mediaModeSwitcher={<div />}
        isFullscreen={false}
        onToggleFullscreen={vi.fn()}
        onExitFullscreen={vi.fn()}
        onCloseDrawer={vi.fn()}
      />
    );

    // 2.8: Linha "NEXT //" integrada dentro do visor OLED clicável
    const upNext = screen.getByTestId("vinyl-up-next-peek");
    expect(upNext).toHaveTextContent("Lagtrain");
    fireEvent.click(upNext);
    expect(handleNextTrackMock).toHaveBeenCalledTimes(1);

    // 2.12 & Conceito A: Relógio ambiente, Micro VU segmentado e Potenciômetro giratório circular de volume
    expect(screen.getByTestId("vinyl-ambient-clock")).toBeInTheDocument();
    expect(screen.getByTestId("vinyl-oled-vu-meter")).toBeInTheDocument();
    const knob = screen.getByTestId("vinyl-volume-knob");
    expect(knob).toBeInTheDocument();
    vi.spyOn(knob, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 80,
      bottom: 80,
      width: 80,
      height: 80,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    // Gira o botão de volume para o lado direito (horário do topo 12h -> 3h = +90° / 270° = +0.33 de volume)
    fireEvent.pointerDown(knob, { button: 0, pointerId: 3, clientX: 40, clientY: 5 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 75, clientY: 40 });
    fireEvent.pointerUp(window, { pointerId: 3, clientX: 75, clientY: 40 });

    // 2.9: Abre Estúdio da Vitrola pelo botão único do HUD superior direito e seleciona LED, Disco e Vitrola em PT-BR
    const disc = screen.getByTestId("vinyl-interactive-disc");
    const chassis = screen.getByTestId("vinyl-chassis");
    expect(disc).toHaveAttribute("data-disc-finish", "classic");
    expect(chassis).toHaveAttribute("data-chassis-finish", "anodized");

    fireEvent.click(screen.getByTestId("vinyl-studio-trigger"));
    expect(screen.getByTestId("vinyl-customizer-studio")).toBeInTheDocument();

    // Seleciona cor de LED independente (Verde Estúdio)
    fireEvent.click(screen.getByRole("menuitemradio", { name: /LED Verde Estúdio/i }));
    expect(SettingsService.getSetting("vinylLedColor")).toBe("emerald");

    // Seleciona prensagem do disco LP (Cobalto)
    expect(screen.getByTestId("vinyl-disc-menu")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Cobalto/i }));
    expect(disc).toHaveAttribute("data-disc-finish", "cobalt");
    expect(SettingsService.getSetting("vinylDiscFinish")).toBe("cobalt");

    // Alterna para a aba Vitrola e seleciona gabinete (Marfim Clássico)
    fireEvent.click(screen.getByTestId("vinyl-studio-tab-chassis"));
    expect(screen.getByTestId("vinyl-chassis-menu")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitemradio", { name: /Marfim Clássico/i }));
    expect(chassis).toHaveAttribute("data-chassis-finish", "ivory");
    expect(SettingsService.getSetting("vinylChassisFinish")).toBe("ivory");

    // 2.11: Sussurro de letra sincronizada (1 linha na base)
    expect(screen.queryByTestId("vinyl-lyric-whisper")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sussurro de letra no modo vinil" }));
    const whisper = screen.getByTestId("vinyl-lyric-whisper");
    expect(whisper).toHaveTextContent("最新話がプロローグ");
  });

  it("exibe StickyCollectionHeader (2.13) apenas quando a rolagem ultrapassa 160px", () => {
    function Harness() {
      const scrollRef = useRef<HTMLDivElement>(null);
      const heroRef = useRef<HTMLDivElement>(null);
      return (
        <div ref={scrollRef} data-testid="scroll-host">
          <StickyCollectionHeader
            heroRef={heroRef}
            scrollContainerRef={scrollRef}
            title="Miku & Teto Favorites"
            subtitle="42 músicas"
            isPlayingCollection={false}
            isPlayingAudio={false}
            onPlayToggle={vi.fn()}
          />
          <div ref={heroRef}>Hero</div>
        </div>
      );
    }

    render(<Harness />);
    const host = screen.getByTestId("scroll-host");
    const sticky = screen.getByTestId("sticky-collection-header");
    expect(sticky).toHaveAttribute("data-visible", "false");

    Object.defineProperty(host, "scrollTop", { value: 220, configurable: true });
    fireEvent.scroll(host);
    expect(sticky).toHaveAttribute("data-visible", "true");
    expect(sticky).toHaveTextContent("Miku & Teto Favorites");
  });

  it("alterna a Sidebar entre expandida e trilho compacto de 72px (2.14)", () => {
    render(
      <Sidebar
        activeTab="library"
        setActiveTab={vi.fn()}
        playlists={[]}
        isLoadingPlaylists={false}
        onRefreshPlaylists={vi.fn()}
        selectedPlaylist={null}
        onSelectPlaylist={vi.fn()}
        auth={null}
        isCheckingAuth={false}
        onRefreshAuth={vi.fn()}
        playlistHistory={{}}
        pinnedPlaylistIds={[]}
        setPinnedPlaylistIds={vi.fn()}
      />
    );

    expect(screen.queryByTestId("sidebar-rail")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recolher barra lateral" }));
    expect(screen.getByTestId("sidebar-rail")).toBeInTheDocument();
    expect(SettingsService.getSetting("sidebarCollapsed")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Expandir barra lateral" }));
    expect(screen.queryByTestId("sidebar-rail")).not.toBeInTheDocument();
    expect(SettingsService.getSetting("sidebarCollapsed")).toBe(false);
  });

  it("exibe barra de buffer GPU e delta relativo (+0:45 / -0:20) no TimelineScrubber (2.16)", () => {
    expect(formatRelativeTimeDelta(87, 45)).toBe("+0:42");
    expect(formatRelativeTimeDelta(27, 45)).toBe("-0:18");
    expect(formatRelativeTimeDelta(45.2, 45)).toBeNull();

    render(<TimelineScrubber onSeek={handleSeekToMock} currentTrack={currentSample} />);

    // 135s de 180s = 0.7500
    const bufferBar = screen.getByTestId("scrubber-buffer-bar");
    expect(bufferBar.style.transform).toBe("scaleX(0.7500)");

    const scrubber = screen.getByTestId("timeline-scrubber");
    const hoverTarget = bufferBar.parentElement!.parentElement!.parentElement!;
    vi.spyOn(hoverTarget, "getBoundingClientRect").mockReturnValue({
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

    // Hover em 50% (90s -> +0:45 em relação a 45s)
    fireEvent.mouseMove(hoverTarget, { clientX: 100 });
    expect(scrubber).toContainElement(screen.getByTestId("scrubber-hover-delta"));
    expect(screen.getByTestId("scrubber-hover-delta")).toHaveTextContent("+0:45");
  });

  it("exibe e oculta o Micro-OSD translúcido de atalhos após 1.1s (2.15)", () => {
    vi.useFakeTimers();
    render(<ShortcutOsd />);

    expect(screen.queryByTestId("shortcut-micro-osd")).not.toBeInTheDocument();

    act(() => {
      triggerShortcutOsd({ icon: "volume", label: "Volume", badge: "85%" });
    });

    const osd = screen.getByTestId("shortcut-micro-osd");
    expect(osd).toHaveTextContent("Volume");
    expect(osd).toHaveTextContent("85%");

    act(() => {
      vi.advanceTimersByTime(1400);
    });
    expect(screen.queryByTestId("shortcut-micro-osd")).not.toBeInTheDocument();
  });

  it("suporta atalhos customizáveis + ABNT2 '?', Cheatsheet Modal (4.6) e busca/preview no SettingsModal (2.17)", () => {
    expect(
      eventToShortcutBinding({
        code: "KeyB",
        key: "b",
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
      })
    ).toBe("Ctrl+KeyB");
    expect(formatShortcutBinding("Ctrl+KeyB")).toBe("Ctrl + B");

    // Suporte ABNT2 para '?' (Ctrl+Alt+KeyW produzindo key '?')
    expect(
      matchesShortcut(
        {
          code: "KeyW",
          key: "?",
          ctrlKey: true,
          metaKey: false,
          altKey: true,
          shiftKey: false,
        },
        "openShortcutsHelp"
      )
    ).toBe(true);

    // Renderiza Cheatsheet Modal
    const onCloseHelp = vi.fn();
    render(<ShortcutsCheatsheetModal isOpen={true} onClose={onCloseHelp} />);
    expect(screen.getByTestId("shortcuts-cheatsheet-modal")).toBeInTheDocument();
    expect(screen.getByText("Recolher / Expandir Barra Lateral")).toBeInTheDocument();

    // Prévia de tema sem persistência (2.17)
    SettingsService.updateSetting("accentTheme", "ruby");
    SettingsService.previewAccentTheme("emerald");
    expect(document.documentElement.getAttribute("data-theme")).toBe("emerald");
    expect(SettingsService.getSetting("accentTheme")).toBe("ruby");
    SettingsService.previewAccentTheme(null);
    expect(document.documentElement.getAttribute("data-theme")).toBe("ruby");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe(
      THEME_PALETTES.ruby.primary
    );

    // Busca rápida no SettingsModal encontra Discord mesmo partindo da aba Áudio
    render(
      <SettingsModal
        isOpen={true}
        onClose={vi.fn()}
        auth={null}
        isCheckingAuth={false}
        onRefreshAuth={async () => {}}
      />
    );
    const searchInput = screen.getByTestId("settings-quick-search");
    fireEvent.change(searchInput, { target: { value: "discord" } });
    expect(screen.getByText(/Discord Rich Presence/i)).toBeInTheDocument();
  });
});
