import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchStreamInfoCached,
  prefetchStreamInfo,
  clearStreamCache,
  getCachedStreamInfo,
  fetchVideoCounterpartCached,
  getCachedVideoCounterpart,
  mapCounterpartTimestamp,
} from "../streamCache";
import { invoke } from "@tauri-apps/api/core";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

describe("StreamCache (Cache e Prefetch Instantâneo de Streams)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearStreamCache();
  });

  it("deve buscar e cachear stream com sucesso", async () => {
    const mockStream = {
      video_id: "vid1",
      title: "Song 1",
      artist: "Artist 1",
      stream_url: "https://example.com/audio.opus",
    };
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(mockStream);

    const first = await fetchStreamInfoCached("vid1");
    expect(first).toEqual(mockStream);
    expect(invoke).toHaveBeenCalledTimes(1);

    // Segunda chamada deve resolver via cache sem disparar IPC novamente
    const second = await fetchStreamInfoCached("vid1");
    expect(second).toEqual(mockStream);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("deve respeitar timeout e cair para null quando a rede atrasar", async () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      () => new Promise((resolve) => setTimeout(resolve, 500))
    );

    const res = await fetchStreamInfoCached("slow_vid", 50);
    expect(res).toBeNull();
  });

  it("deve disparar prefetch em background sem lançar exceções", () => {
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    expect(() => prefetchStreamInfo("next_track_vid")).not.toThrow();
    expect(invoke).toHaveBeenCalledWith("get_stream_info", { videoId: "next_track_vid" });
  });

  it("deve retornar stream síncrono em 0ms quando presente em memória", async () => {
    const mockStream = {
      video_id: "sync_vid",
      title: "Sync Song",
      artist: "Sync Artist",
      stream_url: "https://example.com/sync.opus",
    };
    (invoke as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(mockStream);

    expect(getCachedStreamInfo("sync_vid")).toBeNull();
    await fetchStreamInfoCached("sync_vid");
    expect(getCachedStreamInfo("sync_vid")).toEqual(mockStream);
  });

  it("deve popular o cache mesmo quando o timeout do chamador expira antes da resposta IPC", async () => {
    const lateStream = {
      video_id: "late_vid",
      title: "Late Song",
      artist: "Late Artist",
      stream_url: "https://example.com/late.opus",
      video_stream_url: "https://example.com/late.mp4",
    };

    let resolveInvoke!: (val: typeof lateStream) => void;
    (invoke as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveInvoke = resolve;
        })
    );

    const timedOut = await fetchStreamInfoCached("late_vid", 20);
    expect(timedOut).toBeNull();
    expect(getCachedStreamInfo("late_vid")).toBeNull();

    // IPC conclui posteriormente em background e deve hidratar o cache automaticamente
    resolveInvoke(lateStream);
    await new Promise((r) => setTimeout(r, 10));

    expect(getCachedStreamInfo("late_vid")).toEqual(lateStream);
  });

  it("deve ignorar cache antigo quando forceRefresh for true", async () => {
    const oldStream = {
      video_id: "refresh_vid",
      title: "Song",
      artist: "Artist",
      stream_url: "https://example.com/old.opus",
      video_stream_url: "https://example.com/old.mp4",
    };
    const freshStream = {
      ...oldStream,
      video_stream_url: "https://example.com/fresh.mp4",
    };

    (invoke as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(oldStream)
      .mockResolvedValueOnce(freshStream);

    expect(await fetchStreamInfoCached("refresh_vid")).toEqual(oldStream);
    expect(await fetchStreamInfoCached("refresh_vid", 1000, true)).toEqual(freshStream);
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(getCachedStreamInfo("refresh_vid")).toEqual(freshStream);
  });

  it("deve cachear contraparte oficial (ATV -> OMV) e pré-aquecer o StreamInfo do videoclipe", async () => {
    const mockCounterpart = {
      source_video_id: "atv_01",
      audio_video_id: "atv_01",
      music_video_id: "omv_99",
      has_distinct_counterpart: true,
      source_type: "ATV",
      resolution_source: "counterpart",
      audio_duration_seconds: 210,
      video_duration_seconds: 240,
      segments: [{ audio_start_ms: 0, video_start_ms: 30000, duration_ms: 210000 }],
    };

    (invoke as unknown as ReturnType<typeof vi.fn>).mockImplementation((cmd: string) => {
      if (cmd === "get_video_counterpart") return Promise.resolve(mockCounterpart);
      return Promise.resolve(null);
    });

    const first = await fetchVideoCounterpartCached("atv_01", "Song", "Artist");
    expect(first).toEqual(mockCounterpart);
    expect(getCachedVideoCounterpart("atv_01")).toEqual(mockCounterpart);
    expect(invoke).toHaveBeenCalledWith("get_video_counterpart", {
      videoId: "atv_01",
      title: "Song",
      artist: "Artist",
    });
    expect(invoke).toHaveBeenCalledWith("get_stream_info", { videoId: "omv_99" });

    // Mapeamento bidirecional usando segmentMap (intro cinematográfica de 30s no clipe)
    expect(mapCounterpartTimestamp(15, mockCounterpart, "audioToVideo")).toBeCloseTo(45, 2);
    expect(mapCounterpartTimestamp(45, mockCounterpart, "videoToAudio")).toBeCloseTo(15, 2);
  });
});

