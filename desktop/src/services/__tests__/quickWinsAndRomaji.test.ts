import { describe, it, expect, vi, beforeEach } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { AudioEngine } from "../audioEngine";
import { playerReducer, QueueState } from "../../context/playerReducer";
import { LocalCacheService } from "../cache";
import { LikesService } from "../likes";
import {
  buildLibraryTrackMap,
  findDuplicatePlaylistTracks,
  getExistingTrackCountByPlaylist,
} from "../libraryIndex";
import {
  clearRomajiMemoryCache,
  computeLinesSignature,
  fetchRomajiLyrics,
  getCachedRomajiLines,
  hasCjkOrKana,
} from "../romaji";
import { Playlist, Track } from "../../types";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

const invokeMock = vi.mocked(invoke);

const sampleTracks: Track[] = [
  { id: "trk_1", title: "Mesmerizer", artist: "32ki", set_video_id: "sv_1" },
  { id: "trk_2", title: "Static", artist: "FLAVOR FOLEY", set_video_id: "sv_2" },
  { id: "trk_1", title: "Mesmerizer", artist: "32ki", set_video_id: "sv_3" },
  { id: "trk_4", title: "  static ", artist: "flavor foley", set_video_id: "sv_4" },
];

describe("Vitórias Rápidas (1.3, 4.5, 5.3, 5.5) & Romaji (3.2)", () => {
  beforeEach(() => {
    localStorage.clear();
    clearRomajiMemoryCache();
    invokeMock.mockReset();
  });

  describe("1.3 AudioEngine.setOutputDevice (setSinkId)", () => {
    it("aplica setSinkId nos dois decks quando disponível e armazena o ID selecionado", async () => {
      const engine = new AudioEngine();
      const spy1 = vi.fn().mockResolvedValue(undefined);
      const spy2 = vi.fn().mockResolvedValue(undefined);
      // @ts-expect-error acesso aos decks internos em teste unitário
      engine.primaryDeck.audio.setSinkId = spy1;
      // @ts-expect-error acesso aos decks internos em teste unitário
      engine.secondaryDeck.audio.setSinkId = spy2;

      const ok = await engine.setOutputDevice("dac_usb_123");
      expect(ok).toBe(true);
      expect(engine.getOutputDeviceId()).toBe("dac_usb_123");
      expect(spy1).toHaveBeenCalledWith("dac_usb_123");
      expect(spy2).toHaveBeenCalledWith("dac_usb_123");
    });

    it("retorna false sem lançar erro quando o ambiente não suporta setSinkId", async () => {
      const engine = new AudioEngine();
      const ok = await engine.setOutputDevice("device_x");
      expect(ok).toBe(false);
      expect(engine.getOutputDeviceId()).toBe("device_x");
    });
  });

  describe("4.5 Queue Undo (RESTORE_QUEUE_SNAPSHOT)", () => {
    it("restaura exatamente a fila anterior, índice atual e modo shuffle", () => {
      const replacedState: QueueState = {
        currentTrack: sampleTracks[1],
        activeQueue: [sampleTracks[1]],
        originalQueue: [sampleTracks[1]],
        currentQueueIndex: 0,
        isShuffle: false,
        repeatMode: "off",
        isAutoplayRadio: true,
      };

      const restored = playerReducer(replacedState, {
        type: "RESTORE_QUEUE_SNAPSHOT",
        payload: {
          currentTrack: sampleTracks[0],
          activeQueue: [sampleTracks[0], sampleTracks[1]],
          originalQueue: [sampleTracks[0], sampleTracks[1]],
          currentQueueIndex: 0,
          isShuffle: true,
        },
      });

      expect(restored.currentTrack?.id).toBe("trk_1");
      expect(restored.activeQueue).toHaveLength(2);
      expect(restored.currentQueueIndex).toBe(0);
      expect(restored.isShuffle).toBe(true);
    });
  });

  describe("5.3 Detector de Duplicatas & 5.5 Indicador Já na Biblioteca/Playlist", () => {
    it("detecta duplicatas por videoId e por título+artista normalizados preservando a 1ª ocorrência", () => {
      const duplicates = findDuplicatePlaylistTracks(sampleTracks);
      expect(duplicates).toHaveLength(2);
      expect(duplicates.map((d) => d.set_video_id)).toEqual(["sv_3", "sv_4"]);
    });

    it("mapeia faixas já presentes em playlists em cache e Músicas Curtidas", () => {
      const playlists: Playlist[] = [
        { id: "PL_VOCALOID", title: "Miku & Teto" },
        { id: "PL_OTHER", title: "Outras" },
      ];
      LocalCacheService.saveCachedPlaylistTracks("PL_VOCALOID", [sampleTracks[0]]);
      LikesService.reconcileLikedTracks([sampleTracks[0], sampleTracks[1]]);

      const trackMap = buildLibraryTrackMap(playlists);
      expect(trackMap.get("trk_1")).toEqual(["Miku & Teto", "Músicas Curtidas"]);
      expect(trackMap.get("trk_2")).toEqual(["Músicas Curtidas"]);

      const counts = getExistingTrackCountByPlaylist(playlists, [sampleTracks[0]]);
      expect(counts.get("PL_VOCALOID")).toBe(1);
      expect(counts.get("PL_OTHER")).toBeUndefined();
    });
  });

  describe("3.2 Serviço de Romanização (Romaji) com Cache 2 Camadas", () => {
    it("detecta caracteres japoneses/CJK/coreanos corretamente", () => {
      expect(hasCjkOrKana("月が綺麗ねと言われたい！")).toBe(true);
      expect(hasCjkOrKana("初音ミク")).toBe(true);
      expect(hasCjkOrKana("귀귀")).toBe(true);
      expect(hasCjkOrKana("Bohemian Rhapsody")).toBe(false);
    });

    it("usa o cache persistente SQLite quando presente sem chamar romanize_lyrics", async () => {
      const lines = ["月が綺麗ね", "Hello"];
      const expected = ["Tsuki ga kirei ne", ""];
      invokeMock.mockResolvedValueOnce(JSON.stringify(expected));

      const res = await fetchRomajiLyrics("vid_jp_1", lines);
      expect(res).toEqual(expected);
      expect(invokeMock).toHaveBeenCalledTimes(1);
      expect(invokeMock).toHaveBeenCalledWith("get_from_db_cache", {
        key: `tetplayer_romaji_v3_vid_jp_1_${computeLinesSignature(lines)}`,
      });
      expect(getCachedRomajiLines("vid_jp_1", lines)).toEqual(expected);
    });

    it("chama romanize_lyrics em cache miss e persiste resultado no SQLite e memória", async () => {
      const lines = ["君はできない子", "Yeah"];
      const converted = ["Kimi wa dekinai ko", ""];
      invokeMock
        .mockResolvedValueOnce(null) // get_from_db_cache miss
        .mockResolvedValueOnce(converted) // romanize_lyrics
        .mockResolvedValueOnce(undefined); // save_to_db_cache

      const res = await fetchRomajiLyrics("vid_jp_2", lines);
      expect(res).toEqual(converted);
      expect(invokeMock).toHaveBeenNthCalledWith(2, "romanize_lyrics", { lines });
      expect(invokeMock).toHaveBeenNthCalledWith(3, "save_to_db_cache", {
        key: `tetplayer_romaji_v3_vid_jp_2_${computeLinesSignature(lines)}`,
        value: JSON.stringify(converted),
      });
      // Segunda chamada vem da memória em 0ms sem IPC
      const second = await fetchRomajiLyrics("vid_jp_2", lines);
      expect(second).toEqual(converted);
      expect(invokeMock).toHaveBeenCalledTimes(3);
    });
  });
});
