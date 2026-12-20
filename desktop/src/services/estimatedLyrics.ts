import { LyricLine } from "../types";

export interface LyricsCalibration {
  anchorLineIndex?: number;
  anchorTime?: number;
  offsetSeconds: number;
}

export interface EstimatedLyricLine extends LyricLine {
  stanzaBreakBefore?: boolean;
}

export interface PlainVerse {
  text: string;
  stanzaBreakBefore: boolean;
}

const CALIBRATION_STORAGE_KEY = "tetplayer_lyrics_calibration_v1";
const MAX_STORED_CALIBRATIONS = 100;

const CJK_KANA_HANGUL_REGEX =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u1100-\u11ff]/;
const LATIN_OR_DIGIT_REGEX = /[A-Za-z0-9\u00c0-\u024f\u0400-\u04ff]/;
const SECTION_HEADER_REGEX = /^\[[^\]]{1,36}\]$/;

const BASE_LINE_WEIGHT = 2.4;
const STANZA_GAP_WEIGHT = 3.8;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function roundToCentiseconds(seconds: number): number {
  return Math.round(seconds * 100) / 100;
}

/**
 * Quebra uma letra em texto simples em versos não vazios, preservando
 * marcações de quebra de estrofe (`stanzaBreakBefore`) para ritmo e layout.
 */
export function parsePlainVerses(plainText: string): PlainVerse[] {
  if (!plainText) return [];
  const rawLines = plainText.replace(/\r\n/g, "\n").split("\n");
  const verses: PlainVerse[] = [];
  let pendingBreak = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (verses.length > 0) {
        pendingBreak = true;
      }
      continue;
    }

    verses.push({
      text: trimmed,
      stanzaBreakBefore: pendingBreak,
    });
    pendingBreak = false;
  }

  return verses;
}

/**
 * Calcula peso vocal proporcional à densidade silábica estimada do verso.
 * Caracteres CJK/Kana/Hangul representam sílabas/moras inteiras (~1.35),
 * enquanto letras latinas médias exigem ~3 caracteres por sílaba (~0.42).
 */
export function estimateVerseWeight(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return BASE_LINE_WEIGHT;
  if (SECTION_HEADER_REGEX.test(trimmed)) {
    return 1.2;
  }

  let weight = BASE_LINE_WEIGHT;
  for (const ch of trimmed) {
    if (CJK_KANA_HANGUL_REGEX.test(ch)) {
      weight += 1.35;
    } else if (LATIN_OR_DIGIT_REGEX.test(ch)) {
      weight += 0.42;
    } else if (!/\s/.test(ch)) {
      weight += 0.15;
    } else {
      weight += 0.12;
    }
  }

  return weight;
}

/**
 * Gera uma linha do tempo estimada para letras sem timestamps nativos,
 * ponderando comprimento silábico, pausas entre estrofes e margens de intro/outro.
 * Quando há uma âncora calibrada pelo usuário em 1 clique, trava esse verso no
 * instante escolhido e re-interpola proporcionalmente os trechos anterior e posterior.
 */
export function buildEstimatedLyricLines(
  plainText: string,
  durationSeconds: number,
  calibration?: LyricsCalibration | null
): EstimatedLyricLine[] {
  if (!plainText || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return [];
  }

  const verses = parsePlainVerses(plainText);
  const count = verses.length;
  if (count === 0) return [];

  const maxTime = Math.max(0, durationSeconds - 0.1);
  const introSec = clamp(durationSeconds * 0.065, 3, 13);
  const outroSec = clamp(durationSeconds * 0.075, 4, 16);
  const effectiveStart = Math.min(introSec, maxTime * 0.35);
  const effectiveEnd = Math.max(effectiveStart + 0.5, Math.min(maxTime, durationSeconds - outroSec));

  const weights = verses.map((v) => estimateVerseWeight(v.text));
  const cumBefore: number[] = new Array(count).fill(0);

  for (let i = 1; i < count; i++) {
    const gap = verses[i].stanzaBreakBefore ? STANZA_GAP_WEIGHT : 0;
    cumBefore[i] = cumBefore[i - 1] + weights[i - 1] + gap;
  }

  const totalWeight = Math.max(0.1, cumBefore[count - 1] + weights[count - 1]);
  const rawSpan = Math.max(0.5, effectiveEnd - effectiveStart);

  const rawTimes = cumBefore.map((cum) => effectiveStart + (cum / totalWeight) * rawSpan);

  const hasValidAnchor =
    calibration != null &&
    typeof calibration.anchorLineIndex === "number" &&
    Number.isInteger(calibration.anchorLineIndex) &&
    calibration.anchorLineIndex >= 0 &&
    calibration.anchorLineIndex < count &&
    typeof calibration.anchorTime === "number" &&
    Number.isFinite(calibration.anchorTime);

  const baseTimes: number[] = new Array(count);

  if (hasValidAnchor) {
    const k = calibration!.anchorLineIndex!;
    const anchorTime = clamp(calibration!.anchorTime!, 0, maxTime);
    baseTimes[k] = anchorTime;

    // Trecho anterior à âncora: preserva o ritmo estimado deslocado para encaixar em anchorTime
    if (k > 0) {
      const preWeight = Math.max(0.01, cumBefore[k]);
      const expectedPreSpan = rawTimes[k] - effectiveStart;
      const preStart = clamp(anchorTime - expectedPreSpan, 0, Math.max(0, anchorTime - 0.2));
      const preSpan = Math.max(0, anchorTime - preStart);
      for (let i = 0; i < k; i++) {
        baseTimes[i] = preStart + (cumBefore[i] / preWeight) * preSpan;
      }
    }

    // Trecho posterior à âncora: distribui suavemente até o fim vocal estimado
    if (k < count - 1) {
      const postWeight = Math.max(0.01, totalWeight - cumBefore[k]);
      const postEnd = Math.max(anchorTime + 0.4, Math.min(maxTime, effectiveEnd));
      const postSpan = Math.max(0, postEnd - anchorTime);
      for (let i = k + 1; i < count; i++) {
        baseTimes[i] = anchorTime + ((cumBefore[i] - cumBefore[k]) / postWeight) * postSpan;
      }
    }
  } else {
    for (let i = 0; i < count; i++) {
      baseTimes[i] = rawTimes[i];
    }
  }

  const offset =
    calibration && Number.isFinite(calibration.offsetSeconds)
      ? calibration.offsetSeconds
      : 0;

  let prevTime = 0;
  return verses.map((verse, idx) => {
    const shifted = clamp(baseTimes[idx] + offset, 0, maxTime);
    const monotonic = idx === 0 ? shifted : Math.max(prevTime, shifted);
    const rounded = roundToCentiseconds(monotonic);
    prevTime = rounded;

    return {
      time: rounded,
      text: verse.text,
      stanzaBreakBefore: verse.stanzaBreakBefore,
    };
  });
}

interface StoredCalibrationMap {
  [trackId: string]: LyricsCalibration & { updatedAt: number };
}

function readCalibrationMap(): StoredCalibrationMap {
  try {
    const raw = localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as StoredCalibrationMap;
  } catch {
    return {};
  }
}

function writeCalibrationMap(map: StoredCalibrationMap): void {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_CALIBRATIONS) {
      entries.sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0));
      const trimmed: StoredCalibrationMap = {};
      for (const [key, value] of entries.slice(0, MAX_STORED_CALIBRATIONS)) {
        trimmed[key] = value;
      }
      localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignora quota/storage indisponível
  }
}

export function getLyricsCalibration(trackId: string): LyricsCalibration | null {
  if (!trackId) return null;
  const map = readCalibrationMap();
  const entry = map[trackId];
  if (!entry) return null;

  return {
    anchorLineIndex:
      typeof entry.anchorLineIndex === "number" ? entry.anchorLineIndex : undefined,
    anchorTime: typeof entry.anchorTime === "number" ? entry.anchorTime : undefined,
    offsetSeconds: Number.isFinite(entry.offsetSeconds) ? entry.offsetSeconds : 0,
  };
}

export function saveLyricsCalibration(trackId: string, calibration: LyricsCalibration): void {
  if (!trackId) return;
  const map = readCalibrationMap();
  map[trackId] = {
    anchorLineIndex: calibration.anchorLineIndex,
    anchorTime: calibration.anchorTime,
    offsetSeconds: Number.isFinite(calibration.offsetSeconds)
      ? roundToCentiseconds(calibration.offsetSeconds)
      : 0,
    updatedAt: Date.now(),
  };
  writeCalibrationMap(map);
}

export function clearLyricsCalibration(trackId: string): void {
  if (!trackId) return;
  const map = readCalibrationMap();
  if (trackId in map) {
    delete map[trackId];
    writeCalibrationMap(map);
  }
}
