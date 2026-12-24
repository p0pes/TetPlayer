import { describe, it, expect } from "vitest";
import { isPureMusicTrack, filterPureMusicTracks } from "../musicFilter";
import { Track } from "../../types";

describe('musicFilter — Modo "100% Música" (Item 5.6)', () => {
  const mk = (id: string, title: string, duration_seconds?: number, album?: string): Track => ({
    id,
    title,
    artist: "Artista Exemplo",
    duration_seconds,
    album,
  });

  it("permite músicas normais e faixas sem duração informada", () => {
    expect(isPureMusicTrack(mk("1", "Mystery (part. KASANE TETO)", 173))).toBe(true);
    expect(isPureMusicTrack(mk("2", "Bohemian Rhapsody", 355))).toBe(true);
    expect(isPureMusicTrack(mk("3", "Prog Rock Epic", 890))).toBe(true);
    expect(isPureMusicTrack(mk("4", "Faixa sem metadado de duração"))).toBe(true);
    expect(isPureMusicTrack(mk("5", "Short Skirt / Long Jacket", 204))).toBe(true);
  });

  it("filtra podcasts, Shorts (<45s), lives/compilações longas (>15min) e vídeos não musicais", () => {
    const mixed: Track[] = [
      mk("ok1", "Racing Into The Night", 261),
      mk("ok2", "Lagtrain", 252),
      mk("pod1", "Flow Podcast - Episódio #410", 3800),
      mk("pod2", "Cortes do Podpah sobre música", 240),
      mk("short1", "Solo absurdo #shorts", 25),
      mk("short2", "Teaser curto", 18),
      mk("mix1", "Lofi Hip Hop 2 Hours Study With Me", 7200),
      mk("mix2", "Full Album 2025", 500),
      mk("live1", "Show Completo Ao Vivo", 1500),
      mk("react1", "Reação: Nova música", 420),
    ];

    const filtered = filterPureMusicTracks(mixed);
    expect(filtered.map((t) => t.id)).toEqual(["ok1", "ok2"]);
  });
});
