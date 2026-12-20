import { describe, it, expect, beforeEach } from "vitest";
import {
  buildEstimatedLyricLines,
  clearLyricsCalibration,
  estimateVerseWeight,
  getLyricsCalibration,
  parsePlainVerses,
  saveLyricsCalibration,
} from "../estimatedLyrics";

describe("estimatedLyrics — Sincronia Estimada & Calibração em 1 Clique", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("extrai versos preservando quebras de estrofe sem criar linhas vazias", () => {
    const raw = "\n\nVerso 1\r\nVerso 2\r\n\r\n\r\nVerso 3\n\nVerso 4\n";
    const verses = parsePlainVerses(raw);

    expect(verses).toEqual([
      { text: "Verso 1", stanzaBreakBefore: false },
      { text: "Verso 2", stanzaBreakBefore: false },
      { text: "Verso 3", stanzaBreakBefore: true },
      { text: "Verso 4", stanzaBreakBefore: true },
    ]);
  });

  it("pondera caracteres CJK/Kana acima de letras latinas e reduz peso de cabeçalhos de seção", () => {
    const jpWeight = estimateVerseWeight("あなたは今日も歌うんだ");
    const enShortWeight = estimateVerseWeight("hello world");
    const headerWeight = estimateVerseWeight("[Chorus]");

    expect(jpWeight).toBeGreaterThan(enShortWeight);
    expect(headerWeight).toBeLessThan(enShortWeight);
  });

  it("distribui timestamps monotonicamente dentro das margens de intro/outro com pausa maior entre estrofes", () => {
    const lyrics = [
      "私 日常",
      "Ah ちっぽけなんです人間ってさ",
      "",
      "どうしてこんなに弱くってさ",
      "最後はまとまんない思考だけ",
    ].join("\n");

    const lines = buildEstimatedLyricLines(lyrics, 135);
    expect(lines).toHaveLength(4);

    // Intro estimada (~8.77s para 135s) e margem de outro (~10.1s)
    expect(lines[0].time).toBeGreaterThanOrEqual(3);
    expect(lines[0].time).toBeLessThan(14);
    expect(lines[3].time).toBeLessThan(135);

    // Estritamente crescentes
    for (let i = 1; i < lines.length; i++) {
      expect(lines[i].time).toBeGreaterThan(lines[i - 1].time);
    }

    // Estrofe 2 marcada corretamente
    expect(lines[2].stanzaBreakBefore).toBe(true);
    expect(lines[1].stanzaBreakBefore).toBe(false);
  });

  it("trava exatamente o verso ancorado em 1 clique e re-interpola o restante da música", () => {
    const lyrics = ["Linha 0", "Linha 1", "Linha 2", "Linha 3", "Linha 4"].join("\n");

    const calibrated = buildEstimatedLyricLines(lyrics, 180, {
      anchorLineIndex: 2,
      anchorTime: 64.5,
      offsetSeconds: 0,
    });

    expect(calibrated).toHaveLength(5);
    expect(calibrated[2].time).toBe(64.5);
    expect(calibrated[0].time).toBeLessThan(calibrated[1].time);
    expect(calibrated[1].time).toBeLessThan(calibrated[2].time);
    expect(calibrated[2].time).toBeLessThan(calibrated[3].time);
    expect(calibrated[3].time).toBeLessThan(calibrated[4].time);
    expect(calibrated[4].time).toBeLessThan(180);
  });

  it("aplica offset fino com segurança dentro dos limites da duração", () => {
    const lyrics = "Linha A\nLinha B\nLinha C";
    const base = buildEstimatedLyricLines(lyrics, 120);
    const shifted = buildEstimatedLyricLines(lyrics, 120, { offsetSeconds: 3 });

    expect(shifted[0].time).toBeCloseTo(base[0].time + 3, 1);
    expect(shifted[1].time).toBeCloseTo(base[1].time + 3, 1);

    const clampedNeg = buildEstimatedLyricLines(lyrics, 120, { offsetSeconds: -999 });
    expect(clampedNeg[0].time).toBe(0);
  });

  it("retorna lista vazia para entradas inválidas ou duração zero", () => {
    expect(buildEstimatedLyricLines("", 180)).toEqual([]);
    expect(buildEstimatedLyricLines("Texto", 0)).toEqual([]);
    expect(buildEstimatedLyricLines("Texto", -5)).toEqual([]);
  });

  it("persiste, recupera e limpa calibração por faixa no localStorage", () => {
    expect(getLyricsCalibration("track-1")).toBeNull();

    saveLyricsCalibration("track-1", {
      anchorLineIndex: 3,
      anchorTime: 41.25,
      offsetSeconds: -1,
    });

    expect(getLyricsCalibration("track-1")).toEqual({
      anchorLineIndex: 3,
      anchorTime: 41.25,
      offsetSeconds: -1,
    });

    clearLyricsCalibration("track-1");
    expect(getLyricsCalibration("track-1")).toBeNull();
  });
});
