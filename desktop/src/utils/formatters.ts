import { Playlist } from "../types";

export function parseDurationToSeconds(
  duration?: string,
  durationSeconds?: number
): number {
  if (typeof durationSeconds === "number" && !Number.isNaN(durationSeconds) && durationSeconds > 0) {
    return durationSeconds;
  }
  if (!duration) return 0;
  const parts = duration.split(":").map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

/**
 * Formata contagem unificada em todo o app: `"1 música"` / `"N músicas"` (Seção 6.5.B).
 */
export function formatTrackCount(count: number): string {
  const safe = Math.max(0, Math.floor(count || 0));
  return `${safe} ${safe === 1 ? "música" : "músicas"}`;
}

/**
 * Formata duração total unificada de coleções: `"5h 43m"` ou `"17 min"` (Seção 6.5.B).
 */
export function formatCollectionDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return "";
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  if (mins > 0) {
    return `${mins} min`;
  }
  return `${Math.max(1, Math.round(totalSeconds))} s`;
}

const COUNT_TOKEN_REGEX =
  /\b(\d+)\s*(?:itens|item|faixas|faixa|músicas|música|musicas|musica|songs|song|tracks|track|items)\b/i;

export function extractCleanAuthorFromSubtitle(subtitle?: string | null): string {
  if (!subtitle) return "";
  const cleaned = subtitle
    .replace(/(?:^|\s*[•·-]\s*)\d+\s*(?:itens|item|faixas|faixa|músicas|música|musicas|musica|songs|song|tracks|track|items)\b.*$/i, "")
    .replace(/^Auto-playlist$/i, "")
    .replace(/^Playlist$/i, "")
    .trim();
  return cleaned;
}

/**
 * Constrói o subtítulo unificado de uma Playlist preservando o autor (`"P0pes • 113 músicas"`)
 * e padronizando 100% em PT-BR (`"Playlist automática"` para `VLLM`).
 */
export function formatPlaylistSubtitle(pl: Playlist): string {
  if (pl.id === "VLLM") return "Playlist automática";
  if (pl.id === "OFFLINE_DOWNLOADS") {
    if (pl.track_count) {
      const m = String(pl.track_count).match(/(\d+)/);
      if (m) return formatTrackCount(parseInt(m[1], 10));
    }
    return "Armazenamento local";
  }

  const author = extractCleanAuthorFromSubtitle(pl.subtitle);

  let resolvedCountLabel = "";
  if (pl.track_count && String(pl.track_count).trim().length > 0) {
    const rawTc = String(pl.track_count).trim();
    const numMatch = rawTc.match(/(\d+)/);
    if (numMatch) {
      resolvedCountLabel = formatTrackCount(parseInt(numMatch[1], 10));
    } else {
      resolvedCountLabel = rawTc;
    }
  } else if (pl.subtitle) {
    const subMatch = pl.subtitle.match(COUNT_TOKEN_REGEX);
    if (subMatch) {
      resolvedCountLabel = formatTrackCount(parseInt(subMatch[1], 10));
    }
  }

  if (author && resolvedCountLabel) {
    return `${author} • ${resolvedCountLabel}`;
  }
  if (resolvedCountLabel) {
    return resolvedCountLabel;
  }
  if (author) {
    return author;
  }
  return "Playlist";
}
