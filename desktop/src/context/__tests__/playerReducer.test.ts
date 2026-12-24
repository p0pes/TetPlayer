import { describe, it, expect, beforeEach } from "vitest";
import {
  playerReducer,
  createInitialQueueState,
  QueueState,
  SESSION_STORAGE_KEY,
  smartShuffleTracks,
  normalizeArtistKey,
} from "../playerReducer";
import { Track } from "../../types";

describe("playerReducer (FSM da Fila e Reprodução)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const mockTrack1: Track = { id: "1", title: "Faixa 1", artist: "Artista A" };
  const mockTrack2: Track = { id: "2", title: "Faixa 2", artist: "Artista B" };
  const mockTrack3: Track = { id: "3", title: "Faixa 3", artist: "Artista C" };
  const mockQueue: Track[] = [mockTrack1, mockTrack2, mockTrack3];

  it("deve inicializar com valores padrão seguros", () => {
    const state = createInitialQueueState();
    expect(state.currentTrack).toBeNull();
    expect(state.activeQueue).toEqual([]);
    expect(state.currentQueueIndex).toBe(-1);
    expect(state.isShuffle).toBe(false);
    expect(state.repeatMode).toBe("off");
    expect(state.isAutoplayRadio).toBe(true);
  });

  it("deve reproduzir faixa com fila preservando a ordem original quando shuffle está desativado", () => {
    const initialState = createInitialQueueState();
    const nextState = playerReducer(initialState, {
      type: "PLAY_TRACK_WITH_QUEUE",
      payload: {
        track: mockTrack2,
        queue: mockQueue,
        index: 1,
      },
    });

    expect(nextState.currentTrack?.id).toBe("2");
    expect(nextState.currentQueueIndex).toBe(1);
    expect(nextState.activeQueue).toHaveLength(3);
    expect(nextState.originalQueue).toEqual(mockQueue);
  });

  it("deve posicionar a música selecionada no topo e embaralhar o restante quando shuffle está ativo", () => {
    const stateWithShuffle: QueueState = {
      ...createInitialQueueState(),
      isShuffle: true,
    };

    const nextState = playerReducer(stateWithShuffle, {
      type: "PLAY_TRACK_WITH_QUEUE",
      payload: {
        track: mockTrack3,
        queue: mockQueue,
        index: 2,
      },
    });

    expect(nextState.currentTrack?.id).toBe("3");
    expect(nextState.currentQueueIndex).toBe(0);
    expect(nextState.activeQueue[0].id).toBe("3");
    expect(nextState.activeQueue).toHaveLength(3);
    expect(nextState.originalQueue).toEqual(mockQueue);
  });

  it("deve alternar modo shuffle e restaurar a ordem original ao desativar", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2, mockTrack3],
      originalQueue: [mockTrack1, mockTrack2, mockTrack3],
      currentTrack: mockTrack2,
      currentQueueIndex: 1,
      isShuffle: false,
    };

    // Ativa shuffle
    const shuffled = playerReducer(state, { type: "TOGGLE_SHUFFLE" });
    expect(shuffled.isShuffle).toBe(true);
    expect(shuffled.activeQueue[0].id).toBe("2"); // Música atual mantida na posição 0
    expect(shuffled.currentQueueIndex).toBe(0);

    // Desativa shuffle: restaura ordem da originalQueue
    const unshuffled = playerReducer(shuffled, { type: "TOGGLE_SHUFFLE" });
    expect(unshuffled.isShuffle).toBe(false);
    expect(unshuffled.activeQueue).toEqual(mockQueue);
    expect(unshuffled.currentQueueIndex).toBe(1); // Faixa 2 estava no índice 1 originalmente
  });

  it("deve remover faixa da fila e ajustar índice atual adequadamente", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2, mockTrack3],
      originalQueue: [mockTrack1, mockTrack2, mockTrack3],
      currentTrack: mockTrack3,
      currentQueueIndex: 2,
    };

    // Remove a faixa anterior (índice 0) -> índice atual deve decrementar
    const nextState = playerReducer(state, {
      type: "REMOVE_FROM_QUEUE",
      payload: { index: 0 },
    });

    expect(nextState.activeQueue).toHaveLength(2);
    expect(nextState.currentQueueIndex).toBe(1);
    expect(nextState.currentTrack?.id).toBe("3");
  });

  it("deve ciclar os modos de repetição: off -> all -> one -> off", () => {
    let state = createInitialQueueState();
    expect(state.repeatMode).toBe("off");

    state = playerReducer(state, { type: "CYCLE_REPEAT_MODE" });
    expect(state.repeatMode).toBe("all");

    state = playerReducer(state, { type: "CYCLE_REPEAT_MODE" });
    expect(state.repeatMode).toBe("one");

    state = playerReducer(state, { type: "CYCLE_REPEAT_MODE" });
    expect(state.repeatMode).toBe("off");
  });

  it("deve anexar faixas de rádio sem duplicar faixas já existentes", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2],
      originalQueue: [mockTrack1, mockTrack2],
      currentTrack: mockTrack1,
      currentQueueIndex: 0,
    };

    const nextState = playerReducer(state, {
      type: "APPEND_RADIO_TRACKS",
      payload: {
        tracks: [mockTrack2, mockTrack3], // mockTrack2 já existe
      },
    });

    expect(nextState.activeQueue).toHaveLength(3);
    expect(nextState.activeQueue.map((t) => t.id)).toEqual(["1", "2", "3"]);
  });

  it("deve reordenar a fila via REORDER_QUEUE e manter o currentQueueIndex sincronizado com a faixa tocando", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2, mockTrack3],
      originalQueue: [mockTrack1, mockTrack2, mockTrack3],
      currentTrack: mockTrack2,
      currentQueueIndex: 1,
    };

    // Move a faixa 3 (índice 2) para a posição da faixa 1 (índice 0)
    const reordered = playerReducer(state, {
      type: "REORDER_QUEUE",
      payload: { fromIndex: 2, toIndex: 0 },
    });

    // Nova ordem: [mockTrack3, mockTrack1, mockTrack2]
    expect(reordered.activeQueue.map((t) => t.id)).toEqual(["3", "1", "2"]);
    // A faixa 2 agora está no índice 2
    expect(reordered.currentQueueIndex).toBe(2);
    expect(reordered.currentTrack?.id).toBe("2");
  });

  it("não deve alterar o estado se os índices de REORDER_QUEUE forem inválidos ou iguais", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2],
      originalQueue: [mockTrack1, mockTrack2],
      currentTrack: mockTrack1,
      currentQueueIndex: 0,
    };

    const same = playerReducer(state, {
      type: "REORDER_QUEUE",
      payload: { fromIndex: 0, toIndex: 0 },
    });
    expect(same).toBe(state);

    const outOfBounds = playerReducer(state, {
      type: "REORDER_QUEUE",
      payload: { fromIndex: 0, toIndex: 99 },
    });
    expect(outOfBounds).toBe(state);
  });

  it("deve adicionar múltiplas faixas ao final da fila com ADD_TRACKS_TO_END", () => {
    const state: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1],
      originalQueue: [mockTrack1],
      currentTrack: mockTrack1,
      currentQueueIndex: 0,
    };

    const nextState = playerReducer(state, {
      type: "ADD_TRACKS_TO_END",
      payload: { tracks: [mockTrack2, mockTrack3] },
    });

    expect(nextState.activeQueue).toHaveLength(3);
    expect(nextState.activeQueue.map((t) => t.id)).toEqual(["1", "2", "3"]);
    expect(nextState.originalQueue.map((t) => t.id)).toEqual(["1", "2", "3"]);
  });

  it("deve restaurar sessão salva ao inicializar quando há dados persistidos (Item 4.3)", () => {
    const savedSession = {
      currentTrack: mockTrack2,
      activeQueue: mockQueue,
      originalQueue: mockQueue,
      currentQueueIndex: 1,
      currentTime: 42,
      duration: 180,
      isShuffle: true,
      repeatMode: "all",
      isAutoplayRadio: false,
      timestamp: Date.now(),
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(savedSession));

    const state = createInitialQueueState();
    expect(state.currentTrack?.id).toBe("2");
    expect(state.activeQueue).toHaveLength(3);
    expect(state.currentQueueIndex).toBe(1);
    expect(state.isShuffle).toBe(true);
    expect(state.repeatMode).toBe("all");
    expect(state.isAutoplayRadio).toBe(false);
  });

  it("deve preservar a ordem das faixas existentes quando preserveExistingCount é informado com shuffle ativo", () => {
    const mockTrack4: Track = { id: "4", title: "Faixa 4", artist: "Artista D" };
    const mockTrack5: Track = { id: "5", title: "Faixa 5", artist: "Artista E" };
    const stateWithShuffle: QueueState = {
      ...createInitialQueueState(),
      activeQueue: [mockTrack1, mockTrack2],
      originalQueue: [mockTrack1, mockTrack2],
      currentTrack: mockTrack1,
      currentQueueIndex: 0,
      isShuffle: true,
    };

    const combined = [mockTrack1, mockTrack2, mockTrack3, mockTrack4, mockTrack5];
    const nextState = playerReducer(stateWithShuffle, {
      type: "PLAY_TRACK_WITH_QUEUE",
      payload: {
        track: mockTrack3,
        queue: combined,
        index: 2,
        preserveExistingCount: 2,
      },
    });

    // As duas primeiras faixas devem permanecer intactas
    expect(nextState.activeQueue[0].id).toBe("1");
    expect(nextState.activeQueue[1].id).toBe("2");
    // A faixa selecionada da nova playlist entra no índice 2
    expect(nextState.activeQueue[2].id).toBe("3");
    expect(nextState.currentQueueIndex).toBe(2);
    expect(nextState.currentTrack?.id).toBe("3");
    expect(nextState.activeQueue).toHaveLength(5);
  });

  it("aplica Smart Shuffle anti-cluster (Item 1.4) evitando artistas colados e penalizando faixas recém-ouvidas", () => {
    expect(normalizeArtistKey("MIMI (feat. Kasane Teto)")).toBe("mimi");
    expect(normalizeArtistKey("MIMI, Hatsune Miku")).toBe("mimi");

    const catalog: Track[] = [
      { id: "m1", title: "M1", artist: "MIMI" },
      { id: "m2", title: "M2", artist: "MIMI (feat. Kasane Teto)" },
      { id: "m3", title: "M3", artist: "MIMI" },
      { id: "d1", title: "D1", artist: "DECO*27" },
      { id: "d2", title: "D2", artist: "DECO*27" },
      { id: "d3", title: "D3", artist: "DECO*27" },
      { id: "a1", title: "A1", artist: "Ado" },
      { id: "a2", title: "A2", artist: "Ado" },
      { id: "y1", title: "Y1", artist: "YOASOBI" },
    ];

    // PRNG determinístico simples (LCG) para reproduzibilidade 100%
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const spread = smartShuffleTracks(catalog, {
      seedArtist: "MIMI",
      smartSpread: true,
      rng,
    });

    // Permutação exata (nenhuma perda ou duplicação)
    expect(spread).toHaveLength(catalog.length);
    expect(new Set(spread.map((t) => t.id)).size).toBe(catalog.length);

    // Primeira faixa não repete o artista semente ("mimi")
    expect(normalizeArtistKey(spread[0].artist)).not.toBe("mimi");

    // Zero faixas adjacentes do mesmo artista principal
    for (let i = 1; i < spread.length; i++) {
      expect(normalizeArtistKey(spread[i].artist)).not.toBe(
        normalizeArtistKey(spread[i - 1].artist)
      );
    }

    // Faixas ouvidas nos últimos 60 minutos vão para o final após as inéditas
    const withRecent = smartShuffleTracks(catalog, {
      seedArtist: "YOASOBI",
      recentTrackIds: ["m1", "d1"],
      smartSpread: true,
      rng,
    });
    expect(withRecent).toHaveLength(catalog.length);
    const tailIds = new Set(withRecent.slice(-2).map((t) => t.id));
    expect(tailIds).toEqual(new Set(["m1", "d1"]));
  });

  it("degrada com segurança para Fisher-Yates puro em álbum de artista único", () => {
    const album: Track[] = [
      { id: "t1", title: "Faixa 1", artist: "Daft Punk" },
      { id: "t2", title: "Faixa 2", artist: "Daft Punk" },
      { id: "t3", title: "Faixa 3", artist: "Daft Punk" },
    ];
    const res = smartShuffleTracks(album, { seedArtist: "Daft Punk", smartSpread: true });
    expect(res).toHaveLength(3);
    expect(new Set(res.map((t) => t.id))).toEqual(new Set(["t1", "t2", "t3"]));
  });
});
