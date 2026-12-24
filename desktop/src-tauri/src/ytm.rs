use crate::auth::{generate_sapisid_hash, AuthSession};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, AUTHORIZATION, CONTENT_TYPE, COOKIE, ORIGIN, REFERER, USER_AGENT};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::LazyLock;
use std::time::Duration;

pub static HTTP_CLIENT: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .connect_timeout(Duration::from_secs(6))
        .tcp_keepalive(Some(Duration::from_secs(30)))
        .pool_max_idle_per_host(8)
        .build()
        .expect("Falha ao inicializar HTTP client do TetPlayer")
});

pub static DOWNLOAD_CLIENT: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(45))
        .tcp_keepalive(Some(Duration::from_secs(60)))
        .pool_max_idle_per_host(8)
        .build()
        .expect("Falha ao inicializar DOWNLOAD_CLIENT do TetPlayer")
});


static CACHED_VISITOR_DATA: LazyLock<std::sync::Mutex<Option<(String, std::time::Instant)>>> =
    LazyLock::new(|| std::sync::Mutex::new(None));

pub async fn get_or_fetch_visitor_data(video_id: &str) -> Option<String> {
    if let Ok(guard) = CACHED_VISITOR_DATA.lock() {
        if let Some((ref v_data, ref inst)) = *guard {
            if inst.elapsed() < Duration::from_secs(12 * 3600) {
                return Some(v_data.clone());
            }
        }
    }

    let target_id = if video_id.trim().is_empty() { "9bZkp7q19f0" } else { video_id };
    let watch_url = format!("https://www.youtube.com/watch?v={target_id}");
    if let Ok(resp) = HTTP_CLIENT
        .get(&watch_url)
        .header(reqwest::header::USER_AGENT, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36")
        .send()
        .await
    {
        if let Ok(html) = resp.text().await {
            let extracted = if let Some(pos) = html.find("\"VISITOR_DATA\":\"") {
                let rest = &html[pos + 16..];
                rest.find('"').map(|end| rest[..end].to_string())
            } else if let Some(pos) = html.find("\"visitorData\":\"") {
                let rest = &html[pos + 15..];
                rest.find('"').map(|end| rest[..end].to_string())
            } else {
                None
            };

            if let Some(v_data) = extracted {
                if !v_data.is_empty() {
                    if let Ok(mut guard) = CACHED_VISITOR_DATA.lock() {
                        *guard = Some((v_data.clone(), std::time::Instant::now()));
                    }
                    return Some(v_data);
                }
            }
        }
    }
    None
}


#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub title: String,
    pub artist: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub artist_id: Option<String>,
    pub album: Option<String>,
    pub album_id: Option<String>,
    pub duration: Option<String>,
    pub duration_seconds: Option<u64>,
    pub artwork_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub set_video_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArtistDetail {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub subscribers: Option<String>,
    pub monthly_listeners: Option<String>,
    pub artwork_url: Option<String>,
    pub tracks: Vec<Track>,
    pub albums: Vec<Album>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Album {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub artist_id: Option<String>,
    pub year: Option<String>,
    pub artwork_url: Option<String>,
    pub track_count: Option<u32>,
    pub duration_text: Option<String>,
    pub album_type: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AlbumDetail {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub artist_id: Option<String>,
    pub year: Option<String>,
    pub artwork_url: Option<String>,
    pub track_count: Option<u32>,
    pub duration_text: Option<String>,
    pub album_type: Option<String>,
    pub description: Option<String>,
    pub release_date: Option<String>,
    pub copyright: Option<String>,
    pub tracks: Vec<Track>,
    pub related_albums: Vec<Album>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: String,
    pub title: String,
    pub subtitle: Option<String>,
    pub artwork_url: Option<String>,
    pub track_count: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StreamInfo {
    pub video_id: String,
    pub title: String,
    pub artist: String,
    pub artwork_url: Option<String>,
    pub stream_url: String,
    pub duration_seconds: Option<u64>,
    pub bitrate: Option<u64>,
    pub mime_type: Option<String>,
    pub loudness_db: Option<f64>,
    #[serde(default)]
    pub video_stream_url: Option<String>,
    #[serde(default)]
    pub video_mime_type: Option<String>,
    #[serde(default)]
    pub video_width: Option<u32>,
    #[serde(default)]
    pub video_height: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CounterpartSegment {
    pub audio_start_ms: u64,
    pub video_start_ms: u64,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct VideoCounterpartInfo {
    pub source_video_id: String,
    pub audio_video_id: String,
    pub music_video_id: String,
    pub has_distinct_counterpart: bool,
    pub source_type: String,
    pub resolution_source: String,
    pub audio_duration_seconds: Option<u64>,
    pub video_duration_seconds: Option<u64>,
    #[serde(default)]
    pub segments: Vec<CounterpartSegment>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricsData {
    pub synced: Option<String>,
    pub plain: Option<String>,
    pub source: String,
}

fn build_headers(session: &AuthSession, client_name: &str) -> HeaderMap {
    let mut headers = HeaderMap::new();
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
    headers.insert(
        ORIGIN,
        HeaderValue::from_static("https://music.youtube.com"),
    );
    headers.insert(
        HeaderName::from_static("x-origin"),
        HeaderValue::from_static("https://music.youtube.com"),
    );
    headers.insert(
        REFERER,
        HeaderValue::from_static("https://music.youtube.com/"),
    );

    let user_agent = if client_name == "ANDROID_MUSIC" {
        HeaderValue::from_static("com.google.android.apps.youtube.music/6.20.51 (Linux; U; Android 13; pt_BR; Pixel 7)")
    } else {
        HeaderValue::from_static("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0")
    };
    headers.insert(USER_AGENT, user_agent);

    if session.is_authenticated {
        if let Some(auth_user) = &session.auth_user {
            if let Ok(val) = HeaderValue::from_str(auth_user) {
                headers.insert(HeaderName::from_static("x-goog-authuser"), val);
            }
        }
        if !session.cookie_header.is_empty() {
            // Filtro defensivo: descarta cookies não essenciais para evitar cabeçalhos > 8KB e HTTP 413
            let clean_cookie: String = session
                .cookie_header
                .split("; ")
                .filter_map(|part| {
                    let mut kv = part.splitn(2, '=');
                    let k = kv.next()?;
                    let v = kv.next()?;
                    if crate::auth::is_relevant_youtube_cookie(k) && crate::auth::is_valid_cookie_val(v) {
                        Some(format!("{k}={v}"))
                    } else {
                        None
                    }
                })
                .collect::<Vec<_>>()
                .join("; ");

            let cookie_to_use = if clean_cookie.is_empty() {
                &session.cookie_header
            } else {
                &clean_cookie
            };

            if let Ok(val) = HeaderValue::from_str(cookie_to_use) {
                headers.insert(COOKIE, val);
            }
        }
        if let Some(sapisid) = &session.sapisid {
            let hash = generate_sapisid_hash(sapisid, "https://music.youtube.com");
            if let Ok(val) = HeaderValue::from_str(&hash) {
                headers.insert(AUTHORIZATION, val);
            }
        }
    }

    headers
}

pub async fn search_music(session: &AuthSession, query: &str) -> Result<Vec<Track>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "query": query
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Erro na requisição de busca: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} na busca"));
    }

    let text = resp
        .text()
        .await
        .map_err(|e| format!("Erro ao ler corpo da busca: {e}"))?;

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Erro ao parsear resposta da busca: {e}"))?;

    let mut tracks = Vec::new();
    extract_tracks_from_value(&json_val, &mut tracks);

    let mut seen = std::collections::HashSet::new();
    tracks.retain(|t| {
        let key = t.set_video_id.clone().unwrap_or_else(|| t.id.clone());
        seen.insert(key)
    });

    Ok(tracks)
}

pub async fn get_home_recommendations(session: &AuthSession) -> Result<Vec<Track>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "browseId": "FEmusic_home"
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Erro ao carregar página inicial: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} na página inicial"));
    }

    let text = resp
        .text()
        .await
        .map_err(|e| format!("Erro ao ler corpo da página inicial: {e}"))?;

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Erro no parse da página inicial: {e}"))?;

    let mut tracks = Vec::new();
    extract_tracks_from_value_opts(&json_val, &mut tracks, false);

    let mut seen = std::collections::HashSet::new();
    tracks.retain(|t| seen.insert(t.id.clone()));

    if tracks.is_empty() {
        return search_music(session, "top hits").await;
    }

    Ok(tracks)
}

pub async fn get_user_playlists(session: &AuthSession) -> Result<Vec<Playlist>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let mut playlists = Vec::new();

    // 1. Sempre adiciona o item fixo de Músicas Curtidas (ícone <Flame /> já é renderizado na UI)
    playlists.push(Playlist {
        id: "VLLM".to_string(),
        title: "Músicas Curtidas".to_string(),
        subtitle: Some("Sua coleção automática do YouTube Music".to_string()),
        artwork_url: Some("https://www.gstatic.com/youtube/media/ytm/images/pbg/liked-songs-600.png".to_string()),
        track_count: None,
    });

    // 2. Busca na Biblioteca do usuário (FEmusic_liked_playlists)
    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "browseId": "FEmusic_liked_playlists"
    });

    if let Ok(resp) = client.post(url).headers(headers.clone()).json(&payload).send().await {
        if resp.status().is_success() {
            if let Ok(json_val) = resp.json::<Value>().await {
                extract_user_playlists_from_value(&json_val, &mut playlists);
            }
        }
    }

    // 3. Fallback: Se após FEmusic_liked_playlists houver apenas VLLM, consulta a landing da biblioteca
    if playlists.len() <= 1 && session.is_authenticated {
        let landing_payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "browseId": "FEmusic_library_landing"
        });

        if let Ok(resp) = client.post(url).headers(headers.clone()).json(&landing_payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    extract_user_playlists_from_value(&json_val, &mut playlists);
                }
            }
        }
    }

    // Deduplica mantendo a ordem
    let mut seen = std::collections::HashSet::new();
    playlists.retain(|p| seen.insert(p.id.clone()));

    Ok(playlists)
}

pub fn extract_continuation_token(val: &Value) -> Option<String> {
    match val {
        Value::Object(map) => {
            // 1. continuationItemRenderer direto (token na ação/endpoint de comando)
            if let Some(item) = map.get("continuationItemRenderer") {
                if let Some(token) = item["continuationEndpoint"]["continuationCommand"]["token"]
                    .as_str()
                    .filter(|s| !s.is_empty())
                {
                    return Some(token.to_string());
                }
            }

            // 2. continuationCommand direto
            if let Some(cmd) = map.get("continuationCommand") {
                if let Some(token) = cmd.get("token").and_then(|t| t.as_str()) {
                    if !token.is_empty() {
                        return Some(token.to_string());
                    }
                }
            }

            // 3. nextContinuationData direto
            if let Some(cont) = map.get("nextContinuationData") {
                if let Some(token) = cont.get("continuation").and_then(|t| t.as_str()) {
                    if !token.is_empty() {
                        return Some(token.to_string());
                    }
                }
            }

            // 4. Prioridade máxima para prateleiras de faixas (Playlists e Álbuns)
            for shelf_key in [
                "musicPlaylistShelfRenderer",
                "musicShelfRenderer",
                "musicPlaylistShelfContinuation",
            ] {
                if let Some(shelf) = map.get(shelf_key) {
                    if let Some(contents) = shelf.get("contents").and_then(|c| c.as_array()) {
                        if let Some(last) = contents.last() {
                            if let Some(tok) = extract_continuation_token(last) {
                                return Some(tok);
                            }
                        }
                    }
                    if let Some(conts) = shelf.get("continuations").and_then(|c| c.as_array()) {
                        for c in conts {
                            if let Some(tok) = extract_continuation_token(c) {
                                return Some(tok);
                            }
                        }
                    }
                }
            }

            // 5. appendContinuationItemsAction (respostas de paginação subsequentes)
            if let Some(action) = map.get("appendContinuationItemsAction") {
                if let Some(items) = action.get("continuationItems").and_then(|it| it.as_array()) {
                    if let Some(last) = items.last() {
                        if let Some(tok) = extract_continuation_token(last) {
                            return Some(tok);
                        }
                    }
                }
            }

            // 6. sectionListRenderer: inspeciona estritamente os contents (shelves) e nunca as continuations do carrossel de seção
            if let Some(section_list) = map.get("sectionListRenderer") {
                if let Some(sec_contents) = section_list.get("contents") {
                    if let Some(tok) = extract_continuation_token(sec_contents) {
                        return Some(tok);
                    }
                }
            }

            // 7. continuations genéricas de outros nós permitidos
            if let Some(Value::Array(conts)) = map.get("continuations") {
                for c in conts {
                    if let Some(tok) = extract_continuation_token(c) {
                        return Some(tok);
                    }
                }
            }

            // 8. Busca recursiva excluindo elementos de itens ou seções já processados
            for (k, v) in map {
                if k == "sectionListRenderer"
                    || k == "musicResponsiveListItemRenderer"
                    || k == "playlistPanelVideoRenderer"
                    || k == "musicTwoRowItemRenderer"
                    || k == "musicCarouselShelfRenderer"
                {
                    continue;
                }
                if let Some(tok) = extract_continuation_token(v) {
                    return Some(tok);
                }
            }
        }
        Value::Array(arr) => {
            // Em arrays, tokens de continuação estão costumeiramente no final
            for v in arr.iter().rev() {
                if let Some(tok) = extract_continuation_token(v) {
                    return Some(tok);
                }
            }
        }
        _ => {}
    }
    None
}

pub async fn get_playlist_tracks(session: &AuthSession, playlist_id: &str) -> Result<Vec<Track>, String> {
    get_playlist_tracks_with_limit(session, playlist_id, 25).await
}

pub async fn get_playlist_tracks_with_limit(
    session: &AuthSession,
    playlist_id: &str,
    max_pages: usize,
) -> Result<Vec<Track>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let browse_id = if playlist_id.starts_with("VL") || playlist_id.starts_with("FE") {
        playlist_id.to_string()
    } else {
        format!("VL{playlist_id}")
    };

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "browseId": browse_id
    });

    let resp = client
        .post(url)
        .headers(headers.clone())
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Erro ao carregar faixas da playlist: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} ao carregar playlist"));
    }

    let text = resp
        .text()
        .await
        .map_err(|e| format!("Erro ao ler corpo da resposta da playlist: {e}"))?;

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Erro ao parsear resposta da playlist: {e}"))?;

    let mut tracks = Vec::new();
    extract_tracks_from_value(&json_val, &mut tracks);

    // Paginação Automática via Continuation Token (Item 1.2)
    let mut continuation = extract_continuation_token(&json_val);
    let mut visited_tokens = std::collections::HashSet::new();
    let mut page_count = 1;

    while let Some(token) = continuation {
        if page_count >= max_pages || !visited_tokens.insert(token.clone()) {
            break;
        }
        let cont_payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "continuation": token
        });

        match client.post(url).headers(headers.clone()).json(&cont_payload).send().await {
            Ok(cont_resp) => {
                if cont_resp.status().is_success() {
                    if let Ok(cont_text) = cont_resp.text().await {
                        if let Ok(cont_json) = serde_json::from_str::<Value>(&cont_text) {
                            let prev_len = tracks.len();
                            extract_tracks_from_value(&cont_json, &mut tracks);
                            // Se nenhuma faixa nova foi extraída, encerra para evitar repetição/loop
                            if tracks.len() == prev_len {
                                break;
                            }
                            continuation = extract_continuation_token(&cont_json);
                            page_count += 1;
                            continue;
                        }
                    }
                }
                break;
            }
            Err(_) => break,
        }
    }

    let mut seen = std::collections::HashSet::new();
    tracks.retain(|t| {
        let key = t.set_video_id.clone().unwrap_or_else(|| t.id.clone());
        seen.insert(key)
    });

    Ok(tracks)
}

fn extract_stream_info_from_player_json(json_val: &Value, video_id: &str) -> Option<StreamInfo> {
    let status = json_val["playabilityStatus"]["status"].as_str().unwrap_or("");
    if status != "OK" {
        return None;
    }

    let video_details = &json_val["videoDetails"];
    let title = video_details["title"].as_str().unwrap_or("Música").to_string();
    let artist = video_details["author"].as_str().unwrap_or("Artista").to_string();
    let duration_seconds = video_details["lengthSeconds"].as_str().and_then(|s| s.parse::<u64>().ok());
    let artwork_url = video_details["thumbnail"]["thumbnails"]
        .as_array()
        .and_then(|arr| arr.last())
        .and_then(|t| t["url"].as_str())
        .map(|u| upgrade_artwork_url(u));

    let formats = json_val["streamingData"]["adaptiveFormats"].as_array()?;

    // Filtra apenas formatos de áudio com stream direto (campo "url" presente sem necessidade de cipher)
    let mut audio_formats: Vec<&Value> = formats
        .iter()
        .filter(|f| {
            let mime = f["mimeType"].as_str().unwrap_or("");
            mime.starts_with("audio/") && f.get("url").and_then(|u| u.as_str()).is_some()
        })
        .collect();

    if audio_formats.is_empty() {
        return None;
    }

    // Ordena por qualidade de áudio: itag 251 (Opus ~160kbps), itag 140 (AAC 128kbps), maior bitrate
    audio_formats.sort_by(|a, b| {
        let itag_a = a["itag"].as_u64().unwrap_or(0);
        let itag_b = b["itag"].as_u64().unwrap_or(0);
        let priority_a = if itag_a == 251 { 2 } else if itag_a == 140 { 1 } else { 0 };
        let priority_b = if itag_b == 251 { 2 } else if itag_b == 140 { 1 } else { 0 };

        let bitrate_a = a["bitrate"].as_u64().unwrap_or(0);
        let bitrate_b = b["bitrate"].as_u64().unwrap_or(0);

        priority_b.cmp(&priority_a).then_with(|| bitrate_b.cmp(&bitrate_a))
    });

    let best = audio_formats[0];
    let stream_url = best["url"].as_str()?.to_string();
    let mime_type = best["mimeType"].as_str().map(|s| s.to_string());
    let bitrate = best["bitrate"].as_u64();

    // Seleciona o melhor stream de vídeo adaptativo (priorizando H.264/VP9 480p-720p leve com decodificação HW)
    let mut video_formats: Vec<&Value> = formats
        .iter()
        .filter(|f| {
            let mime = f["mimeType"].as_str().unwrap_or("");
            mime.starts_with("video/")
                && f.get("url")
                    .and_then(|u| u.as_str())
                    .map(|u| !u.is_empty())
                    .unwrap_or(false)
        })
        .collect();

    let video_score = |f: &&Value| -> (i64, i64, u64) {
        let h = f["height"].as_u64().unwrap_or(0) as i64;
        let res_score = if (480..=720).contains(&h) {
            4000 + h
        } else if (721..=1080).contains(&h) {
            3000 - (h - 720)
        } else if (300..=479).contains(&h) {
            2000 + h
        } else if h > 0 {
            1000 + h
        } else {
            0
        };

        let mime = f["mimeType"].as_str().unwrap_or("").to_lowercase();
        let codec_score = if mime.contains("avc1") {
            3
        } else if mime.contains("vp9") {
            2
        } else if mime.contains("av01") {
            0
        } else {
            1
        };

        let v_bitrate = f["bitrate"].as_u64().unwrap_or(0);
        (res_score, codec_score, v_bitrate)
    };

    video_formats.sort_by(|a, b| video_score(b).cmp(&video_score(a)));

    // Fallback para formato progressivo muxado (ex: itag 18) caso não haja vídeo adaptativo
    let chosen_video: Option<&Value> = video_formats.first().copied().or_else(|| {
        json_val["streamingData"]["formats"]
            .as_array()
            .and_then(|muxed| {
                muxed.iter().find(|f| {
                    let mime = f["mimeType"].as_str().unwrap_or("");
                    mime.starts_with("video/")
                        && f.get("url")
                            .and_then(|u| u.as_str())
                            .map(|u| !u.is_empty())
                            .unwrap_or(false)
                })
            })
    });

    let video_stream_url = chosen_video
        .and_then(|v| v["url"].as_str())
        .map(|s| s.to_string());
    let video_mime_type = chosen_video
        .and_then(|v| v["mimeType"].as_str())
        .map(|s| s.to_string());
    let video_width = chosen_video
        .and_then(|v| v["width"].as_u64())
        .and_then(|w| u32::try_from(w).ok());
    let video_height = chosen_video
        .and_then(|v| v["height"].as_u64())
        .and_then(|h| u32::try_from(h).ok());

    // Extrai loudnessDb (Item 1.3 - ReplayGain / Normalizacao Real de Volume)
    let loudness_db = json_val["playerConfig"]["audioConfig"]["loudnessDb"]
        .as_f64()
        .or_else(|| {
            json_val["playerConfig"]["audioConfig"]["loudnessDb"]
                .as_str()
                .and_then(|s| s.parse::<f64>().ok())
        });

    Some(StreamInfo {
        video_id: video_id.to_string(),
        title,
        artist,
        artwork_url,
        stream_url,
        duration_seconds,
        bitrate,
        mime_type,
        loudness_db,
        video_stream_url,
        video_mime_type,
        video_width,
        video_height,
    })
}

/// Obtém informações e stream direto de áudio nativo para reprodução de alta fidelidade sem stutter (Item 1.1)
pub async fn get_stream_info(session: &AuthSession, video_id: &str) -> Result<Option<StreamInfo>, String> {
    let client = &HTTP_CLIENT;

    // Tentativa 1: Cliente VISIONOS com VISITOR_DATA (produz stream direto itag 251/140 sem throttling 403 e sem cipher)
    if let Some(visitor_data) = get_or_fetch_visitor_data(video_id).await {
        let payload_visionos = json!({
            "context": {
                "client": {
                    "clientName": "VISIONOS",
                    "clientVersion": "1.02",
                    "deviceMake": "Apple",
                    "deviceModel": "RealityDevice17,1",
                    "userAgent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
                    "osName": "visionOS",
                    "osVersion": "26.5.23O471",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "videoId": video_id,
            "playbackContext": {
                "contentPlaybackContext": {
                    "html5Preference": "HTML5_PREF_WANTS",
                    "signatureTimestamp": 20760
                }
            },
            "contentCheckOk": true,
            "racyCheckOk": true
        });

        let mut headers_visionos = reqwest::header::HeaderMap::new();
        headers_visionos.insert(
            reqwest::header::CONTENT_TYPE,
            reqwest::header::HeaderValue::from_static("application/json"),
        );
        headers_visionos.insert(
            reqwest::header::USER_AGENT,
            reqwest::header::HeaderValue::from_static("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"),
        );
        headers_visionos.insert(
            reqwest::header::HeaderName::from_static("x-youtube-client-name"),
            reqwest::header::HeaderValue::from_static("101"),
        );
        headers_visionos.insert(
            reqwest::header::HeaderName::from_static("x-youtube-client-version"),
            reqwest::header::HeaderValue::from_static("1.02"),
        );
        headers_visionos.insert(
            reqwest::header::ORIGIN,
            reqwest::header::HeaderValue::from_static("https://www.youtube.com"),
        );
        if let Ok(v_val) = reqwest::header::HeaderValue::from_str(&visitor_data) {
            headers_visionos.insert(
                reqwest::header::HeaderName::from_static("x-goog-visitor-id"),
                v_val,
            );
        }

        if let Ok(resp) = client
            .post("https://www.youtube.com/youtubei/v1/player?prettyPrint=false")
            .headers(headers_visionos)
            .json(&payload_visionos)
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(v) = resp.json::<Value>().await {
                    if let Some(info) = extract_stream_info_from_player_json(&v, video_id) {
                        return Ok(Some(info));
                    }
                }
            }
        }

        // Invalida VISITOR_DATA em cache quando VISIONOS falha, evitando 12h de fallbacks desperdiçados
        if let Ok(mut guard) = CACHED_VISITOR_DATA.lock() {
            *guard = None;
        }
    }

    // Tentativa 2: WEB_REMIX com credenciais da sessão
    let url_ytm = "https://music.youtube.com/youtubei/v1/player?prettyPrint=false";
    let headers_ytm = build_headers(session, "WEB_REMIX");
    let payload_ytm = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "videoId": video_id
    });

    if let Ok(resp) = client.post(url_ytm).headers(headers_ytm).json(&payload_ytm).send().await {
        if resp.status().is_success() {
            if let Ok(v) = resp.json::<Value>().await {
                if let Some(info) = extract_stream_info_from_player_json(&v, video_id) {
                    return Ok(Some(info));
                }
            }
        }
    }

    // Tentativa 3: Cliente IOS (extrai streams diretos de áudio do googlevideo sem cipher/assinatura)
    let url_ios = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";
    let mut headers_ios = reqwest::header::HeaderMap::new();
    headers_ios.insert(
        reqwest::header::CONTENT_TYPE,
        reqwest::header::HeaderValue::from_static("application/json"),
    );
    headers_ios.insert(
        reqwest::header::USER_AGENT,
        reqwest::header::HeaderValue::from_static("com.google.ios.youtube/20.03.2 (iPhone16,2; U; CPU iOS 18_3 like Mac OS X;)"),
    );
    headers_ios.insert(
        reqwest::header::HeaderName::from_static("x-youtube-client-name"),
        reqwest::header::HeaderValue::from_static("5"),
    );
    headers_ios.insert(
        reqwest::header::HeaderName::from_static("x-youtube-client-version"),
        reqwest::header::HeaderValue::from_static("20.03.2"),
    );
    headers_ios.insert(
        reqwest::header::ORIGIN,
        reqwest::header::HeaderValue::from_static("https://www.youtube.com"),
    );

    let payload_ios = json!({
        "context": {
            "client": {
                "clientName": "IOS",
                "clientVersion": "20.03.2",
                "deviceMake": "Apple",
                "deviceModel": "iPhone16,2",
                "osName": "iOS",
                "osVersion": "18.3.0.22D63",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "videoId": video_id
    });

    if let Ok(resp) = client.post(url_ios).headers(headers_ios).json(&payload_ios).send().await {
        if resp.status().is_success() {
            if let Ok(v) = resp.json::<Value>().await {
                if let Some(info) = extract_stream_info_from_player_json(&v, video_id) {
                    return Ok(Some(info));
                }
            }
        }
    }

    // Tentativa 4: Cliente ANDROID_VR (segundo fallback direto)
    let mut headers_vr = reqwest::header::HeaderMap::new();
    headers_vr.insert(
        reqwest::header::CONTENT_TYPE,
        reqwest::header::HeaderValue::from_static("application/json"),
    );
    headers_vr.insert(
        reqwest::header::USER_AGENT,
        reqwest::header::HeaderValue::from_static("Dalvik/2.1.0 (Linux; U; Android 12; Quest 3 Build/SQ3A.220605.009.A1)"),
    );
    headers_vr.insert(
        reqwest::header::HeaderName::from_static("x-youtube-client-name"),
        reqwest::header::HeaderValue::from_static("28"),
    );
    headers_vr.insert(
        reqwest::header::HeaderName::from_static("x-youtube-client-version"),
        reqwest::header::HeaderValue::from_static("1.56.21"),
    );
    headers_vr.insert(
        reqwest::header::ORIGIN,
        reqwest::header::HeaderValue::from_static("https://www.youtube.com"),
    );

    let payload_vr = json!({
        "context": {
            "client": {
                "clientName": "ANDROID_VR",
                "clientVersion": "1.56.21",
                "deviceMake": "Oculus",
                "deviceModel": "Quest 3",
                "osName": "Android",
                "osVersion": "12",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "videoId": video_id
    });

    if let Ok(resp) = client.post(url_ios).headers(headers_vr).json(&payload_vr).send().await {
        if resp.status().is_success() {
            if let Ok(v) = resp.json::<Value>().await {
                if let Some(info) = extract_stream_info_from_player_json(&v, video_id) {
                    return Ok(Some(info));
                }
            }
        }
    }

    Ok(None)
}

pub async fn get_radio_tracks(session: &AuthSession, video_id: &str) -> Result<Vec<Track>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/next?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "videoId": video_id
    });

    let mut tracks = Vec::new();

    if let Ok(resp) = client.post(url).headers(headers).json(&payload).send().await {
        if let Ok(json_val) = resp.json::<Value>().await {
            extract_tracks_from_value(&json_val, &mut tracks);
        }
    }

    // Filtra a própria faixa que originou a rádio
    tracks.retain(|t| t.id != video_id);

    // Deduplica mantendo a ordem
    let mut seen = std::collections::HashSet::new();
    tracks.retain(|t| seen.insert(t.id.clone()));

    // Fallback caso o endpoint next retorne poucas faixas
    if tracks.is_empty() {
        if let Ok(fallback) = get_home_recommendations(session).await {
            let mut fallback_tracks: Vec<Track> = fallback.into_iter().filter(|t| t.id != video_id).collect();
            tracks.append(&mut fallback_tracks);
        }
    }

    Ok(tracks)
}

const PURE_MUSIC_MIN_DURATION_SECS: u64 = 45;
const PURE_MUSIC_MAX_DURATION_SECS: u64 = 900; // 15 minutos

/// Verifica se a faixa atende ao Modo "100% Música" (Item 5.6):
/// filtra podcasts, Shorts (< 45s), lives/compilações longas (> 15 min) e termos não musicais.
pub fn is_pure_music_track(track: &Track) -> bool {
    if let Some(dur) = track.duration_seconds {
        if dur > 0 && (dur > PURE_MUSIC_MAX_DURATION_SECS || dur < PURE_MUSIC_MIN_DURATION_SECS) {
            return false;
        }
    }

    let haystack = format!(
        "{} {}",
        track.title.to_lowercase(),
        track.album.as_deref().unwrap_or("").to_lowercase()
    );

    const BLOCKED_PHRASES: &[&str] = &[
        "#shorts",
        "(shorts)",
        "[shorts]",
        "(short)",
        "[short]",
        "podcast",
        "episódio",
        "episodio",
        "episode ",
        "ep. ",
        "ep #",
        "cortes do ",
        "cortes da ",
        "cortes de ",
        "1 hour",
        "2 hours",
        "3 hours",
        "10 hours",
        "1 hora",
        "2 horas",
        "3 horas",
        "full album",
        "álbum completo",
        "album completo",
        "full concert",
        "show completo",
        "playlist completa",
        "non-stop mix",
        "nonstop mix",
        "megamix",
        "24/7",
        "study with me",
        "audiobook",
        "asmr",
        "full interview",
        "entrevista completa",
        "reação:",
        "reacao:",
        "react:",
    ];

    !BLOCKED_PHRASES.iter().any(|p| haystack.contains(p))
}

/// Aplica o filtro "100% Música" (Item 5.6) em listas de recomendações ou Rádio Contínua.
pub fn filter_pure_music_tracks(tracks: Vec<Track>) -> Vec<Track> {
    tracks.into_iter().filter(is_pure_music_track).collect()
}

fn parse_length_text_seconds(text: &str) -> Option<u64> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    match parts.as_slice() {
        [m, s] => {
            let mins = m.parse::<u64>().ok()?;
            let secs = s.parse::<u64>().ok()?;
            Some(mins.saturating_mul(60).saturating_add(secs))
        }
        [h, m, s] => {
            let hrs = h.parse::<u64>().ok()?;
            let mins = m.parse::<u64>().ok()?;
            let secs = s.parse::<u64>().ok()?;
            Some(
                hrs.saturating_mul(3600)
                    .saturating_add(mins.saturating_mul(60))
                    .saturating_add(secs),
            )
        }
        _ => None,
    }
}

fn extract_panel_renderer_meta(renderer: &Value) -> Option<(String, String, Option<u64>, bool)> {
    let video_id = renderer["videoId"].as_str()?.trim();
    if video_id.is_empty() {
        return None;
    }

    let raw_type = renderer["navigationEndpoint"]["watchEndpoint"]
        ["watchEndpointMusicSupportedConfigs"]["watchEndpointMusicConfig"]["musicVideoType"]
        .as_str()
        .unwrap_or("");

    let normalized_type = match raw_type {
        "MUSIC_VIDEO_TYPE_ATV" => "ATV".to_string(),
        "MUSIC_VIDEO_TYPE_OMV" | "MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC" => "OMV".to_string(),
        "MUSIC_VIDEO_TYPE_UGC" => "UGC".to_string(),
        _ => {
            // Fallback por proporção da miniatura: quadrada = ATV (capa de álbum), widescreen = OMV/vídeo
            let is_square = renderer["thumbnail"]["thumbnails"]
                .as_array()
                .and_then(|arr| arr.first())
                .map(|t| {
                    let w = t["width"].as_u64().unwrap_or(0);
                    let h = t["height"].as_u64().unwrap_or(0);
                    w > 0 && h > 0 && w == h
                })
                .unwrap_or(false);
            if is_square {
                "ATV".to_string()
            } else {
                "UNKNOWN".to_string()
            }
        }
    };

    let duration_sec = renderer["lengthText"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .or_else(|| renderer["lengthText"]["simpleText"].as_str())
        .and_then(parse_length_text_seconds);

    let is_atv = normalized_type == "ATV";
    Some((video_id.to_string(), normalized_type, duration_sec, is_atv))
}

fn find_counterpart_wrapper_recursive<'a>(value: &'a Value, target_video_id: &str) -> Option<&'a Value> {
    match value {
        Value::Object(map) => {
            if let Some(wrapper) = map.get("playlistPanelVideoWrapperRenderer") {
                let primary_id = wrapper["primaryRenderer"]["playlistPanelVideoRenderer"]["videoId"]
                    .as_str()
                    .unwrap_or("");
                let counterpart_id = wrapper["counterpart"]
                    .as_array()
                    .and_then(|arr| arr.first())
                    .and_then(|c| c["counterpartRenderer"]["playlistPanelVideoRenderer"]["videoId"].as_str())
                    .unwrap_or("");
                if primary_id == target_video_id || counterpart_id == target_video_id {
                    return Some(wrapper);
                }
            }
            for child in map.values() {
                if let Some(found) = find_counterpart_wrapper_recursive(child, target_video_id) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(items) => {
            for item in items {
                if let Some(found) = find_counterpart_wrapper_recursive(item, target_video_id) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn find_panel_video_renderer_recursive<'a>(value: &'a Value, target_video_id: &str) -> Option<&'a Value> {
    match value {
        Value::Object(map) => {
            if let Some(renderer) = map.get("playlistPanelVideoRenderer") {
                if renderer["videoId"].as_str() == Some(target_video_id) {
                    return Some(renderer);
                }
            }
            for child in map.values() {
                if let Some(found) = find_panel_video_renderer_recursive(child, target_video_id) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(items) => {
            for item in items {
                if let Some(found) = find_panel_video_renderer_recursive(item, target_video_id) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn parse_u64_json(val: &Value) -> Option<u64> {
    val.as_u64()
        .or_else(|| val.as_str().and_then(|s| s.parse::<u64>().ok()))
}

fn extract_panel_renderer_title_artist(renderer: &Value) -> (String, String) {
    let title = renderer["title"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .or_else(|| renderer["title"]["simpleText"].as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    let artist = renderer["longBylineText"]["runs"]
        .as_array()
        .or_else(|| renderer["shortBylineText"]["runs"].as_array())
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    (title, artist)
}

fn extract_segment_map(counterpart_entry: &Value, primary_is_audio: bool) -> Vec<CounterpartSegment> {
    let mut out = Vec::new();
    let Some(segments) = counterpart_entry["segmentMap"]["segment"].as_array() else {
        return out;
    };
    for seg in segments {
        let Some(p_start) = parse_u64_json(&seg["primaryVideoStartTimeMilliseconds"]) else {
            continue;
        };
        let Some(c_start) = parse_u64_json(&seg["counterpartVideoStartTimeMilliseconds"]) else {
            continue;
        };
        let duration_ms = parse_u64_json(&seg["durationMilliseconds"]).unwrap_or(0);
        let (audio_start_ms, video_start_ms) = if primary_is_audio {
            (p_start, c_start)
        } else {
            (c_start, p_start)
        };
        out.push(CounterpartSegment {
            audio_start_ms,
            video_start_ms,
            duration_ms,
        });
    }
    out
}

pub fn extract_video_counterpart_from_next_json(
    json_val: &Value,
    video_id: &str,
) -> VideoCounterpartInfo {
    if let Some(wrapper) = find_counterpart_wrapper_recursive(json_val, video_id) {
        let primary_node = &wrapper["primaryRenderer"]["playlistPanelVideoRenderer"];
        let counterpart_entry = wrapper["counterpart"].as_array().and_then(|arr| arr.first());
        let counterpart_node =
            counterpart_entry.map(|c| &c["counterpartRenderer"]["playlistPanelVideoRenderer"]);

        if let Some((p_id, p_type, p_dur, p_is_atv)) = extract_panel_renderer_meta(primary_node) {
            if let Some((c_id, c_type, c_dur, c_is_atv)) =
                counterpart_node.and_then(extract_panel_renderer_meta)
            {
                let source_type = if p_id == video_id { p_type.clone() } else { c_type.clone() };
                if p_id != c_id {
                    let primary_is_audio = if p_is_atv && !c_is_atv {
                        true
                    } else if !p_is_atv && c_is_atv {
                        false
                    } else {
                        p_id == video_id
                    };

                    let (audio_id, audio_dur, video_mv_id, video_dur) = if primary_is_audio {
                        (p_id, p_dur, c_id, c_dur)
                    } else {
                        (c_id, c_dur, p_id, p_dur)
                    };

                    let segments = counterpart_entry
                        .map(|entry| extract_segment_map(entry, primary_is_audio))
                        .unwrap_or_default();

                    return VideoCounterpartInfo {
                        source_video_id: video_id.to_string(),
                        audio_video_id: audio_id,
                        music_video_id: video_mv_id,
                        has_distinct_counterpart: true,
                        source_type,
                        resolution_source: "counterpart".to_string(),
                        audio_duration_seconds: audio_dur,
                        video_duration_seconds: video_dur,
                        segments,
                    };
                }
            }
        }
    }

    let single_meta = find_panel_video_renderer_recursive(json_val, video_id)
        .and_then(extract_panel_renderer_meta);
    let (source_type, dur) = match single_meta {
        Some((_, st, d, _)) => (st, d),
        None => ("UNKNOWN".to_string(), None),
    };

    VideoCounterpartInfo {
        source_video_id: video_id.to_string(),
        audio_video_id: video_id.to_string(),
        music_video_id: video_id.to_string(),
        has_distinct_counterpart: false,
        source_type,
        resolution_source: "self".to_string(),
        audio_duration_seconds: dur,
        video_duration_seconds: dur,
        segments: Vec::new(),
    }
}

fn normalize_match_text(input: &str) -> String {
    input
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c.is_whitespace() {
                c
            } else {
                ' '
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn strip_title_noise(input: &str) -> String {
    // Remove sufixos comuns em parênteses/colchetes de faixas de álbum (ex: "(Remastered 2022)", "[Official Audio]")
    let mut cleaned = String::with_capacity(input.len());
    let mut depth_paren = 0usize;
    let mut depth_bracket = 0usize;
    for ch in input.chars() {
        match ch {
            '(' | '（' => depth_paren += 1,
            ')' | '）' => depth_paren = depth_paren.saturating_sub(1),
            '[' | '【' => depth_bracket += 1,
            ']' | '】' => depth_bracket = depth_bracket.saturating_sub(1),
            _ if depth_paren == 0 && depth_bracket == 0 => cleaned.push(ch),
            _ => {}
        }
    }
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        input.trim().to_string()
    } else {
        trimmed.to_string()
    }
}

fn collect_search_video_candidates<'a>(value: &'a Value, out: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => {
            if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                out.push(item);
                return;
            }
            for child in map.values() {
                collect_search_video_candidates(child, out);
            }
        }
        Value::Array(items) => {
            for item in items {
                collect_search_video_candidates(item, out);
            }
        }
        _ => {}
    }
}

/// Busca estrita na aba Vídeos do YouTube Music quando o usuário está em uma faixa de álbum (ATV)
/// sem `counterpart` retornado pelo `next` (ex: contas gratuitas ou faixas independentes/Vocaloid).
async fn search_official_video_for_atv(
    session: &AuthSession,
    source_video_id: &str,
    title: &str,
    artist: &str,
    audio_duration_seconds: Option<u64>,
) -> Option<(String, Option<u64>)> {
    let base_title = strip_title_noise(title);
    let norm_title = normalize_match_text(&base_title);
    let norm_artist = normalize_match_text(artist);
    if norm_title.is_empty() {
        return None;
    }

    let query = if norm_artist.is_empty() {
        base_title.clone()
    } else {
        format!("{} {}", base_title, artist.trim())
    };

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    // Filtro oficial "Vídeos" do YouTube Music
    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20250101.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "query": query,
        "params": "EgWKAQIQAWoKEAkQBRAKEAMQBA%3D%3D"
    });

    let resp = client.post(url).headers(headers).json(&payload).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let json_val = resp.json::<Value>().await.ok()?;

    let mut items = Vec::new();
    collect_search_video_candidates(&json_val, &mut items);

    let title_tokens: Vec<&str> = norm_title
        .split_whitespace()
        .filter(|w| w.chars().count() >= 2)
        .collect();
    let artist_tokens: Vec<&str> = norm_artist
        .split_whitespace()
        .filter(|w| w.chars().count() >= 2)
        .collect();

    let disallowed_keywords = [
        "live",
        "ao vivo",
        "cover",
        "karaoke",
        "instrumental",
        "slowed",
        "reverb",
        "nightcore",
        "sped up",
        "reaction",
        "tutorial",
        "piano",
        "acoustic",
        "remix",
        "mashup",
        "teaser",
        "trailer",
        "preview",
        "shorts",
        "behind the scenes",
        "making of",
        "concert",
        "tour",
    ];

    let full_source_norm = normalize_match_text(title);
    let mut best_match: Option<(i32, String, Option<u64>)> = None;

    for (rank_idx, item) in items.into_iter().take(10).enumerate() {
        let cand_vid = item["playlistItemData"]["videoId"]
            .as_str()
            .or_else(|| {
                item["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]
                    ["musicPlayButtonRenderer"]["playNavigationEndpoint"]["watchEndpoint"]
                    ["videoId"]
                    .as_str()
            })
            .unwrap_or("")
            .trim();

        if cand_vid.is_empty() || cand_vid == source_video_id {
            continue;
        }

        let music_type = item["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]
            ["musicPlayButtonRenderer"]["playNavigationEndpoint"]["watchEndpoint"]
            ["watchEndpointMusicSupportedConfigs"]["watchEndpointMusicConfig"]["musicVideoType"]
            .as_str()
            .unwrap_or("");
        if music_type == "MUSIC_VIDEO_TYPE_ATV" {
            continue;
        }

        let cols = match item["flexColumns"].as_array() {
            Some(c) => c,
            None => continue,
        };

        let cand_title = cols
            .first()
            .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array())
            .map(|runs| {
                runs.iter()
                    .filter_map(|r| r["text"].as_str())
                    .collect::<Vec<_>>()
                    .join("")
            })
            .unwrap_or_default();

        let second_col_runs = cols
            .get(1)
            .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array());

        let mut cand_artist_parts = Vec::new();
        let mut cand_duration: Option<u64> = None;
        if let Some(runs) = second_col_runs {
            for r in runs {
                if let Some(t) = r["text"].as_str() {
                    if let Some(secs) = parse_length_text_seconds(t) {
                        cand_duration = Some(secs);
                    } else if t.trim() != "•" && !t.contains("visualiza") && !t.contains("views") {
                        cand_artist_parts.push(t.trim());
                    }
                }
            }
        }
        let cand_artist = cand_artist_parts.join(" ");

        let cand_title_norm = normalize_match_text(&cand_title);
        let cand_artist_norm = normalize_match_text(&cand_artist);
        if cand_title_norm.is_empty() {
            continue;
        }

        // Rejeita palavras-chave indesejadas (cover, live, remix, slowed...) a menos que a faixa original as contenha
        let has_disallowed = disallowed_keywords
            .iter()
            .any(|kw| cand_title_norm.contains(kw) && !full_source_norm.contains(kw));
        if has_disallowed {
            continue;
        }

        // Valida duração compatível (evita teasers curtos e loops longos; tolera intros de até +75s)
        if let (Some(a_dur), Some(v_dur)) = (audio_duration_seconds, cand_duration) {
            if v_dur + 18 < a_dur || v_dur > a_dur + 80 {
                continue;
            }
        }

        let mut score: i32 = (10 - rank_idx as i32).max(0);

        // Pontuação por correspondência de título
        if cand_title_norm == norm_title || cand_title_norm.contains(&norm_title) {
            score += 55;
        } else if !title_tokens.is_empty() {
            let matched = title_tokens
                .iter()
                .filter(|t| cand_title_norm.contains(**t))
                .count();
            let ratio = (matched as f64) / (title_tokens.len() as f64);
            if ratio < 0.65 {
                continue;
            }
            score += (ratio * 45.0) as i32;
        }

        // Pontuação por correspondência de artista (no campo artista ou no próprio título do vídeo)
        if !norm_artist.is_empty() {
            if cand_artist_norm.contains(&norm_artist) || norm_artist.contains(&cand_artist_norm) && !cand_artist_norm.is_empty() {
                score += 35;
            } else if cand_title_norm.contains(&norm_artist) {
                score += 25;
            } else if !artist_tokens.is_empty() {
                let matched = artist_tokens
                    .iter()
                    .filter(|t| cand_artist_norm.contains(**t) || cand_title_norm.contains(**t))
                    .count();
                if matched == 0 {
                    continue;
                }
                score += ((matched as f64 / artist_tokens.len() as f64) * 28.0) as i32;
            }
        }

        // Bônus para OMV oficial / termos de clipe oficial / duração muito próxima
        if music_type == "MUSIC_VIDEO_TYPE_OMV" || music_type == "MUSIC_VIDEO_TYPE_OFFICIAL_SOURCE_MUSIC" {
            score += 20;
        }
        if cand_title_norm.contains("official music video")
            || cand_title_norm.contains("official video")
            || cand_title_norm.contains("videoclipe oficial")
            || cand_title_norm.contains(" mv")
            || cand_title_norm.ends_with("mv")
        {
            score += 15;
        }
        if cand_title_norm.contains("lyric") || cand_title_norm.contains("audio") {
            score -= 18;
        }
        if let (Some(a_dur), Some(v_dur)) = (audio_duration_seconds, cand_duration) {
            let diff = a_dur.abs_diff(v_dur);
            if diff <= 5 {
                score += 15;
            } else if diff <= 20 {
                score += 8;
            }
        }

        if score >= 65 {
            let replace = match &best_match {
                Some((best_score, _, _)) => score > *best_score,
                None => true,
            };
            if replace {
                best_match = Some((score, cand_vid.to_string(), cand_duration));
            }
        }
    }

    best_match.map(|(_, vid, dur)| (vid, dur))
}

/// Resolve a contraparte oficial Música (ATV) ↔ Videoclipe (OMV) em 2 camadas:
/// 1) Endpoint InnerTube `next` (`playlistPanelVideoWrapperRenderer` + `segmentMap` oficial do YouTube Music)
/// 2) Busca estrita na aba Vídeos do YTM quando a faixa é um ATV (capa estática) sem `counterpart` na resposta do `next`
pub async fn get_video_counterpart(
    session: &AuthSession,
    video_id: &str,
    title_hint: Option<&str>,
    artist_hint: Option<&str>,
) -> Result<VideoCounterpartInfo, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/next?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20250101.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "videoId": video_id,
        "playlistId": format!("RDAMVM{}", video_id),
        "isAudioOnly": true,
        "enablePersistentPlaylistPanel": true,
        "tunerSettingValue": "AUTOMIX_SETTING_NORMAL"
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha ao consultar contraparte de vídeo no YTM: {}", e))?;

    if !resp.status().is_success() {
        return Ok(VideoCounterpartInfo {
            source_video_id: video_id.to_string(),
            audio_video_id: video_id.to_string(),
            music_video_id: video_id.to_string(),
            has_distinct_counterpart: false,
            source_type: "UNKNOWN".to_string(),
            resolution_source: "self".to_string(),
            audio_duration_seconds: None,
            video_duration_seconds: None,
            segments: Vec::new(),
        });
    }

    let json_val = resp
        .json::<Value>()
        .await
        .map_err(|e| format!("Falha ao decodificar JSON de contraparte YTM: {}", e))?;

    let mut info = extract_video_counterpart_from_next_json(&json_val, video_id);

    // Camada 2: Se a faixa é confirmadamente uma música de álbum (ATV — vídeo com capa estática)
    // e o `next` não entregou `counterpart` (ex: conta sem Premium ou faixa Vocaloid/indie),
    // consulta a aba Vídeos do YTM com validação estrita de título, artista e duração.
    if !info.has_distinct_counterpart && info.source_type == "ATV" {
        let (fallback_title, fallback_artist) =
            find_panel_video_renderer_recursive(&json_val, video_id)
                .map(extract_panel_renderer_title_artist)
                .unwrap_or_default();

        let effective_title = title_hint
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(fallback_title.as_str());
        let effective_artist = artist_hint
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(fallback_artist.as_str());

        if let Some((mv_id, mv_dur)) = search_official_video_for_atv(
            session,
            video_id,
            effective_title,
            effective_artist,
            info.audio_duration_seconds,
        )
        .await
        {
            info.music_video_id = mv_id;
            info.has_distinct_counterpart = info.music_video_id != info.audio_video_id;
            info.resolution_source = "search".to_string();
            info.video_duration_seconds = mv_dur.or(info.video_duration_seconds);
        }
    }

    Ok(info)
}

pub fn upgrade_artwork_url(url: &str) -> String {
    let clean = if url.starts_with("//") {
        format!("https:{}", url)
    } else {
        url.to_string()
    };

    // 1. Google User Content / GGPHT / YouTube Music CDN
    if clean.contains("googleusercontent.com") || clean.contains("ggpht.com") {
        if let Some(pos) = clean.rfind('=') {
            let prefix = &clean[..pos];
            let suffix = &clean[pos..];
            if suffix.starts_with("=w") || suffix.starts_with("=s") {
                return format!("{}=w800-h800-l90-rj", prefix);
            }
        }
    }

    // 2. YouTube Vi Thumbnails
    if clean.contains("i.ytimg.com/vi/") || clean.contains("img.youtube.com/vi/") {
        return clean
            .replace("/hqdefault.jpg", "/maxresdefault.jpg")
            .replace("/mqdefault.jpg", "/maxresdefault.jpg")
            .replace("/default.jpg", "/maxresdefault.jpg");
    }

    clean
}

fn extract_thumbnail_from_renderer(renderer: &Value) -> Option<String> {
    let thumbs = renderer.get("musicThumbnailRenderer")
        .or_else(|| renderer.get("croppedSquareThumbnailRenderer"))
        .and_then(|r| r.get("thumbnail"))
        .and_then(|t| t.get("thumbnails"))
        .or_else(|| renderer.get("thumbnail").and_then(|t| t.get("thumbnails")))
        .and_then(|t| t.as_array());

    if let Some(arr) = thumbs {
        if let Some(last_thumb) = arr.last() {
            if let Some(url) = last_thumb.get("url").and_then(|u| u.as_str()) {
                return Some(upgrade_artwork_url(url));
            }
        }
    }
    None
}

fn extract_user_playlists_from_value(val: &Value, playlists: &mut Vec<Playlist>) {
    match val {
        Value::Object(map) => {
            if let Some(item) = map.get("musicTwoRowItemRenderer") {
                if let Some(pl) = parse_user_playlist_two_row(item) {
                    playlists.push(pl);
                }
                return;
            } else if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                if let Some(pl) = parse_user_playlist_responsive_item(item) {
                    playlists.push(pl);
                }
                return;
            }

            for v in map.values() {
                extract_user_playlists_from_value(v, playlists);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                extract_user_playlists_from_value(v, playlists);
            }
        }
        _ => {}
    }
}

fn parse_user_playlist_two_row(item: &Value) -> Option<Playlist> {
    let nav = &item["navigationEndpoint"];
    let browse_id = nav["browseEndpoint"]["browseId"].as_str()
        .or_else(|| nav["watchEndpoint"]["playlistId"].as_str())?;

    // Ignora itens sem ID, ou especiais (ex: botão 'Nova playlist' que não tem browseId, ou podcasts)
    if browse_id.is_empty() || browse_id == "VLLM" || browse_id == "LM" || browse_id == "VLSE" {
        return None;
    }

    // Ignora canais/artistas (UC...), seções internas (FE...) ou álbuns canônicos (MPREb_)
    if browse_id.starts_with("UC") || browse_id.starts_with("FE") || browse_id.starts_with("MPREb_") {
        return None;
    }

    let title = item["title"]["runs"]
        .as_array()
        .and_then(|r| r.first())
        .and_then(|t| t["text"].as_str())
        .or_else(|| item["title"]["simpleText"].as_str())
        .unwrap_or("Playlist")
        .to_string();

    let title_lower = title.to_lowercase();
    if title_lower == "nova playlist" || title_lower == "new playlist" {
        return None;
    }

    let subtitle = item["subtitle"]["runs"]
        .as_array()
        .map(|runs| {
            runs.iter()
                .filter_map(|r| r["text"].as_str())
                .collect::<Vec<_>>()
                .join(" ")
        })
        .or_else(|| item["subtitle"]["simpleText"].as_str().map(|s| s.to_string()));

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnailRenderer"])
        .or_else(|| extract_thumbnail_from_renderer(&item["thumbnail"]));

    Some(Playlist {
        id: browse_id.to_string(),
        title,
        subtitle,
        artwork_url,
        track_count: None,
    })
}

fn parse_user_playlist_responsive_item(item: &Value) -> Option<Playlist> {
    let nav = &item["navigationEndpoint"];
    let browse_id = nav["browseEndpoint"]["browseId"].as_str()
        .or_else(|| nav["watchEndpoint"]["playlistId"].as_str())
        .or_else(|| {
            item["flexColumns"].as_array()?.iter().find_map(|c| {
                c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"]
                    .as_array()?
                    .iter()
                    .find_map(|r| {
                        let id = r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str()?;
                        if id.starts_with("VL") || id.starts_with("PL") || id.starts_with("RD") {
                            Some(id)
                        } else {
                            None
                        }
                    })
            })
        })?;

    if browse_id.is_empty() || browse_id == "VLLM" || browse_id == "LM" || browse_id == "VLSE" {
        return None;
    }

    if browse_id.starts_with("UC") || browse_id.starts_with("FE") || browse_id.starts_with("MPREb_") {
        return None;
    }

    let flex = item["flexColumns"].as_array();
    let title = flex
        .and_then(|cols| cols.get(0))
        .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array())
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .or_else(|| item["title"]["runs"][0]["text"].as_str())
        .or_else(|| item["title"]["simpleText"].as_str())
        .unwrap_or("Playlist")
        .to_string();

    let title_lower = title.to_lowercase();
    if title_lower == "nova playlist" || title_lower == "new playlist" {
        return None;
    }

    let subtitle = flex
        .and_then(|cols| cols.get(1))
        .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array())
        .map(|runs| {
            runs.iter()
                .filter_map(|r| r["text"].as_str())
                .collect::<Vec<_>>()
                .join(" ")
        })
        .or_else(|| item["subtitle"]["simpleText"].as_str().map(|s| s.to_string()));

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnailRenderer"])
        .or_else(|| extract_thumbnail_from_renderer(&item["thumbnail"]));

    Some(Playlist {
        id: browse_id.to_string(),
        title,
        subtitle,
        artwork_url,
        track_count: None,
    })
}

fn extract_tracks_from_value(val: &Value, tracks: &mut Vec<Track>) {
    extract_tracks_from_value_opts(val, tracks, true);
}

fn extract_tracks_from_value_opts(val: &Value, tracks: &mut Vec<Track>, skip_carousels: bool) {
    match val {
        Value::Object(map) => {
            if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                if let Some(track) = parse_responsive_item(item) {
                    tracks.push(track);
                }
                return;
            } else if let Some(item) = map.get("musicTwoRowItemRenderer") {
                if let Some(track) = parse_two_row_item(item) {
                    tracks.push(track);
                }
                return;
            } else if let Some(item) = map.get("playlistPanelVideoRenderer") {
                if let Some(track) = parse_playlist_panel_item(item) {
                    tracks.push(track);
                }
                return;
            }

            for (k, v) in map {
                if skip_carousels && k == "musicCarouselShelfRenderer" {
                    continue;
                }
                extract_tracks_from_value_opts(v, tracks, skip_carousels);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                extract_tracks_from_value_opts(v, tracks, skip_carousels);
            }
        }
        _ => {}
    }
}

fn parse_responsive_item(item: &Value) -> Option<Track> {
    let video_id = item["playlistItemData"]["videoId"]
        .as_str()
        .or_else(|| {
            item["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]["musicPlayButtonRenderer"]["playNavigationEndpoint"]["watchEndpoint"]["videoId"].as_str()
        })
        .or_else(|| {
            item["menu"]["menuRenderer"]["topLevelButtons"]
                .as_array()
                .and_then(|arr| arr.first())
                .and_then(|b| b["likeButtonRenderer"]["target"]["videoId"].as_str())
        })?
        .to_string();

    let flex_columns = item["flexColumns"].as_array()?;
    if flex_columns.is_empty() {
        return None;
    }

    let title = flex_columns[0]["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("Música")
        .to_string();

    let mut artist = "Artista".to_string();
    let mut album = None;
    let mut duration = None;
    let mut artist_id = None;
    let mut album_id = None;

    if flex_columns.len() > 1 {
        if let Some(runs) = flex_columns[1]["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array() {
            for r in runs {
                let txt = r["text"].as_str().unwrap_or("").trim();
                if let Some(b_id) = r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str() {
                    if b_id.starts_with("UC") && artist_id.is_none() {
                        artist = txt.to_string();
                        artist_id = Some(b_id.to_string());
                    } else if (b_id.starts_with("MPREb_") || b_id.starts_with("OLAK5uy_")) && album_id.is_none() {
                        album = Some(txt.to_string());
                        album_id = Some(b_id.to_string());
                    }
                }
                if duration.is_none() && txt.contains(':') && txt.len() <= 8 && !txt.contains(' ') {
                    duration = Some(txt.to_string());
                }
            }

            // Fallback se não encontrou via browseEndpoint:
            if artist == "Artista" || album.is_none() {
                let mut sections: Vec<String> = Vec::new();
                let mut current_sec = String::new();
                for r in runs {
                    let txt = r["text"].as_str().unwrap_or("");
                    if txt.trim() == "•" {
                        if !current_sec.trim().is_empty() {
                            sections.push(current_sec.trim().to_string());
                            current_sec.clear();
                        }
                    } else {
                        current_sec.push_str(txt);
                    }
                }
                if !current_sec.trim().is_empty() {
                    sections.push(current_sec.trim().to_string());
                }

                let valid_secs: Vec<&String> = sections
                    .iter()
                    .filter(|s| {
                        let lower = s.to_lowercase();
                        lower != "música"
                            && lower != "musica"
                            && lower != "song"
                            && lower != "canção"
                            && lower != "cancao"
                            && lower != "vídeo"
                            && lower != "video"
                            && !lower.contains("visualizaç")
                            && !lower.contains("visualizac")
                            && !lower.contains("views")
                            && !lower.contains("reproduç")
                            && !lower.contains("reproduc")
                            && !lower.contains("plays")
                            && !lower.contains("ouvintes")
                            && !lower.contains("listeners")
                            && !(s.contains(':') && s.len() <= 8)
                    })
                    .collect();

                if artist == "Artista" {
                    if let Some(first_artist) = valid_secs.first() {
                        artist = (*first_artist).clone();
                    }
                }
                if album.is_none() {
                    if valid_secs.len() > 1 {
                        album = Some((*valid_secs[1]).clone());
                    }
                }
            }
        }
    }

    if artist_id.is_none() {
        if let Some(items) = item["menu"]["menuRenderer"]["items"].as_array() {
            for mi in items {
                if let Some(b_id) = mi["menuNavigationItemRenderer"]["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str() {
                    if b_id.starts_with("UC") {
                        artist_id = Some(b_id.to_string());
                        break;
                    }
                }
            }
        }
    }

    if duration.is_none() {
        if let Some(fixed) = item["fixedColumns"].as_array() {
            if let Some(col) = fixed.first() {
                if let Some(text) = col["musicResponsiveListItemFixedColumnRenderer"]["text"]["runs"]
                    .as_array()
                    .and_then(|r| r.first())
                    .and_then(|t| t["text"].as_str())
                {
                    if text.contains(':') {
                        duration = Some(text.to_string());
                    }
                }
            }
        }
    }

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnail"])
        .or_else(|| Some(format!("https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg")));

    let set_video_id = item["playlistItemData"]["playlistSetVideoId"]
        .as_str()
        .or_else(|| {
            item["overlay"]["musicItemThumbnailOverlayRenderer"]["content"]["musicPlayButtonRenderer"]["playNavigationEndpoint"]["watchEndpoint"]["playlistSetVideoId"].as_str()
        })
        .or_else(|| {
            flex_columns
                .first()
                .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array())
                .and_then(|runs| runs.first())
                .and_then(|r| r["navigationEndpoint"]["watchEndpoint"]["playlistSetVideoId"].as_str())
        })
        .map(|s| s.to_string())
        .or_else(|| {
            if let Some(items) = item["menu"]["menuRenderer"]["items"].as_array() {
                for mi in items {
                    if let Some(actions) = mi["menuServiceItemRenderer"]["serviceEndpoint"]["playlistEditEndpoint"]["actions"].as_array() {
                        for a in actions {
                            if let Some(svid) = a["setVideoId"].as_str() {
                                return Some(svid.to_string());
                            }
                        }
                    }
                }
            }
            None
        })
        .filter(|s| s != "to_be_updated_by_client" && !s.trim().is_empty());

    Some(Track {
        id: video_id,
        title,
        artist,
        artist_id,
        album,
        album_id,
        duration,
        duration_seconds: None,
        artwork_url,
        set_video_id,
    })
}

fn parse_two_row_item(item: &Value) -> Option<Track> {
    let nav_endpoint = &item["navigationEndpoint"]["watchEndpoint"];
    let video_id = nav_endpoint["videoId"].as_str()?.to_string();

    let title = item["title"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("Música")
        .to_string();

    let artist = item["subtitle"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("Artista")
        .to_string();

    let artist_id = item["subtitle"]["runs"]
        .as_array()
        .and_then(|runs| {
            runs.iter().find_map(|r| {
                r["navigationEndpoint"]["browseEndpoint"]["browseId"]
                    .as_str()
                    .filter(|id| id.starts_with("UC"))
                    .map(|s| s.to_string())
            })
        });

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnailRenderer"])
        .or_else(|| extract_thumbnail_from_renderer(&item["thumbnail"]))
        .or_else(|| Some(format!("https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg")));

    Some(Track {
        id: video_id,
        title,
        artist,
        artist_id,
        album: None,
        album_id: None,
        duration: None,
        duration_seconds: None,
        artwork_url,
        set_video_id: None,
    })
}

fn parse_playlist_panel_item(item: &Value) -> Option<Track> {
    let video_id = item["videoId"].as_str()?.to_string();
    if video_id.is_empty() {
        return None;
    }

    let title = item["title"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("Música")
        .to_string();

    let artist = item["longBylineText"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .or_else(|| {
            item["shortBylineText"]["runs"]
                .as_array()
                .and_then(|runs| runs.first())
                .and_then(|r| r["text"].as_str())
        })
        .unwrap_or("Artista")
        .to_string();

    let artist_id = item["longBylineText"]["runs"]
        .as_array()
        .or_else(|| item["shortBylineText"]["runs"].as_array())
        .and_then(|runs| {
            runs.iter().find_map(|r| {
                r["navigationEndpoint"]["browseEndpoint"]["browseId"]
                    .as_str()
                    .filter(|id| id.starts_with("UC"))
                    .map(|s| s.to_string())
            })
        });

    let duration = item["lengthText"]["runs"]
        .as_array()
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .map(|s| s.to_string());

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnail"])
        .or_else(|| Some(format!("https://i.ytimg.com/vi/{video_id}/maxresdefault.jpg")));

    let set_video_id = item["playlistSetVideoId"]
        .as_str()
        .filter(|s| *s != "to_be_updated_by_client" && !s.trim().is_empty())
        .map(|s| s.to_string());

    Some(Track {
        id: video_id,
        title,
        artist,
        artist_id,
        album: None,
        album_id: None,
        duration,
        duration_seconds: None,
        artwork_url,
        set_video_id,
    })
}

fn strip_parenthetical_tags(input: &str) -> String {
    let mut result = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        let close = match ch {
            '(' => Some(')'),
            '[' => Some(']'),
            '（' => Some('）'),
            '【' => Some('】'),
            _ => None,
        };

        if let Some(close_ch) = close {
            if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == close_ch) {
                let inner: String = chars[i + 1..i + 1 + rel_end].iter().collect();
                let lower = inner.trim().to_lowercase();
                let is_noise = lower.starts_with("part.")
                    || lower.starts_with("part ")
                    || lower.starts_with("feat.")
                    || lower.starts_with("feat ")
                    || lower.starts_with("ft.")
                    || lower.starts_with("ft ")
                    || lower.starts_with("featuring ")
                    || lower.starts_with("with ")
                    || lower.contains("official")
                    || lower.contains("music video")
                    || lower.contains("lyric video")
                    || lower.contains("visualizer")
                    || lower == "mv"
                    || lower == "pv"
                    || lower == "hd"
                    || lower == "hq"
                    || lower == "4k"
                    || lower == "audio"
                    || lower == "video"
                    || lower == "lyrics"
                    || lower == "clip"
                    || lower == "ver."
                    || lower == "full ver."
                    || lower == "short ver.";

                if is_noise {
                    i += rel_end + 2;
                    continue;
                }
            }
        }

        result.push(ch);
        i += 1;
    }

    result.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_track_title(raw: &str) -> String {
    let mut cleaned = strip_parenthetical_tags(raw);
    for suffix in [" - Official", " - Topic", " | Official"] {
        if let Some(pos) = cleaned.to_lowercase().find(&suffix.to_lowercase()) {
            cleaned.truncate(pos);
        }
    }
    cleaned.trim().to_string()
}

/// Gera variações de título para maximizar acerto de letras sincronizadas em títulos bilíngues
/// (ex: "私、日常 - Dear Everyday (part. ChimaMachita)" -> ["私、日常 - Dear Everyday", "私、日常", "Dear Everyday"])
fn build_title_candidates(raw: &str) -> Vec<String> {
    let cleaned = clean_track_title(raw);
    let mut candidates = Vec::new();

    if !cleaned.is_empty() {
        candidates.push(cleaned.clone());
    }

    for sep in [" - ", " / ", " | ", " — ", " – ", "／"] {
        if let Some((left, right)) = cleaned.split_once(sep) {
            let l = left.trim().to_string();
            let r = right.trim().to_string();
            if l.chars().count() >= 2 && !candidates.iter().any(|c| c.eq_ignore_ascii_case(&l)) {
                candidates.push(l);
            }
            if r.chars().count() >= 2 && !candidates.iter().any(|c| c.eq_ignore_ascii_case(&r)) {
                candidates.push(r);
            }
        }
    }

    candidates
}

fn has_valid_lrc_timestamps(lrc: &str) -> bool {
    let mut count = 0usize;
    for line in lrc.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') {
            if let Some(close_idx) = trimmed.find(']') {
                let tag = &trimmed[1..close_idx];
                let text = trimmed[close_idx + 1..].trim();
                if !text.is_empty() {
                    if let Some((mm, ss)) = tag.split_once(':') {
                        if mm.chars().all(|c| c.is_ascii_digit())
                            && !mm.is_empty()
                            && ss.chars().take(2).all(|c| c.is_ascii_digit())
                        {
                            count += 1;
                            if count >= 3 {
                                return true;
                            }
                        }
                    }
                }
            }
        }
    }
    false
}

fn strip_lrc_timestamps_to_plain(lrc: &str) -> String {
    let mut out = Vec::new();
    for line in lrc.lines() {
        let mut rest = line.trim();
        while rest.starts_with('[') {
            if let Some(end) = rest.find(']') {
                rest = rest[end + 1..].trim_start();
            } else {
                break;
            }
        }
        if !rest.is_empty() {
            out.push(rest);
        }
    }
    out.join("\n")
}

fn format_ms_to_lrc_tag(ms: u64) -> String {
    let total_cs = ms / 10;
    let cs = total_cs % 100;
    let total_secs = total_cs / 100;
    let secs = total_secs % 60;
    let mins = total_secs / 60;
    format!("[{:02}:{:02}.{:02}]", mins, secs, cs)
}

/// Extrai letras sincronizadas oficiais do YouTube Music (`timedLyricsData` via ANDROID_MUSIC).
fn extract_ytm_timed_lyrics_lrc(v: &Value) -> Option<(String, String)> {
    if let Some(arr) = v.get("timedLyricsData").and_then(|d| d.as_array()) {
        let mut lrc_lines = Vec::new();
        let mut plain_lines = Vec::new();
        for cue in arr {
            let line_text = cue
                .get("lyricLine")
                .and_then(|t| t.as_str())
                .map(|s| s.trim())
                .unwrap_or("");
            if line_text.is_empty() {
                continue;
            }
            let start_ms = cue
                .get("cueRange")
                .and_then(|r| r.get("startTimeMilliseconds"))
                .and_then(|v| {
                    v.as_u64()
                        .or_else(|| v.as_str().and_then(|s| s.parse::<u64>().ok()))
                });
            if let Some(ms) = start_ms {
                lrc_lines.push(format!("{}{}", format_ms_to_lrc_tag(ms), line_text));
                plain_lines.push(line_text.to_string());
            }
        }
        if lrc_lines.len() >= 3 {
            return Some((lrc_lines.join("\n"), plain_lines.join("\n")));
        }
    }

    if let Some(obj) = v.as_object() {
        for (_, val) in obj {
            if let Some(res) = extract_ytm_timed_lyrics_lrc(val) {
                return Some(res);
            }
        }
    } else if let Some(arr) = v.as_array() {
        for item in arr {
            if let Some(res) = extract_ytm_timed_lyrics_lrc(item) {
                return Some(res);
            }
        }
    }
    None
}

fn normalize_lyrics_match_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut prev_space = true;
    for ch in input.chars() {
        let lower_iter = ch.to_lowercase();
        for lc in lower_iter {
            if lc.is_alphanumeric() || lc == 'ー' || contains_cjk_or_kana(&lc.to_string()) {
                out.push(lc);
                prev_space = false;
            } else if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        }
    }
    out.trim().to_string()
}

/// Avalia se o título retornado por uma fonte externa (LRCLIB / NetEase) realmente corresponde
/// a algum dos candidatos de título da faixa atual. Retorna `None` quando não há correspondência confiável.
fn score_title_match(candidate_title: &str, query_candidates: &[String]) -> Option<i32> {
    let cand_norm = normalize_lyrics_match_text(&strip_parenthetical_tags(candidate_title));
    if cand_norm.is_empty() {
        return None;
    }
    let cand_compact: String = cand_norm.chars().filter(|c| !c.is_whitespace()).collect();
    if cand_compact.is_empty() {
        return None;
    }

    let mut best: Option<i32> = None;

    for raw_q in query_candidates {
        let q_norm = normalize_lyrics_match_text(raw_q);
        let q_compact: String = q_norm.chars().filter(|c| !c.is_whitespace()).collect();
        if q_compact.is_empty() {
            continue;
        }

        let score = if cand_compact == q_compact {
            Some(75)
        } else if (cand_compact.contains(&q_compact) || q_compact.contains(&cand_compact))
            && q_compact.chars().count() >= 2
            && cand_compact.chars().count() >= 2
        {
            let min_len = cand_compact.chars().count().min(q_compact.chars().count()) as f32;
            let max_len = cand_compact.chars().count().max(q_compact.chars().count()) as f32;
            if min_len / max_len >= 0.45 {
                Some(50)
            } else {
                None
            }
        } else {
            let q_words: Vec<&str> = q_norm.split_whitespace().filter(|w| w.chars().count() >= 2).collect();
            let c_words: Vec<&str> = cand_norm.split_whitespace().filter(|w| w.chars().count() >= 2).collect();
            if !q_words.is_empty() && !c_words.is_empty() {
                let matches = q_words.iter().filter(|w| c_words.contains(w)).count();
                let denom = q_words.len().max(c_words.len()) as f32;
                if (matches as f32) / denom >= 0.6 {
                    Some(30)
                } else {
                    None
                }
            } else {
                None
            }
        };

        if let Some(s) = score {
            best = Some(best.map_or(s, |prev| prev.max(s)));
        }
    }

    best
}

fn artists_loosely_match(cand_artist: &str, target_artist: &str) -> bool {
    let cand_norm = normalize_lyrics_match_text(cand_artist);
    let target_norm = normalize_lyrics_match_text(target_artist);
    if cand_norm.is_empty() || target_norm.is_empty() {
        return false;
    }
    if cand_norm == target_norm
        || cand_norm.contains(&target_norm)
        || target_norm.contains(&cand_norm)
    {
        return true;
    }
    let target_tokens: Vec<&str> = target_norm
        .split_whitespace()
        .filter(|w| w.chars().count() >= 2)
        .collect();
    !target_tokens.is_empty() && target_tokens.iter().any(|t| cand_norm.contains(t))
}

/// Avalia um candidato retornado pelo LRCLIB exigindo match real de título, compatibilidade de duração
/// e priorizando `syncedLyrics` sem aceitar falsos positivos de outras faixas.
fn score_lrclib_candidate(
    item: &Value,
    candidates: &[String],
    artist_name: &str,
    duration_seconds: Option<f64>,
) -> Option<(i32, Option<String>, Option<String>)> {
    let synced = item["syncedLyrics"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && has_valid_lrc_timestamps(s));
    let plain = item["plainLyrics"]
        .as_str()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    if synced.is_none() && plain.is_none() {
        return None;
    }

    // Match de título obrigatório para evitar letras de músicas completamente diferentes
    let cand_title = item["trackName"].as_str().unwrap_or("");
    let title_score = score_title_match(cand_title, candidates)?;

    let mut score: i32 = title_score + if synced.is_some() { 80 } else { 15 };

    let mut artist_matched = false;
    if !artist_name.trim().is_empty() {
        let cand_artist = item["artistName"].as_str().unwrap_or("");
        if artists_loosely_match(cand_artist, artist_name) {
            score += 45;
            artist_matched = true;
        } else if !cand_artist.trim().is_empty() {
            score -= 35;
        }
    }

    let mut duration_close = false;
    if let (Some(target_dur), Some(cand_dur)) = (duration_seconds, item["duration"].as_f64()) {
        if target_dur > 10.0 && cand_dur > 10.0 {
            let diff = (target_dur - cand_dur).abs();
            if diff <= 5.0 {
                score += 35;
                duration_close = true;
            } else if diff <= 15.0 {
                score += 15;
                duration_close = true;
            } else if diff > 35.0 {
                // Duração incompatível (> 35s de diferença): rejeita falso positivo
                return None;
            }
        }
    }

    // Se temos artista e ele não bateu, exige título exato + duração próxima para aceitar
    if !artist_name.trim().is_empty() && !artist_matched && !(title_score >= 70 && duration_close) {
        return None;
    }

    let min_threshold = if synced.is_some() { 130 } else { 65 };
    if score < min_threshold {
        return None;
    }

    Some((score, synced, plain))
}

async fn fetch_lrclib_lyrics(
    candidates: &[String],
    artist_name: &str,
    duration_seconds: Option<f64>,
) -> Option<LyricsData> {
    let client = &HTTP_CLIENT;
    let lrclib_timeout = std::time::Duration::from_secs(5);
    let ua = "TetPlayer/2.3 (https://github.com/p0pes/TetPlayer)";
    let artist_clean = artist_name.trim();

    let mut best_plain_fallback: Option<LyricsData> = None;

    // 1. Exact GET para os candidatos principais (prioriza synced imediatamente)
    for title_cand in candidates.iter().take(2) {
        let mut query_params: Vec<(&str, String)> = vec![
            ("track_name", title_cand.clone()),
            ("artist_name", artist_clean.to_string()),
        ];
        if let Some(dur) = duration_seconds.filter(|d| *d > 10.0) {
            query_params.push(("duration", format!("{}", dur.round() as u64)));
        }

        if let Ok(resp) = client
            .get("https://lrclib.net/api/get")
            .timeout(lrclib_timeout)
            .query(&query_params)
            .header(USER_AGENT, ua)
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(data) = resp.json::<Value>().await {
                    if let Some((_, synced, plain)) =
                        score_lrclib_candidate(&data, candidates, artist_clean, duration_seconds)
                    {
                        if synced.is_some() {
                            return Some(LyricsData {
                                synced,
                                plain,
                                source: "LRCLIB".to_string(),
                            });
                        } else if best_plain_fallback.is_none() && plain.is_some() {
                            best_plain_fallback = Some(LyricsData {
                                synced: None,
                                plain,
                                source: "LRCLIB".to_string(),
                            });
                        }
                    }
                }
            }
        }
    }

    // 2. Busca ranqueada no LRCLIB /api/search avaliando TODOS os itens (nunca para no 1º plain se houver synced!)
    let mut best_scored: Option<(i32, Option<String>, Option<String>)> = None;
    for title_cand in candidates.iter().take(3) {
        let q = if artist_clean.is_empty() {
            title_cand.clone()
        } else {
            format!("{} {}", title_cand, artist_clean)
        };

        if let Ok(resp) = client
            .get("https://lrclib.net/api/search")
            .timeout(lrclib_timeout)
            .query(&[("q", q.as_str())])
            .header(USER_AGENT, ua)
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(Value::Array(arr)) = resp.json::<Value>().await {
                    for item in &arr {
                        if let Some((score, synced, plain)) =
                            score_lrclib_candidate(item, candidates, artist_clean, duration_seconds)
                        {
                            let is_better = match &best_scored {
                                Some((prev_score, _, _)) => score > *prev_score,
                                None => true,
                            };
                            if is_better {
                                best_scored = Some((score, synced, plain));
                            }
                        }
                    }
                }
            }
        }

        if let Some((score, ref synced, _)) = best_scored {
            if synced.is_some() && score >= 190 {
                break;
            }
        }
    }

    if let Some((_, synced, plain)) = best_scored {
        if synced.is_some() {
            return Some(LyricsData {
                synced,
                plain,
                source: "LRCLIB".to_string(),
            });
        }
        if best_plain_fallback.is_none() && plain.is_some() {
            best_plain_fallback = Some(LyricsData {
                synced: None,
                plain,
                source: "LRCLIB".to_string(),
            });
        }
    }

    best_plain_fallback
}

/// Busca letras LRC sincronizadas no NetEase Cloud Music (acervo muito forte p/ J-Pop, Vocaloid, Anime e K-Pop)
/// com validação estrita de título + artista/duração e cross-check de idioma contra letra oficial do YTM.
async fn fetch_netease_synced_lyrics(
    candidates: &[String],
    artist_name: &str,
    duration_seconds: Option<f64>,
    reference_plain: Option<&str>,
) -> Option<LyricsData> {
    let client = &HTTP_CLIENT;
    let timeout = std::time::Duration::from_secs(5);
    let artist_clean = artist_name.trim();

    let search_title = candidates
        .iter()
        .find(|c| contains_cjk_or_kana(c))
        .or_else(|| candidates.first())?;

    let query = if artist_clean.is_empty() {
        search_title.clone()
    } else {
        format!("{} {}", search_title, artist_clean)
    };

    let search_resp = client
        .post("https://music.163.com/api/search/get/web")
        .timeout(timeout)
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        )
        .header("Referer", "https://music.163.com/")
        .form(&[("s", query.as_str()), ("type", "1"), ("limit", "6"), ("offset", "0")])
        .send()
        .await
        .ok()?;

    if !search_resp.status().is_success() {
        return None;
    }

    let search_json: Value = search_resp.json().await.ok()?;
    let songs = search_json
        .get("result")
        .and_then(|r| r.get("songs"))
        .and_then(|s| s.as_array())?;

    let mut ranked_ids: Vec<(i32, u64)> = Vec::new();

    for song in songs {
        let Some(song_id) = song.get("id").and_then(|v| v.as_u64()) else {
            continue;
        };
        let name = song.get("name").and_then(|v| v.as_str()).unwrap_or("");
        // Match de título obrigatório (impede falsos positivos só por duração/artista)
        let Some(title_score) = score_title_match(name, candidates) else {
            continue;
        };

        let mut score = title_score;
        let mut artist_matched = false;
        if !artist_clean.is_empty() {
            if let Some(artists) = song.get("artists").and_then(|a| a.as_array()) {
                artist_matched = artists.iter().any(|a| {
                    let an = a.get("name").and_then(|v| v.as_str()).unwrap_or("");
                    artists_loosely_match(an, artist_clean)
                });
                if artist_matched {
                    score += 45;
                }
            }
        }

        let mut duration_close = false;
        if let (Some(target_dur), Some(dur_ms)) = (
            duration_seconds,
            song.get("duration").and_then(|d| d.as_f64()),
        ) {
            let cand_dur = dur_ms / 1000.0;
            if target_dur > 10.0 && cand_dur > 10.0 {
                let diff = (target_dur - cand_dur).abs();
                if diff <= 5.0 {
                    score += 35;
                    duration_close = true;
                } else if diff <= 15.0 {
                    score += 15;
                    duration_close = true;
                } else if diff > 35.0 {
                    continue;
                }
            }
        }

        // Exige confirmação além do título (artista OU título exato + duração próxima)
        if !artist_clean.is_empty() && !artist_matched && !(title_score >= 70 && duration_close) {
            continue;
        }
        if score >= 75 {
            ranked_ids.push((score, song_id));
        }
    }

    ranked_ids.sort_by(|a, b| b.0.cmp(&a.0));

    let ref_has_jp = reference_plain
        .map(|p| p.chars().any(|c| matches!(c as u32, 0x3040..=0x30FF)))
        .unwrap_or(false);

    for (_, song_id) in ranked_ids.into_iter().take(2) {
        let lyric_url = format!("https://music.163.com/api/song/lyric?id={}&lv=1", song_id);
        let Ok(resp) = client
            .get(&lyric_url)
            .timeout(timeout)
            .header(
                USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
            )
            .header("Referer", "https://music.163.com/")
            .send()
            .await
        else {
            continue;
        };

        if !resp.status().is_success() {
            continue;
        }

        if let Ok(lrc_json) = resp.json::<Value>().await {
            if let Some(raw_lrc) = lrc_json
                .get("lrc")
                .and_then(|l| l.get("lyric"))
                .and_then(|s| s.as_str())
            {
                let trimmed = raw_lrc.trim();
                if !trimmed.is_empty()
                    && !trimmed.contains("纯音乐，请欣赏")
                    && has_valid_lrc_timestamps(trimmed)
                {
                    let plain = strip_lrc_timestamps_to_plain(trimmed);
                    // Cross-check contra letra oficial do YTM: se o YTM oficial tem Kana japonês,
                    // rejeita letra NetEase que não contenha Kana (ex: faixa homônima em inglês/chinês)
                    if ref_has_jp && !plain.chars().any(|c| matches!(c as u32, 0x3040..=0x30FF)) {
                        continue;
                    }
                    return Some(LyricsData {
                        synced: Some(trimmed.to_string()),
                        plain: if plain.is_empty() { None } else { Some(plain) },
                        source: "NetEase Cloud Music".to_string(),
                    });
                }
            }
        }
    }

    None
}

const KUGOU_KRC_XOR_KEY: [u8; 16] = [
    0x40, 0x47, 0x61, 0x77, 0x5e, 0x32, 0x74, 0x47,
    0x51, 0x36, 0x31, 0x2d, 0xce, 0xd2, 0x6e, 0x69,
];
const MAX_KRC_DECOMPRESSED_BYTES: u64 = 2 * 1024 * 1024;

fn strip_inline_krc_word_tags(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut inside_angle = false;
    for ch in text.chars() {
        if ch == '<' {
            inside_angle = true;
            continue;
        }
        if ch == '>' && inside_angle {
            inside_angle = false;
            continue;
        }
        if !inside_angle {
            out.push(ch);
        }
    }
    out.trim().to_string()
}

/// Converte texto KRC descomprimido (`[start_ms,duration_ms]<offset,dur,0>texto`) para LRC padrão `[mm:ss.xx]texto`.
pub fn convert_krc_text_to_lrc(krc_text: &str) -> Option<String> {
    let mut lrc_lines: Vec<String> = Vec::new();

    for raw_line in krc_text.lines() {
        let trimmed = raw_line.trim().trim_start_matches('\u{feff}');
        if trimmed.is_empty() {
            continue;
        }

        if let Some(rest_after_open) = trimmed.strip_prefix('[') {
            if let Some(close_idx) = rest_after_open.find(']') {
                let tag_body = &rest_after_open[..close_idx];
                let lyric_body = &rest_after_open[close_idx + 1..];

                // Formato KRC: [start_ms,duration_ms]
                if let Some((start_str, _dur_str)) = tag_body.split_once(',') {
                    if let Ok(start_ms) = start_str.trim().parse::<u64>() {
                        let cleaned = strip_inline_krc_word_tags(lyric_body);
                        lrc_lines.push(format!("{}{}", format_ms_to_lrc_tag(start_ms), cleaned));
                        continue;
                    }
                }

                // Caso já venha com tag LRC padrão [mm:ss.xx]
                if tag_body.contains(':')
                    && tag_body
                        .chars()
                        .next()
                        .map(|c| c.is_ascii_digit())
                        .unwrap_or(false)
                {
                    let cleaned = strip_inline_krc_word_tags(lyric_body);
                    lrc_lines.push(format!("[{tag_body}]{cleaned}"));
                }
            }
        }
    }

    let joined = lrc_lines.join("\n");
    if has_valid_lrc_timestamps(&joined) {
        Some(joined)
    } else {
        None
    }
}

/// Decodifica um binário `.krc` do KuGou (`b"krc1"` + XOR 16 bytes + Zlib com teto de 2 MiB) em LRC padrão.
pub fn decode_kugou_krc_to_lrc(raw_bytes: &[u8]) -> Result<String, String> {
    use std::io::Read;

    if raw_bytes.len() <= 4 || &raw_bytes[0..4] != b"krc1" {
        return Err("Cabeçalho KRC inválido (esperado 'krc1')".to_string());
    }

    let encrypted = &raw_bytes[4..];
    let mut decrypted = Vec::with_capacity(encrypted.len());
    for (idx, &byte) in encrypted.iter().enumerate() {
        decrypted.push(byte ^ KUGOU_KRC_XOR_KEY[idx % KUGOU_KRC_XOR_KEY.len()]);
    }

    let decoder = flate2::read::ZlibDecoder::new(decrypted.as_slice());
    let mut limited = decoder.take(MAX_KRC_DECOMPRESSED_BYTES + 1);
    let mut decompressed = Vec::new();
    limited
        .read_to_end(&mut decompressed)
        .map_err(|e| format!("Falha ao descomprimir Zlib KRC: {e}"))?;

    if decompressed.len() as u64 > MAX_KRC_DECOMPRESSED_BYTES {
        return Err("Payload KRC descomprimido excedeu limite seguro de 2 MiB".to_string());
    }

    let krc_str = String::from_utf8(decompressed)
        .map_err(|e| format!("Payload KRC não é UTF-8 válido: {e}"))?;

    convert_krc_text_to_lrc(&krc_str)
        .ok_or_else(|| "KRC decodificado não contém timestamps suficientes".to_string())
}

/// Provedor 4 — KuGou Music Lyrics (`lyrics.kugou.com`): busca e baixa LRC (ou KRC decodificado)
/// com validação estrita de título, artista, duração (`<= 35s`) e cross-check de Kana contra YTM.
async fn fetch_kugou_synced_lyrics(
    candidates: &[String],
    artist_name: &str,
    duration_seconds: Option<f64>,
    reference_plain: Option<&str>,
) -> Option<LyricsData> {
    use base64::{engine::general_purpose::STANDARD as BASE64_STD, Engine as _};

    let client = &HTTP_CLIENT;
    let timeout = std::time::Duration::from_secs(5);
    let artist_clean = artist_name.trim();

    let search_title = candidates
        .iter()
        .find(|c| contains_cjk_or_kana(c))
        .or_else(|| candidates.first())?;

    let keyword = if artist_clean.is_empty() {
        search_title.clone()
    } else {
        format!("{artist_clean} - {search_title}")
    };

    let dur_ms_param = duration_seconds
        .filter(|d| d.is_finite() && *d > 10.0)
        .map(|d| format!("{}", (d * 1000.0).round() as u64))
        .unwrap_or_else(|| "0".to_string());

    let search_resp = client
        .get("https://lyrics.kugou.com/search")
        .timeout(timeout)
        .query(&[
            ("ver", "1"),
            ("man", "yes"),
            ("client", "pc"),
            ("keyword", keyword.as_str()),
            ("duration", dur_ms_param.as_str()),
            ("hash", ""),
        ])
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
        )
        .send()
        .await
        .ok()?;

    if !search_resp.status().is_success() {
        return None;
    }

    let search_json: Value = search_resp.json().await.ok()?;
    let cand_arr = search_json.get("candidates").and_then(|c| c.as_array())?;

    let mut ranked: Vec<(i32, String, String)> = Vec::new();

    for cand in cand_arr {
        let id = cand
            .get("id")
            .and_then(|v| {
                v.as_str()
                    .map(|s| s.to_string())
                    .or_else(|| v.as_u64().map(|n| n.to_string()))
            })
            .unwrap_or_default();
        let accesskey = cand
            .get("accesskey")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if id.is_empty() || accesskey.is_empty() {
            continue;
        }

        let song_name = cand.get("song").and_then(|v| v.as_str()).unwrap_or("");
        let Some(title_score) = score_title_match(song_name, candidates) else {
            continue;
        };

        let mut score = title_score;
        let mut artist_matched = false;
        if !artist_clean.is_empty() {
            let singer = cand.get("singer").and_then(|v| v.as_str()).unwrap_or("");
            if artists_loosely_match(singer, artist_clean) {
                score += 45;
                artist_matched = true;
            }
        }

        let mut duration_close = false;
        if let (Some(target_dur), Some(cand_dur_ms)) = (
            duration_seconds,
            cand.get("duration").and_then(|d| d.as_f64()),
        ) {
            let cand_dur = cand_dur_ms / 1000.0;
            if target_dur > 10.0 && cand_dur > 10.0 {
                let diff = (target_dur - cand_dur).abs();
                if diff <= 5.0 {
                    score += 35;
                    duration_close = true;
                } else if diff <= 15.0 {
                    score += 15;
                    duration_close = true;
                } else if diff > 35.0 {
                    continue;
                }
            }
        }

        if !artist_clean.is_empty() && !artist_matched && !(title_score >= 70 && duration_close) {
            continue;
        }
        if score >= 75 {
            ranked.push((score, id, accesskey));
        }
    }

    ranked.sort_by(|a, b| b.0.cmp(&a.0));

    let ref_has_jp = reference_plain
        .map(|p| p.chars().any(|c| matches!(c as u32, 0x3040..=0x30FF)))
        .unwrap_or(false);

    for (_, id, accesskey) in ranked.into_iter().take(2) {
        // 1) Tenta LRC padrão em UTF-8 Base64; 2) Fallback para KRC comprimido/XOR
        for fmt in ["lrc", "krc"] {
            let Ok(dl_resp) = client
                .get("https://lyrics.kugou.com/download")
                .timeout(timeout)
                .query(&[
                    ("ver", "1"),
                    ("client", "pc"),
                    ("id", id.as_str()),
                    ("accesskey", accesskey.as_str()),
                    ("fmt", fmt),
                    ("charset", "utf8"),
                ])
                .header(
                    USER_AGENT,
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
                )
                .send()
                .await
            else {
                continue;
            };

            if !dl_resp.status().is_success() {
                continue;
            }

            let Ok(dl_json) = dl_resp.json::<Value>().await else {
                continue;
            };
            let Some(b64_content) = dl_json
                .get("content")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
            else {
                continue;
            };

            let Ok(raw_bytes) = BASE64_STD.decode(b64_content) else {
                continue;
            };

            let resolved_lrc = if fmt == "lrc" {
                String::from_utf8(raw_bytes)
                    .ok()
                    .map(|s| s.trim().trim_start_matches('\u{feff}').to_string())
                    .filter(|s| !s.is_empty() && has_valid_lrc_timestamps(s))
            } else {
                decode_kugou_krc_to_lrc(&raw_bytes).ok()
            };

            if let Some(lrc_text) = resolved_lrc {
                let plain = strip_lrc_timestamps_to_plain(&lrc_text);
                if ref_has_jp && !plain.chars().any(|c| matches!(c as u32, 0x3040..=0x30FF)) {
                    continue;
                }
                return Some(LyricsData {
                    synced: Some(lrc_text),
                    plain: if plain.is_empty() { None } else { Some(plain) },
                    source: "KuGou Music".to_string(),
                });
            }
        }
    }

    None
}

pub async fn fetch_lyrics(
    session: &AuthSession,
    track_title: &str,
    artist_name: &str,
    video_id: &str,
) -> Result<LyricsData, String> {
    fetch_lyrics_with_duration(session, track_title, artist_name, video_id, None).await
}

pub async fn fetch_lyrics_with_duration(
    session: &AuthSession,
    track_title: &str,
    artist_name: &str,
    video_id: &str,
    duration_seconds: Option<f64>,
) -> Result<LyricsData, String> {
    let candidates = build_title_candidates(track_title);

    // Fase 1 (corrida com retorno imediato se LRCLIB já trouxer letra sincronizada; sem esperar timeout de 6s do YTM)
    let lrclib_fut = fetch_lrclib_lyrics(&candidates, artist_name, duration_seconds);
    let ytm_fut = async {
        if video_id.is_empty() {
            None
        } else {
            fetch_ytm_lyrics(session, video_id).await.ok().flatten()
        }
    };

    tokio::pin!(lrclib_fut);
    tokio::pin!(ytm_fut);

    let lrclib_opt: Option<LyricsData>;
    let ytm_opt: Option<LyricsData>;

    tokio::select! {
        res = &mut lrclib_fut => {
            if let Some(ref data) = res {
                if data.synced.is_some() {
                    return Ok(data.clone());
                }
            }
            lrclib_opt = res;
            ytm_opt = ytm_fut.await;
        }
        res = &mut ytm_fut => {
            ytm_opt = res;
            let ytm_has_synced = ytm_opt
                .as_ref()
                .and_then(|d| d.synced.as_ref())
                .is_some();
            // Se o YTM já entregou letra sincronizada, dá apenas uma janela curta (1.2s) ao LRCLIB
            // para evitar esperar 6s de timeout caso lrclib.net esteja lento/indisponível
            lrclib_opt = if ytm_has_synced {
                tokio::time::timeout(std::time::Duration::from_millis(1200), lrclib_fut)
                    .await
                    .ok()
                    .flatten()
            } else {
                lrclib_fut.await
            };
            if let Some(ref data) = lrclib_opt {
                if data.synced.is_some() {
                    return Ok(data.clone());
                }
            }
        }
    }

    if let Some(ref ytm_data) = ytm_opt {
        if ytm_data.synced.is_some() {
            return Ok(ytm_data.clone());
        }
    }

    let ytm_plain_ref = ytm_opt.as_ref().and_then(|d| d.plain.clone());
    // Prioriza texto oficial do YouTube Music (pelo video_id exato) sobre plain do LRCLIB
    let best_plain_fallback = ytm_opt
        .filter(|d| d.plain.is_some())
        .or_else(|| lrclib_opt.filter(|d| d.plain.is_some()));

    // Fase 2 (corrida paralela: retorna assim que NetEase ou KuGou entregar letra sincronizada validada)
    let netease_fut = fetch_netease_synced_lyrics(
        &candidates,
        artist_name,
        duration_seconds,
        ytm_plain_ref.as_deref(),
    );
    let kugou_fut = fetch_kugou_synced_lyrics(
        &candidates,
        artist_name,
        duration_seconds,
        ytm_plain_ref.as_deref(),
    );

    tokio::pin!(netease_fut);
    tokio::pin!(kugou_fut);

    tokio::select! {
        res = &mut netease_fut => {
            if let Some(netease_data) = res {
                return Ok(netease_data);
            }
            if let Some(kugou_data) = kugou_fut.await {
                return Ok(kugou_data);
            }
        }
        res = &mut kugou_fut => {
            if let Some(kugou_data) = res {
                return Ok(kugou_data);
            }
            if let Some(netease_data) = netease_fut.await {
                return Ok(netease_data);
            }
        }
    }

    // Fase 3: Retorna a melhor letra simples obtida para leitura limpa
    if let Some(plain_data) = best_plain_fallback {
        return Ok(plain_data);
    }

    Ok(LyricsData {
        synced: None,
        plain: None,
        source: "Nenhuma".to_string(),
    })
}

async fn fetch_ytm_lyrics(session: &AuthSession, video_id: &str) -> Result<Option<LyricsData>, String> {
    let client = &HTTP_CLIENT;
    let next_url = "https://music.youtube.com/youtubei/v1/next?prettyPrint=false";
    let browse_url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let timeout = std::time::Duration::from_secs(6);

    fn find_lyrics_browse_id(v: &Value) -> Option<String> {
        // Prioriza browseId explícito de letras (MPLYt_...) independente do idioma
        if let Some(browse_id) = v
            .get("browseEndpoint")
            .and_then(|b| b.get("browseId"))
            .and_then(|id| id.as_str())
        {
            if browse_id.starts_with("MPLYt_") {
                return Some(browse_id.to_string());
            }
        }
        if let Some(title) = v.get("title").and_then(|t| t.as_str()) {
            if title == "Letra" || title == "Lyrics" {
                if let Some(browse_id) = v
                    .get("endpoint")
                    .and_then(|ep| ep.get("browseEndpoint"))
                    .and_then(|b| b.get("browseId"))
                    .and_then(|id| id.as_str())
                {
                    return Some(browse_id.to_string());
                }
            }
        }
        if let Some(obj) = v.as_object() {
            for (_, val) in obj {
                if let Some(id) = find_lyrics_browse_id(val) {
                    return Some(id);
                }
            }
        } else if let Some(arr) = v.as_array() {
            for item in arr {
                if let Some(id) = find_lyrics_browse_id(item) {
                    return Some(id);
                }
            }
        }
        None
    }

    fn extract_shelf_lyrics(v: &Value) -> Option<String> {
        if let Some(shelf) = v.get("musicDescriptionShelfRenderer") {
            if let Some(runs) = shelf
                .get("description")
                .and_then(|d| d.get("runs"))
                .and_then(|r| r.as_array())
            {
                let parts: Vec<String> = runs
                    .iter()
                    .filter_map(|r| {
                        r.get("text")
                            .and_then(|t| t.as_str())
                            .map(|s| s.to_string())
                    })
                    .collect();
                if !parts.is_empty() {
                    return Some(parts.join("\n"));
                }
            }
        }
        if let Some(obj) = v.as_object() {
            for (_, val) in obj {
                if let Some(txt) = extract_shelf_lyrics(val) {
                    return Some(txt);
                }
            }
        } else if let Some(arr) = v.as_array() {
            for item in arr {
                if let Some(txt) = extract_shelf_lyrics(item) {
                    return Some(txt);
                }
            }
        }
        None
    }

    // 1. Tenta obter browseId via ANDROID_MUSIC (retorna timedLyricsData em milissegundos quando disponível)
    let android_context = json!({
        "client": {
            "clientName": "ANDROID_MUSIC",
            "clientVersion": "7.27.52",
            "androidSdkVersion": 34,
            "hl": "pt",
            "gl": "BR"
        }
    });

    let mut lyrics_browse_id: Option<String> = None;

    if let Ok(resp) = client
        .post(next_url)
        .timeout(timeout)
        .headers(build_headers(session, "ANDROID_MUSIC"))
        .json(&json!({ "context": android_context, "videoId": video_id }))
        .send()
        .await
    {
        if let Ok(json_val) = resp.json::<Value>().await {
            lyrics_browse_id = find_lyrics_browse_id(&json_val);
        }
    }

    // Se ANDROID_MUSIC já forneceu o browseId, busca timedLyricsData primeiro
    if let Some(ref bid) = lyrics_browse_id {
        if let Ok(resp_br) = client
            .post(browse_url)
            .timeout(timeout)
            .headers(build_headers(session, "ANDROID_MUSIC"))
            .json(&json!({ "context": android_context, "browseId": bid }))
            .send()
            .await
        {
            if let Ok(br_json) = resp_br.json::<Value>().await {
                if let Some((lrc, plain)) = extract_ytm_timed_lyrics_lrc(&br_json) {
                    return Ok(Some(LyricsData {
                        synced: Some(lrc),
                        plain: Some(plain),
                        source: "YouTube Music (Sincronizada)".to_string(),
                    }));
                }
                if let Some(plain) = extract_shelf_lyrics(&br_json) {
                    return Ok(Some(LyricsData {
                        synced: None,
                        plain: Some(plain),
                        source: "YouTube Music".to_string(),
                    }));
                }
            }
        }
    }

    // 2. Fallback clássico via WEB_REMIX (garante compatibilidade total para letras simples)
    let web_context = json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20240401.01.00",
            "hl": "pt",
            "gl": "BR"
        }
    });

    let browse_id = match lyrics_browse_id {
        Some(id) => id,
        None => {
            let resp = client
                .post(next_url)
                .timeout(timeout)
                .headers(build_headers(session, "WEB_REMIX"))
                .json(&json!({ "context": web_context, "videoId": video_id }))
                .send()
                .await
                .map_err(|e| format!("Erro ao buscar dados do player para letras: {e}"))?;
            let json_val: Value = resp
                .json()
                .await
                .map_err(|e| format!("Erro ao decodificar JSON de next: {e}"))?;
            match find_lyrics_browse_id(&json_val) {
                Some(id) => id,
                None => return Ok(None),
            }
        }
    };

    let resp_br = client
        .post(browse_url)
        .timeout(timeout)
        .headers(build_headers(session, "WEB_REMIX"))
        .json(&json!({ "context": web_context, "browseId": browse_id }))
        .send()
        .await
        .map_err(|e| format!("Erro ao buscar letra no YTM: {e}"))?;

    let br_json: Value = resp_br
        .json()
        .await
        .map_err(|e| format!("Erro ao decodificar JSON de browse da letra: {e}"))?;

    if let Some((lrc, plain)) = extract_ytm_timed_lyrics_lrc(&br_json) {
        return Ok(Some(LyricsData {
            synced: Some(lrc),
            plain: Some(plain),
            source: "YouTube Music (Sincronizada)".to_string(),
        }));
    }

    Ok(extract_shelf_lyrics(&br_json).map(|plain| LyricsData {
        synced: None,
        plain: Some(plain),
        source: "YouTube Music".to_string(),
    }))
}

/// Busca informações do perfil do usuário autenticado no YouTube Music (Nome, E-mail, Avatar)
pub async fn fetch_account_info(session: &AuthSession) -> (Option<String>, Option<String>, Option<String>) {
    if !session.is_authenticated || session.cookie_header.is_empty() {
        return (None, None, None);
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/account/account_menu?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");
    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        }
    });

    if let Ok(resp) = client.post(url).headers(headers).json(&payload).send().await {
        if resp.status().is_success() {
            if let Ok(val) = resp.json::<Value>().await {
                // Tenta extrair o activeAccountHeaderRenderer
                let header = &val["actions"][0]["openPopupAction"]["popup"]["multiPageMenuRenderer"]["header"]["activeAccountHeaderRenderer"];
                let name = header["accountName"]["runs"][0]["text"].as_str().map(|s| s.to_string());
                let email = header["email"]["runs"][0]["text"].as_str().map(|s| s.to_string());
                let avatar = header["avatar"]["thumbnails"][0]["url"].as_str().map(|s| s.to_string());
                return (name, email, avatar);
            }
        }
    }
    (None, None, None)
}


// ==========================================
// MÓDULO DE SUPORTE A ÁLBUNS (Item 2.11)
// ==========================================

fn parse_album_two_row(item: &Value) -> Option<Album> {
    let nav = &item["navigationEndpoint"]["browseEndpoint"];
    let browse_id = nav["browseId"].as_str()?;
    let page_type = nav["browseEndpointContextSupportedConfigs"]["browseEndpointContextMusicConfig"]["pageType"]
        .as_str()
        .unwrap_or("");

    let is_album = browse_id.starts_with("MPREb_")
        || browse_id.starts_with("OLAK5uy_")
        || page_type == "MUSIC_PAGE_TYPE_ALBUM";

    if !is_album {
        return None;
    }

    let title = item["title"]["runs"]
        .as_array()
        .and_then(|r| r.first())
        .and_then(|t| t["text"].as_str())
        .unwrap_or("Álbum")
        .to_string();

    let mut artist = "Artista".to_string();
    let mut artist_id = None;
    let mut year = None;
    let mut album_type = Some("album".to_string());

    if let Some(runs) = item["subtitle"]["runs"].as_array() {
        for r in runs {
            if let Some(txt) = r["text"].as_str() {
                let trimmed = txt.trim();
                let lower = trimmed.to_lowercase();
                let nav_browse_id = r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str();
                let is_artist_link = nav_browse_id.map(|id| id.starts_with("UC")).unwrap_or(false);
                if !is_artist_link && matches!(lower.as_str(), "single" | "singles") {
                    album_type = Some("single".to_string());
                } else if !is_artist_link && lower == "ep" {
                    album_type = Some("ep".to_string());
                } else if !is_artist_link && trimmed.len() == 4 && trimmed.chars().all(|c| c.is_ascii_digit()) {
                    year = Some(trimmed.to_string());
                } else if !trimmed.is_empty()
                    && trimmed != "•"
                    && lower != "álbum"
                    && lower != "album"
                    && !matches!(lower.as_str(), "single" | "singles" | "ep")
                {
                    if artist == "Artista" || (is_artist_link && artist_id.is_none()) {
                        artist = trimmed.to_string();
                        if let Some(a_id) = nav_browse_id {
                            artist_id = Some(a_id.to_string());
                        }
                    }
                }
            }
        }
    }

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnailRenderer"])
        .or_else(|| extract_thumbnail_from_renderer(&item["thumbnail"]));

    Some(Album {
        id: browse_id.to_string(),
        title,
        artist,
        artist_id,
        year,
        artwork_url,
        track_count: None,
        duration_text: None,
        album_type,
    })
}

fn parse_album_responsive_item(item: &Value) -> Option<Album> {
    let nav = &item["navigationEndpoint"]["browseEndpoint"];
    let browse_id = nav["browseId"].as_str().or_else(|| {
        item["flexColumns"].as_array()?.iter().find_map(|c| {
            c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"]
                .as_array()?
                .iter()
                .find_map(|r| r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str())
                .filter(|id| id.starts_with("MPREb_") || id.starts_with("OLAK5uy_"))
        })
    })?;

    let page_type = nav["browseEndpointContextSupportedConfigs"]["browseEndpointContextMusicConfig"]["pageType"]
        .as_str()
        .unwrap_or("");

    let is_album = browse_id.starts_with("MPREb_")
        || browse_id.starts_with("OLAK5uy_")
        || page_type == "MUSIC_PAGE_TYPE_ALBUM";

    if !is_album {
        return None;
    }

    let flex = item["flexColumns"].as_array()?;
    let title = flex.get(0)
        .and_then(|c| c["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array())
        .and_then(|runs| runs.first())
        .and_then(|r| r["text"].as_str())
        .unwrap_or("Álbum")
        .to_string();

    let mut artist = "Artista".to_string();
    let mut artist_id = None;
    let mut year = None;
    let mut album_type = Some("album".to_string());

    if let Some(col1) = flex.get(1) {
        if let Some(runs) = col1["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array() {
            for r in runs {
                if let Some(txt) = r["text"].as_str() {
                    let trimmed = txt.trim();
                    let lower = trimmed.to_lowercase();
                    let nav_browse_id = r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str();
                    let is_artist_link = nav_browse_id.map(|id| id.starts_with("UC")).unwrap_or(false);
                    if !is_artist_link && matches!(lower.as_str(), "single" | "singles") {
                        album_type = Some("single".to_string());
                    } else if !is_artist_link && lower == "ep" {
                        album_type = Some("ep".to_string());
                    } else if !is_artist_link && trimmed.len() == 4 && trimmed.chars().all(|c| c.is_ascii_digit()) {
                        year = Some(trimmed.to_string());
                    } else if !trimmed.is_empty()
                        && trimmed != "•"
                        && lower != "álbum"
                        && lower != "album"
                        && !matches!(lower.as_str(), "single" | "singles" | "ep")
                    {
                        if artist == "Artista" || (is_artist_link && artist_id.is_none()) {
                            artist = trimmed.to_string();
                            if let Some(a_id) = nav_browse_id {
                                artist_id = Some(a_id.to_string());
                            }
                        }
                    }
                }
            }
        }
    }

    let artwork_url = extract_thumbnail_from_renderer(&item["thumbnailRenderer"])
        .or_else(|| extract_thumbnail_from_renderer(&item["thumbnail"]));

    Some(Album {
        id: browse_id.to_string(),
        title,
        artist,
        artist_id,
        year,
        artwork_url,
        track_count: None,
        duration_text: None,
        album_type,
    })
}

fn extract_albums_from_value(val: &Value, albums: &mut Vec<Album>) {
    match val {
        Value::Object(map) => {
            if let Some(item) = map.get("musicTwoRowItemRenderer") {
                if let Some(album) = parse_album_two_row(item) {
                    albums.push(album);
                }
                return;
            }
            if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                if let Some(album) = parse_album_responsive_item(item) {
                    albums.push(album);
                }
                return;
            }
            for v in map.values() {
                extract_albums_from_value(v, albums);
            }
        }
        Value::Array(arr) => {
            for v in arr {
                extract_albums_from_value(v, albums);
            }
        }
        _ => {}
    }
}

fn find_header_renderer(val: &Value) -> Option<&Value> {
    match val {
        Value::Object(map) => {
            if let Some(h) = map.get("musicResponsiveHeaderRenderer") {
                return Some(h);
            }
            if let Some(h) = map.get("musicDetailHeaderRenderer") {
                return Some(h);
            }
            if let Some(h) = map.get("musicVisualHeaderRenderer") {
                return Some(h);
            }
            if let Some(h) = map.get("musicEditablePlaylistDetailHeaderRenderer") {
                return Some(h);
            }
            if let Some(h) = map.get("musicImmersiveHeaderRenderer") {
                return Some(h);
            }
            for v in map.values() {
                if let Some(found) = find_header_renderer(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = find_header_renderer(v) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn find_mpreb_in_value(val: &Value) -> Option<String> {
    match val {
        Value::String(s) => {
            if s.starts_with("MPREb_") {
                return Some(s.clone());
            }
            None
        }
        Value::Object(map) => {
            for v in map.values() {
                if let Some(found) = find_mpreb_in_value(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = find_mpreb_in_value(v) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

fn extract_album_header(
    val: &Value,
) -> (
    String,
    String,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
    Option<String>,
) {
    let header = find_header_renderer(val);

    let mut title = "Álbum".to_string();
    let mut artist = "Artista".to_string();
    let mut artist_id = None;
    let mut year = None;
    let mut artwork_url = None;
    let mut album_type = Some("album".to_string());
    let mut description = None;
    let mut release_date = None;
    let mut copyright = None;

    if let Some(h) = header {
        if let Some(t) = h["title"]["runs"]
            .as_array()
            .and_then(|r| r.first())
            .and_then(|x| x["text"].as_str())
        {
            title = t.to_string();
        } else if let Some(t) = h["title"]["simpleText"].as_str() {
            title = t.to_string();
        }

        if let Some(runs) = h["straplineTextOne"]["runs"].as_array() {
            if let Some(first) = runs.first() {
                if let Some(a) = first["text"].as_str() {
                    artist = a.to_string();
                }
                if let Some(id) = first["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str() {
                    artist_id = Some(id.to_string());
                }
            }
        }

        // Subtitle e secondSubtitle runs (ano, formato e artista fallback)
        let subtitle_runs = h["subtitle"]["runs"].as_array();
        let second_runs = h["secondSubtitle"]["runs"].as_array();
        for runs in [subtitle_runs, second_runs].into_iter().flatten() {
            for r in runs {
                if let Some(txt) = r["text"].as_str() {
                    let trimmed = txt.trim();
                    let lower = trimmed.to_lowercase();
                    let nav_browse_id = r["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str();
                    let is_artist_link = nav_browse_id.map(|id| id.starts_with("UC")).unwrap_or(false);
                    if !is_artist_link && matches!(lower.as_str(), "single" | "singles") {
                        album_type = Some("single".to_string());
                    } else if !is_artist_link && lower == "ep" {
                        album_type = Some("ep".to_string());
                    } else if !is_artist_link && trimmed.len() == 4 && trimmed.chars().all(|c| c.is_ascii_digit()) {
                        year = Some(trimmed.to_string());
                    } else if artist == "Artista"
                        && !trimmed.is_empty()
                        && trimmed != "•"
                        && lower != "álbum"
                        && lower != "album"
                        && !matches!(lower.as_str(), "single" | "singles" | "ep")
                        && !lower.contains("música")
                        && !lower.contains("musica")
                        && !lower.contains("song")
                        && !lower.contains("reproduç")
                        && !lower.contains("reproduc")
                        && !lower.contains("visualizaç")
                        && !lower.contains("views")
                    {
                        artist = trimmed.to_string();
                        if artist_id.is_none() {
                            if let Some(id) = nav_browse_id.filter(|id| id.starts_with("UC")) {
                                artist_id = Some(id.to_string());
                            }
                        }
                    }
                }
            }
        }

        artwork_url = extract_thumbnail_from_renderer(&h["thumbnail"])
            .or_else(|| extract_thumbnail_from_renderer(&h["thumbnailRenderer"]));

        if let Some(desc) = h["description"]["musicDescriptionShelfRenderer"]["description"]["runs"].as_array() {
            let d: String = desc.iter().filter_map(|r| r["text"].as_str()).collect::<Vec<_>>().join("");
            if !d.is_empty() {
                description = Some(d);
            }
        } else if let Some(desc) = h["description"]["runs"].as_array() {
            let d: String = desc.iter().filter_map(|r| r["text"].as_str()).collect::<Vec<_>>().join("");
            if !d.is_empty() {
                description = Some(d);
            }
        }
    }

    // Fallback para microformat do YouTube caso header renderer não tenha vindo completo
    if let Some(mf) = val["microformat"]["microformatDataRenderer"].as_object() {
        if title == "Álbum" || title.is_empty() {
            if let Some(t) = mf.get("title").and_then(|x| x.as_str()) {
                title = t.to_string();
            }
        }
        if artwork_url.is_none() {
            if let Some(thumbs) = mf.get("thumbnail").and_then(|t| t.get("thumbnails")).and_then(|t| t.as_array()) {
                artwork_url = thumbs.last().and_then(|t| t["url"].as_str()).map(|s| s.to_string());
            }
        }
        if artist == "Artista" || artist.is_empty() {
            if let Some(d) = mf.get("description").and_then(|x| x.as_str()) {
                if let Some(part) = d.split('•').nth(1) {
                    let a = part.trim();
                    if !a.is_empty() {
                        artist = a.to_string();
                    }
                }
            }
        }
        if let Some(pub_date) = mf
            .get("publishDate")
            .or_else(|| mf.get("uploadDate"))
            .and_then(|x| x.as_str())
        {
            let trimmed_date = pub_date.split('T').next().unwrap_or(pub_date).trim();
            if !trimmed_date.is_empty() {
                release_date = Some(trimmed_date.to_string());
                if year.is_none() {
                    let prefix: String = trimmed_date.chars().take(4).collect();
                    if prefix.len() == 4 && prefix.chars().all(|c| c.is_ascii_digit()) {
                        year = Some(prefix);
                    }
                }
            }
        }
    }

    if let Some(desc_str) = &description {
        for line in desc_str.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with('℗') || trimmed.starts_with('©') || trimmed.to_lowercase().starts_with("provided to youtube by") {
                copyright = Some(trimmed.to_string());
                break;
            }
        }
    }

    (
        title,
        artist,
        artist_id,
        year,
        artwork_url,
        album_type,
        description,
        release_date,
        copyright,
    )
}

fn extract_album_tracks_from_value(
    val: &Value,
    album_title: &str,
    album_artist: &str,
    album_id: &str,
    default_artwork: Option<&str>,
    tracks: &mut Vec<Track>,
) {
    match val {
        Value::Object(map) => {
            if let Some(item) = map.get("musicResponsiveListItemRenderer") {
                if let Some(mut track) = parse_responsive_item(item) {
                    if track.album.is_none() || track.album.as_deref() == Some("") {
                        track.album = Some(album_title.to_string());
                    }
                    if track.album_id.is_none() {
                        track.album_id = Some(album_id.to_string());
                    }
                    if track.artist == "Artista" || track.artist.is_empty() {
                        track.artist = album_artist.to_string();
                    }
                    if track.artwork_url.is_none() && default_artwork.is_some() {
                        track.artwork_url = default_artwork.map(|s| s.to_string());
                    }
                    tracks.push(track);
                }
            } else {
                for (k, v) in map {
                    if k == "musicCarouselShelfRenderer" {
                        continue;
                    }
                    extract_album_tracks_from_value(
                        v,
                        album_title,
                        album_artist,
                        album_id,
                        default_artwork,
                        tracks,
                    );
                }
            }
        }
        Value::Array(arr) => {
            for v in arr {
                extract_album_tracks_from_value(v, album_title, album_artist, album_id, default_artwork, tracks);
            }
        }
        _ => {}
    }
}

pub async fn get_user_albums(session: &AuthSession) -> Result<Vec<Album>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let mut albums = Vec::new();

    // 1. Se autenticado, busca da biblioteca do usuário FEmusic_liked_albums
    if session.is_authenticated {
        let payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "browseId": "FEmusic_liked_albums"
        });

        if let Ok(resp) = client.post(url).headers(headers.clone()).json(&payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    extract_albums_from_value(&json_val, &mut albums);
                }
            }
        }
    }

    // 2. Se a biblioteca estiver vazia (ou usuário anônimo), busca lançamentos / novidades de álbuns
    if albums.is_empty() {
        let payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "browseId": "FEmusic_new_releases"
        });

        if let Ok(resp) = client.post(url).headers(headers.clone()).json(&payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    extract_albums_from_value(&json_val, &mut albums);
                }
            }
        }
    }

    // 3. Fallback extra: busca "top albums"
    if albums.is_empty() {
        let search_url = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
        let search_payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "query": "top albums",
            "params": "EgWKAQIYAWoKEAMQBBAJEAoQBQ%3D%3D"
        });

        if let Ok(resp) = client.post(search_url).headers(headers).json(&search_payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    extract_albums_from_value(&json_val, &mut albums);
                }
            }
        }
    }

    // Deduplica mantendo a ordem
    let mut seen = std::collections::HashSet::new();
    albums.retain(|a| seen.insert(a.id.clone()));

    Ok(albums)
}

pub async fn get_album_details(session: &AuthSession, browse_id: &str) -> Result<AlbumDetail, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let clean_id = if browse_id.starts_with("VL") {
        browse_id.to_string()
    } else if browse_id.starts_with("OLAK5uy_") {
        format!("VL{browse_id}")
    } else {
        browse_id.to_string()
    };

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "browseId": clean_id
    });

    let resp = client
        .post(url)
        .headers(headers.clone())
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Erro ao buscar álbum ({browse_id}): {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("YouTube Music retornou status {} ao buscar álbum", resp.status()));
    }

    let json_val: Value = resp.json().await.map_err(|e| format!("Erro ao parsear dados do álbum: {e}"))?;

    // Se recebemos um playlist ID (VL / OLAK5uy_) e não há header de álbum,
    // verifica se encontramos o browseId canônico do álbum (MPREb_) para redirecionamento transparente
    if find_header_renderer(&json_val).is_none() && clean_id.starts_with("VL") {
        if let Some(canonical_mpreb) = find_mpreb_in_value(&json_val) {
            return Box::pin(get_album_details(session, &canonical_mpreb)).await;
        }
    }

    // Extrair Header do Álbum
    let (mut title, mut artist, artist_id, year, mut artwork_url, album_type, description, release_date, copyright) =
        extract_album_header(&json_val);

    // Extrair Faixas (com suporte a paginação por continuation token para álbuns extensos — #90)
    let mut tracks = Vec::new();
    extract_album_tracks_from_value(
        &json_val,
        &title,
        &artist,
        browse_id,
        artwork_url.as_deref(),
        &mut tracks,
    );

    let mut current_token = extract_continuation_token(&json_val);
    let mut visited_tokens = std::collections::HashSet::new();
    let mut pages_fetched = 1;
    const MAX_ALBUM_PAGES: usize = 10;

    while let Some(token) = current_token {
        if pages_fetched >= MAX_ALBUM_PAGES || !visited_tokens.insert(token.clone()) {
            break;
        }
        pages_fetched += 1;

        let cont_payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "continuation": token
        });

        let cont_resp = match client
            .post(url)
            .headers(headers.clone())
            .json(&cont_payload)
            .send()
            .await
        {
            Ok(r) if r.status().is_success() => r,
            _ => break,
        };

        let cont_json: Value = match cont_resp.json().await {
            Ok(v) => v,
            Err(_) => break,
        };

        let prev_len = tracks.len();
        extract_album_tracks_from_value(
            &cont_json,
            &title,
            &artist,
            browse_id,
            artwork_url.as_deref(),
            &mut tracks,
        );
        if tracks.len() == prev_len {
            break;
        }

        current_token = extract_continuation_token(&cont_json);
    }

    // Deduplica faixas preservando ordem
    let mut seen_tracks = std::collections::HashSet::new();
    tracks.retain(|t| seen_tracks.insert(t.id.clone()));

    // Fallbacks essenciais caso o header não tenha trazido metadados completos
    if artwork_url.is_none() {
        artwork_url = tracks.iter().find_map(|t| t.artwork_url.clone());
    }
    if (artist == "Artista" || artist.is_empty()) && !tracks.is_empty() {
        artist = tracks[0].artist.clone();
    }
    if (title == "Álbum" || title.is_empty()) && !tracks.is_empty() {
        if let Some(a) = tracks.iter().find_map(|t| t.album.clone()).filter(|a| !a.is_empty()) {
            title = a;
        }
    }

    // Garante que todas as faixas tenham artwork_url e álbum definidos
    if let Some(art) = &artwork_url {
        for t in &mut tracks {
            if t.artwork_url.is_none() {
                t.artwork_url = Some(art.clone());
            }
            if t.album.is_none() || t.album.as_deref() == Some("") {
                t.album = Some(title.clone());
            }
        }
    }

    let track_count = Some(tracks.len() as u32);

    let total_secs: u64 = tracks
        .iter()
        .filter_map(|t| {
            t.duration.as_deref().and_then(|d| {
                let parts: Vec<&str> = d.split(':').collect();
                if parts.len() == 2 {
                    let m: u64 = parts[0].parse().ok()?;
                    let s: u64 = parts[1].parse().ok()?;
                    Some(m * 60 + s)
                } else if parts.len() == 3 {
                    let h: u64 = parts[0].parse().ok()?;
                    let m: u64 = parts[1].parse().ok()?;
                    let s: u64 = parts[2].parse().ok()?;
                    Some(h * 3600 + m * 60 + s)
                } else {
                    None
                }
            })
        })
        .sum();

    let duration_text = if total_secs > 0 {
        let mins = total_secs / 60;
        let secs = total_secs % 60;
        Some(format!("{mins} min {secs} s"))
    } else {
        None
    };

    // Extrair álbuns relacionados (More by artist)
    let mut related_albums = Vec::new();
    extract_albums_from_value(&json_val, &mut related_albums);
    related_albums.retain(|a| a.id != browse_id && !a.title.is_empty() && a.title != title);
    related_albums.truncate(6);

    Ok(AlbumDetail {
        id: browse_id.to_string(),
        title,
        artist,
        artist_id,
        year,
        artwork_url,
        track_count,
        duration_text,
        album_type,
        description,
        release_date,
        copyright,
        tracks,
        related_albums,
    })
}

pub async fn search_albums(session: &AuthSession, query: &str) -> Result<Vec<Album>, String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "query": query,
        "params": "EgWKAQIYAWoKEAkQBRAKEAMQBA%3D%3D"
    });

    let mut albums = Vec::new();

    if let Ok(resp) = client.post(url).headers(headers.clone()).json(&payload).send().await {
        if resp.status().is_success() {
            if let Ok(json_val) = resp.json::<Value>().await {
                extract_albums_from_value(&json_val, &mut albums);
            }
        }
    }

    // Fallback de busca caso params restrito não retorne nada
    if albums.is_empty() {
        let fallback_payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "query": format!("{query} album")
        });

        if let Ok(resp) = client.post(url).headers(headers).json(&fallback_payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    extract_albums_from_value(&json_val, &mut albums);
                }
            }
        }
    }

    // Deduplicação estrita por id de álbum
    let mut seen = std::collections::HashSet::new();
    albums.retain(|a| seen.insert(a.id.clone()));

    Ok(albums)
}

pub async fn search_album_by_name(session: &AuthSession, query: &str) -> Result<Option<Album>, String> {
    let albums = search_albums(session, query).await?;
    Ok(albums.into_iter().next())
}

pub fn extract_artist_browse_id_from_search(val: &Value, target_name: &str) -> Option<String> {
    let target_lower = target_name.trim().to_lowercase();
    let tabs = val["contents"]["tabbedSearchResultsRenderer"]["tabs"].as_array()?;

    for tab in tabs {
        let Some(sec_contents) = tab["tabRenderer"]["content"]["sectionListRenderer"]["contents"].as_array() else {
            continue;
        };

        // 1. Prioridade: musicCardShelfRenderer (Card de destaque do artista)
        for sec in sec_contents {
            if let Some(card) = sec.get("musicCardShelfRenderer") {
                if let Some(bid) = card["title"]["runs"]
                    .as_array()
                    .and_then(|r| r.first())
                    .and_then(|x| x["navigationEndpoint"]["browseEndpoint"]["browseId"].as_str())
                    .filter(|id| id.starts_with("UC"))
                {
                    return Some(bid.to_string());
                }
                if let Some(bid) = card["onTap"]["browseEndpoint"]["browseId"]
                    .as_str()
                    .filter(|id| id.starts_with("UC"))
                {
                    return Some(bid.to_string());
                }
            }
        }

        // 2. Linhas diretas de resultado de artista (musicResponsiveListItemRenderer com navigationEndpoint UC...)
        for sec in sec_contents {
            if let Some(shelf) = sec.get("musicShelfRenderer") {
                if let Some(items) = shelf["contents"].as_array() {
                    for item in items {
                        let r = &item["musicResponsiveListItemRenderer"];
                        if let Some(bid) = r["navigationEndpoint"]["browseEndpoint"]["browseId"]
                            .as_str()
                            .filter(|id| id.starts_with("UC"))
                        {
                            return Some(bid.to_string());
                        }
                    }
                }
            }
        }

        // 3. Fallback: procurar dentro das colunas de faixas pelo run do artista correspondente
        let mut first_fallback_uc: Option<String> = None;
        for sec in sec_contents {
            if let Some(shelf) = sec.get("musicShelfRenderer") {
                if let Some(items) = shelf["contents"].as_array() {
                    for item in items {
                        let r = &item["musicResponsiveListItemRenderer"];
                        if let Some(flex) = r["flexColumns"].as_array() {
                            if flex.len() > 1 {
                                if let Some(runs) = flex[1]["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"].as_array() {
                                    for run in runs {
                                        if let Some(bid) = run["navigationEndpoint"]["browseEndpoint"]["browseId"]
                                            .as_str()
                                            .filter(|id| id.starts_with("UC"))
                                        {
                                            let run_text = run["text"].as_str().unwrap_or("").trim().to_lowercase();
                                            if !target_lower.is_empty()
                                                && !run_text.is_empty()
                                                && (run_text == target_lower
                                                    || run_text.contains(&target_lower)
                                                    || target_lower.contains(&run_text))
                                            {
                                                return Some(bid.to_string());
                                            }
                                            if first_fallback_uc.is_none() {
                                                first_fallback_uc = Some(bid.to_string());
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        if first_fallback_uc.is_none() {
                            if let Some(menu_items) = r["menu"]["menuRenderer"]["items"].as_array() {
                                for mi in menu_items {
                                    if let Some(bid) = mi["menuNavigationItemRenderer"]["navigationEndpoint"]["browseEndpoint"]["browseId"]
                                        .as_str()
                                        .filter(|id| id.starts_with("UC"))
                                    {
                                        first_fallback_uc = Some(bid.to_string());
                                        break;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if first_fallback_uc.is_some() {
            return first_fallback_uc;
        }
    }

    None
}

async fn resolve_artist_browse_id(session: &AuthSession, query: &str) -> Option<String> {
    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "query": query
    });

    if let Ok(resp) = client.post(url).headers(headers).json(&payload).send().await {
        if resp.status().is_success() {
            if let Ok(json_val) = resp.json::<Value>().await {
                if let Some(bid) = extract_artist_browse_id_from_search(&json_val, query) {
                    return Some(bid);
                }
            }
        }
    }

    None
}

fn clean_artist_query(raw: &str) -> String {
    raw.replace(" - Tema", "")
        .replace(" - Topic", "")
        .trim()
        .to_string()
}

pub async fn get_artist_details(
    session: &AuthSession,
    artist_id: Option<&str>,
    artist_name: Option<&str>,
) -> Result<ArtistDetail, String> {
    let fallback_name = artist_name
        .map(clean_artist_query)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Artista".to_string());

    let mut resolved_uc_id = artist_id
        .map(|s| s.trim())
        .filter(|s| s.starts_with("UC"))
        .map(|s| s.to_string());

    if resolved_uc_id.is_none() && fallback_name != "Artista" {
        resolved_uc_id = resolve_artist_browse_id(session, &fallback_name).await;

        if resolved_uc_id.is_none() {
            // Se for uma string composta ex: "MIMI (part. Kasane Teto)" ou "MIMI & TAK", tenta o artista principal
            let primary = fallback_name
                .split(['(', ',', '&', '/'])
                .next()
                .map(|s| s.trim())
                .unwrap_or("");
            if !primary.is_empty() && primary != fallback_name {
                resolved_uc_id = resolve_artist_browse_id(session, primary).await;
            }
        }
    }

    if let Some(uc_id) = resolved_uc_id {
        let client = &HTTP_CLIENT;
        let url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
        let headers = build_headers(session, "WEB_REMIX");

        let payload = json!({
            "context": {
                "client": {
                    "clientName": "WEB_REMIX",
                    "clientVersion": "1.20240401.01.00",
                    "hl": "pt",
                    "gl": "BR"
                }
            },
            "browseId": uc_id
        });

        if let Ok(resp) = client.post(url).headers(headers).json(&payload).send().await {
            if resp.status().is_success() {
                if let Ok(json_val) = resp.json::<Value>().await {
                    let hdr_obj = &json_val["header"];
                    let hdr = hdr_obj
                        .get("musicImmersiveHeaderRenderer")
                        .or_else(|| hdr_obj.get("musicVisualHeaderRenderer"))
                        .or_else(|| hdr_obj.get("musicResponsiveHeaderRenderer"))
                        .or_else(|| hdr_obj.get("c4TabbedHeaderRenderer"));

                    let mut name = fallback_name.clone();
                    let mut subscribers = None;
                    let mut monthly_listeners = None;
                    let mut description = None;
                    let mut artwork_url = None;

                    if let Some(h) = hdr {
                        if let Some(runs) = h["title"]["runs"].as_array() {
                            let joined: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                            if !joined.trim().is_empty() {
                                name = joined.trim().to_string();
                            }
                        } else if let Some(t) = h["title"].as_str() {
                            if !t.trim().is_empty() {
                                name = t.trim().to_string();
                            }
                        }

                        if let Some(runs) = h["subscriptionButton"]["subscribeButtonRenderer"]["longSubscriberCountText"]["runs"].as_array() {
                            let s: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                            if !s.trim().is_empty() {
                                subscribers = Some(s.replace('\u{a0}', " ").trim().to_string());
                            }
                        }
                        if subscribers.is_none() {
                            if let Some(runs) = h["subscriptionButton"]["subscribeButtonRenderer"]["subscriberCountText"]["runs"].as_array() {
                                let s: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                                if !s.trim().is_empty() {
                                    subscribers = Some(s.replace('\u{a0}', " ").trim().to_string());
                                }
                            }
                        }

                        if let Some(runs) = h["monthlyListenerCount"]["runs"].as_array() {
                            let m: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                            if !m.trim().is_empty() {
                                monthly_listeners = Some(m.replace('\u{a0}', " ").trim().to_string());
                            }
                        }

                        if let Some(runs) = h["description"]["runs"].as_array() {
                            let d: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                            if !d.trim().is_empty() {
                                description = Some(d.trim().to_string());
                            }
                        }

                        artwork_url = extract_thumbnail_from_renderer(&h["thumbnail"])
                            .or_else(|| extract_thumbnail_from_renderer(&h["foregroundThumbnail"]))
                            .or_else(|| extract_thumbnail_from_renderer(&h["avatar"]));
                    }

                    let mut shelf_tracks = Vec::new();
                    let mut songs_playlist_id: Option<String> = None;
                    let mut albums = Vec::new();

                    if let Some(shelves) = json_val["contents"]["singleColumnBrowseResultsRenderer"]["tabs"]
                        .as_array()
                        .and_then(|t| t.first())
                        .and_then(|t| t["tabRenderer"]["content"]["sectionListRenderer"]["contents"].as_array())
                    {
                        for s in shelves {
                            if let Some(ms) = s.get("musicShelfRenderer") {
                                extract_tracks_from_value(ms, &mut shelf_tracks);
                                if songs_playlist_id.is_none() {
                                    if let Some(bid) = ms["bottomEndpoint"]["browseEndpoint"]["browseId"].as_str() {
                                        if !bid.trim().is_empty() {
                                            songs_playlist_id = Some(bid.to_string());
                                        }
                                    }
                                }
                            } else if let Some(cs) = s.get("musicCarouselShelfRenderer") {
                                extract_albums_from_value(cs, &mut albums);
                            } else if let Some(ds) = s.get("musicDescriptionShelfRenderer") {
                                if description.is_none() {
                                    if let Some(runs) = ds["description"]["runs"].as_array() {
                                        let d: String = runs.iter().filter_map(|r| r["text"].as_str()).collect();
                                        if !d.trim().is_empty() {
                                            description = Some(d.trim().to_string());
                                        }
                                    }
                                }
                            }
                        }
                    }

                    let mut tracks = if let Some(pl_id) = songs_playlist_id {
                        match get_playlist_tracks_with_limit(session, &pl_id, 2).await {
                            Ok(mut full_tracks) if !full_tracks.is_empty() => {
                                for st in shelf_tracks {
                                    if !full_tracks.iter().any(|t| t.id == st.id) {
                                        full_tracks.push(st);
                                    }
                                }
                                full_tracks
                            }
                            _ => shelf_tracks,
                        }
                    } else {
                        shelf_tracks
                    };

                    if tracks.is_empty() {
                        if let Ok(searched) = search_music(session, &name).await {
                            tracks = searched;
                        }
                    }

                    let mut seen_tracks = std::collections::HashSet::new();
                    tracks.retain(|t| seen_tracks.insert(t.id.clone()));
                    for t in &mut tracks {
                        if t.artist == "Artista" || t.artist.trim().is_empty() {
                            t.artist = name.clone();
                        }
                        if t.artist_id.is_none() {
                            t.artist_id = Some(uc_id.clone());
                        }
                    }

                    let mut seen_albums = std::collections::HashSet::new();
                    albums.retain(|a| seen_albums.insert(a.id.clone()));
                    for a in &mut albums {
                        if a.artist == "Artista" || a.artist.trim().is_empty() {
                            a.artist = name.clone();
                        }
                        if a.artist_id.is_none() {
                            a.artist_id = Some(uc_id.clone());
                        }
                    }

                    if artwork_url.is_none() {
                        artwork_url = tracks
                            .iter()
                            .find_map(|t| t.artwork_url.clone())
                            .or_else(|| albums.iter().find_map(|a| a.artwork_url.clone()));
                    }

                    return Ok(ArtistDetail {
                        id: uc_id,
                        name,
                        description,
                        subscribers,
                        monthly_listeners,
                        artwork_url,
                        tracks,
                        albums,
                    });
                }
            }
        }
    }

    // Fallback caso não exista página oficial de canal UC... (ex: uploaders independentes)
    let mut tracks = search_music(session, &fallback_name).await.unwrap_or_default();
    let lower_fallback = fallback_name.to_lowercase();
    let filtered: Vec<Track> = tracks
        .iter()
        .filter(|t| {
            let al = t.artist.to_lowercase();
            al.contains(&lower_fallback) || lower_fallback.contains(&al)
        })
        .cloned()
        .collect();
    if !filtered.is_empty() {
        tracks = filtered;
    }

    let artwork_url = tracks.iter().find_map(|t| t.artwork_url.clone());

    Ok(ArtistDetail {
        id: format!("artist_{fallback_name}"),
        name: fallback_name,
        description: None,
        subscribers: None,
        monthly_listeners: None,
        artwork_url,
        tracks,
        albums: Vec::new(),
    })
}

// =========================================================================
// OPERAÇÕES DE MANIPULAÇÃO DE PLAYLIST (InnerTube API)
// =========================================================================

pub async fn create_playlist(
    session: &AuthSession,
    title: &str,
    description: Option<&str>,
    privacy_status: Option<&str>,
) -> Result<Playlist, String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/playlist/create?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let privacy = match privacy_status.unwrap_or("PRIVATE").to_uppercase().as_str() {
        "PUBLIC" => "PUBLIC",
        "UNLISTED" => "UNLISTED",
        _ => "PRIVATE",
    };

    let mut payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "title": title.trim(),
        "privacyStatus": privacy
    });

    if let Some(desc) = description {
        if !desc.trim().is_empty() {
            payload["description"] = json!(desc.trim());
        }
    }

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao criar playlist: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da criação de playlist: {e}"))?;

    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} ao criar playlist: {text}"));
    }

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Resposta inválida ao criar playlist: {e}"))?;

    let playlist_id = json_val["playlistId"]
        .as_str()
        .ok_or_else(|| format!("YouTube Music não retornou ID da playlist criada. Resposta: {text}"))?;

    let canonical_id = if playlist_id.starts_with("VL") {
        playlist_id.to_string()
    } else {
        format!("VL{playlist_id}")
    };

    let sub = match privacy {
        "PUBLIC" => "Pública",
        "UNLISTED" => "Não listada",
        _ => "Privada",
    };

    Ok(Playlist {
        id: canonical_id,
        title: title.trim().to_string(),
        subtitle: Some(sub.to_string()),
        artwork_url: None,
        track_count: Some("0 músicas".to_string()),
    })
}

pub async fn add_track_to_playlist(
    session: &AuthSession,
    playlist_id: &str,
    video_id: &str,
) -> Result<(), String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse/edit_playlist?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    // InnerTube edit_playlist requer o ID limpo sem prefixo "VL"
    let clean_id = playlist_id.strip_prefix("VL").unwrap_or(playlist_id);

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "playlistId": clean_id,
        "actions": [
            {
                "action": "ACTION_ADD_VIDEO",
                "addedVideoId": video_id
            }
        ]
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao adicionar música: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da adição de música: {e}"))?;

    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} ao adicionar música: {text}"));
    }

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Resposta inválida ao adicionar música: {e}"))?;

    let res_status = json_val["status"].as_str().unwrap_or("");
    if !res_status.is_empty() && res_status != "STATUS_SUCCEEDED" && res_status != "STATUS_SUCCESS" {
        return Err(format!("Operação rejeitada pelo YouTube Music: {res_status}"));
    }

    Ok(())
}

pub async fn remove_track_from_playlist(
    session: &AuthSession,
    playlist_id: &str,
    video_id: &str,
    set_video_id: Option<&str>,
) -> Result<(), String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse/edit_playlist?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let clean_id = playlist_id.strip_prefix("VL").unwrap_or(playlist_id);

    // Se temos set_video_id, usamos ACTION_REMOVE_VIDEO (específico desta entrada na playlist)
    // Se falhar ou não tivermos set_video_id, tentamos ACTION_REMOVE_VIDEO_BY_VIDEO_ID
    let action = if let Some(svid) = set_video_id.filter(|s| !s.is_empty()) {
        json!({
            "action": "ACTION_REMOVE_VIDEO",
            "setVideoId": svid
        })
    } else {
        json!({
            "action": "ACTION_REMOVE_VIDEO_BY_VIDEO_ID",
            "removedVideoId": video_id
        })
    };

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "playlistId": clean_id,
        "actions": [action]
    });

    let resp = client
        .post(url)
        .headers(headers.clone())
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao remover música: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da remoção de música: {e}"))?;

    let api_failed = serde_json::from_str::<Value>(&text)
        .ok()
        .and_then(|v| v["status"].as_str().map(|s| s == "STATUS_FAILED"))
        .unwrap_or(false);

    if !status.is_success() || api_failed {
        // Se tentou com set_video_id e falhou, tenta o fallback por removedVideoId
        if set_video_id.is_some() {
            let fallback_payload = json!({
                "context": {
                    "client": {
                        "clientName": "WEB_REMIX",
                        "clientVersion": "1.20240401.01.00",
                        "hl": "pt",
                        "gl": "BR"
                    }
                },
                "playlistId": clean_id,
                "actions": [
                    {
                        "action": "ACTION_REMOVE_VIDEO_BY_VIDEO_ID",
                        "removedVideoId": video_id
                    }
                ]
            });

            if let Ok(fallback_resp) = client.post(url).headers(headers).json(&fallback_payload).send().await {
                if fallback_resp.status().is_success() {
                    let fb_text = fallback_resp.text().await.unwrap_or_default();
                    let fb_failed = serde_json::from_str::<Value>(&fb_text)
                        .ok()
                        .and_then(|v| v["status"].as_str().map(|s| s == "STATUS_FAILED"))
                        .unwrap_or(false);
                    if !fb_failed {
                        return Ok(());
                    }
                }
            }
        }
        return Err(format!("YouTube Music retornou erro (HTTP {status}) ao remover música: {text}"));
    }

    Ok(())
}

pub async fn edit_playlist_metadata(
    session: &AuthSession,
    playlist_id: &str,
    title: &str,
    description: Option<&str>,
) -> Result<(), String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse/edit_playlist?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let clean_id = playlist_id.strip_prefix("VL").unwrap_or(playlist_id);

    let mut actions = vec![
        json!({
            "action": "ACTION_SET_PLAYLIST_NAME",
            "playlistName": title.trim()
        })
    ];

    if let Some(desc) = description {
        actions.push(json!({
            "action": "ACTION_SET_PLAYLIST_DESCRIPTION",
            "playlistDescription": desc.trim()
        }));
    }

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "playlistId": clean_id,
        "actions": actions
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao editar metadados: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da edição de metadados: {e}"))?;

    let api_failed = serde_json::from_str::<Value>(&text)
        .ok()
        .and_then(|v| v["status"].as_str().map(|s| s == "STATUS_FAILED"))
        .unwrap_or(false);

    if !status.is_success() || api_failed {
        return Err(format!("YouTube Music retornou erro (HTTP {status}) ao editar playlist: {text}"));
    }

    Ok(())
}

fn extract_library_remove_feedback_token(val: &Value) -> Option<String> {
    match val {
        Value::Object(map) => {
            if let Some(toggle) = map.get("toggleButtonRenderer").or_else(|| map.get("toggleMenuServiceItemRenderer")) {
                let icon_type = toggle
                    .get("defaultIcon")
                    .and_then(|i| i.get("iconType"))
                    .and_then(|t| t.as_str())
                    .unwrap_or("");
                let toggled_icon_type = toggle
                    .get("toggledIcon")
                    .and_then(|i| i.get("iconType"))
                    .and_then(|t| t.as_str())
                    .unwrap_or("");
                let is_toggled = toggle.get("isToggled").and_then(|b| b.as_bool()).unwrap_or(false);

                if icon_type == "BOOKMARK" || icon_type == "LIBRARY_SAVED" {
                    if let Some(tok) = toggle["defaultServiceEndpoint"]["feedbackEndpoint"]["feedbackToken"].as_str() {
                        if !tok.is_empty() {
                            return Some(tok.to_string());
                        }
                    }
                }
                if (icon_type == "BOOKMARK_BORDER" || icon_type == "LIBRARY_ADD" || toggled_icon_type == "BOOKMARK" || toggled_icon_type == "LIBRARY_SAVED") && is_toggled {
                    if let Some(tok) = toggle["toggledServiceEndpoint"]["feedbackEndpoint"]["feedbackToken"].as_str() {
                        if !tok.is_empty() {
                            return Some(tok.to_string());
                        }
                    }
                }
            }
            for (k, v) in map {
                if k == "musicPlaylistShelfRenderer" {
                    continue;
                }
                if let Some(found) = extract_library_remove_feedback_token(v) {
                    return Some(found);
                }
            }
            None
        }
        Value::Array(arr) => {
            for v in arr {
                if let Some(found) = extract_library_remove_feedback_token(v) {
                    return Some(found);
                }
            }
            None
        }
        _ => None,
    }
}

pub async fn delete_playlist(
    session: &AuthSession,
    playlist_id: &str,
) -> Result<(), String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/playlist/delete?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let clean_id = playlist_id.strip_prefix("VL").unwrap_or(playlist_id);
    let context_obj = json!({
        "client": {
            "clientName": "WEB_REMIX",
            "clientVersion": "1.20240401.01.00",
            "hl": "pt",
            "gl": "BR"
        }
    });

    // 1. Tenta excluir a playlist diretamente (para playlists criadas pelo próprio usuário)
    let payload = json!({
        "context": context_obj,
        "playlistId": clean_id
    });

    let resp = client
        .post(url)
        .headers(headers.clone())
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao excluir playlist: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da exclusão: {e}"))?;

    if status.is_success() {
        return Ok(());
    }

    // 2. Fallback para playlists de terceiros/comunidade salvas na biblioteca do usuário:
    // No YouTube Music, playlists criadas por outros usuários (ex: amigos/canais) retornam 403 Forbidden
    // em `playlist/delete`, pois devem ser removidas da biblioteca via `like/removelike` (status INDIFFERENT).
    let removelike_url = "https://music.youtube.com/youtubei/v1/like/removelike?prettyPrint=false";
    for candidate_id in [clean_id, playlist_id] {
        let removelike_payload = json!({
            "context": context_obj,
            "target": {
                "playlistId": candidate_id
            }
        });

        if let Ok(rem_resp) = client
            .post(removelike_url)
            .headers(headers.clone())
            .json(&removelike_payload)
            .send()
            .await
        {
            if rem_resp.status().is_success() {
                return Ok(());
            }
        }
    }

    // 3. Fallback adicional via feedbackToken da página da playlist (caso a biblioteca use feedbackEndpoint)
    let browse_id = if playlist_id.starts_with("VL") || playlist_id.starts_with("FE") {
        playlist_id.to_string()
    } else {
        format!("VL{playlist_id}")
    };
    let browse_url = "https://music.youtube.com/youtubei/v1/browse?prettyPrint=false";
    let browse_payload = json!({
        "context": context_obj,
        "browseId": browse_id
    });

    if let Ok(b_resp) = client
        .post(browse_url)
        .headers(headers.clone())
        .json(&browse_payload)
        .send()
        .await
    {
        if b_resp.status().is_success() {
            if let Ok(b_json) = b_resp.json::<Value>().await {
                if let Some(token) = extract_library_remove_feedback_token(&b_json) {
                    let feedback_url = "https://music.youtube.com/youtubei/v1/feedback?prettyPrint=false";
                    let feedback_payload = json!({
                        "context": context_obj,
                        "feedbackTokens": [token]
                    });
                    if let Ok(fb_resp) = client
                        .post(feedback_url)
                        .headers(headers)
                        .json(&feedback_payload)
                        .send()
                        .await
                    {
                        if fb_resp.status().is_success() {
                            return Ok(());
                        }
                    }
                }
            }
        }
    }

    if status.as_u16() == 403 {
        return Err(
            "O YouTube Music recusou a operação (403 Permissão Negada). Verifique se sua conta está autenticada corretamente."
                .to_string(),
        );
    }

    Err(format!("YouTube Music retornou status {status} ao excluir playlist: {text}"))
}

pub async fn reorder_playlist_track(
    session: &AuthSession,
    playlist_id: &str,
    set_video_id: &str,
    successor_set_video_id: Option<&str>,
    predecessor_set_video_id: Option<&str>,
    was_adjacent_to_end: bool,
) -> Result<(), String> {
    if !session.is_authenticated {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    if set_video_id.trim().is_empty() {
        return Err("Esta faixa ainda não possui identificador de posição (setVideoId). Recarregue a playlist.".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/browse/edit_playlist?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");

    let clean_id = playlist_id.strip_prefix("VL").unwrap_or(playlist_id);

    let actions = if let Some(succ) = successor_set_video_id.filter(|s| !s.trim().is_empty()) {
        vec![json!({
            "action": "ACTION_MOVE_VIDEO_BEFORE",
            "setVideoId": set_video_id,
            "movedSetVideoIdSuccessor": succ
        })]
    } else if let Some(pred) = predecessor_set_video_id.filter(|s| !s.trim().is_empty()) {
        // Movendo para a última posição da playlist de forma 100% determinística via ACTION_MOVE_VIDEO_BEFORE:
        // Se já estava imediatamente antes do último item (was_adjacent_to_end), basta mover o último antes dele.
        // Caso contrário, posiciona antes do último e em seguida move o último para antes dele na mesma transação.
        if was_adjacent_to_end {
            vec![json!({
                "action": "ACTION_MOVE_VIDEO_BEFORE",
                "setVideoId": pred,
                "movedSetVideoIdSuccessor": set_video_id
            })]
        } else {
            vec![
                json!({
                    "action": "ACTION_MOVE_VIDEO_BEFORE",
                    "setVideoId": set_video_id,
                    "movedSetVideoIdSuccessor": pred
                }),
                json!({
                    "action": "ACTION_MOVE_VIDEO_BEFORE",
                    "setVideoId": pred,
                    "movedSetVideoIdSuccessor": set_video_id
                }),
            ]
        }
    } else {
        vec![json!({
            "action": "ACTION_MOVE_VIDEO_BEFORE",
            "setVideoId": set_video_id
        })]
    };

    let payload = json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "playlistId": clean_id,
        "actions": actions
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao reordenar música: {e}"))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| format!("Falha ao ler resposta da reordenação: {e}"))?;

    if !status.is_success() {
        return Err(format!("YouTube Music retornou status {status} ao reordenar playlist: {text}"));
    }

    let json_val: Value = serde_json::from_str(&text)
        .map_err(|e| format!("Resposta inválida ao reordenar música: {e}"))?;

    let res_status = json_val["status"].as_str().unwrap_or("");
    if !res_status.is_empty() && res_status != "STATUS_SUCCEEDED" && res_status != "STATUS_SUCCESS" {
        return Err(format!("Reordenação rejeitada pelo YouTube Music: {res_status}"));
    }

    Ok(())
}

/// Curte uma música no YouTube Music (adiciona à playlist VLLM - Músicas Curtidas)
pub async fn like_track(session: &AuthSession, video_id: &str) -> Result<(), String> {
    if !session.is_authenticated || session.cookie_header.is_empty() {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/like/like?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");
    let payload = serde_json::json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "target": {
            "videoId": video_id
        }
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao curtir música: {e}"))?;

    if resp.status().is_success() {
        Ok(())
    } else {
        Err(format!("YouTube Music retornou status {} ao curtir música", resp.status()))
    }
}

/// Remove a curtida de uma música no YouTube Music (status INDIFFERENT)
pub async fn unlike_track(session: &AuthSession, video_id: &str) -> Result<(), String> {
    if !session.is_authenticated || session.cookie_header.is_empty() {
        return Err("Usuário não autenticado no YouTube Music".to_string());
    }

    let client = &HTTP_CLIENT;
    let url = "https://music.youtube.com/youtubei/v1/like/removelike?prettyPrint=false";
    let headers = build_headers(session, "WEB_REMIX");
    let payload = serde_json::json!({
        "context": {
            "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": "1.20240401.01.00",
                "hl": "pt",
                "gl": "BR"
            }
        },
        "target": {
            "videoId": video_id
        }
    });

    let resp = client
        .post(url)
        .headers(headers)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Falha de conexão ao remover curtida da música: {e}"))?;

    if resp.status().is_success() {
        Ok(())
    } else {
        Err(format!("YouTube Music retornou status {} ao remover curtida", resp.status()))
    }
}

/// Verifica se o texto contém caracteres CJK (Kanji/Hanzi), Hiragana, Katakana ou Hangul.
pub fn contains_cjk_or_kana(text: &str) -> bool {
    text.chars().any(|c| {
        matches!(
            c as u32,
            0x3040..=0x309F // Hiragana
            | 0x30A0..=0x30FF // Katakana
            | 0x3400..=0x4DBF // CJK Extension A
            | 0x4E00..=0x9FFF // CJK Unified Ideographs
            | 0xAC00..=0xD7AF // Hangul Syllables
            | 0x1100..=0x11FF // Hangul Jamo
        )
    })
}

fn katakana_to_hiragana_char(c: char) -> char {
    let code = c as u32;
    if (0x30A1..=0x30F6).contains(&code) {
        char::from_u32(code - 0x60).unwrap_or(c)
    } else {
        c
    }
}

fn map_kana_digraph(a: char, b: char) -> Option<&'static str> {
    match (a, b) {
        ('き', 'ゃ') => Some("kya"), ('き', 'ゅ') => Some("kyu"), ('き', 'ょ') => Some("kyo"),
        ('ぎ', 'ゃ') => Some("gya"), ('ぎ', 'ゅ') => Some("gyu"), ('ぎ', 'ょ') => Some("gyo"),
        ('し', 'ゃ') => Some("sha"), ('し', 'ゅ') => Some("shu"), ('し', 'ょ') => Some("sho"), ('し', 'ぇ') => Some("she"),
        ('じ', 'ゃ') => Some("ja"),  ('じ', 'ゅ') => Some("ju"),  ('じ', 'ょ') => Some("jo"),  ('じ', 'ぇ') => Some("je"),
        ('ち', 'ゃ') => Some("cha"), ('ち', 'ゅ') => Some("chu"), ('ち', 'ょ') => Some("cho"), ('ち', 'ぇ') => Some("che"),
        ('ぢ', 'ゃ') => Some("ja"),  ('ぢ', 'ゅ') => Some("ju"),  ('ぢ', 'ょ') => Some("jo"),
        ('に', 'ゃ') => Some("nya"), ('に', 'ゅ') => Some("nyu"), ('に', 'ょ') => Some("nyo"),
        ('ひ', 'ゃ') => Some("hya"), ('ひ', 'ゅ') => Some("hyu"), ('ひ', 'ょ') => Some("hyo"),
        ('び', 'ゃ') => Some("bya"), ('び', 'ゅ') => Some("byu"), ('び', 'ょ') => Some("byo"),
        ('ぴ', 'ゃ') => Some("pya"), ('ぴ', 'ゅ') => Some("pyu"), ('ぴ', 'ょ') => Some("pyo"),
        ('み', 'ゃ') => Some("mya"), ('み', 'ゅ') => Some("myu"), ('み', 'ょ') => Some("myo"),
        ('り', 'ゃ') => Some("rya"), ('り', 'ゅ') => Some("ryu"), ('り', 'ょ') => Some("ryo"),
        // Combinações comuns em empréstimos Katakana (Vocaloid / J-Pop)
        ('ふ', 'ぁ') => Some("fa"),  ('ふ', 'ぃ') => Some("fi"),  ('ふ', 'ぇ') => Some("fe"),  ('ふ', 'ぉ') => Some("fo"),
        ('て', 'ぃ') => Some("ti"),  ('で', 'ぃ') => Some("di"),  ('と', 'ぅ') => Some("tu"),  ('ど', 'ぅ') => Some("du"),
        ('う', 'ぃ') => Some("wi"),  ('う', 'ぇ') => Some("we"),  ('う', 'ぉ') => Some("wo"),
        ('ゔ', 'ぁ') => Some("va"),  ('ゔ', 'ぃ') => Some("vi"),  ('ゔ', 'ぇ') => Some("ve"),  ('ゔ', 'ぉ') => Some("vo"),
        ('つ', 'ぁ') => Some("tsa"), ('つ', 'ぃ') => Some("tsi"), ('つ', 'ぇ') => Some("tse"), ('つ', 'ぉ') => Some("tso"),
        _ => None,
    }
}

fn map_kana_single(c: char) -> Option<&'static str> {
    match c {
        'あ' => Some("a"),  'い' => Some("i"),  'う' => Some("u"),  'え' => Some("e"),  'お' => Some("o"),
        'ぁ' => Some("a"),  'ぃ' => Some("i"),  'ぅ' => Some("u"),  'ぇ' => Some("e"),  'ぉ' => Some("o"),
        'か' => Some("ka"), 'き' => Some("ki"), 'く' => Some("ku"), 'け' => Some("ke"), 'こ' => Some("ko"),
        'が' => Some("ga"), 'ぎ' => Some("gi"), 'ぐ' => Some("gu"), 'げ' => Some("ge"), 'ご' => Some("go"),
        'さ' => Some("sa"), 'し' => Some("shi"),'す' => Some("su"), 'せ' => Some("se"), 'そ' => Some("so"),
        'ざ' => Some("za"), 'じ' => Some("ji"), 'ず' => Some("zu"), 'ぜ' => Some("ze"), 'ぞ' => Some("zo"),
        'た' => Some("ta"), 'ち' => Some("chi"),'つ' => Some("tsu"),'て' => Some("te"), 'と' => Some("to"),
        'だ' => Some("da"), 'ぢ' => Some("ji"), 'づ' => Some("zu"), 'で' => Some("de"), 'ど' => Some("do"),
        'な' => Some("na"), 'に' => Some("ni"), 'ぬ' => Some("nu"), 'ね' => Some("ne"), 'の' => Some("no"),
        'は' => Some("ha"), 'ひ' => Some("hi"), 'ふ' => Some("fu"), 'へ' => Some("he"), 'ほ' => Some("ho"),
        'ば' => Some("ba"), 'び' => Some("bi"), 'ぶ' => Some("bu"), 'べ' => Some("be"), 'ぼ' => Some("bo"),
        'ぱ' => Some("pa"), 'ぴ' => Some("pi"), 'ぷ' => Some("pu"), 'ぺ' => Some("pe"), 'ぽ' => Some("po"),
        'ま' => Some("ma"), 'み' => Some("mi"), 'む' => Some("mu"), 'め' => Some("me"), 'も' => Some("mo"),
        'や' => Some("ya"), 'ゆ' => Some("yu"), 'よ' => Some("yo"),
        'ゃ' => Some("ya"), 'ゅ' => Some("yu"), 'ょ' => Some("yo"),
        'ら' => Some("ra"), 'り' => Some("ri"), 'る' => Some("ru"), 'れ' => Some("re"), 'ろ' => Some("ro"),
        'わ' => Some("wa"), 'ゐ' => Some("wi"), 'ゑ' => Some("we"), 'を' => Some("wo"),
        'ゔ' => Some("vu"),
        'ん' => Some("n"),
        _ => None,
    }
}

/// Conversor puro em Rust (Hepburn Modificado) para Hiragana e Katakana — usado como fallback 100% offline.
pub fn kana_to_romaji(input: &str) -> String {
    let chars: Vec<char> = input.chars().map(katakana_to_hiragana_char).collect();
    let mut out = String::with_capacity(input.len() * 2);
    let mut i = 0;

    while i < chars.len() {
        let c = chars[i];

        // Sokuon (っ): dobra a consoante da próxima sílaba (ou 't' antes de 'ch')
        if c == 'っ' {
            if let Some(next_romaji) = if i + 2 < chars.len() {
                map_kana_digraph(chars[i + 1], chars[i + 2]).or_else(|| map_kana_single(chars[i + 1]))
            } else if i + 1 < chars.len() {
                map_kana_single(chars[i + 1])
            } else {
                None
            } {
                if next_romaji.starts_with("ch") {
                    out.push('t');
                } else if let Some(first) = next_romaji.chars().next() {
                    if first.is_ascii_alphabetic() && !"aeiou".contains(first) {
                        out.push(first);
                    }
                }
            }
            i += 1;
            continue;
        }

        // Chōonpu (ー): prolonga a vogal anterior
        if c == 'ー' {
            if let Some(last) = out.chars().last() {
                if "aeiou".contains(last) {
                    out.push(last);
                }
            }
            i += 1;
            continue;
        }

        // Dígrafos (yōon)
        if i + 1 < chars.len() {
            if let Some(digraph) = map_kana_digraph(c, chars[i + 1]) {
                out.push_str(digraph);
                i += 2;
                continue;
            }
        }

        // 'ん' seguido de vogal ou 'y' recebe apóstrofo Hepburn (ex: しんあい -> shin'ai)
        if c == 'ん' {
            out.push('n');
            if i + 1 < chars.len() {
                let next_str = if i + 2 < chars.len() {
                    map_kana_digraph(chars[i + 1], chars[i + 2]).or_else(|| map_kana_single(chars[i + 1]))
                } else {
                    map_kana_single(chars[i + 1])
                };
                if let Some(ns) = next_str {
                    if let Some(first) = ns.chars().next() {
                        if "aeiouy".contains(first) {
                            out.push('\'');
                        }
                    }
                }
            }
            i += 1;
            continue;
        }

        if let Some(syllable) = map_kana_single(c) {
            out.push_str(syllable);
        } else {
            out.push(c);
        }
        i += 1;
    }

    out
}

/// Converte sílabas Hangul coreanas (\u{AC00}..=\u{D7AF}) para Romanização Revisada do Coreano (offline).
pub fn hangul_char_to_romaji(c: char) -> Option<String> {
    let code = c as u32;
    if !(0xAC00..=0xD7A3).contains(&code) {
        return None;
    }
    const INITIALS: [&str; 19] = [
        "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t",
        "p", "h",
    ];
    const MEDIALS: [&str; 21] = [
        "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo",
        "we", "wi", "yu", "eu", "ui", "i",
    ];
    const FINALS: [&str; 28] = [
        "", "k", "k", "k", "n", "n", "n", "t", "l", "l", "l", "l", "l", "l", "l", "l", "m", "p",
        "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t",
    ];

    let idx = (code - 0xAC00) as usize;
    let initial = idx / (21 * 28);
    let medial = (idx % (21 * 28)) / 28;
    let final_c = idx % 28;
    Some(format!("{}{}{}", INITIALS[initial], MEDIALS[medial], FINALS[final_c]))
}

static JP_SEGMENTER: std::sync::OnceLock<Option<lindera::segmenter::Segmenter>> =
    std::sync::OnceLock::new();

fn get_jp_segmenter() -> Option<&'static lindera::segmenter::Segmenter> {
    JP_SEGMENTER
        .get_or_init(|| {
            let dict = lindera::dictionary::load_dictionary("embedded://ipadic").ok()?;
            Some(lindera::segmenter::Segmenter::new(
                lindera::mode::Mode::Normal,
                dict,
                None,
            ))
        })
        .as_ref()
}

fn is_hangul_char(c: char) -> bool {
    matches!(c as u32, 0xAC00..=0xD7A3)
}

fn normalize_cjk_punctuation(c: char) -> char {
    match c {
        '　' => ' ',
        '、' => ',',
        '。' => '.',
        '！' => '!',
        '？' => '?',
        '（' => '(',
        '）' => ')',
        '「' | '」' | '『' | '』' => '"',
        '〜' | '～' => '~',
        _ => c,
    }
}

fn normalize_punctuation_str(s: &str) -> String {
    s.chars().map(normalize_cjk_punctuation).collect()
}

fn is_kanji_char(c: char) -> bool {
    matches!(c as u32, 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xF900..=0xFAFF) || c == '々'
}

fn is_pure_kana_or_prolong(s: &str) -> bool {
    !s.is_empty()
        && s.chars().all(|c| {
            matches!(c as u32, 0x3040..=0x309F | 0x30A0..=0x30FF) || c == 'ー' || c == '・'
        })
}

/// Camada 1: Resolve furigana inline (ex: `宇宙(そら)`, `運命（さだめ）`, `私《あたし》`)
/// substituindo a sequência de kanji imediatamente anterior pela leitura explícita em kana.
fn preprocess_inline_furigana(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out: Vec<char> = Vec::with_capacity(chars.len());
    let mut i = 0;

    while i < chars.len() {
        let open = chars[i];
        let close = match open {
            '(' => Some(')'),
            '（' => Some('）'),
            '《' => Some('》'),
            '[' => Some(']'),
            _ => None,
        };

        if let Some(expected_close) = close {
            if let Some(end_rel) = chars[i + 1..].iter().position(|&c| c == expected_close) {
                let inner: String = chars[i + 1..i + 1 + end_rel].iter().collect();
                let inner_trim = inner.trim();
                let prev_is_kanji = out.last().copied().map(is_kanji_char).unwrap_or(false);
                if prev_is_kanji && is_pure_kana_or_prolong(inner_trim) {
                    // Remove apenas os kanjis imediatamente antes do furigana e substitui pela leitura real
                    while out.last().copied().map(is_kanji_char).unwrap_or(false) {
                        out.pop();
                    }
                    out.extend(inner_trim.chars());
                    i += end_rel + 2;
                    continue;
                }
            }
        }

        // Normaliza dígitos e letras ASCII full-width (Ａ-Ｚ, ａ-ｚ, ０-９)
        let code = open as u32;
        if (0xFF01..=0xFF5E).contains(&code) {
            if let Some(ascii) = char::from_u32(code - 0xFEE0) {
                out.push(ascii);
                i += 1;
                continue;
            }
        }

        out.push(open);
        i += 1;
    }

    out.into_iter().collect()
}

#[derive(Clone, Debug)]
struct MorphToken {
    surface: String,
    pos: String,
    pos_sub1: String,
    reading: String,
    pronunciation: String,
    force_attach_prev: bool,
    force_separate_prev: bool,
}

fn is_episode_prefix_surface(surface: &str, pos_sub1: &str) -> bool {
    if pos_sub1 == "数" {
        return true;
    }
    if surface.chars().all(|c| c.is_ascii_digit() || matches!(c, '一' | '二' | '三' | '四' | '五' | '六' | '七' | '八' | '九' | '十' | '百' | '千' | '零' | '〇')) {
        return true;
    }
    matches!(
        surface,
        "最新"
            | "最終"
            | "前"
            | "次"
            | "今"
            | "本"
            | "各"
            | "全"
            | "毎"
            | "番外"
            | "特別"
            | "予告"
            | "第"
            | "初"
            | "新"
    )
}

/// Camada 3: Aplica glossário de compostos modernos/musicais/Vocaloid e regras contextuais
/// (lookbehind/lookahead) sobre os tokens morfológicos do Lindera IPADIC.
fn refine_morph_tokens(tokens: Vec<MorphToken>) -> Vec<MorphToken> {
    // 3A. Fusão de n-gramas (2 tokens) que o IPADIC (anos 2000) divide ou lê incorretamente
    let mut merged: Vec<MorphToken> = Vec::with_capacity(tokens.len());
    let mut i = 0;

    while i < tokens.len() {
        if i + 1 < tokens.len() {
            let s0 = tokens[i].surface.as_str();
            let s1 = tokens[i + 1].surface.as_str();
            let bigram_override: Option<(&str, &str, &str)> = match (s0, s1) {
                ("最新", "話") => Some(("サイシンワ", "名詞", "一般")),
                ("最終", "話") => Some(("サイシュウワ", "名詞", "一般")),
                ("書き", "かけ") => Some(("カキカケ", "名詞", "一般")),
                ("初", "音") => Some(("ハツネ", "名詞", "固有名詞")),
                ("重", "音") => Some(("カサネ", "名詞", "固有名詞")),
                ("鏡", "音") => Some(("カガミネ", "名詞", "固有名詞")),
                ("巡", "音") => Some(("メグリネ", "名詞", "固有名詞")),
                ("音", "街") => Some(("オトマチ", "名詞", "固有名詞")),
                ("歌", "愛") => Some(("カアイ", "名詞", "固有名詞")),
                ("可", "不") => Some(("カフ", "名詞", "固有名詞")),
                ("花", "譜") => Some(("カフ", "名詞", "固有名詞")),
                ("裏", "命") => Some(("リメ", "名詞", "固有名詞")),
                ("星", "空") => Some(("ホシゾラ", "名詞", "一般")),
                ("青", "空") => Some(("アオゾラ", "名詞", "一般")),
                ("夜", "空") => Some(("ヨゾラ", "名詞", "一般")),
                ("歌", "声") => Some(("ウタゴエ", "名詞", "一般")),
                ("泣き", "声") => Some(("ナキゴエ", "名詞", "一般")),
                ("足", "音") => Some(("アシオト", "名詞", "一般")),
                ("心", "音") => Some(("シンオン", "名詞", "一般")),
                ("真っ", "赤") => Some(("マッカ", "名詞", "一般")),
                ("真っ", "白") => Some(("マッシロ", "名詞", "一般")),
                ("真っ", "黒") => Some(("マックロ", "名詞", "一般")),
                ("真っ", "青") => Some(("マッサオ", "名詞", "一般")),
                ("真っ", "暗") => Some(("マックラ", "名詞", "一般")),
                ("大", "人") => Some(("オトナ", "名詞", "一般")),
                ("何", "処") => Some(("ドコ", "名詞", "代名詞")),
                ("何", "故") => Some(("ナゼ", "副詞", "一般")),
                ("如", "何") => Some(("ドウ", "副詞", "一般")),
                ("貴", "方") => Some(("アナタ", "名詞", "代名詞")),
                ("日", "々") => Some(("ヒビ", "名詞", "一般")),
                ("人", "々") => Some(("ヒトビト", "名詞", "一般")),
                ("時", "々") => Some(("トキドキ", "副詞", "一般")),
                ("色", "々") => Some(("イロイロ", "名詞", "一般")),
                ("様", "々") => Some(("サマザマ", "名詞", "一般")),
                _ => None,
            };

            if let Some((kana, new_pos, new_sub1)) = bigram_override {
                merged.push(MorphToken {
                    surface: format!("{}{}", s0, s1),
                    pos: new_pos.to_string(),
                    pos_sub1: new_sub1.to_string(),
                    reading: kana.to_string(),
                    pronunciation: kana.to_string(),
                    force_attach_prev: false,
                    force_separate_prev: false,
                });
                i += 2;
                continue;
            }

            // "一"+"人" -> "ヒトリ" e "二"+"人" -> "フタリ" quando não precedido por outro número (ex: 十一人)
            let prev_is_num = merged
                .last()
                .map(|p| p.pos_sub1 == "数")
                .unwrap_or(false);
            if !prev_is_num && s1 == "人" && (s0 == "一" || s0 == "二") {
                let kana = if s0 == "一" { "ヒトリ" } else { "フタリ" };
                merged.push(MorphToken {
                    surface: format!("{}{}", s0, s1),
                    pos: "名詞".to_string(),
                    pos_sub1: "一般".to_string(),
                    reading: kana.to_string(),
                    pronunciation: kana.to_string(),
                    force_attach_prev: false,
                    force_separate_prev: false,
                });
                i += 2;
                continue;
            }
        }

        merged.push(tokens[i].clone());
        i += 1;
    }

    // 3B. Regras contextuais com lookbehind e lookahead
    let len = merged.len();
    for idx in 0..len {
        let prev_surface = if idx > 0 {
            merged[idx - 1].surface.clone()
        } else {
            String::new()
        };
        let prev_pos = if idx > 0 {
            merged[idx - 1].pos.clone()
        } else {
            String::new()
        };
        let prev_sub1 = if idx > 0 {
            merged[idx - 1].pos_sub1.clone()
        } else {
            String::new()
        };
        let next_surface = if idx + 1 < len {
            merged[idx + 1].surface.clone()
        } else {
            String::new()
        };

        let prev_surface = prev_surface.as_str();
        let prev_pos = prev_pos.as_str();
        let prev_sub1 = prev_sub1.as_str();
        let next_surface = next_surface.as_str();

        let tok = &mut merged[idx];

        // Regra produtiva de sufixo contador `話` (-wa): 最新話, 最終話, 第1話, 全話, 前話, 次話...
        if tok.surface == "話" && is_episode_prefix_surface(prev_surface, prev_sub1) {
            tok.reading = "ワ".to_string();
            tok.pronunciation = "ワ".to_string();
            tok.force_attach_prev = true;
            continue;
        }

        // Token composto único que o IPADIC tenha lido como forma jornalística/arcaica
        match tok.surface.as_str() {
            "最新話" => {
                tok.reading = "サイシンワ".to_string();
                tok.pronunciation = "サイシンワ".to_string();
            }
            "最終話" => {
                tok.reading = "サイシュウワ".to_string();
                tok.pronunciation = "サイシュウワ".to_string();
            }
            "明日" if tok.reading == "ミョウニチ" => {
                tok.reading = "アシタ".to_string();
                tok.pronunciation = "アシタ".to_string();
            }
            "昨日" if tok.reading == "サクジツ" => {
                tok.reading = "キノウ".to_string();
                tok.pronunciation = "キノウ".to_string();
            }
            "今日" if tok.reading == "コンニチ" && !matches!(next_surface, "的" | "性") => {
                tok.reading = "キョウ".to_string();
                tok.pronunciation = "キョウ".to_string();
            }
            "一人" if tok.reading == "イチニン" => {
                tok.reading = "ヒトリ".to_string();
                tok.pronunciation = "ヒトリ".to_string();
            }
            "二人" if tok.reading == "ニニン" => {
                tok.reading = "フタリ".to_string();
                tok.pronunciation = "フタリ".to_string();
            }
            "大人" if tok.reading == "ダイジン" => {
                tok.reading = "オトナ".to_string();
                tok.pronunciation = "オトナ".to_string();
            }
            "空" if tok.pos == "名詞"
                && tok.pos_sub1 != "接尾"
                && (tok.reading == "カラ" || tok.reading == "クウ")
                && !matches!(prev_surface, "真" | "中" | "架" | "航" | "防" | "上")
                && !next_surface.starts_with("っぽ")
                && next_surface != "に" =>
            {
                tok.reading = "ソラ".to_string();
                tok.pronunciation = "ソラ".to_string();
            }
            "風" if tok.pos == "名詞"
                && tok.pos_sub1 != "接尾"
                && tok.reading == "フウ"
                && !matches!(prev_surface, "の" | "な" | "そんな" | "こんな" | "どんな" | "同じ") =>
            {
                tok.reading = "カゼ".to_string();
                tok.pronunciation = "カゼ".to_string();
            }
            // Separa `だ` + conjunção (`だけど`, `だから`, `だのに`, `だって`) do substantivo anterior:
            // ex: 新米 + だ + けど -> `shinmai dakedo` (em vez de `shinmaida kedo`)
            "だ" if tok.pos == "助動詞"
                && prev_pos == "名詞"
                && matches!(
                    next_surface,
                    "けど" | "けれど" | "けれども" | "から" | "のに" | "って" | "し"
                ) =>
            {
                tok.force_separate_prev = true;
            }
            _ => {}
        }

        // Conjunções que acompanham `だ` (`dakedo`, `dakara`, `danoni`, `datte`) grudam em `だ`
        if prev_surface == "だ"
            && matches!(
                tok.surface.as_str(),
                "けど" | "けれど" | "けれども" | "から" | "のに" | "って" | "し"
            )
        {
            tok.force_attach_prev = true;
        }
    }

    merged
}

/// Romaniza uma linha japonesa/coreana 100% offline em Rust em 5 camadas:
/// 1) Pré-processamento de furigana inline e normalização full-width;
/// 2) Análise morfológica Viterbi (`lindera` IPADIC);
/// 3) Desambiguação contextual + glossário de compostos modernos/musicais/Vocaloid;
/// 4) Espaçamento natural baseado em POS + lookahead (conjugações, partículas e substantivos);
/// 5) Hepburn Modificado (sokuon e `n'` inter-token) + Romanização Revisada do Coreano (Hangul).
pub fn romanize_single_line_offline(line: &str) -> String {
    let trimmed = line.trim();
    if trimmed.is_empty() || !contains_cjk_or_kana(trimmed) {
        return String::new();
    }

    // Se a linha contém apenas Coreano Hangul (sem Japonês), converte sílaba a sílaba mantendo espaços originais
    let has_hangul = trimmed.chars().any(is_hangul_char);
    let has_jp = trimmed.chars().any(|c| {
        matches!(
            c as u32,
            0x3040..=0x30FF | 0x3400..=0x4DBF | 0x4E00..=0x9FFF
        )
    });

    if has_hangul && !has_jp {
        let mut out = String::with_capacity(trimmed.len() * 2);
        for ch in trimmed.chars() {
            if let Some(syl) = hangul_char_to_romaji(ch) {
                out.push_str(&syl);
            } else {
                out.push(normalize_cjk_punctuation(ch));
            }
        }
        let cleaned = out.split_whitespace().collect::<Vec<_>>().join(" ");
        return if cleaned == trimmed { String::new() } else { cleaned };
    }

    // Camada 1: Furigana inline e normalização full-width
    let prepared = preprocess_inline_furigana(trimmed);

    let Some(segmenter) = get_jp_segmenter() else {
        let fallback = kana_to_romaji(&prepared);
        return if fallback == trimmed { String::new() } else { fallback };
    };

    // Camada 2: Tokenização morfológica Viterbi (Lindera IPADIC)
    let Ok(mut raw_tokens) = segmenter.segment(std::borrow::Cow::Borrowed(&prepared)) else {
        let fallback = kana_to_romaji(&prepared);
        return if fallback == trimmed { String::new() } else { fallback };
    };

    let morph_tokens: Vec<MorphToken> = raw_tokens
        .iter_mut()
        .map(|token| {
            let surface = token.surface.as_ref().to_string();
            let details: Vec<String> = token.details().into_iter().map(|s| s.to_string()).collect();
            MorphToken {
                surface,
                pos: details.first().cloned().unwrap_or_default(),
                pos_sub1: details.get(1).cloned().unwrap_or_default(),
                reading: details.get(7).cloned().unwrap_or_else(|| "*".to_string()),
                pronunciation: details.get(8).cloned().unwrap_or_else(|| "*".to_string()),
                force_attach_prev: false,
                force_separate_prev: false,
            }
        })
        .collect();

    // Camada 3: Desambiguação contextual e compostos modernos
    let refined = refine_morph_tokens(morph_tokens);

    // Camadas 4 & 5: Espaçamento natural por POS + conversão Hepburn (sokuon e n' inter-token)
    let mut out = String::with_capacity(prepared.len() * 2);
    let mut prev_pos = String::new();
    let mut prev_surface = String::new();
    let mut prev_was_word = false;
    let mut prev_ended_with_n = false;
    let mut pending_sokuon = false;

    for tok in refined {
        let surface = tok.surface.as_str();
        let pos = tok.pos.as_str();
        let pos_sub1 = tok.pos_sub1.as_str();
        let reading = tok.reading.as_str();
        let pronunciation = tok.pronunciation.as_str();

        // Pontuação / espaços / símbolos (inclui pontuação ASCII após normalização full-width)
        let is_punct_or_space = pos == "記号"
            || surface.chars().all(|c| c.is_whitespace())
            || surface.chars().all(|c| {
                c.is_ascii_punctuation()
                    || matches!(c, '、' | '。' | '！' | '？' | '（' | '）' | '「' | '」' | '『' | '』' | '〜' | '～' | '・')
            });
        if is_punct_or_space {
            pending_sokuon = false;
            prev_ended_with_n = false;
            let norm = normalize_punctuation_str(surface);
            let norm_trim = norm.trim();
            if norm_trim.is_empty() {
                if !out.ends_with(' ') && !out.is_empty() {
                    out.push(' ');
                }
                prev_was_word = false;
            } else if norm_trim.chars().all(|c| matches!(c, ',' | '.' | '!' | '?' | ')' | ';' | ':' | '~')) {
                out.push_str(norm_trim);
                prev_was_word = true;
            } else if norm_trim.chars().all(|c| matches!(c, '(' | '"' | '\'')) {
                if prev_was_word && !out.ends_with(' ') && !out.ends_with('(') {
                    out.push(' ');
                }
                out.push_str(norm_trim);
                prev_was_word = false;
            } else {
                if prev_was_word && !out.ends_with(' ') {
                    out.push(' ');
                }
                out.push_str(norm_trim);
                prev_was_word = false;
            }
            prev_pos = pos.to_string();
            prev_surface = surface.to_string();
            continue;
        }

        // Seleciona a fonte kana/texto deste token antes de converter para Romaji
        let kana_source = if !contains_cjk_or_kana(surface) || surface.chars().any(is_hangul_char) {
            None
        } else if (pos == "助詞" || pos == "感動詞")
            && pronunciation != "*"
            && !pronunciation.is_empty()
        {
            Some(pronunciation)
        } else if reading != "*" && !reading.is_empty() {
            Some(reading)
        } else {
            Some(surface)
        };

        // Detecta sokuon isolado ("っ"/"ッ") ou no fim do token (ex: "弱くっ"+"て" -> "yowakutte", "ちっ"+"ぽけ" -> "chippoke")
        let mut ends_with_sokuon = false;
        let mut ends_with_moraic_n = false;
        let token_romaji = if let Some(ks) = kana_source {
            let trimmed_sokuon = ks.trim_end_matches(|c| c == 'っ' || c == 'ッ');
            if trimmed_sokuon.len() < ks.len() {
                ends_with_sokuon = true;
            }
            if trimmed_sokuon.is_empty() {
                pending_sokuon = true;
                continue;
            }
            ends_with_moraic_n = trimmed_sokuon.ends_with('ん') || trimmed_sokuon.ends_with('ン');
            kana_to_romaji(trimmed_sokuon)
        } else if !contains_cjk_or_kana(surface) {
            normalize_punctuation_str(surface)
        } else {
            surface
                .chars()
                .map(|c| hangul_char_to_romaji(c).unwrap_or_else(|| c.to_string()))
                .collect::<String>()
        };

        if token_romaji.is_empty() {
            if ends_with_sokuon {
                pending_sokuon = true;
            }
            continue;
        }

        // Camada 4: Regras de espaçamento natural para karaokê em japonês:
        // - Sokuon pendente (っ) e `force_attach_prev` grudam sempre no token anterior;
        // - `force_separate_prev` força separação (ex: 新米 + だ + けど -> `shinmai dakedo`);
        // - Auxiliares verbais (助動詞), sufixos (接尾), verbos/adjetivos auxiliares (動詞/形容詞 + 非自立)
        //   e conjunções verbais curtas (て/で/ば/たら/ながら/つつ após verbo/adjetivo/auxiliar) grudam;
        // - Substantivos não-independentes (名詞 + 非自立, ex: まま/こと/もの) e partículas (の/が/を/に) ficam separados!
        let is_verbal_conjunction = pos == "助詞"
            && pos_sub1 == "接続助詞"
            && matches!(
                surface,
                "て" | "で" | "ば" | "たら" | "たり" | "ちゃ" | "じゃ" | "つつ" | "ながら"
            )
            && matches!(prev_pos.as_str(), "動詞" | "形容詞" | "助動詞");

        let is_attached_verbal_aux = (pos == "動詞" || pos == "形容詞")
            && pos_sub1 == "非自立"
            && (matches!(prev_pos.as_str(), "動詞" | "形容詞" | "助動詞")
                || matches!(prev_surface.as_str(), "て" | "で"));

        let attach_to_previous = pending_sokuon
            || (!tok.force_separate_prev
                && prev_was_word
                && (tok.force_attach_prev
                    || pos == "助動詞"
                    || pos_sub1 == "接尾"
                    || is_verbal_conjunction
                    || is_attached_verbal_aux
                    || prev_pos == "接頭詞"));

        if prev_was_word
            && !attach_to_previous
            && !out.ends_with(' ')
            && !out.ends_with('(')
            && !out.ends_with('"')
            && !out.ends_with('-')
        {
            out.push(' ');
        } else if attach_to_previous && prev_ended_with_n && !pending_sokuon {
            // Apóstrofo Hepburn entre tokens anexados quando anterior termina em ん e próximo começa com vogal/y
            if let Some(first) = token_romaji.chars().next() {
                if "aeiouy".contains(first) {
                    out.push('\'');
                }
            }
        }

        if pending_sokuon {
            if token_romaji.starts_with("ch") {
                out.push('t');
            } else if let Some(first) = token_romaji.chars().next() {
                if first.is_ascii_alphabetic() && !"aeiou".contains(first) {
                    out.push(first);
                }
            }
            pending_sokuon = false;
        }

        out.push_str(&token_romaji);
        if ends_with_sokuon {
            pending_sokuon = true;
        }
        prev_ended_with_n = ends_with_moraic_n && !ends_with_sokuon;
        prev_was_word = true;
        prev_pos = pos.to_string();
        prev_surface = surface.to_string();
    }

    let cleaned = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if cleaned == trimmed {
        String::new()
    } else {
        cleaned
    }
}

/// Romaniza linhas de letras contendo Kanji/Hiragana/Katakana/Hangul para Romaji 100% offline em Rust (Item 3.2).
/// Zero requisições de rede, zero rate limit, inicialização preguiçosa via OnceLock e resposta em ~1ms.
pub fn romanize_lyrics_lines(lines: Vec<String>) -> Result<Vec<String>, String> {
    if lines.is_empty() {
        return Ok(Vec::new());
    }

    let result = lines
        .into_iter()
        .map(|line| romanize_single_line_offline(&line))
        .collect();

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::load_saved_google_session;

    #[test]
    fn test_extract_continuation_token_command() {
        let json_data = json!({
            "contents": {
                "musicPlaylistShelfRenderer": {
                    "continuations": [
                        {
                            "nextContinuationData": {
                                "continuation": "token_abc_123"
                            }
                        }
                    ]
                }
            }
        });

        assert_eq!(extract_continuation_token(&json_data), Some("token_abc_123".to_string()));
    }

    #[test]
    fn test_extract_continuation_token_continuation_command() {
        let json_data = json!({
            "sectionListContinuation": {
                "continuations": [
                    {
                        "continuationCommand": {
                            "token": "token_xyz_456"
                        }
                    }
                ]
            }
        });

        assert_eq!(extract_continuation_token(&json_data), Some("token_xyz_456".to_string()));
    }

    #[test]
    fn test_extract_continuation_token_none() {
        let json_data = json!({
            "contents": {
                "musicPlaylistShelfRenderer": {
                    "contents": []
                }
            }
        });

        assert_eq!(extract_continuation_token(&json_data), None);
    }

    #[test]
    fn test_extract_continuation_token_item_renderer_priority() {
        let json_data = json!({
            "contents": {
                "twoColumnBrowseResultsRenderer": {
                    "tabs": [{
                        "tabRenderer": {
                            "content": {
                                "sectionListRenderer": {
                                    "contents": [{
                                        "musicPlaylistShelfRenderer": {
                                            "contents": [
                                                {"musicResponsiveListItemRenderer": {}},
                                                {
                                                    "continuationItemRenderer": {
                                                        "continuationEndpoint": {
                                                            "continuationCommand": {
                                                                "token": "token_playlist_shelf_789"
                                                            }
                                                        }
                                                    }
                                                }
                                            ]
                                        }
                                    }],
                                    "continuations": [{
                                        "nextContinuationData": {
                                            "continuation": "token_wrong_section_carousel"
                                        }
                                    }]
                                }
                            }
                        }
                    }]
                }
            }
        });

        assert_eq!(
            extract_continuation_token(&json_data),
            Some("token_playlist_shelf_789".to_string())
        );
    }

    #[test]
    fn test_extract_continuation_token_continuation_contents() {
        let json_data = json!({
            "continuationContents": {
                "musicPlaylistShelfContinuation": {
                    "continuations": [
                        {
                            "nextContinuationData": {
                                "continuation": "next_page_token_999"
                            }
                        }
                    ]
                }
            }
        });

        assert_eq!(
            extract_continuation_token(&json_data),
            Some("next_page_token_999".to_string())
        );
    }

    #[test]
    fn test_extract_artist_browse_id_from_search() {
        let json_data = json!({
            "contents": {
                "tabbedSearchResultsRenderer": {
                    "tabs": [{
                        "tabRenderer": {
                            "content": {
                                "sectionListRenderer": {
                                    "contents": [{
                                        "musicCardShelfRenderer": {
                                            "title": {
                                                "runs": [{
                                                    "text": "HOYO-MiX",
                                                    "navigationEndpoint": {
                                                        "browseEndpoint": {
                                                            "browseId": "UCJ4yjqc1XuGgiE35NsSSkYA"
                                                        }
                                                    }
                                                }]
                                            }
                                        }
                                    }]
                                }
                            }
                        }
                    }]
                }
            }
        });

        assert_eq!(
            extract_artist_browse_id_from_search(&json_data, "HOYO-MiX"),
            Some("UCJ4yjqc1XuGgiE35NsSSkYA".to_string())
        );
    }

    #[tokio::test]
    async fn test_fetch_liked() {
        let session = load_saved_google_session().unwrap_or_default();
        if session.is_authenticated {
            assert!(
                session.cookie_header.len() < 8192,
                "Cabeçalho de cookies não deve exceder 8KB para evitar HTTP 413 (tamanho atual: {})",
                session.cookie_header.len()
            );

            let res = get_playlist_tracks(&session, "VLLM").await;
            assert!(res.is_ok(), "Falha ao carregar faixas de VLLM: {:?}", res.err());
            let tracks = res.unwrap();
            assert!(!tracks.is_empty(), "Deveria ter retornado faixas da playlist curtidas");

            let playlists_res = get_user_playlists(&session).await;
            assert!(playlists_res.is_ok(), "Falha ao buscar playlists: {:?}", playlists_res.err());
        }
    }

    #[test]
    fn test_extract_stream_info_prefers_720p_avc1_video_and_muxed_fallback() {
        let player_json = serde_json::json!({
            "playabilityStatus": { "status": "OK" },
            "videoDetails": {
                "title": "Test Video",
                "author": "Test Artist",
                "lengthSeconds": "215"
            },
            "streamingData": {
                "adaptiveFormats": [
                    {
                        "itag": 251,
                        "mimeType": "audio/webm; codecs=\"opus\"",
                        "bitrate": 160000,
                        "url": "https://example.googlevideo.com/audio251"
                    },
                    {
                        "itag": 399,
                        "mimeType": "video/mp4; codecs=\"av01.0.08M.08\"",
                        "bitrate": 1200000,
                        "width": 1920,
                        "height": 1080,
                        "url": "https://example.googlevideo.com/video_av01_1080"
                    },
                    {
                        "itag": 136,
                        "mimeType": "video/mp4; codecs=\"avc1.4d401f\"",
                        "bitrate": 900000,
                        "width": 1280,
                        "height": 720,
                        "url": "https://example.googlevideo.com/video_avc1_720"
                    },
                    {
                        "itag": 247,
                        "mimeType": "video/webm; codecs=\"vp9\"",
                        "bitrate": 950000,
                        "width": 1280,
                        "height": 720,
                        "url": "https://example.googlevideo.com/video_vp9_720"
                    }
                ]
            }
        });

        let info = extract_stream_info_from_player_json(&player_json, "abc12345678")
            .expect("deveria extrair StreamInfo");
        assert_eq!(info.stream_url, "https://example.googlevideo.com/audio251");
        assert_eq!(
            info.video_stream_url.as_deref(),
            Some("https://example.googlevideo.com/video_avc1_720")
        );
        assert_eq!(info.video_width, Some(1280));
        assert_eq!(info.video_height, Some(720));

        // Fallback para formats muxado quando não há adaptive video
        let muxed_only_json = serde_json::json!({
            "playabilityStatus": { "status": "OK" },
            "videoDetails": { "title": "Muxed", "author": "Artist" },
            "streamingData": {
                "adaptiveFormats": [
                    {
                        "itag": 140,
                        "mimeType": "audio/mp4; codecs=\"mp4a.40.2\"",
                        "bitrate": 128000,
                        "url": "https://example.googlevideo.com/audio140"
                    }
                ],
                "formats": [
                    {
                        "itag": 18,
                        "mimeType": "video/mp4; codecs=\"avc1.42001E, mp4a.40.2\"",
                        "width": 640,
                        "height": 360,
                        "url": "https://example.googlevideo.com/muxed18"
                    }
                ]
            }
        });

        let muxed_info = extract_stream_info_from_player_json(&muxed_only_json, "mux12345678")
            .expect("deveria extrair fallback muxado");
        assert_eq!(
            muxed_info.video_stream_url.as_deref(),
            Some("https://example.googlevideo.com/muxed18")
        );
        assert_eq!(muxed_info.video_width, Some(640));
        assert_eq!(muxed_info.video_height, Some(360));
    }

    #[test]
    fn test_extract_video_counterpart_atv_and_omv() {
        let next_atv = serde_json::json!({
            "contents": {
                "singleColumnMusicWatchNextResultsRenderer": {
                    "tabbedRenderer": {
                        "watchNextTabbedResultsRenderer": {
                            "tabs": [{
                                "tabRenderer": {
                                    "content": {
                                        "musicQueueRenderer": {
                                            "content": {
                                                "playlistPanelRenderer": {
                                                    "contents": [{
                                                        "playlistPanelVideoWrapperRenderer": {
                                                            "primaryRenderer": {
                                                                "playlistPanelVideoRenderer": {
                                                                    "videoId": "atv_song_01",
                                                                    "lengthText": { "runs": [{ "text": "3:32" }] },
                                                                    "navigationEndpoint": {
                                                                        "watchEndpoint": {
                                                                            "watchEndpointMusicSupportedConfigs": {
                                                                                "watchEndpointMusicConfig": {
                                                                                    "musicVideoType": "MUSIC_VIDEO_TYPE_ATV"
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            },
                                                            "counterpart": [{
                                                                "counterpartRenderer": {
                                                                    "playlistPanelVideoRenderer": {
                                                                        "videoId": "omv_clip_99",
                                                                        "lengthText": { "runs": [{ "text": "3:58" }] },
                                                                        "navigationEndpoint": {
                                                                            "watchEndpoint": {
                                                                                "watchEndpointMusicSupportedConfigs": {
                                                                                    "watchEndpointMusicConfig": {
                                                                                        "musicVideoType": "MUSIC_VIDEO_TYPE_OMV"
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }]
                                                        }
                                                    }]
                                                }
                                            }
                                        }
                                    }
                                }
                            }]
                        }
                    }
                }
            }
        });

        let info_from_atv = extract_video_counterpart_from_next_json(&next_atv, "atv_song_01");
        assert!(info_from_atv.has_distinct_counterpart);
        assert_eq!(info_from_atv.audio_video_id, "atv_song_01");
        assert_eq!(info_from_atv.music_video_id, "omv_clip_99");
        assert_eq!(info_from_atv.source_type, "ATV");
        assert_eq!(info_from_atv.audio_duration_seconds, Some(212));
        assert_eq!(info_from_atv.video_duration_seconds, Some(238));

        let info_from_omv = extract_video_counterpart_from_next_json(&next_atv, "omv_clip_99");
        assert!(info_from_omv.has_distinct_counterpart);
        assert_eq!(info_from_omv.audio_video_id, "atv_song_01");
        assert_eq!(info_from_omv.music_video_id, "omv_clip_99");
        assert_eq!(info_from_omv.source_type, "OMV");

        let next_no_counterpart = serde_json::json!({
            "contents": [{
                "playlistPanelVideoRenderer": {
                    "videoId": "solo_vid_77",
                    "lengthText": { "runs": [{ "text": "4:05" }] },
                    "navigationEndpoint": {
                        "watchEndpoint": {
                            "watchEndpointMusicSupportedConfigs": {
                                "watchEndpointMusicConfig": {
                                    "musicVideoType": "MUSIC_VIDEO_TYPE_UGC"
                                }
                            }
                        }
                    }
                }
            }]
        });

        let solo_info = extract_video_counterpart_from_next_json(&next_no_counterpart, "solo_vid_77");
        assert!(!solo_info.has_distinct_counterpart);
        assert_eq!(solo_info.audio_video_id, "solo_vid_77");
        assert_eq!(solo_info.music_video_id, "solo_vid_77");
        assert_eq!(solo_info.source_type, "UGC");
        assert_eq!(solo_info.video_duration_seconds, Some(245));
    }

    #[tokio::test]
    async fn test_get_video_counterpart_real() {
        if std::env::var("CI").is_ok() {
            return;
        }
        let session = AuthSession::default();
        // "Never Gonna Give You Up" (ATV: lYBUbBu4W08 -> OMV: dQw4w9WgXcQ)
        let atv_info = get_video_counterpart(&session, "lYBUbBu4W08", None, None)
            .await
            .unwrap();
        assert_eq!(atv_info.source_type, "ATV");
        assert!(atv_info.has_distinct_counterpart);
        assert_eq!(atv_info.audio_video_id, "lYBUbBu4W08");
        assert_ne!(atv_info.music_video_id, "lYBUbBu4W08");

        let omv_info = get_video_counterpart(&session, "dQw4w9WgXcQ", None, None)
            .await
            .unwrap();
        assert_eq!(omv_info.music_video_id, "dQw4w9WgXcQ");
    }

    #[tokio::test]
    async fn test_get_stream_info_real() {
        // IPs de data centers de CI (GitHub Actions/Azure) sofrem bloqueio anti-bot no YouTube
        if std::env::var("CI").is_ok() {
            return;
        }
        let session = AuthSession::default();
        let video_id = "LHYiwXI7YEs";
        let info = get_stream_info(&session, video_id).await.unwrap();
        assert!(info.is_some(), "Deveria obter stream_info válido");
        let stream = info.unwrap();
        assert!(!stream.stream_url.is_empty(), "stream_url não deve ser vazia");

        let dl_resp = DOWNLOAD_CLIENT
            .get(&stream.stream_url)
            .header("Range", "bytes=0-1000")
            .header("Accept-Encoding", "identity")
            .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36")
            .send()
            .await
            .unwrap();
        assert!(dl_resp.status().is_success() || dl_resp.status() == reqwest::StatusCode::PARTIAL_CONTENT);

        if let Some(video_url) = &stream.video_stream_url {
            let v_resp = DOWNLOAD_CLIENT
                .get(video_url)
                .header("Range", "bytes=0-1000")
                .header("Accept-Encoding", "identity")
                .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36")
                .send()
                .await
                .unwrap();
            assert!(v_resp.status().is_success() || v_resp.status() == reqwest::StatusCode::PARTIAL_CONTENT);
        }
    }

    #[test]
    fn test_kana_to_romaji_hepburn_rules() {
        assert!(contains_cjk_or_kana("月が綺麗ねと言われたい！"));
        assert!(!contains_cjk_or_kana("Never Gonna Give You Up"));
        assert_eq!(kana_to_romaji("はつねみく"), "hatsunemiku");
        assert_eq!(kana_to_romaji("ハツネミク"), "hatsunemiku");
        assert_eq!(kana_to_romaji("きゃしゃちゃ"), "kyashacha");
        assert_eq!(kana_to_romaji("まってマッチ"), "mattematchi");
        assert_eq!(kana_to_romaji("ミクー"), "mikuu");
        assert_eq!(kana_to_romaji("しんあい"), "shin'ai");
    }

    #[test]
    fn test_romanize_lyrics_lines_offline_kanji_and_hangul() {
        let res = romanize_lyrics_lines(vec![
            "月が綺麗ねと言われたい！".to_string(),
            "Hello world".to_string(),
            "君はできない子".to_string(),
            "初音ミク".to_string(),
            "강강술래".to_string(),
            "こんにちは世界".to_string(),
            "弱くって".to_string(),
        ])
        .unwrap();
        assert_eq!(res.len(), 7);
        assert!(res[1].is_empty(), "Linhas puramente latinas não devem gerar sub-linha");

        let l0 = res[0].to_lowercase();
        let l2 = res[2].to_lowercase();
        let l3 = res[3].to_lowercase();
        let l4 = res[4].to_lowercase();
        let l5 = res[5].to_lowercase();
        let l6 = res[6].to_lowercase();

        assert!(
            l0.contains("tsuki") && l0.contains("kirei"),
            "Romaji inesperado linha 0: {}",
            res[0]
        );
        assert!(
            l2.contains("kimi") && l2.contains("dekinai"),
            "Romaji inesperado linha 2: {}",
            res[2]
        );
        assert!(
            l3.contains("hatsune") && l3.contains("miku"),
            "Romaji inesperado linha 3: {}",
            res[3]
        );
        assert!(
            l4.contains("ganggang"),
            "Romanização Hangul inesperada linha 4: {}",
            res[4]
        );
        assert!(
            l5.contains("konnichiwa") && l5.contains("sekai"),
            "Romaji inesperado linha 5 (interjeição): {}",
            res[5]
        );
        assert!(
            l6.contains("yowakutte"),
            "Sokuon entre tokens inesperado linha 6: {}",
            res[6]
        );
    }

    #[test]
    fn test_title_candidates_and_ytm_timed_lyrics_parser() {
        let cands = build_title_candidates("私、日常 - Dear Everyday (part. ChimaMachita) [Official MV]");
        assert_eq!(cands[0], "私、日常 - Dear Everyday");
        assert!(cands.contains(&"私、日常".to_string()));
        assert!(cands.contains(&"Dear Everyday".to_string()));

        let mock_ytm_timed = serde_json::json!({
            "contents": {
                "elementRenderer": {
                    "timedLyricsModel": {
                        "lyricsData": {
                            "timedLyricsData": [
                                { "lyricLine": "私 日常", "cueRange": { "startTimeMilliseconds": "8500" } },
                                { "lyricLine": "Ah ちっぽけなんです", "cueRange": { "startTimeMilliseconds": "15230" } },
                                { "lyricLine": "そこに居て", "cueRange": { "startTimeMilliseconds": "24000" } }
                            ]
                        }
                    }
                }
            }
        });
        let (lrc, plain) = extract_ytm_timed_lyrics_lrc(&mock_ytm_timed).unwrap();
        assert!(lrc.contains("[00:08.50]私 日常"));
        assert!(lrc.contains("[00:15.23]Ah ちっぽけなんです"));
        assert!(lrc.contains("[00:24.00]そこに居て"));
        assert!(plain.contains("私 日常"));
    }

    #[test]
    fn test_romaji_multilayer_compounds_spacing_and_furigana() {
        let lines = vec![
            "最新話がプロローグ".to_string(),
            "少しばかりの証拠を見つけて！".to_string(),
            "生きてゆくこの毎日に".to_string(),
            "新米だけど 必死に生きているから".to_string(),
            "推理させて 最後まで".to_string(),
            "わたしたちの書きかけの このミステリー".to_string(),
            "いつかあの星たちが煌めいたまま".to_string(),
            "宇宙(そら)と運命《さだめ》".to_string(),
            "最終話と第1話".to_string(),
        ];
        let out = romanize_lyrics_lines(lines).unwrap();

        assert_eq!(out[0], "saishinwa ga puroroogu");
        assert!(out[1].contains("mitsukete!"), "Espaçamento inesperado linha 1: {}", out[1]);
        assert!(out[2].contains("ikiteyuku"), "Espaçamento inesperado linha 2: {}", out[2]);
        assert!(
            out[3].contains("shinmai dakedo") && out[3].contains("ikiteiru"),
            "Espaçamento inesperado linha 3: {}",
            out[3]
        );
        assert!(out[4].contains("sasete"), "Espaçamento inesperado linha 4: {}", out[4]);
        assert!(out[5].contains("kakikake no"), "Espaçamento inesperado linha 5: {}", out[5]);
        assert!(out[6].contains("kirameita mama"), "Espaçamento inesperado linha 6: {}", out[6]);
        assert_eq!(out[7], "sora to sadame");
        assert!(
            out[8].contains("saishuuwa") && out[8].contains("wa"),
            "Sufixo contador 話 inesperado linha 8: {}",
            out[8]
        );
    }

    #[test]
    fn test_lrclib_scoring_rejects_mismatched_title_and_duration() {
        let cands = build_title_candidates("ミステリー - Mystery (part. KASANE TETO)");

        // Falso positivo: outra música com syncedLyrics não pode passar
        let wrong_song = serde_json::json!({
            "trackName": "Completely Different Song",
            "artistName": "Other Artist",
            "duration": 173.0,
            "syncedLyrics": "[00:10.00]Wrong lyrics"
        });
        assert!(score_lrclib_candidate(&wrong_song, &cands, "MIMI", Some(173.0)).is_none());

        // Duração muito divergente (> 35s) deve ser rejeitada
        let wrong_duration = serde_json::json!({
            "trackName": "Mystery",
            "artistName": "MIMI",
            "duration": 310.0,
            "syncedLyrics": "[00:10.00]Too long"
        });
        assert!(score_lrclib_candidate(&wrong_duration, &cands, "MIMI", Some(173.0)).is_none());

        // Match real deve passar com score alto
        let valid_song = serde_json::json!({
            "trackName": "ミステリー",
            "artistName": "MIMI feat. 重音テト",
            "duration": 174.0,
            "syncedLyrics": "[00:10.00]最新話がプロローグ\n[00:15.00]わたしたちの書きかけの このミステリー\n[00:22.00]新米だけど 必死に生きているから"
        });
        let scored = score_lrclib_candidate(&valid_song, &cands, "MIMI", Some(173.0));
        assert!(scored.is_some());
    }

    #[test]
    fn test_kugou_krc_decoder_roundtrip_and_invalid_header() {
        use std::io::Write;

        // 1. Rejeita header inválido
        assert!(decode_kugou_krc_to_lrc(b"notkrc_data").is_err());
        assert!(decode_kugou_krc_to_lrc(b"krc1").is_err());

        // 2. Roundtrip real: texto KRC -> Zlib -> XOR 16 bytes -> header "krc1" -> decode_kugou_krc_to_lrc
        let sample_krc = "[ar:MIMI]\n[ti:Mystery]\n[8500,2200]<0,400,0>最新<400,400,0>話<800,300,0>が<1100,1100,0>プロローグ\n[15230,3100]<0,1500,0>わたしたちの<1500,1600,0>ミステリー\n[24000,2800]<0,2800,0>推理させて 最後まで";

        let mut encoder = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::fast());
        encoder.write_all(sample_krc.as_bytes()).unwrap();
        let compressed = encoder.finish().unwrap();

        let mut raw_krc = Vec::with_capacity(4 + compressed.len());
        raw_krc.extend_from_slice(b"krc1");
        for (idx, &b) in compressed.iter().enumerate() {
            raw_krc.push(b ^ KUGOU_KRC_XOR_KEY[idx % KUGOU_KRC_XOR_KEY.len()]);
        }

        let decoded_lrc = decode_kugou_krc_to_lrc(&raw_krc).expect("KRC válido deve decodificar");
        assert!(decoded_lrc.contains("[00:08.50]最新話がプロローグ"));
        assert!(decoded_lrc.contains("[00:15.23]わたしたちのミステリー"));
        assert!(decoded_lrc.contains("[00:24.00]推理させて 最後まで"));
    }

    #[test]
    fn test_pure_music_track_filter_blocks_podcasts_shorts_and_long_compilations() {
        let mk = |id: &str, title: &str, dur: Option<u64>| Track {
            id: id.to_string(),
            title: title.to_string(),
            artist: "Artista".to_string(),
            album: None,
            artist_id: None,
            album_id: None,
            artwork_url: None,
            duration: None,
            duration_seconds: dur,
            set_video_id: None,
        };

        let tracks = vec![
            mk("ok1", "Mystery (part. KASANE TETO)", Some(173)),
            mk("ok2", "Bohemian Rhapsody", Some(355)),
            mk("ok3", "Faixa sem duração conhecida", None),
            mk("pod1", "Flow Podcast #412 - Entrevista", Some(4200)),
            mk("short1", "Teaser engraçado #shorts", Some(28)),
            mk("mix1", "Lofi Hip Hop 2 Hours Study With Me", Some(7200)),
            mk("long1", "Show Completo Ao Vivo 2025", Some(2400)),
            mk("clip1", "Vinheta curta", Some(20)),
        ];

        let filtered = filter_pure_music_tracks(tracks);
        let ids: Vec<&str> = filtered.iter().map(|t| t.id.as_str()).collect();
        assert_eq!(ids, vec!["ok1", "ok2", "ok3"]);
    }
}
