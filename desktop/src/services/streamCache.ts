import { invoke } from "@tauri-apps/api/core";
import { StreamInfo } from "./audioEngine";
import { VideoCounterpartInfo } from "../types";

const STREAM_CACHE_TTL = 30 * 60 * 1000; // 30 minutos de validade em memória
const COUNTERPART_CACHE_TTL = 60 * 60 * 1000; // 60 minutos de validade em memória
const MAX_STREAM_CACHE_ENTRIES = 50;
const MAX_COUNTERPART_CACHE_ENTRIES = 100;

interface CacheEntry {
  stream: StreamInfo | null;
  timestamp: number;
}

interface CounterpartCacheEntry {
  info: VideoCounterpartInfo;
  timestamp: number;
}

const memoryStreamCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<StreamInfo | null>>();

const memoryCounterpartCache = new Map<string, CounterpartCacheEntry>();
const inFlightCounterpartRequests = new Map<string, Promise<VideoCounterpartInfo | null>>();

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
 * Se já estiver em cache (e forceRefresh = false), resolve em 0ms sem chamada de rede.
 * Mesmo se o timeout do chamador expirar antes da resposta IPC, o resultado que chegar
 * em seguida ainda popula o cache em memória para consultas futuras em 0ms.
 */
export async function fetchStreamInfoCached(
  videoId: string,
  timeoutMs = 650,
  forceRefresh = false
): Promise<StreamInfo | null> {
  if (!videoId) return null;

  if (forceRefresh) {
    memoryStreamCache.delete(videoId);
    inFlightRequests.delete(videoId);
  } else {
    const cachedStream = getCachedStreamInfo(videoId);
    if (cachedStream) {
      return cachedStream;
    }
  }

  // Deduplicação real: compartilha a chamada IPC em voo e garante que o resultado popule o cache
  let basePromise = inFlightRequests.get(videoId);
  if (!basePromise) {
    const createdPromise = invoke<StreamInfo | null>("get_stream_info", { videoId })
      .then((res) => {
        if (res) {
          setStreamCacheEntry(videoId, res);
        }
        return res;
      })
      .catch((err) => {
        console.warn("[StreamCache] Falha ao obter stream direto:", err);
        return null;
      })
      .finally(() => {
        if (inFlightRequests.get(videoId) === createdPromise) {
          inFlightRequests.delete(videoId);
        }
      });

    inFlightRequests.set(videoId, createdPromise);
    basePromise = createdPromise;
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([basePromise, timeoutPromise]);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Dispara o pré-carregamento imediato da próxima faixa em background sem bloquear a UI.
 */
export function prefetchStreamInfo(videoId?: string | null): void {
  if (!videoId || getCachedStreamInfo(videoId) !== null || inFlightRequests.has(videoId)) {
    return;
  }
  // Timeout generoso para background prefetch (5s) garantindo resolução completa de áudio e vídeo
  fetchStreamInfoCached(videoId, 5000).catch(() => {});
}

/**
 * Limpa o cache de streams e contrapartes em memória
 */
export function clearStreamCache(): void {
  memoryStreamCache.clear();
  inFlightRequests.clear();
  memoryCounterpartCache.clear();
  inFlightCounterpartRequests.clear();
}

function setCounterpartCacheEntry(videoId: string, info: VideoCounterpartInfo): void {
  if (memoryCounterpartCache.has(videoId)) {
    memoryCounterpartCache.delete(videoId);
  } else if (memoryCounterpartCache.size >= MAX_COUNTERPART_CACHE_ENTRIES) {
    const oldestKey = memoryCounterpartCache.keys().next().value;
    if (oldestKey) {
      memoryCounterpartCache.delete(oldestKey);
    }
  }
  memoryCounterpartCache.set(videoId, { info, timestamp: Date.now() });
}

/**
 * Retorna em 0ms a contraparte Música (ATV) ↔ Videoclipe (OMV) se já estiver em memória.
 */
export function getCachedVideoCounterpart(videoId?: string | null): VideoCounterpartInfo | null {
  if (!videoId) return null;
  const cached = memoryCounterpartCache.get(videoId);
  if (cached) {
    if (Date.now() - cached.timestamp < COUNTERPART_CACHE_TTL) {
      return cached.info;
    }
    memoryCounterpartCache.delete(videoId);
  }
  return null;
}

/**
 * Consulta a contraparte oficial (ATV ↔ OMV) via backend Rust com deduplicação e cache em memória.
 * Quando descobre um videoclipe oficial distinto, também pré-aquece automaticamente o StreamInfo do clipe!
 */
export async function fetchVideoCounterpartCached(
  videoId: string,
  title?: string,
  artist?: string,
  timeoutMs = 5000
): Promise<VideoCounterpartInfo | null> {
  if (!videoId) return null;

  const cached = getCachedVideoCounterpart(videoId);
  if (cached) {
    return cached;
  }

  let basePromise = inFlightCounterpartRequests.get(videoId);
  if (!basePromise) {
    const createdPromise = invoke<VideoCounterpartInfo>("get_video_counterpart", {
      videoId,
      title: title || null,
      artist: artist || null,
    })
      .then((res) => {
        if (res) {
          setCounterpartCacheEntry(videoId, res);
          // Pré-aquece o stream do videoclipe oficial para que o slide Música -> Vídeo seja instantâneo
          if (res.has_distinct_counterpart && res.music_video_id && res.music_video_id !== videoId) {
            prefetchStreamInfo(res.music_video_id);
          }
        }
        return res;
      })
      .catch((err) => {
        console.warn("[StreamCache] Falha ao resolver contraparte de vídeo:", err);
        return null;
      })
      .finally(() => {
        if (inFlightCounterpartRequests.get(videoId) === createdPromise) {
          inFlightCounterpartRequests.delete(videoId);
        }
      });

    inFlightCounterpartRequests.set(videoId, createdPromise);
    basePromise = createdPromise;
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([basePromise, timeoutPromise]);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Pré-carrega em background a contraparte Música ↔ Vídeo (e o stream do clipe oficial, se existir).
 */
export function prefetchVideoCounterpart(
  videoId?: string | null,
  title?: string,
  artist?: string
): void {
  if (
    !videoId ||
    getCachedVideoCounterpart(videoId) !== null ||
    inFlightCounterpartRequests.has(videoId)
  ) {
    return;
  }
  fetchVideoCounterpartCached(videoId, title, artist, 5500).catch(() => {});
}

/**
 * Converte o timestamp atual (em segundos) entre Música (ATV) e Videoclipe (OMV)
 * usando o `segmentMap` oficial do YouTube Music quando presente (suportando intros cinematográficas!).
 */
export function mapCounterpartTimestamp(
  currentSec: number,
  info: VideoCounterpartInfo | null,
  direction: "audioToVideo" | "videoToAudio"
): number {
  const safeSec = Math.max(0, Number.isFinite(currentSec) ? currentSec : 0);
  if (!info || !info.has_distinct_counterpart) {
    return safeSec;
  }

  const segments = info.segments;
  if (segments && segments.length > 0) {
    const currentMs = safeSec * 1000;
    for (const seg of segments) {
      const srcStart = direction === "audioToVideo" ? seg.audio_start_ms : seg.video_start_ms;
      const dstStart = direction === "audioToVideo" ? seg.video_start_ms : seg.audio_start_ms;
      const endMs = seg.duration_ms > 0 ? srcStart + seg.duration_ms : Number.POSITIVE_INFINITY;
      if (currentMs >= srcStart && currentMs <= endMs) {
        return Math.max(0, (dstStart + (currentMs - srcStart)) / 1000);
      }
    }
    // Se estiver antes do primeiro segmento (ex: intro do MV), mapeia pelo offset inicial
    const first = segments[0];
    if (direction === "audioToVideo") {
      return Math.max(0, (first.video_start_ms + Math.max(0, currentMs - first.audio_start_ms)) / 1000);
    }
    return Math.max(0, (first.audio_start_ms + Math.max(0, currentMs - first.video_start_ms)) / 1000);
  }

  // Sem segmentMap explícito: preserva o timestamp clamped à duração de destino
  const targetDur =
    direction === "audioToVideo" ? info.video_duration_seconds : info.audio_duration_seconds;
  if (targetDur && targetDur > 1) {
    return Math.min(safeSec, Math.max(0, targetDur - 0.5));
  }
  return safeSec;
}

