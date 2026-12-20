import { invoke } from "@tauri-apps/api/core";
import { Playlist, Track, Album, AlbumDetail, ArtistDetail } from "../types";
import { clearLyricsCache } from "../hooks/useLyrics";
import { clearRomajiMemoryCache } from "./romaji";
import { LikesService } from "./likes";

export const DOWNLOADED_TRACK_IDS_KEY = "tetplayer_downloaded_track_ids";
export const DOWNLOADED_COLLECTIONS_KEY = "tetplayer_downloaded_collection_ids";

const PLAYLISTS_CACHE_KEY = "tetplayer_cache_playlists";
const PLAYLIST_TRACKS_CACHE_PREFIX = "tetplayer_cache_tracks_";
const PLAYLISTS_LRU_KEY = "tetplayer_cache_playlist_lru";
const MAX_CACHED_PLAYLISTS = 25;

const ALBUMS_CACHE_KEY = "tetplayer_cache_albums";
const ALBUM_DETAIL_CACHE_PREFIX = "tetplayer_cache_album_";
const ALBUMS_LRU_KEY = "tetplayer_cache_album_lru";
const MAX_CACHED_ALBUMS = 25;

const ARTIST_DETAIL_CACHE_PREFIX = "tetplayer_cache_artist_";
const ARTISTS_LRU_KEY = "tetplayer_cache_artist_lru";
const MAX_CACHED_ARTISTS = 20;

function getArtistLruList(): string[] {
  try {
    const data = localStorage.getItem(ARTISTS_LRU_KEY);
    return data ? (JSON.parse(data) as string[]) : [];
  } catch {
    return [];
  }
}

function saveArtistLruList(list: string[]): void {
  try {
    localStorage.setItem(ARTISTS_LRU_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function touchArtistLru(artistKey: string): void {
  const list = getArtistLruList().filter((id) => id !== artistKey);
  list.unshift(artistKey);

  while (list.length > MAX_CACHED_ARTISTS) {
    const evictedKey = list.pop();
    if (evictedKey) {
      try {
        localStorage.removeItem(`${ARTIST_DETAIL_CACHE_PREFIX}${evictedKey}`);
      } catch {
        // ignore
      }
    }
  }

  saveArtistLruList(list);
}

function getAlbumLruList(): string[] {
  try {
    const data = localStorage.getItem(ALBUMS_LRU_KEY);
    return data ? (JSON.parse(data) as string[]) : [];
  } catch {
    return [];
  }
}

function saveAlbumLruList(list: string[]): void {
  try {
    localStorage.setItem(ALBUMS_LRU_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function getProtectedCollectionIds(): Set<string> {
  const protectedIds = new Set<string>();
  try {
    const raw = localStorage.getItem(DOWNLOADED_COLLECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === "string") protectedIds.add(id);
        }
      }
    }

    const rawTracks = localStorage.getItem(DOWNLOADED_TRACK_IDS_KEY);
    if (rawTracks) {
      const downloadedTrackIds = new Set<string>(JSON.parse(rawTracks) || []);
      if (downloadedTrackIds.size > 0) {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key) continue;
          if (key.startsWith(PLAYLIST_TRACKS_CACHE_PREFIX)) {
            const id = key.slice(PLAYLIST_TRACKS_CACHE_PREFIX.length);
            if (protectedIds.has(id)) continue;
            const list = JSON.parse(localStorage.getItem(key) || "[]") as Track[];
            if (Array.isArray(list) && list.some((t) => t?.id && downloadedTrackIds.has(t.id))) {
              protectedIds.add(id);
            }
          } else if (key.startsWith(ALBUM_DETAIL_CACHE_PREFIX)) {
            const id = key.slice(ALBUM_DETAIL_CACHE_PREFIX.length);
            if (protectedIds.has(id)) continue;
            const detail = JSON.parse(localStorage.getItem(key) || "{}") as AlbumDetail;
            if (detail?.tracks && Array.isArray(detail.tracks) && detail.tracks.some((t) => t?.id && downloadedTrackIds.has(t.id))) {
              protectedIds.add(id);
            }
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return protectedIds;
}

function touchAlbumLru(albumId: string): void {
  const protectedIds = getProtectedCollectionIds();
  const list = getAlbumLruList().filter((id) => id !== albumId);
  list.unshift(albumId);

  while (list.length > MAX_CACHED_ALBUMS) {
    const evictedId = list.pop();
    if (evictedId && !protectedIds.has(evictedId)) {
      try {
        localStorage.removeItem(`${ALBUM_DETAIL_CACHE_PREFIX}${evictedId}`);
      } catch {
        // ignore
      }
    }
  }

  saveAlbumLruList(list);
}

function getLruList(): string[] {
  try {
    const data = localStorage.getItem(PLAYLISTS_LRU_KEY);
    return data ? (JSON.parse(data) as string[]) : [];
  } catch {
    return [];
  }
}

function saveLruList(list: string[]): void {
  try {
    localStorage.setItem(PLAYLISTS_LRU_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function touchPlaylistLru(playlistId: string): void {
  const protectedIds = getProtectedCollectionIds();
  const list = getLruList().filter((id) => id !== playlistId);
  list.unshift(playlistId);

  // Evicção das playlists que excedem o teto máximo permitido no localStorage (preservando coleções baixadas offline)
  while (list.length > MAX_CACHED_PLAYLISTS) {
    const evictedId = list.pop();
    if (evictedId && !protectedIds.has(evictedId)) {
      try {
        localStorage.removeItem(`${PLAYLIST_TRACKS_CACHE_PREFIX}${evictedId}`);
      } catch {
        // ignore
      }
    }
  }

  saveLruList(list);
}

export const LocalCacheService = {
  // Salvar diretamente na tabela app_cache do SQLite nativo
  async saveToDbCache(key: string, value: string): Promise<void> {
    try {
      await invoke("save_to_db_cache", { key, value });
    } catch (err) {
      // Fallback silencioso em ambiente sem Tauri backend
      console.warn("Falha ao salvar no cache SQLite:", err);
    }
  },

  // Obter valor diretamente da tabela app_cache do SQLite nativo
  async getFromDbCache(key: string): Promise<string | null> {
    try {
      return await invoke<string | null>("get_from_db_cache", { key });
    } catch {
      return null;
    }
  },

  // Deletar chave do cache SQLite
  async deleteFromDbCache(key: string): Promise<void> {
    try {
      await invoke("delete_from_db_cache", { key });
    } catch {
      // ignore
    }
  },

  // Obter playlists salvas no cache local (0ms instant loading síncrono)
  getCachedPlaylists(): Playlist[] | null {
    try {
      const data = localStorage.getItem(PLAYLISTS_CACHE_KEY);
      if (!data) return null;
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? (parsed as Playlist[]) : null;
    } catch {
      return null;
    }
  },

  // Persistir playlists no cache local e espelhar no SQLite nativo
  saveCachedPlaylists(playlists: Playlist[]): void {
    const serialized = JSON.stringify(playlists);
    try {
      localStorage.setItem(PLAYLISTS_CACHE_KEY, serialized);
    } catch {
      // quota or private browsing fallback
    }
    // Espelha assincronamente no SQLite para persistência definitiva
    this.saveToDbCache(PLAYLISTS_CACHE_KEY, serialized).catch(() => {});
  },

  // Obter faixas em cache de uma playlist específica (0ms instant display síncrono, sem escrita síncrona em leitura)
  getCachedPlaylistTracks(playlistId: string): Track[] | null {
    try {
      const data = localStorage.getItem(`${PLAYLIST_TRACKS_CACHE_PREFIX}${playlistId}`);
      if (!data) return null;
      const parsed = JSON.parse(data) as Track[];
      if (playlistId === "VLLM") {
        LikesService.syncLikedTracks(parsed);
      }
      return parsed;
    } catch {
      return null;
    }
  },

  // Salvar faixas de uma playlist no cache local com política de evicção LRU e espelhamento no SQLite
  saveCachedPlaylistTracks(playlistId: string, tracks: Track[]): void {
    if (playlistId === "VLLM") {
      LikesService.reconcileLikedTracks(tracks);
    }
    const cacheKey = `${PLAYLIST_TRACKS_CACHE_PREFIX}${playlistId}`;
    const serialized = JSON.stringify(tracks);

    try {
      touchPlaylistLru(playlistId);
      localStorage.setItem(cacheKey, serialized);
    } catch {
      // Em caso de cota excedida no localStorage, poda forçada das 5 playlists mais antigas não protegidas
      try {
        const protectedIds = getProtectedCollectionIds();
        const list = getLruList();
        let evicted = 0;
        for (let i = list.length - 1; i >= 0 && evicted < 5; i--) {
          const candidateId = list[i];
          if (candidateId === playlistId || protectedIds.has(candidateId)) continue;
          localStorage.removeItem(`${PLAYLIST_TRACKS_CACHE_PREFIX}${candidateId}`);
          list.splice(i, 1);
          evicted++;
        }
        saveLruList(list);
        localStorage.setItem(cacheKey, serialized);
      } catch {
        // quota fallback silencioso
      }
    }

    // Persiste no SQLite com capacidade irrestrita
    this.saveToDbCache(cacheKey, serialized).catch(() => {});
  },

  // Obter álbuns salvos no cache local (0ms instant loading síncrono)
  getCachedAlbums(): Album[] | null {
    try {
      const data = localStorage.getItem(ALBUMS_CACHE_KEY);
      if (!data) return null;
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? (parsed as Album[]) : null;
    } catch {
      return null;
    }
  },

  // Persistir álbuns no cache local e espelhar no SQLite nativo
  saveCachedAlbums(albums: Album[]): void {
    const serialized = JSON.stringify(albums);
    try {
      localStorage.setItem(ALBUMS_CACHE_KEY, serialized);
    } catch {
      // quota fallback
    }
    this.saveToDbCache(ALBUMS_CACHE_KEY, serialized).catch(() => {});
  },

  // Obter detalhes de um álbum em cache (0ms instant display síncrono, sem escrita síncrona em leitura)
  getCachedAlbumDetail(albumId: string): AlbumDetail | null {
    try {
      const data = localStorage.getItem(`${ALBUM_DETAIL_CACHE_PREFIX}${albumId}`);
      if (!data) return null;
      return JSON.parse(data) as AlbumDetail;
    } catch {
      return null;
    }
  },

  // Salvar detalhes de um álbum no cache local com política de evicção LRU e espelhamento no SQLite
  saveCachedAlbumDetail(albumId: string, detail: AlbumDetail): void {
    const cacheKey = `${ALBUM_DETAIL_CACHE_PREFIX}${albumId}`;
    const serialized = JSON.stringify(detail);

    try {
      touchAlbumLru(albumId);
      localStorage.setItem(cacheKey, serialized);
    } catch {
      try {
        const protectedIds = getProtectedCollectionIds();
        const list = getAlbumLruList();
        let evicted = 0;
        for (let i = list.length - 1; i >= 0 && evicted < 5; i--) {
          const candidateId = list[i];
          if (candidateId === albumId || protectedIds.has(candidateId)) continue;
          localStorage.removeItem(`${ALBUM_DETAIL_CACHE_PREFIX}${candidateId}`);
          list.splice(i, 1);
          evicted++;
        }
        saveAlbumLruList(list);
        localStorage.setItem(cacheKey, serialized);
      } catch {
        // quota fallback
      }
    }

    this.saveToDbCache(cacheKey, serialized).catch(() => {});
  },

  // Inicialização e hidratação do cache a partir do SQLite nativo (#83)
  getCachedArtistDetail(artistKey: string): ArtistDetail | null {
    try {
      const data = localStorage.getItem(`${ARTIST_DETAIL_CACHE_PREFIX}${artistKey}`);
      if (!data) return null;
      return JSON.parse(data) as ArtistDetail;
    } catch {
      return null;
    }
  },

  saveCachedArtistDetail(artistKey: string, detail: ArtistDetail): void {
    const cacheKey = `${ARTIST_DETAIL_CACHE_PREFIX}${artistKey}`;
    const serialized = JSON.stringify(detail);
    try {
      touchArtistLru(artistKey);
      localStorage.setItem(cacheKey, serialized);
    } catch {
      try {
        const list = getArtistLruList();
        const toEvict = list.splice(Math.max(0, list.length - 5), 5);
        for (const evictedKey of toEvict) {
          localStorage.removeItem(`${ARTIST_DETAIL_CACHE_PREFIX}${evictedKey}`);
        }
        saveArtistLruList(list);
        localStorage.setItem(cacheKey, serialized);
      } catch {
        // quota fallback
      }
    }
    this.saveToDbCache(cacheKey, serialized).catch(() => {});
  },

  async initDbCache(): Promise<void> {
    try {
      if (!localStorage.getItem(PLAYLISTS_CACHE_KEY)) {
        const dbData = await this.getFromDbCache(PLAYLISTS_CACHE_KEY);
        if (dbData) {
          localStorage.setItem(PLAYLISTS_CACHE_KEY, dbData);
        }
      }
      if (!localStorage.getItem(ALBUMS_CACHE_KEY)) {
        const dbAlbums = await this.getFromDbCache(ALBUMS_CACHE_KEY);
        if (dbAlbums) {
          localStorage.setItem(ALBUMS_CACHE_KEY, dbAlbums);
        }
      }
    } catch {
      // ignore
    }
  },

  // Estimar tamanho total ocupado pelo cache de playlists e faixas
  getEstimatedCacheSize(): string {
    try {
      let totalBytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith("tetplayer_cache_") || key.startsWith("tetplayer_palette_"))) {
          const val = localStorage.getItem(key) || "";
          totalBytes += (key.length + val.length) * 2; // UTF-16 approx
        }
      }

      if (totalBytes < 1024) return `${totalBytes} B`;
      if (totalBytes < 1024 * 1024) return `${(totalBytes / 1024).toFixed(1)} KB`;
      return `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;
    } catch {
      return "0 KB";
    }
  },

  // Limpeza de cache temporário (preserva histórico de reprodução, playlists fixadas e coleções offline)
  async clearCache(): Promise<void> {
    try {
      const protectedIds = getProtectedCollectionIds();
      const preservedDbKeys: string[] = [];
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (key.startsWith(PLAYLIST_TRACKS_CACHE_PREFIX)) {
          const id = key.slice(PLAYLIST_TRACKS_CACHE_PREFIX.length);
          if (protectedIds.has(id)) {
            preservedDbKeys.push(key);
            continue;
          }
        }
        if (key.startsWith(ALBUM_DETAIL_CACHE_PREFIX)) {
          const id = key.slice(ALBUM_DETAIL_CACHE_PREFIX.length);
          if (protectedIds.has(id)) {
            preservedDbKeys.push(key);
            continue;
          }
        }
        if ((key === PLAYLISTS_CACHE_KEY || key === ALBUMS_CACHE_KEY) && protectedIds.size > 0) {
          preservedDbKeys.push(key);
          continue;
        }
        if (key.startsWith("tetplayer_cache_") || key.startsWith("tetplayer_palette_")) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // ignore
        }
      });
      saveLruList(getLruList().filter((id) => protectedIds.has(id)));
      saveAlbumLruList(getAlbumLruList().filter((id) => protectedIds.has(id)));
      saveArtistLruList([]);

      // Limpa cache na tabela app_cache do SQLite nativo preservando coleções offline protegidas
      try {
        await invoke("clear_all_db_cache", { preservedKeys: preservedDbKeys });
      } catch (err) {
        console.warn("Falha ao limpar cache SQLite nativo:", err);
      }

      // Limpa cache em memória de letras sincronizadas e romanizações
      try {
        clearLyricsCache();
        clearRomajiMemoryCache();
      } catch {
        // ignore
      }

      // Notifica consumidores em memória (ex: useAuroraColor) para descartar paletas em RAM
      if (typeof window !== "undefined") {
        try {
          window.dispatchEvent(new CustomEvent("tetplayer:cache-cleared"));
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.warn("Erro ao limpar cache local:", err);
    }
  },
};


