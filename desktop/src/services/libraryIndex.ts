import { Playlist, Track } from "../types";
import { LocalCacheService } from "./cache";
import { LikesService } from "./likes";

function normalizeTrackIdentity(track: Track): string {
  const title = (track.title || "").trim().toLowerCase().replace(/\s+/g, " ");
  const artist = (track.artist || "").trim().toLowerCase().replace(/\s+/g, " ");
  return `${title}::${artist}`;
}

/**
 * Mapeia cada videoId já presente nas playlists em cache e/ou Músicas Curtidas
 * para os nomes das coleções em que aparece (Item 5.5).
 */
export function buildLibraryTrackMap(playlists: Playlist[]): Map<string, string[]> {
  const map = new Map<string, string[]>();

  const addEntry = (trackId: string, playlistTitle: string) => {
    if (!trackId) return;
    const existing = map.get(trackId);
    if (!existing) {
      map.set(trackId, [playlistTitle]);
    } else if (!existing.includes(playlistTitle)) {
      existing.push(playlistTitle);
    }
  };

  for (const pl of playlists) {
    if (!pl?.id || pl.id === "OFFLINE_DOWNLOADS") continue;
    const cached = LocalCacheService.getCachedPlaylistTracks(pl.id);
    if (!cached || cached.length === 0) continue;
    const cleanTitle = pl.id === "VLLM" ? "Músicas Curtidas" : pl.title;
    for (const t of cached) {
      if (t?.id) {
        addEntry(t.id, cleanTitle);
      }
    }
  }

  for (const likedId of LikesService.getAllLikedIds()) {
    addEntry(likedId, "Músicas Curtidas");
  }

  return map;
}

/**
 * Conta quantas das faixas alvo já estão presentes no cache local de cada playlist (Item 5.5).
 */
export function getExistingTrackCountByPlaylist(
  playlists: Playlist[],
  targetTracks: Track[]
): Map<string, number> {
  const counts = new Map<string, number>();
  if (targetTracks.length === 0) return counts;
  const targetIds = new Set(targetTracks.map((t) => t.id).filter(Boolean));

  for (const pl of playlists) {
    if (!pl?.id || pl.id === "VLLM" || pl.id === "OFFLINE_DOWNLOADS") continue;
    const cached = LocalCacheService.getCachedPlaylistTracks(pl.id);
    if (!cached || cached.length === 0) continue;
    let found = 0;
    const seen = new Set<string>();
    for (const t of cached) {
      if (t?.id && targetIds.has(t.id) && !seen.has(t.id)) {
        seen.add(t.id);
        found += 1;
      }
    }
    if (found > 0) {
      counts.set(pl.id, found);
    }
  }

  return counts;
}

/**
 * Detecta faixas duplicadas em uma playlist mantendo sempre a primeira ocorrência
 * e retornando apenas as ocorrências redundantes (Item 5.3).
 */
export function findDuplicatePlaylistTracks(tracks: Track[]): Track[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const duplicates: Track[] = [];

  for (const track of tracks) {
    if (!track?.id) continue;
    const normKey = normalizeTrackIdentity(track);
    const hasNormalizedKey = normKey !== "::" && !normKey.startsWith("::") && !normKey.endsWith("::");
    const isDuplicate = seenIds.has(track.id) || (hasNormalizedKey && seenKeys.has(normKey));

    if (isDuplicate) {
      duplicates.push(track);
    } else {
      seenIds.add(track.id);
      if (hasNormalizedKey) {
        seenKeys.add(normKey);
      }
    }
  }

  return duplicates;
}
