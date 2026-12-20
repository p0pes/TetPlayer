import { invoke } from "@tauri-apps/api/core";

const CJK_OR_KANA_REGEX = /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u1100-\u11FF]/;
const MAX_MEMORY_ENTRIES = 80;
const DB_CACHE_PREFIX = "tetplayer_romaji_v1_";

const memoryRomajiCache = new Map<string, string[]>();

export function hasCjkOrKana(text?: string | null): boolean {
  if (!text) return false;
  return CJK_OR_KANA_REGEX.test(text);
}

export function computeLinesSignature(lines: string[]): string {
  let hash = 2166136261;
  for (let i = 0; i < lines.length; i++) {
    const str = lines[i] || "";
    for (let j = 0; j < str.length; j++) {
      hash ^= str.charCodeAt(j);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 10;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function buildCacheKey(trackId: string, lines: string[]): string {
  return `${DB_CACHE_PREFIX}${trackId}_${computeLinesSignature(lines)}`;
}

function rememberInMemory(key: string, value: string[]): void {
  if (memoryRomajiCache.has(key)) {
    memoryRomajiCache.delete(key);
  } else if (memoryRomajiCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryRomajiCache.keys().next().value;
    if (oldest) memoryRomajiCache.delete(oldest);
  }
  memoryRomajiCache.set(key, value);
}

export function getCachedRomajiLines(trackId: string, lines: string[]): string[] | null {
  if (!trackId || lines.length === 0) return null;
  const key = buildCacheKey(trackId, lines);
  const hit = memoryRomajiCache.get(key);
  if (hit && hit.length === lines.length) {
    rememberInMemory(key, hit);
    return hit;
  }
  return null;
}

export function clearRomajiMemoryCache(): void {
  memoryRomajiCache.clear();
}

/**
 * Converte linhas de letras CJK/Kana/Hangul em Romaji com cache de 2 camadas:
 * 1) LRU em memória (0ms)
 * 2) SQLite local via app_cache (instantâneo e 100% offline nas próximas execuções)
 * 3) Comando nativo Rust `romanize_lyrics` (Kanji contextual + fallback Hepburn offline)
 */
export async function fetchRomajiLyrics(
  trackId: string,
  lines: string[]
): Promise<string[]> {
  if (!trackId || lines.length === 0) return [];

  const cacheKey = buildCacheKey(trackId, lines);
  const memHit = memoryRomajiCache.get(cacheKey);
  if (memHit && memHit.length === lines.length) {
    rememberInMemory(cacheKey, memHit);
    return memHit;
  }

  // 1. Consulta cache persistente no SQLite
  try {
    const cachedJson = await invoke<string | null>("get_from_db_cache", {
      key: cacheKey,
    });
    if (cachedJson) {
      const parsed = JSON.parse(cachedJson);
      if (Array.isArray(parsed) && parsed.length === lines.length) {
        rememberInMemory(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {
    // Segue normalmente se SQLite cache não estiver disponível no ambiente
  }

  // 2. Chama o conversor nativo em Rust
  const romanized = await invoke<string[]>("romanize_lyrics", { lines });
  const normalized =
    Array.isArray(romanized) && romanized.length === lines.length
      ? romanized
      : lines.map(() => "");

  const hasAnyResult = normalized.some((s) => s.trim().length > 0);
  if (hasAnyResult) {
    rememberInMemory(cacheKey, normalized);
    try {
      await invoke("save_to_db_cache", {
        key: cacheKey,
        value: JSON.stringify(normalized),
      });
    } catch {
      // Ignora erro não-crítico de persistência em cache
    }
  }

  return normalized;
}
