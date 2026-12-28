use base64::Engine;
use flate2::read::DeflateDecoder;
use flate2::write::DeflateEncoder;
use flate2::Compression;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackStat {
    pub track_id: String,
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub artwork_url: Option<String>,
    pub play_count: i64,
    pub last_played: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArtistStat {
    pub artist: String,
    pub play_count: i64,
    pub track_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListeningPeriodStat {
    pub id: String,
    pub label: String,
    pub range_label: String,
    pub play_count: i64,
    pub share_percent: i64,
    pub peak_hour: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ListeningMilestone {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub subtitle: String,
    pub badge: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaybackStats {
    pub total_plays: i64,
    pub total_time_seconds: i64,
    pub unique_tracks: i64,
    pub unique_artists: i64,
    pub top_tracks: Vec<TrackStat>,
    pub top_artists: Vec<ArtistStat>,
    pub recent_tracks: Vec<TrackStat>,
    #[serde(default)]
    pub favorite_period: Option<ListeningPeriodStat>,
    #[serde(default)]
    pub active_days: i64,
    #[serde(default)]
    pub current_streak_days: i64,
    #[serde(default)]
    pub longest_streak_days: i64,
    #[serde(default)]
    pub period_discovery: Option<TrackStat>,
    #[serde(default)]
    pub milestones: Vec<ListeningMilestone>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DownloadedTrack {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub artwork_url: Option<String>,
    pub duration_seconds: Option<u64>,
    pub file_path: String,
    pub file_size_bytes: u64,
    pub mime_type: String,
    pub downloaded_at: i64,
}

static APP_STORAGE_DIR: OnceLock<PathBuf> = OnceLock::new();

fn can_write_in_dir(dir: &std::path::Path) -> bool {
    if fs::create_dir_all(dir).is_err() {
        return false;
    }
    let sentinel = dir.join(format!(".write_test_{}", std::process::id()));
    match fs::OpenOptions::new().write(true).create(true).truncate(true).open(&sentinel) {
        Ok(mut f) => {
            let ok = f.write_all(b"ok").is_ok();
            drop(f);
            let _ = fs::remove_file(&sentinel);
            ok
        }
        Err(_) => false,
    }
}

/// Retorna o diretório unificado de armazenamento da aplicação na pasta de instalação (estilo jogos/programas tradicionais).
/// Prioriza a pasta `data/` dentro do próprio diretório do executável instalado, validando permissão real de escrita.
/// Cacheia o resultado em `OnceLock` para evitar syscalls repetitivas.
pub fn get_app_storage_dir() -> PathBuf {
    APP_STORAGE_DIR
        .get_or_init(|| {
            // 1. Tentar localizar o diretório do executável em execução (pasta de instalação)
            if let Ok(exe_path) = std::env::current_exe() {
                if let Some(exe_dir) = exe_path.parent() {
                    let app_data_dir = exe_dir.join("data");
                    // Valida criação e escrita real (evita falhas em C:\Program Files sem permissão de admin)
                    if can_write_in_dir(&app_data_dir) {
                        let _ = fs::create_dir_all(app_data_dir.join("music"));
                        return app_data_dir;
                    }
                }
            }

            // 2. Fallback de segurança se o diretório do executável for somente leitura (ex: C:\Program Files sem admin)
            if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
                let dir = PathBuf::from(local_app_data).join("com.tetplayer.desktop").join("data");
                let _ = fs::create_dir_all(&dir);
                let _ = fs::create_dir_all(dir.join("music"));
                return dir;
            }

            let default_dir = PathBuf::from("data");
            let _ = fs::create_dir_all(&default_dir);
            let _ = fs::create_dir_all(default_dir.join("music"));
            default_dir
        })
        .clone()
}

pub fn get_db_path() -> PathBuf {
    let storage_dir = get_app_storage_dir();
    let db_path = storage_dir.join("tetstats.db");

    // Migração transparente de banco legado (%LOCALAPPDATA%\com.tetplayer.desktop\tetstats.db)
    if !db_path.exists() {
        if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
            let legacy_path = PathBuf::from(local_app_data)
                .join("com.tetplayer.desktop")
                .join("tetstats.db");
            if legacy_path.exists() {
                // Garante flush de frames pendentes do WAL antes de copiar o arquivo principal
                if let Ok(legacy_conn) = Connection::open(&legacy_path) {
                    let _ = legacy_conn.busy_timeout(std::time::Duration::from_secs(2));
                    let _ = legacy_conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
                }
                let _ = fs::remove_file(storage_dir.join("tetstats.db-wal"));
                let _ = fs::remove_file(storage_dir.join("tetstats.db-shm"));
                let _ = fs::copy(&legacy_path, &db_path);
            }
        }
    }

    db_path
}

static DB_CONN: OnceLock<Mutex<Option<Connection>>> = OnceLock::new();

fn ensure_schema(conn: &Connection) -> Result<(), String> {
    let _ = conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA temp_store = MEMORY;
        PRAGMA cache_size = -8000;
    ",
    );

    conn.execute(
        "CREATE TABLE IF NOT EXISTS playback_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            track_id TEXT NOT NULL,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            album TEXT,
            duration_seconds INTEGER,
            artwork_url TEXT,
            listened_at INTEGER NOT NULL
        )",
        [],
    )
    .map_err(|e| format!("Falha ao criar tabela playback_history: {e}"))?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_history_track ON playback_history (track_id)",
        [],
    )
    .map_err(|e| format!("Falha ao criar índice por faixa: {e}"))?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_history_artist ON playback_history (artist)",
        [],
    )
    .map_err(|e| format!("Falha ao criar índice por artista: {e}"))?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_history_time ON playback_history (listened_at)",
        [],
    )
    .map_err(|e| format!("Falha ao criar índice por data: {e}"))?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS app_cache (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        )",
        [],
    )
    .map_err(|e| format!("Falha ao criar tabela app_cache: {e}"))?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_cache_updated ON app_cache (updated_at)",
        [],
    )
    .map_err(|e| format!("Falha ao criar índice por updated_at no cache: {e}"))?;

    conn.execute(
        "CREATE TABLE IF NOT EXISTS downloads (
            video_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            artist TEXT NOT NULL,
            artwork_url TEXT,
            duration_seconds INTEGER,
            file_path TEXT NOT NULL,
            file_size_bytes INTEGER NOT NULL,
            mime_type TEXT NOT NULL,
            downloaded_at INTEGER NOT NULL
        )",
        [],
    )
    .map_err(|e| format!("Falha ao criar tabela downloads: {e}"))?;

    conn.execute(
        "CREATE INDEX IF NOT EXISTS idx_downloads_time ON downloads (downloaded_at)",
        [],
    )
    .map_err(|e| format!("Falha ao criar índice por data em downloads: {e}"))?;

    Ok(())
}

fn open_configured_connection() -> Result<Connection, String> {
    let path = get_db_path();
    let conn = Connection::open(&path)
        .map_err(|e| format!("Falha ao abrir banco de estatísticas ({:?}): {e}", path))?;
    let _ = conn.busy_timeout(std::time::Duration::from_secs(5));
    ensure_schema(&conn)?;
    Ok(conn)
}

fn with_db<T, F>(f: F) -> Result<T, String>
where
    F: FnOnce(&mut Connection) -> Result<T, String>,
{
    let mutex = DB_CONN.get_or_init(|| Mutex::new(None));
    let mut guard = mutex.lock().unwrap_or_else(|e| e.into_inner());
    if guard.is_none() {
        *guard = Some(open_configured_connection()?);
    }
    let conn = guard
        .as_mut()
        .ok_or_else(|| "Conexão SQLite indisponível.".to_string())?;
    f(conn)
}

pub fn init_db() -> Result<(), String> {
    with_db(|_| Ok(()))
}

fn record_track_with_conn(
    conn: &Connection,
    track_id: &str,
    title: &str,
    artist: &str,
    album: Option<&str>,
    duration_seconds: Option<u64>,
    artwork_url: Option<&str>,
) -> Result<(), String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;

    let mut stmt = conn
        .prepare_cached(
            "INSERT INTO playback_history (track_id, title, artist, album, duration_seconds, artwork_url, listened_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .map_err(|e| format!("Erro ao preparar registro de reprodução: {e}"))?;

    stmt.execute(params![
        track_id,
        title,
        artist,
        album,
        duration_seconds.map(|d| d as i64),
        artwork_url,
        now
    ])
    .map_err(|e| format!("Erro ao registrar reprodução: {e}"))?;

    Ok(())
}

pub fn record_track(
    track_id: &str,
    title: &str,
    artist: &str,
    album: Option<&str>,
    duration_seconds: Option<u64>,
    artwork_url: Option<&str>,
) -> Result<(), String> {
    with_db(|conn| {
        record_track_with_conn(conn, track_id, title, artist, album, duration_seconds, artwork_url)
    })
}

fn query_stats_with_conn(conn: &mut Connection, timeframe_days: Option<i64>) -> Result<PlaybackStats, String> {
    let min_timestamp = match timeframe_days {
        Some(days) if days > 0 => {
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs() as i64;
            now.saturating_sub(days.saturating_mul(86400))
        }
        _ => 0,
    };

    let tx = conn
        .transaction()
        .map_err(|e| format!("Erro ao iniciar transação de leitura das estatísticas: {e}"))?;

    let stats = {
        // 1. Total plays & Total time
        let mut stmt = tx
            .prepare_cached(
                "SELECT COUNT(*), COALESCE(SUM(COALESCE(duration_seconds, 180)), 0), COUNT(DISTINCT track_id), COUNT(DISTINCT artist)
                 FROM playback_history
                 WHERE listened_at >= ?1",
            )
            .map_err(|e| format!("Erro na query de totais: {e}"))?;

        let (total_plays, total_time_seconds, unique_tracks, unique_artists): (i64, i64, i64, i64) = stmt
            .query_row(params![min_timestamp], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
            })
            .unwrap_or((0, 0, 0, 0));

        // 2. Top Tracks
        let mut track_stmt = tx
            .prepare_cached(
                "SELECT track_id, title, artist, album, artwork_url, COUNT(*) as play_count, MAX(listened_at) as last_played
                 FROM playback_history
                 WHERE listened_at >= ?1
                 GROUP BY track_id
                 ORDER BY play_count DESC, last_played DESC
                 LIMIT 15",
            )
            .map_err(|e| format!("Erro na query de top faixas: {e}"))?;

        let top_tracks: Vec<TrackStat> = track_stmt
            .query_map(params![min_timestamp], |row| {
                Ok(TrackStat {
                    track_id: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    album: row.get(3)?,
                    artwork_url: row.get(4)?,
                    play_count: row.get(5)?,
                    last_played: row.get(6)?,
                })
            })
            .map_err(|e| format!("Erro ao mapear top faixas: {e}"))?
            .filter_map(|r| r.ok())
            .collect();

        // 3. Top Artists
        let mut artist_stmt = tx
            .prepare_cached(
                "SELECT artist, COUNT(*) as play_count, COUNT(DISTINCT track_id) as track_count
                 FROM playback_history
                 WHERE listened_at >= ?1
                 GROUP BY artist
                 ORDER BY play_count DESC
                 LIMIT 10",
            )
            .map_err(|e| format!("Erro na query de top artistas: {e}"))?;

        let top_artists: Vec<ArtistStat> = artist_stmt
            .query_map(params![min_timestamp], |row| {
                Ok(ArtistStat {
                    artist: row.get(0)?,
                    play_count: row.get(1)?,
                    track_count: row.get(2)?,
                })
            })
            .map_err(|e| format!("Erro ao mapear top artistas: {e}"))?
            .filter_map(|r| r.ok())
            .collect();

        // 4. Recent Tracks (respeitando o filtro de período)
        let mut recent_stmt = tx
            .prepare_cached(
                "SELECT track_id, title, artist, album, artwork_url, 1, listened_at
                 FROM playback_history
                 WHERE listened_at >= ?1
                 ORDER BY listened_at DESC
                 LIMIT 15",
            )
            .map_err(|e| format!("Erro na query de faixas recentes: {e}"))?;

        let recent_tracks: Vec<TrackStat> = recent_stmt
            .query_map(params![min_timestamp], |row| {
                Ok(TrackStat {
                    track_id: row.get(0)?,
                    title: row.get(1)?,
                    artist: row.get(2)?,
                    album: row.get(3)?,
                    artwork_url: row.get(4)?,
                    play_count: row.get(5)?,
                    last_played: row.get(6)?,
                })
            })
            .map_err(|e| format!("Erro ao mapear faixas recentes: {e}"))?
            .filter_map(|r| r.ok())
            .collect();

        // 5. Horário Favorito do Dia (Item 6.9 — Offline Wrapped)
        let favorite_period = if total_plays > 0 {
            let mut hour_counts = [0i64; 24];
            if let Ok(mut hr_stmt) = tx.prepare_cached(
                "SELECT CAST(strftime('%H', listened_at, 'unixepoch', 'localtime') AS INTEGER) AS hr, COUNT(*)
                 FROM playback_history
                 WHERE listened_at >= ?1
                 GROUP BY hr",
            ) {
                if let Ok(rows) = hr_stmt.query_map(params![min_timestamp], |row| {
                    Ok((row.get::<_, Option<i64>>(0)?, row.get::<_, i64>(1)?))
                }) {
                    for r in rows.flatten() {
                        if let Some(h) = r.0 {
                            if (0..24).contains(&h) {
                                hour_counts[h as usize] = r.1;
                            }
                        }
                    }
                }
            }

            let buckets: [(&str, &str, &str, std::ops::Range<usize>); 4] = [
                ("dawn", "Coruja da Madrugada", "00h – 05h", 0..6),
                ("morning", "Energia da Manhã", "06h – 11h", 6..12),
                ("afternoon", "Ritmo da Tarde", "12h – 17h", 12..18),
                ("night", "Sessão Noturna", "18h – 23h", 18..24),
            ];

            let mut best_idx = 3usize;
            let mut best_count = -1i64;
            for (idx, (_, _, _, range)) in buckets.iter().enumerate() {
                let sum: i64 = hour_counts[range.clone()].iter().sum();
                if sum > best_count {
                    best_count = sum;
                    best_idx = idx;
                }
            }

            if best_count > 0 {
                let (id, label, range_label, range) = &buckets[best_idx];
                let mut peak_hour = range.start as i64;
                let mut peak_cnt = -1i64;
                for h in range.clone() {
                    if hour_counts[h] > peak_cnt {
                        peak_cnt = hour_counts[h];
                        peak_hour = h as i64;
                    }
                }
                let share_percent = ((best_count * 100) + (total_plays / 2)) / total_plays.max(1);
                Some(ListeningPeriodStat {
                    id: (*id).to_string(),
                    label: (*label).to_string(),
                    range_label: (*range_label).to_string(),
                    play_count: best_count,
                    share_percent: share_percent.clamp(1, 100),
                    peak_hour,
                })
            } else {
                None
            }
        } else {
            None
        };

        // 6. Sequência de Dias Ouvindo (Streak) & Dias Ativos (Item 6.9)
        let mut active_days = 0i64;
        let mut longest_streak_days = 0i64;
        let mut current_streak_days = 0i64;

        if total_plays > 0 {
            if let Ok(mut day_stmt) = tx.prepare_cached(
                "SELECT DISTINCT CAST(julianday(date(listened_at, 'unixepoch', 'localtime')) AS INTEGER) AS jdn
                 FROM playback_history
                 WHERE listened_at >= ?1
                 ORDER BY jdn ASC",
            ) {
                if let Ok(rows) = day_stmt.query_map(params![min_timestamp], |row| row.get::<_, Option<i64>>(0)) {
                    let days: Vec<i64> = rows.flatten().flatten().collect();
                    active_days = days.len() as i64;
                    let mut cur_run = 0i64;
                    let mut prev_day: Option<i64> = None;
                    for d in days {
                        if let Some(p) = prev_day {
                            if d == p + 1 {
                                cur_run += 1;
                            } else {
                                cur_run = 1;
                            }
                        } else {
                            cur_run = 1;
                        }
                        if cur_run > longest_streak_days {
                            longest_streak_days = cur_run;
                        }
                        prev_day = Some(d);
                    }
                }
            }

            let today_jdn: Option<i64> = tx
                .query_row(
                    "SELECT CAST(julianday(date('now', 'localtime')) AS INTEGER)",
                    [],
                    |row| row.get(0),
                )
                .ok();

            if let (Some(today), Ok(mut all_days_stmt)) = (
                today_jdn,
                tx.prepare_cached(
                    "SELECT DISTINCT CAST(julianday(date(listened_at, 'unixepoch', 'localtime')) AS INTEGER) AS jdn
                     FROM playback_history
                     ORDER BY jdn DESC
                     LIMIT 400",
                ),
            ) {
                if let Ok(rows) = all_days_stmt.query_map([], |row| row.get::<_, Option<i64>>(0)) {
                    let desc_days: Vec<i64> = rows.flatten().flatten().collect();
                    if let Some(&first_day) = desc_days.first() {
                        if first_day >= today - 1 {
                            current_streak_days = 1;
                            for pair in desc_days.windows(2) {
                                if pair[0] - pair[1] == 1 {
                                    current_streak_days += 1;
                                } else {
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }

        // 7. Descoberta do Período (Item 6.9)
        let mut period_discovery: Option<TrackStat> = None;
        if total_plays > 0 {
            if min_timestamp > 0 {
                if let Ok(mut disc_stmt) = tx.prepare_cached(
                    "SELECT track_id, title, artist, album, artwork_url, COUNT(*) as play_count, MAX(listened_at) as last_played
                     FROM playback_history
                     GROUP BY track_id
                     HAVING MIN(listened_at) >= ?1
                     ORDER BY play_count DESC, last_played DESC
                     LIMIT 1",
                ) {
                    period_discovery = disc_stmt
                        .query_row(params![min_timestamp], |row| {
                            Ok(TrackStat {
                                track_id: row.get(0)?,
                                title: row.get(1)?,
                                artist: row.get(2)?,
                                album: row.get(3)?,
                                artwork_url: row.get(4)?,
                                play_count: row.get(5)?,
                                last_played: row.get(6)?,
                            })
                        })
                        .ok();
                }
            }

            if period_discovery.is_none() {
                if let Ok(mut fallback_disc) = tx.prepare_cached(
                    "SELECT track_id, title, artist, album, artwork_url, COUNT(*) as play_count, MAX(listened_at) as last_played
                     FROM playback_history
                     WHERE listened_at >= ?1
                     GROUP BY track_id
                     ORDER BY MIN(listened_at) DESC, play_count DESC
                     LIMIT 1",
                ) {
                    period_discovery = fallback_disc
                        .query_row(params![min_timestamp], |row| {
                            Ok(TrackStat {
                                track_id: row.get(0)?,
                                title: row.get(1)?,
                                artist: row.get(2)?,
                                album: row.get(3)?,
                                artwork_url: row.get(4)?,
                                play_count: row.get(5)?,
                                last_played: row.get(6)?,
                            })
                        })
                        .ok();
                }
            }
        }

        // 8. Conquistas & Insígnias Locais (Listening Milestones — Item 6.9)
        let mut milestones: Vec<ListeningMilestone> = Vec::new();
        for (idx, artist) in top_artists.iter().take(2).enumerate() {
            let tier = if artist.play_count >= 100 {
                Some(("Top Fã: 100 plays", format!("{} plays", artist.play_count)))
            } else if artist.play_count >= 50 {
                Some(("Super Fã: 50 plays", format!("{} plays", artist.play_count)))
            } else if artist.play_count >= 25 {
                Some(("Fã Dedicado: 25 plays", format!("{} plays", artist.play_count)))
            } else if artist.play_count >= 10 {
                Some(("Em Sintonia: 10 plays", format!("{} plays", artist.play_count)))
            } else if idx == 0 && artist.play_count >= 3 {
                Some((
                    "Artista em Destaque",
                    format!("{} {}", artist.play_count, if artist.play_count == 1 { "vez" } else { "vezes" }),
                ))
            } else {
                None
            };

            if let Some((tier_title, badge)) = tier {
                milestones.push(ListeningMilestone {
                    id: format!("fan_{}", idx),
                    kind: "fan".to_string(),
                    title: format!("{} — {}", tier_title, artist.artist),
                    subtitle: format!(
                        "{} {} ouvida{}",
                        artist.track_count,
                        if artist.track_count == 1 { "música" } else { "músicas" },
                        if artist.track_count == 1 { "" } else { "s" }
                    ),
                    badge,
                });
            }
        }

        if let Some(top_track) = top_tracks.first() {
            if top_track.play_count >= 3 {
                milestones.push(ListeningMilestone {
                    id: "top_repeat".to_string(),
                    kind: "repeat".to_string(),
                    title: format!("No Repeat: {}", top_track.title),
                    subtitle: format!(
                        "{} • {} reproduções",
                        top_track.artist, top_track.play_count
                    ),
                    badge: format!("{} vezes", top_track.play_count),
                });
            }
        }

        let best_streak = current_streak_days.max(longest_streak_days);
        if best_streak >= 2 {
            milestones.push(ListeningMilestone {
                id: "streak".to_string(),
                kind: "streak".to_string(),
                title: format!("Sequência de {} dias seguidos", best_streak),
                subtitle: format!(
                    "{} {} com música registrada",
                    active_days,
                    if active_days == 1 { "dia ativo" } else { "dias ativos" }
                ),
                badge: format!("{} dias", best_streak),
            });
        }

        if total_time_seconds >= 3600 {
            let hours = total_time_seconds / 3600;
            milestones.push(ListeningMilestone {
                id: "marathon".to_string(),
                kind: "marathon".to_string(),
                title: "Maratona Sonora".to_string(),
                subtitle: format!("Mais de {}h imerso nas suas músicas favoritas", hours),
                badge: format!("{}h+", hours),
            });
        }

        if unique_artists >= 5 {
            milestones.push(ListeningMilestone {
                id: "explorer".to_string(),
                kind: "explorer".to_string(),
                title: "Explorador Musical".to_string(),
                subtitle: format!(
                    "{} artistas distintos e {} músicas únicas",
                    unique_artists, unique_tracks
                ),
                badge: format!("{} artistas", unique_artists),
            });
        }

        PlaybackStats {
            total_plays,
            total_time_seconds,
            unique_tracks,
            unique_artists,
            top_tracks,
            top_artists,
            recent_tracks,
            favorite_period,
            active_days,
            current_streak_days,
            longest_streak_days,
            period_discovery,
            milestones,
        }
    };

    let _ = tx.commit();
    Ok(stats)
}

pub fn query_stats(timeframe_days: Option<i64>) -> Result<PlaybackStats, String> {
    with_db(|conn| query_stats_with_conn(conn, timeframe_days))
}

pub fn clear_stats() -> Result<(), String> {
    with_db(|conn| {
        conn.execute("DELETE FROM playback_history", [])
            .map_err(|e| format!("Erro ao limpar estatísticas: {e}"))?;
        Ok(())
    })
}

const COMPRESSION_PREFIX: &str = "__df64__:";
const COMPRESSION_THRESHOLD: usize = 128;
const MAX_DECOMPRESSED_BYTES: usize = 32 * 1024 * 1024; // 32 MiB

pub fn compress_payload(data: &str) -> String {
    if data.len() < COMPRESSION_THRESHOLD {
        return data.to_string();
    }

    let mut encoder = DeflateEncoder::new(Vec::new(), Compression::fast());
    if encoder.write_all(data.as_bytes()).is_ok() {
        if let Ok(compressed) = encoder.finish() {
            let encoded = base64::engine::general_purpose::STANDARD.encode(&compressed);
            // Salva comprimido apenas se realmente gerar economia de espaço
            if encoded.len() + COMPRESSION_PREFIX.len() < data.len() {
                return format!("{}{}", COMPRESSION_PREFIX, encoded);
            }
        }
    }

    data.to_string()
}

pub fn decompress_payload(data: &str) -> String {
    if let Some(stripped) = data.strip_prefix(COMPRESSION_PREFIX) {
        if let Ok(decoded) = base64::engine::general_purpose::STANDARD.decode(stripped) {
            let decoder = DeflateDecoder::new(&decoded[..]);
            let mut limited = decoder.take((MAX_DECOMPRESSED_BYTES + 1) as u64);
            let mut decompressed = Vec::new();
            if limited.read_to_end(&mut decompressed).is_ok() && decompressed.len() <= MAX_DECOMPRESSED_BYTES {
                if let Ok(text) = String::from_utf8(decompressed) {
                    return text;
                }
            }
        }
    }

    // Se não tiver o prefixo ou falhar na descompressão, retorna o valor original (100% retrocompatível)
    data.to_string()
}

fn set_cache_entry_with_conn(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64;
    let payload = compress_payload(value);
    let mut stmt = conn
        .prepare_cached(
            "INSERT INTO app_cache (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = ?3",
        )
        .map_err(|e| format!("Falha ao preparar gravação no cache SQLite: {e}"))?;
    stmt.execute(params![key, payload, now])
        .map_err(|e| format!("Falha ao salvar no cache SQLite: {e}"))?;
    Ok(())
}

pub fn set_cache_entry(key: &str, value: &str) -> Result<(), String> {
    with_db(|conn| set_cache_entry_with_conn(conn, key, value))
}

fn get_cache_entry_with_conn(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    let mut stmt = conn
        .prepare_cached("SELECT value FROM app_cache WHERE key = ?1")
        .map_err(|e| format!("Falha ao preparar consulta de cache SQLite: {e}"))?;
    let mut rows = stmt
        .query(params![key])
        .map_err(|e| format!("Falha ao buscar chave no cache SQLite: {e}"))?;

    if let Some(row) = rows
        .next()
        .map_err(|e| format!("Falha ao ler linha do cache: {e}"))?
    {
        let val: String = row
            .get(0)
            .map_err(|e| format!("Falha ao extrair valor do cache: {e}"))?;
        Ok(Some(decompress_payload(&val)))
    } else {
        Ok(None)
    }
}

pub fn get_cache_entry(key: &str) -> Result<Option<String>, String> {
    with_db(|conn| get_cache_entry_with_conn(conn, key))
}

fn delete_cache_entry_with_conn(conn: &Connection, key: &str) -> Result<(), String> {
    let mut stmt = conn
        .prepare_cached("DELETE FROM app_cache WHERE key = ?1")
        .map_err(|e| format!("Falha ao preparar exclusão do cache SQLite: {e}"))?;
    stmt.execute(params![key])
        .map_err(|e| format!("Falha ao deletar chave do cache SQLite: {e}"))?;
    Ok(())
}

pub fn delete_cache_entry(key: &str) -> Result<(), String> {
    with_db(|conn| delete_cache_entry_with_conn(conn, key))
}

fn clear_all_cache_except_with_conn(conn: &Connection, preserved_keys: &[String]) -> Result<(), String> {
    if preserved_keys.is_empty() {
        conn.execute(
            "DELETE FROM app_cache WHERE key != 'tetplayer_google_session'",
            [],
        )
        .map_err(|e| format!("Falha ao limpar cache SQLite: {e}"))?;
        return Ok(());
    }

    let placeholders: Vec<String> = (1..=preserved_keys.len()).map(|i| format!("?{i}")).collect();
    let sql = format!(
        "DELETE FROM app_cache WHERE key != 'tetplayer_google_session' AND key NOT IN ({})",
        placeholders.join(", ")
    );
    conn.execute(&sql, rusqlite::params_from_iter(preserved_keys.iter()))
        .map_err(|e| format!("Falha ao limpar cache SQLite preservando coleções offline: {e}"))?;
    Ok(())
}

pub fn clear_all_cache() -> Result<(), String> {
    clear_all_cache_except(&[])
}

pub fn clear_all_cache_except(preserved_keys: &[String]) -> Result<(), String> {
    with_db(|conn| clear_all_cache_except_with_conn(conn, preserved_keys))
}

fn save_download_record_with_conn(conn: &Connection, record: &DownloadedTrack) -> Result<(), String> {
    let mut stmt = conn
        .prepare_cached(
            "INSERT OR REPLACE INTO downloads (
                video_id, title, artist, artwork_url, duration_seconds, file_path, file_size_bytes, mime_type, downloaded_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        )
        .map_err(|e| format!("Falha ao preparar gravação de download no banco: {e}"))?;
    stmt.execute(params![
        record.video_id,
        record.title,
        record.artist,
        record.artwork_url,
        record.duration_seconds.map(|d| d as i64),
        record.file_path,
        record.file_size_bytes as i64,
        record.mime_type,
        record.downloaded_at,
    ])
    .map_err(|e| format!("Falha ao salvar registro de download no banco: {e}"))?;
    Ok(())
}

pub fn save_download_record(record: &DownloadedTrack) -> Result<(), String> {
    with_db(|conn| save_download_record_with_conn(conn, record))
}

fn get_all_downloads_with_conn(conn: &Connection) -> Result<Vec<DownloadedTrack>, String> {
    let mut stmt = conn
        .prepare_cached(
            "SELECT video_id, title, artist, artwork_url, duration_seconds, file_path, file_size_bytes, mime_type, downloaded_at
             FROM downloads ORDER BY downloaded_at DESC",
        )
        .map_err(|e| format!("Falha ao preparar consulta de downloads: {e}"))?;

    let rows = stmt
        .query_map([], |row| {
            let duration_seconds: Option<i64> = row.get(4)?;
            let file_size_bytes: i64 = row.get(6)?;
            Ok(DownloadedTrack {
                video_id: row.get(0)?,
                title: row.get(1)?,
                artist: row.get(2)?,
                artwork_url: row.get(3)?,
                duration_seconds: duration_seconds.map(|d| d.max(0) as u64),
                file_path: row.get(5)?,
                file_size_bytes: file_size_bytes.max(0) as u64,
                mime_type: row.get(7)?,
                downloaded_at: row.get(8)?,
            })
        })
        .map_err(|e| format!("Falha ao mapear downloads: {e}"))?;

    let mut result = Vec::new();
    for r in rows {
        if let Ok(item) = r {
            result.push(item);
        }
    }
    Ok(result)
}

pub fn get_all_downloads() -> Result<Vec<DownloadedTrack>, String> {
    with_db(|conn| get_all_downloads_with_conn(conn))
}

fn get_download_by_id_with_conn(conn: &Connection, video_id: &str) -> Result<Option<DownloadedTrack>, String> {
    let mut stmt = conn
        .prepare_cached(
            "SELECT video_id, title, artist, artwork_url, duration_seconds, file_path, file_size_bytes, mime_type, downloaded_at
             FROM downloads WHERE video_id = ?1",
        )
        .map_err(|e| format!("Falha ao preparar consulta de download por id: {e}"))?;

    let mut rows = stmt
        .query_map(params![video_id], |row| {
            let duration_seconds: Option<i64> = row.get(4)?;
            let file_size_bytes: i64 = row.get(6)?;
            Ok(DownloadedTrack {
                video_id: row.get(0)?,
                title: row.get(1)?,
                artist: row.get(2)?,
                artwork_url: row.get(3)?,
                duration_seconds: duration_seconds.map(|d| d.max(0) as u64),
                file_path: row.get(5)?,
                file_size_bytes: file_size_bytes.max(0) as u64,
                mime_type: row.get(7)?,
                downloaded_at: row.get(8)?,
            })
        })
        .map_err(|e| format!("Falha ao consultar download por id: {e}"))?;

    if let Some(first) = rows.next() {
        match first {
            Ok(item) => Ok(Some(item)),
            Err(e) => Err(format!("Erro ao ler registro de download: {e}")),
        }
    } else {
        Ok(None)
    }
}

pub fn get_download_by_id(video_id: &str) -> Result<Option<DownloadedTrack>, String> {
    with_db(|conn| get_download_by_id_with_conn(conn, video_id))
}

fn delete_download_record_with_conn(conn: &Connection, video_id: &str) -> Result<bool, String> {
    let mut stmt = conn
        .prepare_cached("DELETE FROM downloads WHERE video_id = ?1")
        .map_err(|e| format!("Falha ao preparar exclusão de download no banco: {e}"))?;
    let count = stmt
        .execute(params![video_id])
        .map_err(|e| format!("Falha ao excluir download do banco: {e}"))?;
    Ok(count > 0)
}

pub fn delete_download_record(video_id: &str) -> Result<bool, String> {
    with_db(|conn| delete_download_record_with_conn(conn, video_id))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn open_test_db() -> Connection {
        let conn = Connection::open_in_memory().expect("Falha ao abrir SQLite em memória");
        ensure_schema(&conn).expect("Falha ao inicializar schema de teste");
        conn
    }

    #[test]
    fn test_small_payload_uncompressed() {
        let short_data = "{\"id\":\"123\",\"title\":\"Hello\"}";
        let stored = compress_payload(short_data);
        assert_eq!(stored, short_data);
        let restored = decompress_payload(&stored);
        assert_eq!(restored, short_data);
    }

    #[test]
    fn test_large_payload_compression_roundtrip() {
        let repetitive = "{\"title\":\"Repetitive Track Title Name Here\",\"artist\":\"Artist Name\"},".repeat(20);
        let json = format!("[{}]", repetitive);
        assert!(json.len() > 500);

        let stored = compress_payload(&json);
        assert!(stored.starts_with(COMPRESSION_PREFIX));
        assert!(stored.len() < json.len(), "Compressed payload should be significantly smaller");

        let restored = decompress_payload(&stored);
        assert_eq!(restored, json);
    }

    #[test]
    fn test_legacy_uncompressed_backward_compatibility() {
        let legacy = "{\"version\":1,\"playlists\":[{\"id\":\"pl1\",\"name\":\"Favorites\"}]}";
        let restored = decompress_payload(legacy);
        assert_eq!(restored, legacy);
    }

    #[test]
    fn test_clear_all_cache_lifecycle() {
        let conn = open_test_db();
        set_cache_entry_with_conn(&conn, "test_temp_key", "temporary_val").unwrap();
        set_cache_entry_with_conn(&conn, "tetplayer_cache_playlist_protected", "keep_me").unwrap();
        set_cache_entry_with_conn(&conn, "tetplayer_google_session", "mock_session_payload").unwrap();

        let preserved = vec!["tetplayer_cache_playlist_protected".to_string()];
        clear_all_cache_except_with_conn(&conn, &preserved).unwrap();

        assert!(get_cache_entry_with_conn(&conn, "test_temp_key").unwrap().is_none());
        assert_eq!(
            get_cache_entry_with_conn(&conn, "tetplayer_cache_playlist_protected")
                .unwrap()
                .as_deref(),
            Some("keep_me")
        );
        assert_eq!(
            get_cache_entry_with_conn(&conn, "tetplayer_google_session")
                .unwrap()
                .as_deref(),
            Some("mock_session_payload")
        );
    }

    #[test]
    fn test_downloads_crud_lifecycle() {
        let conn = open_test_db();
        let sample = DownloadedTrack {
            video_id: "test_vid_123".to_string(),
            title: "Test Offline Title".to_string(),
            artist: "Test Artist".to_string(),
            artwork_url: Some("https://example.com/art.jpg".to_string()),
            duration_seconds: Some(215),
            file_path: "D:/music/test_vid_123.opus".to_string(),
            file_size_bytes: 3500000,
            mime_type: "audio/webm; codecs=opus".to_string(),
            downloaded_at: 1700000000,
        };

        save_download_record_with_conn(&conn, &sample).unwrap();

        let fetched = get_download_by_id_with_conn(&conn, "test_vid_123").unwrap();
        assert!(fetched.is_some());
        let item = fetched.unwrap();
        assert_eq!(item.title, "Test Offline Title");
        assert_eq!(item.file_size_bytes, 3500000);

        let all = get_all_downloads_with_conn(&conn).unwrap();
        assert!(all.iter().any(|d| d.video_id == "test_vid_123"));

        let deleted = delete_download_record_with_conn(&conn, "test_vid_123").unwrap();
        assert!(deleted);
        assert!(get_download_by_id_with_conn(&conn, "test_vid_123").unwrap().is_none());
    }

    #[test]
    fn test_query_stats_timeframe_filters_recent_tracks() {
        let mut conn = open_test_db();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64;
        let old_ts = now - (40 * 86400);

        conn.execute(
            "INSERT INTO playback_history (track_id, title, artist, album, duration_seconds, artwork_url, listened_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params!["old_id", "Old Song", "Old Artist", Option::<&str>::None, Some(200i64), Option::<&str>::None, old_ts],
        )
        .unwrap();

        record_track_with_conn(&conn, "new_id", "New Song", "New Artist", None, Some(180), None).unwrap();

        let week_stats = query_stats_with_conn(&mut conn, Some(7)).unwrap();
        assert_eq!(week_stats.total_plays, 1);
        assert_eq!(week_stats.recent_tracks.len(), 1);
        assert_eq!(week_stats.recent_tracks[0].track_id, "new_id");

        // Overflow safety check
        let huge_stats = query_stats_with_conn(&mut conn, Some(i64::MAX)).unwrap();
        assert_eq!(huge_stats.total_plays, 2);
    }

    #[test]
    fn test_offline_wrapped_streaks_favorite_period_discovery_and_milestones() {
        let mut conn = open_test_db();
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64;

        // 3 dias consecutivos até hoje + 12 plays do mesmo artista para gerar insígnia "Em Sintonia: 10 plays"
        for i in 0..12 {
            let day_offset = (i % 3) * 86400;
            let ts = now - day_offset;
            let track_id = if i < 6 { "t_science" } else { "t_mystery" };
            let title = if i < 6 { "Science" } else { "Mystery" };
            conn.execute(
                "INSERT INTO playback_history (track_id, title, artist, album, duration_seconds, artwork_url, listened_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![track_id, title, "MIMI", Some("Single"), Some(360i64), Option::<&str>::None, ts],
            )
            .unwrap();
        }

        // Uma descoberta recente dentro dos últimos 7 dias
        conn.execute(
            "INSERT INTO playback_history (track_id, title, artist, album, duration_seconds, artwork_url, listened_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params!["t_new_disc", "Lagtrain", "inabakumori", Option::<&str>::None, Some(250i64), Option::<&str>::None, now - 60],
        )
        .unwrap();

        let stats = query_stats_with_conn(&mut conn, Some(7)).unwrap();
        assert_eq!(stats.total_plays, 13);
        assert!(stats.favorite_period.is_some());
        assert!(stats.active_days >= 3);
        assert!(stats.longest_streak_days >= 3);
        assert!(stats.current_streak_days >= 3);
        assert!(stats.period_discovery.is_some());
        assert!(stats.milestones.iter().any(|m| m.kind == "fan" && m.title.contains("MIMI")));
        assert!(stats.milestones.iter().any(|m| m.kind == "repeat"));
        assert!(stats.milestones.iter().any(|m| m.kind == "streak"));
        assert!(stats.milestones.iter().any(|m| m.kind == "marathon"));
    }
}


