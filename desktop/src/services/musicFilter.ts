import { Track } from "../types";

/**
 * Limites de duração do Modo "100% Música" (Item 5.6):
 * - Abaixo de 45s: típicos Shorts / vinhetas / teasers.
 * - Acima de 15 min (900s): típicos podcasts, lives ou compilações de 1h+.
 * Faixas sem duração informada (`undefined` / `0`) NÃO são descartadas por duração.
 */
export const PURE_MUSIC_MIN_DURATION_SECONDS = 45;
export const PURE_MUSIC_MAX_DURATION_SECONDS = 900; // 15 min

const NON_MUSIC_PATTERNS: RegExp[] = [
  /#shorts\b/i,
  /[\(\[]\s*shorts?\s*[\)\]]/i,
  /\bpodcasts?\b/i,
  /\bepis[óo]dios?\b/i,
  /\bepisode\s+#?\d+/i,
  /\bep\.?\s*#?\d+\b/i,
  /\bcortes\s+(?:do|da|de)\b/i,
  /\b(?:1|2|3|4|5|6|8|10|12)\s*(?:hours?|horas?|hrs?)\b/i,
  /\b(?:full\s+album|[áa]lbum\s+completo|full\s+concert|show\s+completo|playlist\s+completa)\b/i,
  /\b(?:non-?stop\s+mix|megamix|24\/7|study\s+with\s+me|audiobook|asmr)\b/i,
  /\b(?:full\s+interview|entrevista\s+completa)\b|\b(?:rea[çc][ãa]o|react)\s*:/i,
];

/**
 * Avalia se uma faixa recomendada (Rádio Contínua / Home) pertence ao perfil "100% Música"
 * (sem podcasts, Shorts, lives longas ou compilações extensas).
 */
export function isPureMusicTrack(track: Track): boolean {
  const dur = track.duration_seconds;
  if (typeof dur === "number" && Number.isFinite(dur) && dur > 0) {
    if (dur > PURE_MUSIC_MAX_DURATION_SECONDS || dur < PURE_MUSIC_MIN_DURATION_SECONDS) {
      return false;
    }
  }

  const haystack = `${track.title || ""} ${track.album || ""}`.trim();
  if (haystack.length > 0) {
    for (const pattern of NON_MUSIC_PATTERNS) {
      if (pattern.test(haystack)) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Filtra listas de recomendações/rádio aplicando o Modo "100% Música" (Item 5.6).
 */
export function filterPureMusicTracks(tracks: Track[]): Track[] {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  return tracks.filter(isPureMusicTrack);
}
