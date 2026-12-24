import { Track, RepeatMode } from "../types";

export interface QueueState {
  currentTrack: Track | null;
  activeQueue: Track[];
  originalQueue: Track[];
  currentQueueIndex: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isAutoplayRadio: boolean;
}

export type QueueAction =
  | {
      type: "PLAY_TRACK_WITH_QUEUE";
      payload: {
        track: Track;
        queue: Track[];
        index: number;
        preserveExistingCount?: number;
        preservedOriginalQueue?: Track[];
        smartShuffle?: boolean;
        recentTrackIds?: string[];
      };
    }
  | { type: "PLAY_FROM_QUEUE"; payload: { index: number } }
  | { type: "REMOVE_FROM_QUEUE"; payload: { index: number } }
  | { type: "CLEAR_UPCOMING_QUEUE" }
  | {
      type: "TOGGLE_SHUFFLE";
      payload?: {
        smartShuffle?: boolean;
        recentTrackIds?: string[];
      };
    }
  | {
      type: "SET_SHUFFLE";
      payload: boolean;
      options?: {
        smartShuffle?: boolean;
        recentTrackIds?: string[];
      };
    }
  | { type: "CYCLE_REPEAT_MODE" }
  | { type: "SET_REPEAT_MODE"; payload: RepeatMode }
  | { type: "TOGGLE_AUTOPLAY_RADIO" }
  | { type: "SET_AUTOPLAY_RADIO"; payload: boolean }
  | { type: "APPEND_RADIO_TRACKS"; payload: { tracks: Track[] } }
  | { type: "INSERT_NEXT"; payload: { track: Track } }
  | { type: "ADD_TO_END"; payload: { track: Track } }
  | { type: "ADD_TRACKS_TO_END"; payload: { tracks: Track[] } }
  | { type: "SET_TRACK_INDEX"; payload: { index: number } }
  | { type: "REORDER_QUEUE"; payload: { fromIndex: number; toIndex: number } }
  | {
      type: "RESTORE_QUEUE_SNAPSHOT";
      payload: {
        currentTrack: Track | null;
        activeQueue: Track[];
        originalQueue: Track[];
        currentQueueIndex: number;
        isShuffle: boolean;
      };
    };

/**
 * Embaralha um array via algoritmo Fisher-Yates de forma pura
 */
export function shuffleArray<T>(items: T[], rng: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Normaliza a chave do artista principal de uma faixa para evitar clusters do mesmo artista
 * (ex.: "MIMI (feat. Kasane Teto)" e "MIMI" compartilham a mesma chave "mimi").
 */
export function normalizeArtistKey(artist?: string | null): string {
  if (!artist) return "";
  return artist
    .toLowerCase()
    .replace(/\s*[\(\[]\s*(?:feat\.?|ft\.?|part\.?|with|prod\.?)\b[^\)\]]*[\)\]]/gi, "")
    .split(/\s*(?:,|&|\/|\bx\b|\bfeat\.?\b|\bft\.?\b|\bpart\.?\b|\be\b)\s*/i)[0]
    .replace(/\s+/g, " ")
    .trim();
}

export interface SmartShuffleOptions {
  /** Artista da faixa que toca imediatamente antes da lista embaralhada (evita repetir na transição). */
  seedArtist?: string | null;
  /** IDs de faixas ouvidas nos últimos 60 minutos (recebem penalidade para irem mais ao fundo). */
  recentTrackIds?: ReadonlySet<string> | string[];
  /** Ativa o espalhamento anti-cluster de artista + penalidade de recém-ouvidas (Item 1.4). */
  smartSpread?: boolean;
  /** PRNG injetável para testes determinísticos. */
  rng?: () => number;
}

function spreadByArtist(
  tracks: Track[],
  seedArtistKey: string,
  rng: () => number
): Track[] {
  if (tracks.length <= 1) return [...tracks];

  // Agrupa por artista principal e embaralha cada balde via Fisher-Yates imparcial
  const buckets = new Map<string, Track[]>();
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    const key = normalizeArtistKey(t.artist) || `__unknown_${i}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(t);
  }

  // Se todos os itens são do mesmo artista ou todos são distintos, Fisher-Yates puro basta
  if (buckets.size === 1) {
    return shuffleArray(tracks, rng);
  }
  if (buckets.size === tracks.length) {
    const pure = shuffleArray(tracks, rng);
    if (seedArtistKey && normalizeArtistKey(pure[0].artist) === seedArtistKey && pure.length > 1) {
      const swapIdx = pure.findIndex((t, idx) => idx > 0 && normalizeArtistKey(t.artist) !== seedArtistKey);
      if (swapIdx > 0) {
        [pure[0], pure[swapIdx]] = [pure[swapIdx], pure[0]];
      }
    }
    return pure;
  }

  // Posicionamento estratificado com offset aleatório uniforme por artista (algoritmo estilo Spotify/Plexamp)
  const positioned: Array<{ track: Track; key: string; pos: number }> = [];
  for (const [key, list] of buckets.entries()) {
    const shuffledBucket = shuffleArray(list, rng);
    const m = shuffledBucket.length;
    const baseOffset = rng();
    for (let k = 0; k < m; k++) {
      // Jitter pequeno dentro da fatia [0, 1/m) mantém espaçamento equilibrado sem previsibilidade
      const jitter = (rng() - 0.5) * 0.28;
      const rawPos = (k + baseOffset + jitter) / m;
      const pos = ((rawPos % 1) + 1) % 1;
      positioned.push({ track: shuffledBucket[k], key, pos });
    }
  }

  positioned.sort((a, b) => a.pos - b.pos);
  const result = positioned.map((entry) => entry.track);

  // Passe final anti-adjacência: garante zero artistas colados sempre que matematicamente possível
  for (let i = 0; i < result.length; i++) {
    const prevKey = i === 0 ? seedArtistKey : normalizeArtistKey(result[i - 1].artist);
    const curKey = normalizeArtistKey(result[i].artist);
    if (!prevKey || !curKey || curKey !== prevKey) continue;

    // 1) Tenta trocar com o próximo item à frente que não colida nem com prevKey nem com vizinhos
    let swapIdx = -1;
    for (let j = i + 1; j < result.length; j++) {
      const candKey = normalizeArtistKey(result[j].artist);
      if (candKey === prevKey) continue;
      const nextAfterI = i + 1 < result.length ? normalizeArtistKey(result[i + 1].artist) : "";
      const prevBeforeJ = normalizeArtistKey(result[j - 1].artist);
      const nextAfterJ = j + 1 < result.length ? normalizeArtistKey(result[j + 1].artist) : "";
      if (
        (j === i + 1 || candKey !== nextAfterI) &&
        curKey !== prevBeforeJ &&
        curKey !== nextAfterJ
      ) {
        swapIdx = j;
        break;
      }
    }

    // 2) Fallback: qualquer item à frente com artista diferente de prevKey
    if (swapIdx === -1) {
      for (let j = i + 1; j < result.length; j++) {
        if (normalizeArtistKey(result[j].artist) !== prevKey) {
          swapIdx = j;
          break;
        }
      }
    }

    // 3) Fallback para o fim da lista: tenta inserir em uma lacuna anterior sem criar nova colisão
    if (swapIdx !== -1) {
      [result[i], result[swapIdx]] = [result[swapIdx], result[i]];
    } else if (i > 1) {
      for (let j = 1; j < i; j++) {
        const leftKey = normalizeArtistKey(result[j - 1].artist);
        const rightKey = normalizeArtistKey(result[j].artist);
        if (leftKey !== curKey && rightKey !== curKey) {
          const [moved] = result.splice(i, 1);
          result.splice(j, 0, moved);
          break;
        }
      }
    }
  }

  return result;
}

/**
 * True Unbiased Smart Shuffle (Item 1.4):
 * Combina Fisher-Yates imparcial, espalhamento anti-cluster de artista e
 * penalidade suave para faixas reproduzidas nos últimos 60 minutos.
 */
export function smartShuffleTracks(
  tracks: Track[],
  options: SmartShuffleOptions = {}
): Track[] {
  const {
    seedArtist = null,
    recentTrackIds,
    smartSpread = true,
    rng = Math.random,
  } = options;

  if (tracks.length <= 1) return [...tracks];
  if (!smartSpread) {
    return shuffleArray(tracks, rng);
  }

  const seedArtistKey = normalizeArtistKey(seedArtist);
  const recentSet =
    recentTrackIds instanceof Set
      ? recentTrackIds
      : Array.isArray(recentTrackIds) && recentTrackIds.length > 0
      ? new Set(recentTrackIds)
      : null;

  if (recentSet && recentSet.size > 0) {
    const fresh: Track[] = [];
    const recent: Track[] = [];
    for (const track of tracks) {
      if (recentSet.has(track.id)) {
        recent.push(track);
      } else {
        fresh.push(track);
      }
    }

    if (fresh.length > 0 && recent.length > 0) {
      const spreadFresh = spreadByArtist(fresh, seedArtistKey, rng);
      const boundaryKey = normalizeArtistKey(spreadFresh[spreadFresh.length - 1].artist);
      const spreadRecent = spreadByArtist(recent, boundaryKey, rng);
      return [...spreadFresh, ...spreadRecent];
    }
  }

  return spreadByArtist(tracks, seedArtistKey, rng);
}

export const SESSION_STORAGE_KEY = "tetplayer_player_session";

export interface StoredSessionData {
  currentTrack: Track | null;
  activeQueue: Track[];
  originalQueue: Track[];
  currentQueueIndex: number;
  currentTime: number;
  duration?: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isAutoplayRadio: boolean;
  timestamp: number;
}
export function createInitialQueueState(): QueueState {
  let isShuffle = false;
  try {
    isShuffle = localStorage.getItem("tetplayer_shuffle") === "true";
  } catch {
    // ignore
  }

  let repeatMode: RepeatMode = "off";
  try {
    const saved = localStorage.getItem("tetplayer_repeat");
    if (saved === "all" || saved === "one") {
      repeatMode = saved;
    }
  } catch {
    // ignore
  }

  let isAutoplayRadio = true;
  try {
    const saved = localStorage.getItem("tetplayer_autoplay_radio");
    if (saved !== null) {
      isAutoplayRadio = saved === "true";
    }
  } catch {
    // ignore
  }

  // Restauração Completa de Sessão (Item 4.3)
  try {
    const rawSession = localStorage.getItem(SESSION_STORAGE_KEY);
    if (rawSession) {
      const session = JSON.parse(rawSession) as StoredSessionData;
      if (
        session &&
        session.currentTrack &&
        Array.isArray(session.activeQueue) &&
        session.activeQueue.length > 0
      ) {
        return {
          currentTrack: session.currentTrack,
          activeQueue: session.activeQueue,
          originalQueue:
            Array.isArray(session.originalQueue) && session.originalQueue.length > 0
              ? session.originalQueue
              : session.activeQueue,
          currentQueueIndex:
            session.currentQueueIndex >= 0 &&
            session.currentQueueIndex < session.activeQueue.length
              ? session.currentQueueIndex
              : 0,
          isShuffle: session.isShuffle ?? isShuffle,
          repeatMode: session.repeatMode ?? repeatMode,
          isAutoplayRadio: session.isAutoplayRadio ?? isAutoplayRadio,
        };
      }
    }
  } catch {
    // ignore
  }

  return {
    currentTrack: null,
    activeQueue: [],
    originalQueue: [],
    currentQueueIndex: -1,
    isShuffle,
    repeatMode,
    isAutoplayRadio,
  };
}

/**
 * Reducer determinístico para gerenciar a fila e máquina de estados da reprodução
 */
export function playerReducer(state: QueueState, action: QueueAction): QueueState {
  switch (action.type) {
    case "PLAY_TRACK_WITH_QUEUE": {
      const {
        track,
        queue,
        index,
        preserveExistingCount = 0,
        preservedOriginalQueue,
        smartShuffle = true,
        recentTrackIds,
      } = action.payload;
      const originalQueue = preservedOriginalQueue ? [...preservedOriginalQueue] : [...queue];

      if (state.isShuffle) {
        const resolvedIndex =
          index >= 0 && index < queue.length
            ? index
            : queue.findIndex((t) => t.id === track.id);
        const validIdx = resolvedIndex !== -1 ? resolvedIndex : 0;
        const selected = queue[validIdx] || track;

        // Se estamos anexando ao final (append), preserva a ordem das faixas já existentes na fila
        if (preserveExistingCount > 0 && preserveExistingCount < queue.length) {
          const existingPart = queue.slice(0, preserveExistingCount);
          const newPart = queue.slice(preserveExistingCount);

          if (validIdx >= preserveExistingCount) {
            const relIdx = validIdx - preserveExistingCount;
            const otherNew = newPart.filter((_, i) => i !== relIdx);
            const shuffledNew = smartShuffleTracks(otherNew, {
              seedArtist: selected.artist,
              recentTrackIds,
              smartSpread: smartShuffle,
            });
            return {
              ...state,
              currentTrack: selected,
              activeQueue: [...existingPart, selected, ...shuffledNew],
              originalQueue,
              currentQueueIndex: preserveExistingCount,
            };
          } else {
            const tailArtist = existingPart[existingPart.length - 1]?.artist ?? null;
            return {
              ...state,
              currentTrack: selected,
              activeQueue: [
                ...existingPart,
                ...smartShuffleTracks(newPart, {
                  seedArtist: tailArtist,
                  recentTrackIds,
                  smartSpread: smartShuffle,
                }),
              ],
              originalQueue,
              currentQueueIndex: validIdx,
            };
          }
        }

        const others = queue.filter((_, i) => i !== validIdx);
        const shuffledOthers = smartShuffleTracks(others, {
          seedArtist: selected.artist,
          recentTrackIds,
          smartSpread: smartShuffle,
        });

        return {
          ...state,
          currentTrack: selected,
          activeQueue: [selected, ...shuffledOthers],
          originalQueue,
          currentQueueIndex: 0,
        };
      }

      const resolvedIdx =
        index >= 0 && index < queue.length
          ? index
          : queue.findIndex((t) => t.id === track.id);
      const safeIdx = resolvedIdx !== -1 ? resolvedIdx : 0;

      return {
        ...state,
        currentTrack: queue[safeIdx] || track,
        activeQueue: originalQueue,
        originalQueue,
        currentQueueIndex: safeIdx,
      };
    }

    case "PLAY_FROM_QUEUE": {
      const { index } = action.payload;
      if (index < 0 || index >= state.activeQueue.length) {
        return state;
      }
      return {
        ...state,
        currentTrack: state.activeQueue[index],
        currentQueueIndex: index,
      };
    }

    case "REMOVE_FROM_QUEUE": {
      const { index } = action.payload;
      if (index < 0 || index >= state.activeQueue.length) {
        return state;
      }

      const removedTrack = state.activeQueue[index];
      const newActiveQueue = state.activeQueue.filter((_, i) => i !== index);
      const origRemoveIdx = state.originalQueue.findIndex((t) => t.id === removedTrack.id);
      const newOriginalQueue =
        origRemoveIdx !== -1
          ? state.originalQueue.filter((_, i) => i !== origRemoveIdx)
          : [...state.originalQueue];

      let newCurrentIndex = state.currentQueueIndex;
      let newCurrentTrack = state.currentTrack;

      if (index < state.currentQueueIndex) {
        newCurrentIndex = Math.max(0, state.currentQueueIndex - 1);
      } else if (index === state.currentQueueIndex) {
        if (newActiveQueue.length === 0) {
          newCurrentIndex = -1;
          newCurrentTrack = null;
        } else {
          newCurrentIndex = Math.min(state.currentQueueIndex, newActiveQueue.length - 1);
          newCurrentTrack = newActiveQueue[newCurrentIndex];
        }
      }

      return {
        ...state,
        activeQueue: newActiveQueue,
        originalQueue: newOriginalQueue,
        currentQueueIndex: newCurrentIndex,
        currentTrack: newCurrentTrack,
      };
    }

    case "CLEAR_UPCOMING_QUEUE": {
      if (state.currentQueueIndex === -1) {
        return state;
      }
      const newActiveQueue = state.activeQueue.slice(0, state.currentQueueIndex + 1);
      const removedUpcoming = state.activeQueue.slice(state.currentQueueIndex + 1);

      let newOriginalQueue: Track[];
      if (removedUpcoming.length === 0) {
        newOriginalQueue = state.originalQueue;
      } else {
        // Remove exatamente as ocorrências das faixas descartadas da fila ativa (seguro com shuffle ativo)
        const removedCounts = new Map<string, number>();
        for (const t of removedUpcoming) {
          removedCounts.set(t.id, (removedCounts.get(t.id) ?? 0) + 1);
        }
        newOriginalQueue = [];
        for (let i = state.originalQueue.length - 1; i >= 0; i--) {
          const item = state.originalQueue[i];
          const remainingToRemove = removedCounts.get(item.id) ?? 0;
          if (remainingToRemove > 0) {
            removedCounts.set(item.id, remainingToRemove - 1);
          } else {
            newOriginalQueue.push(item);
          }
        }
        newOriginalQueue.reverse();
      }

      return {
        ...state,
        activeQueue: newActiveQueue,
        originalQueue: newOriginalQueue,
      };
    }

    case "TOGGLE_SHUFFLE": {
      const nextShuffle = !state.isShuffle;
      const smartShuffle = action.payload?.smartShuffle ?? true;
      const recentTrackIds = action.payload?.recentTrackIds;

      if (nextShuffle) {
        const originalQueue =
          state.originalQueue.length > 0 ? state.originalQueue : [...state.activeQueue];

        if (state.activeQueue.length > 1 && state.currentTrack) {
          const currentIdx =
            state.currentQueueIndex >= 0 ? state.currentQueueIndex : 0;
          const current = state.activeQueue[currentIdx];
          const others = state.activeQueue.filter((_, i) => i !== currentIdx);
          const shuffledOthers = smartShuffleTracks(others, {
            seedArtist: current?.artist ?? null,
            recentTrackIds,
            smartSpread: smartShuffle,
          });

          return {
            ...state,
            isShuffle: true,
            originalQueue,
            activeQueue: [current, ...shuffledOthers],
            currentQueueIndex: 0,
          };
        }

        return {
          ...state,
          isShuffle: true,
          originalQueue,
        };
      }

      // Desativando Shuffle: restaura fila original mantendo música atual
      if (state.originalQueue.length > 0) {
        const currId = state.currentTrack?.id;
        const newIdx = currId
          ? state.originalQueue.findIndex((t) => t.id === currId)
          : -1;
        const resolvedIdx = newIdx !== -1 ? newIdx : 0;
        return {
          ...state,
          isShuffle: false,
          activeQueue: [...state.originalQueue],
          currentQueueIndex: resolvedIdx,
          currentTrack: state.originalQueue[resolvedIdx] ?? null,
        };
      }

      return {
        ...state,
        isShuffle: false,
      };
    }

    case "SET_SHUFFLE": {
      if (state.isShuffle === action.payload) return state;
      return playerReducer(state, { type: "TOGGLE_SHUFFLE", payload: action.options });
    }

    case "CYCLE_REPEAT_MODE": {
      const nextMode: RepeatMode =
        state.repeatMode === "off"
          ? "all"
          : state.repeatMode === "all"
          ? "one"
          : "off";

      return {
        ...state,
        repeatMode: nextMode,
      };
    }

    case "SET_REPEAT_MODE": {
      return {
        ...state,
        repeatMode: action.payload,
      };
    }

    case "TOGGLE_AUTOPLAY_RADIO": {
      return {
        ...state,
        isAutoplayRadio: !state.isAutoplayRadio,
      };
    }

    case "SET_AUTOPLAY_RADIO": {
      return {
        ...state,
        isAutoplayRadio: action.payload,
      };
    }

    case "APPEND_RADIO_TRACKS": {
      const existingIds = new Set(state.activeQueue.map((t) => t.id));
      const newTracks = action.payload.tracks.filter((t) => !existingIds.has(t.id));

      if (newTracks.length === 0) return state;

      return {
        ...state,
        activeQueue: [...state.activeQueue, ...newTracks],
        originalQueue: [...state.originalQueue, ...newTracks],
      };
    }

    case "INSERT_NEXT": {
      const { track } = action.payload;
      if (!track || !track.id) return state;

      if (state.activeQueue.length === 0) {
        return {
          ...state,
          activeQueue: [track],
          originalQueue: [track],
          currentQueueIndex: 0,
          currentTrack: track,
        };
      }

      const insertIdx =
        state.currentQueueIndex >= 0
          ? state.currentQueueIndex + 1
          : state.activeQueue.length;

      const newActive = [...state.activeQueue];
      newActive.splice(insertIdx, 0, track);

      const origCurrentIdx = state.currentTrack
        ? state.originalQueue.findIndex((t) => t.id === state.currentTrack!.id)
        : -1;
      const origInsertIdx =
        origCurrentIdx >= 0 ? origCurrentIdx + 1 : state.originalQueue.length;
      const newOriginal = [...state.originalQueue];
      newOriginal.splice(origInsertIdx, 0, track);

      return {
        ...state,
        activeQueue: newActive,
        originalQueue: newOriginal,
      };
    }

    case "ADD_TRACKS_TO_END": {
      const validTracks = action.payload.tracks.filter((t) => t && t.id);
      if (validTracks.length === 0) return state;

      if (state.activeQueue.length === 0) {
        return {
          ...state,
          activeQueue: [...validTracks],
          originalQueue: [...validTracks],
          currentQueueIndex: 0,
          currentTrack: validTracks[0],
        };
      }

      return {
        ...state,
        activeQueue: [...state.activeQueue, ...validTracks],
        originalQueue: [...state.originalQueue, ...validTracks],
      };
    }

    case "ADD_TO_END": {
      const { track } = action.payload;
      if (!track || !track.id) return state;

      if (state.activeQueue.length === 0) {
        return {
          ...state,
          activeQueue: [track],
          originalQueue: [track],
          currentQueueIndex: 0,
          currentTrack: track,
        };
      }

      return {
        ...state,
        activeQueue: [...state.activeQueue, track],
        originalQueue: [...state.originalQueue, track],
      };
    }

    case "SET_TRACK_INDEX": {
      const { index } = action.payload;
      if (index < 0 || index >= state.activeQueue.length) return state;
      return {
        ...state,
        currentQueueIndex: index,
        currentTrack: state.activeQueue[index],
      };
    }

    case "REORDER_QUEUE": {
      const { fromIndex, toIndex } = action.payload;
      if (
        fromIndex < 0 ||
        fromIndex >= state.activeQueue.length ||
        toIndex < 0 ||
        toIndex >= state.activeQueue.length ||
        fromIndex === toIndex
      ) {
        return state;
      }

      const newActiveQueue = [...state.activeQueue];
      const [movedItem] = newActiveQueue.splice(fromIndex, 1);
      newActiveQueue.splice(toIndex, 0, movedItem);

      // Recalcula o índice atual matematicamente (suporta faixas duplicadas na fila)
      let newCurrentIndex = state.currentQueueIndex;
      if (state.currentQueueIndex !== -1) {
        if (fromIndex === state.currentQueueIndex) {
          newCurrentIndex = toIndex;
        } else if (
          fromIndex < state.currentQueueIndex &&
          toIndex >= state.currentQueueIndex
        ) {
          newCurrentIndex = state.currentQueueIndex - 1;
        } else if (
          fromIndex > state.currentQueueIndex &&
          toIndex <= state.currentQueueIndex
        ) {
          newCurrentIndex = state.currentQueueIndex + 1;
        }
      }

      // Se não estiver em modo shuffle, sincroniza com a fila original
      let newOriginalQueue = state.originalQueue;
      if (!state.isShuffle && state.originalQueue.length === state.activeQueue.length) {
        newOriginalQueue = [...newActiveQueue];
      }

      return {
        ...state,
        activeQueue: newActiveQueue,
        originalQueue: newOriginalQueue,
        currentQueueIndex: newCurrentIndex,
      };
    }

    case "RESTORE_QUEUE_SNAPSHOT": {
      const { currentTrack, activeQueue, originalQueue, currentQueueIndex, isShuffle } =
        action.payload;
      return {
        ...state,
        currentTrack,
        activeQueue: [...activeQueue],
        originalQueue: [...originalQueue],
        currentQueueIndex,
        isShuffle,
      };
    }

    default:
      return state;
  }
}
