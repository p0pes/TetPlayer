import { invoke } from "@tauri-apps/api/core";
import { StreamInfo } from "./audioEngine";

const STREAM_CACHE_TTL = 30 * 60 * 1000; // 30 minutos de validade em memória
const MAX_STREAM_CACHE_ENTRIES = 50;

interface CacheEntry {
  stream: StreamInfo | null;
  timestamp: number;
}

const memoryStreamCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<StreamInfo | null>>();

function setStreamCacheEntry(videoId: string, stream: StreamInfo): void {
  if (memoryStreamCache.has(videoId)) {
    memoryStreamCache.delete(videoId);
  } else if (memoryStreamCache.size >= MAX_STREAM_CACHE_ENTRIES) {
    const oldestKey = memoryStreamCache.keys().next().value;
    if (oldestKey) {
      memoryStreamCache.delete(oldestKey);
    }
  }
  memoryStreamCache.set(videoId, { stream, timestamp: Date.now() });
}

/**
 * Retorna de forma síncrona (0ms) as informações de stream se já estiverem em memória e dentro do TTL
 */
export function getCachedStreamInfo(videoId: string): StreamInfo | null {
  if (!videoId) return null;
  const cached = memoryStreamCache.get(videoId);
  if (cached) {
    if (Date.now() - cached.timestamp < STREAM_CACHE_TTL) {
      return cached.stream;
    }
    memoryStreamCache.delete(videoId);
  }
  return null;
}

/**
 * Busca informações de stream nativo com cache em memória e timeout resiliente.
 * Se já estiver em cache, resolve em 0ms sem qualquer chamada de rede.
 */
export async function fetchStreamInfoCached(
  videoId: string,
  timeoutMs = 650
): Promise<StreamInfo | null> {
  if (!videoId) return null;

  const cachedStream = getCachedStreamInfo(videoId);
  if (cachedStream) {
    return cachedStream;
  }

  // Deduplicação: se já existe requisição em voo (ex: disparada pelo prefetch), reutiliza
  if (inFlightRequests.has(videoId)) {
    return inFlightRequests.get(videoId)!;
  }

  const promise = (async () => {
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    try {
      const invokePromise = invoke<StreamInfo | null>("get_stream_info", { videoId });
      // Evita unhandled rejection caso o invoke rejeite após o timeout vencer o Promise.race
      invokePromise.catch(() => {});

      const timeoutPromise = new Promise<null>((resolve) => {
        timeoutId = setTimeout(() => resolve(null), timeoutMs);
      });

      const res = await Promise.race([invokePromise, timeoutPromise]);
      if (res) {
        setStreamCacheEntry(videoId, res);
      }
      return res;
    } catch (err) {
      console.warn("[StreamCache] Falha ao obter stream direto:", err);
      return null;
    } finally {
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      inFlightRequests.delete(videoId);
    }
  })();

  inFlightRequests.set(videoId, promise);
  return promise;
}

/**
 * Dispara o pré-carregamento imediato da próxima faixa em background sem bloquear a UI.
 */
export function prefetchStreamInfo(videoId?: string | null): void {
  if (!videoId || getCachedStreamInfo(videoId) !== null || inFlightRequests.has(videoId)) {
    return;
  }
  // Dá um timeout generoso para background prefetch (3s) para garantir resolução
  fetchStreamInfoCached(videoId, 3000).catch(() => {});
}

/**
 * Limpa o cache de streams em memória
 */
export function clearStreamCache(): void {
  memoryStreamCache.clear();
  inFlightRequests.clear();
}

