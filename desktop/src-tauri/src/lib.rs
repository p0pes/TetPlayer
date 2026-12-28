pub mod auth;
pub mod discord;
pub mod server;
pub mod stats;
pub mod ytm;

use auth::{
    clear_saved_google_session, load_saved_google_session, save_google_session, AuthSession,
    PublicAuthStatus, GOOGLE_AUTH_CACHE_KEY,
};
use stats::PlaybackStats;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State};
use ytm::{
    create_playlist as api_create_playlist, add_track_to_playlist as api_add_track_to_playlist,
    remove_track_from_playlist as api_remove_track_from_playlist,
    edit_playlist_metadata as api_edit_playlist_metadata, delete_playlist as api_delete_playlist,
    reorder_playlist_track as api_reorder_playlist_track, like_track as api_like_track, unlike_track as api_unlike_track,
    fetch_lyrics_with_duration, filter_pure_music_tracks, romanize_lyrics_lines, get_home_recommendations, get_playlist_tracks as fetch_playlist_tracks,
    get_radio_tracks as fetch_radio_tracks, get_stream_info as fetch_stream_info,
    get_video_counterpart as fetch_video_counterpart,
    get_user_playlists as fetch_user_playlists, get_user_albums as fetch_user_albums,
    get_album_details as fetch_album_details, search_album_by_name as fetch_search_album_by_name,
    search_albums as fetch_search_albums,
    get_artist_details as fetch_artist_details,
    search_music, Album, AlbumDetail, ArtistDetail, LyricsData, Playlist, StreamInfo, Track,
    VideoCounterpartInfo,
};

pub struct AppState {
    pub session: RwLock<Arc<AuthSession>>,
    pub active_downloads: Arc<Mutex<HashSet<String>>>,
}

impl AppState {
    fn read_session(&self) -> Arc<AuthSession> {
        self.session
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    fn write_session(&self, session: AuthSession) {
        let mut guard = self.session.write().unwrap_or_else(|e| e.into_inner());
        *guard = Arc::new(session);
    }
}

struct ActiveDownloadGuard {
    active_downloads: Arc<Mutex<HashSet<String>>>,
    video_id: String,
}

impl Drop for ActiveDownloadGuard {
    fn drop(&mut self) {
        let mut guard = self
            .active_downloads
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        guard.remove(&self.video_id);
    }
}

fn validate_video_id(id: &str) -> Result<&str, String> {
    if id.is_empty()
        || id.len() > 64
        || !id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err("Identificador de faixa inválido.".to_string());
    }
    Ok(id)
}

fn is_protected_cache_key(key: &str) -> bool {
    key == GOOGLE_AUTH_CACHE_KEY
}

fn parse_content_range_total(header_val: Option<&reqwest::header::HeaderValue>) -> Option<u64> {
    let raw = header_val?.to_str().ok()?;
    let total_part = raw.split('/').nth(1)?.trim();
    if total_part == "*" {
        return None;
    }
    total_part.parse::<u64>().ok()
}

static LOGIN_POLL_GEN: AtomicU64 = AtomicU64::new(0);
static MAIN_WINDOW_SHOWN: AtomicBool = AtomicBool::new(false);
static FULLSCREEN_ACTIVE: AtomicBool = AtomicBool::new(false);

#[cfg(target_os = "windows")]
struct SavedWindowFullscreenState {
    was_maximized: bool,
    style: isize,
    pos: (i32, i32),
    size: (u32, u32),
}

#[cfg(target_os = "windows")]
static SAVED_FULLSCREEN_STATE: OnceLock<Mutex<Option<SavedWindowFullscreenState>>> =
    OnceLock::new();

#[cfg(target_os = "windows")]
mod win_taskbar_fs {
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::HWND;

    #[repr(C)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }

    // CLSID_TaskbarList = {56FDF344-FD6D-11d0-958A-006097C9A090}
    const CLSID_TASKBAR_LIST: Guid = Guid {
        data1: 0x56FDF344,
        data2: 0xFD6D,
        data3: 0x11D0,
        data4: [0x95, 0x8A, 0x00, 0x60, 0x97, 0xC9, 0xA0, 0x90],
    };

    // IID_ITaskbarList2 = {602D4995-B13A-429b-A66E-1935E44F4317}
    const IID_ITASKBAR_LIST2: Guid = Guid {
        data1: 0x602D4995,
        data2: 0xB13A,
        data3: 0x429B,
        data4: [0xA6, 0x6E, 0x19, 0x35, 0xE4, 0x4F, 0x43, 0x17],
    };

    const CLSCTX_INPROC_SERVER: u32 = 0x1;
    const COINIT_APARTMENTTHREADED: u32 = 0x2;
    const RPC_E_CHANGED_MODE: i32 = 0x80010106u32 as i32;

    #[repr(C)]
    struct ITaskbarList2Vtbl {
        query_interface: unsafe extern "system" fn(*mut c_void, *const Guid, *mut *mut c_void) -> i32,
        add_ref: unsafe extern "system" fn(*mut c_void) -> u32,
        release: unsafe extern "system" fn(*mut c_void) -> u32,
        hr_init: unsafe extern "system" fn(*mut c_void) -> i32,
        add_tab: unsafe extern "system" fn(*mut c_void, HWND) -> i32,
        delete_tab: unsafe extern "system" fn(*mut c_void, HWND) -> i32,
        activate_tab: unsafe extern "system" fn(*mut c_void, HWND) -> i32,
        set_active_alt: unsafe extern "system" fn(*mut c_void, HWND) -> i32,
        mark_fullscreen_window: unsafe extern "system" fn(*mut c_void, HWND, i32) -> i32,
    }

    #[repr(C)]
    struct ITaskbarList2 {
        lp_vtbl: *const ITaskbarList2Vtbl,
    }

    #[link(name = "ole32")]
    unsafe extern "system" {
        fn CoInitializeEx(pv_reserved: *const c_void, dw_co_init: u32) -> i32;
        fn CoUninitialize();
        fn CoCreateInstance(
            rclsid: *const Guid,
            p_unk_outer: *mut c_void,
            dw_cls_context: u32,
            riid: *const Guid,
            ppv: *mut *mut c_void,
        ) -> i32;
    }

    /// Notifica explicitamente o Shell do Windows (`Explorer` / `Shell_TrayWnd`) via `ITaskbarList2::MarkFullscreenWindow`
    /// para ocultar a barra de tarefas atrás de janelas `decorations: false` + `transparent: true` (Item #06).
    pub fn mark_fullscreen(hwnd: HWND, fullscreen: bool) {
        if hwnd == (0 as HWND) {
            return;
        }
        unsafe {
            let hr_com = CoInitializeEx(std::ptr::null(), COINIT_APARTMENTTHREADED);
            let should_uninit = hr_com >= 0;
            if hr_com >= 0 || hr_com == RPC_E_CHANGED_MODE {
                let mut obj: *mut c_void = std::ptr::null_mut();
                let hr = CoCreateInstance(
                    &CLSID_TASKBAR_LIST,
                    std::ptr::null_mut(),
                    CLSCTX_INPROC_SERVER,
                    &IID_ITASKBAR_LIST2,
                    &mut obj,
                );
                if hr >= 0 && !obj.is_null() {
                    let iface = obj as *mut ITaskbarList2;
                    let vtbl = &*(*iface).lp_vtbl;
                    if (vtbl.hr_init)(obj) >= 0 {
                        let _ = (vtbl.mark_fullscreen_window)(
                            obj,
                            hwnd,
                            if fullscreen { 1 } else { 0 },
                        );
                    }
                    let _ = (vtbl.release)(obj);
                }
            }
            if should_uninit {
                CoUninitialize();
            }
        }
    }
}

#[tauri::command]
fn get_auth_status(state: State<'_, AppState>) -> PublicAuthStatus {
    let session = state.read_session();
    PublicAuthStatus::from(session.as_ref())
}

#[tauri::command]
async fn refresh_auth(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<PublicAuthStatus, String> {
    let mut session = tokio::task::spawn_blocking(load_saved_google_session)
        .await
        .map_err(|e| format!("Erro ao carregar sessão salva: {e}"))?
        .unwrap_or_default();
    if session.is_authenticated {
        let (name, email, avatar) = ytm::fetch_account_info(&session).await;
        if let Some(n) = name {
            session.user_name = Some(n);
        }
        if email.is_some() {
            session.email = email;
        }
        if avatar.is_some() {
            session.avatar_url = avatar;
        }
        let session_to_save = session.clone();
        let _ = tokio::task::spawn_blocking(move || save_google_session(&session_to_save)).await;
    }
    let public_status = PublicAuthStatus::from(&session);
    state.write_session(session);
    let _ = app.emit("auth-changed", &public_status);
    Ok(public_status)
}

#[tauri::command]
async fn start_google_login(app: tauri::AppHandle, _state: State<'_, AppState>) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("google_login") {
        let _ = win.show();
        let _ = win.set_focus();
        return Ok(());
    }

    let login_url = "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F";
    let parsed_url = tauri::WebviewUrl::External(
        login_url.parse().map_err(|e| format!("URL inválida: {e}"))?
    );

    let window = tauri::WebviewWindowBuilder::new(&app, "google_login", parsed_url)
        .title("Login com Conta Google — TetPlayer")
        .inner_size(520.0, 720.0)
        .min_inner_size(400.0, 500.0)
        .center()
        .resizable(true)
        .incognito(true)
        .visible(true)
        .build()
        .map_err(|e| format!("Falha ao criar janela de login do Google: {e}"))?;

    let _ = window.set_focus();

    let my_poll_gen = LOGIN_POLL_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut attempts = 0;
        let mut on_ytm_ticks = 0;
        while attempts < 750 && LOGIN_POLL_GEN.load(Ordering::SeqCst) == my_poll_gen {
            tokio::time::sleep(std::time::Duration::from_millis(800)).await;
            attempts += 1;
            if LOGIN_POLL_GEN.load(Ordering::SeqCst) != my_poll_gen {
                break;
            }

            let win = match app_handle.get_webview_window("google_login") {
                Some(w) => w,
                None => break, // Usuário fechou a janela de login
            };

            let current_url = win.url().map(|u| u.to_string()).unwrap_or_default();
            let is_on_ytm = current_url.contains("music.youtube.com")
                || (current_url.contains("youtube.com")
                    && !current_url.contains("accounts.google.com")
                    && !current_url.contains("accounts.youtube.com"));

            if is_on_ytm {
                on_ytm_ticks += 1;
            }

            let cookies_res = win.cookies();
            if let Ok(cookies) = cookies_res {
                let mut yt_cookies = std::collections::HashMap::new();
                let mut google_cookies = std::collections::HashMap::new();

                for c in cookies {
                    let name = c.name().to_string();
                    let val = c.value().to_string();
                    let domain = c.domain().unwrap_or("").to_lowercase();
                    if auth::is_relevant_youtube_cookie(&name) && auth::is_valid_cookie_val(&val) {
                        if domain.contains("youtube.com") {
                            yt_cookies.insert(name, val);
                        } else {
                            google_cookies.insert(name, val);
                        }
                    }
                }

                // Cookies do domínio YouTube tem precedência sobre cookies genéricos do Google
                let mut merged_cookies = google_cookies;
                for (k, v) in yt_cookies {
                    merged_cookies.insert(k, v);
                }

                let has_login_info = merged_cookies.contains_key("LOGIN_INFO");
                let has_sapisid = merged_cookies.contains_key("SAPISID")
                    || merged_cookies.contains_key("__Secure-3PAPISID");
                let has_psid = merged_cookies.contains_key("__Secure-3PSID")
                    || merged_cookies.contains_key("SID");

                if is_on_ytm && has_login_info && has_sapisid && has_psid {
                    let sapisid = merged_cookies
                        .get("SAPISID")
                        .or_else(|| merged_cookies.get("__Secure-3PAPISID"))
                        .cloned();

                    let cookie_header = merged_cookies
                        .iter()
                        .map(|(k, v)| format!("{k}={v}"))
                        .collect::<Vec<_>>()
                        .join("; ");

                    let mut session = AuthSession {
                        is_authenticated: true,
                        user_name: Some("Conta Google".to_string()),
                        email: None,
                        avatar_url: None,
                        cookie_header,
                        sapisid,
                        auth_user: Some("0".to_string()),
                        browser: "Conta Google".to_string(),
                        profile: "Sessão Integrada".to_string(),
                    };

                    let (name, email, avatar) = ytm::fetch_account_info(&session).await;
                    if LOGIN_POLL_GEN.load(Ordering::SeqCst) != my_poll_gen {
                        break;
                    }

                    if name.is_some() || email.is_some() || on_ytm_ticks >= 4 {
                        if let Some(n) = name {
                            session.user_name = Some(n);
                        }
                        session.email = email;
                        session.avatar_url = avatar;

                        let session_to_save = session.clone();
                        let _ = tokio::task::spawn_blocking(move || save_google_session(&session_to_save)).await;

                        let public_status = PublicAuthStatus::from(&session);
                        let app_state: State<AppState> = app_handle.state();
                        app_state.write_session(session);

                        let _ = app_handle.emit("auth-changed", &public_status);

                        let _ = win.close();
                        break;
                    }
                }
            }
        }
    });

    Ok(())
}

#[tauri::command]
async fn logout_google(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    LOGIN_POLL_GEN.fetch_add(1, Ordering::SeqCst);
    let _ = tokio::task::spawn_blocking(clear_saved_google_session).await;
    let empty = AuthSession::default();
    let public_empty = PublicAuthStatus::from(&empty);
    state.write_session(empty);
    let _ = app.emit("auth-changed", &public_empty);

    if let Some(win) = app.get_webview_window("google_login") {
        let _ = win.clear_all_browsing_data();
        let _ = win.close();
    }

    Ok(())
}

#[tauri::command]
async fn search_tracks(state: State<'_, AppState>, query: String) -> Result<Vec<Track>, String> {
    let session = state.read_session();
    search_music(&session, &query).await
}

#[tauri::command]
async fn get_quick_tracks(
    state: State<'_, AppState>,
    pure_music_only: Option<bool>,
) -> Result<Vec<Track>, String> {
    let session = state.read_session();
    let tracks = get_home_recommendations(&session).await?;
    if pure_music_only.unwrap_or(false) {
        Ok(filter_pure_music_tracks(tracks))
    } else {
        Ok(tracks)
    }
}

#[tauri::command]
async fn get_user_playlists(state: State<'_, AppState>) -> Result<Vec<Playlist>, String> {
    let session = state.read_session();
    fetch_user_playlists(&session).await
}

#[tauri::command]
async fn get_playlist_tracks(
    state: State<'_, AppState>,
    playlist_id: String,
) -> Result<Vec<Track>, String> {
    let session = state.read_session();
    fetch_playlist_tracks(&session, &playlist_id).await
}

#[tauri::command]
async fn create_playlist(
    state: State<'_, AppState>,
    title: String,
    description: Option<String>,
    privacy_status: Option<String>,
) -> Result<Playlist, String> {
    let session = state.read_session();
    api_create_playlist(&session, &title, description.as_deref(), privacy_status.as_deref()).await
}

#[tauri::command]
async fn add_track_to_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
    video_id: String,
) -> Result<(), String> {
    let session = state.read_session();
    api_add_track_to_playlist(&session, &playlist_id, &video_id).await
}

#[tauri::command]
async fn remove_track_from_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
    video_id: String,
    set_video_id: Option<String>,
) -> Result<(), String> {
    let session = state.read_session();
    api_remove_track_from_playlist(&session, &playlist_id, &video_id, set_video_id.as_deref()).await
}

#[tauri::command]
async fn edit_playlist_metadata(
    state: State<'_, AppState>,
    playlist_id: String,
    title: String,
    description: Option<String>,
) -> Result<(), String> {
    let session = state.read_session();
    api_edit_playlist_metadata(&session, &playlist_id, &title, description.as_deref()).await
}

#[tauri::command]
async fn delete_playlist(
    state: State<'_, AppState>,
    playlist_id: String,
) -> Result<(), String> {
    let session = state.read_session();
    api_delete_playlist(&session, &playlist_id).await
}

#[tauri::command]
async fn reorder_playlist_track(
    state: State<'_, AppState>,
    playlist_id: String,
    set_video_id: String,
    successor_set_video_id: Option<String>,
    predecessor_set_video_id: Option<String>,
    was_adjacent_to_end: bool,
) -> Result<(), String> {
    let session = state.read_session();
    api_reorder_playlist_track(
        &session,
        &playlist_id,
        &set_video_id,
        successor_set_video_id.as_deref(),
        predecessor_set_video_id.as_deref(),
        was_adjacent_to_end,
    )
    .await
}

#[tauri::command]
async fn like_track(
    state: State<'_, AppState>,
    video_id: String,
) -> Result<(), String> {
    let session = state.read_session();
    api_like_track(&session, &video_id).await
}

#[tauri::command]
async fn unlike_track(
    state: State<'_, AppState>,
    video_id: String,
) -> Result<(), String> {
    let session = state.read_session();
    api_unlike_track(&session, &video_id).await
}

#[tauri::command]
async fn get_user_albums(state: State<'_, AppState>) -> Result<Vec<Album>, String> {
    let session = state.read_session();
    fetch_user_albums(&session).await
}

#[tauri::command]
async fn get_album_details(
    state: State<'_, AppState>,
    browse_id: String,
) -> Result<AlbumDetail, String> {
    let session = state.read_session();
    fetch_album_details(&session, &browse_id).await
}

#[tauri::command]
async fn search_album_by_name(
    state: State<'_, AppState>,
    query: String,
) -> Result<Option<Album>, String> {
    let session = state.read_session();
    fetch_search_album_by_name(&session, &query).await
}

#[tauri::command]
async fn search_albums(
    state: State<'_, AppState>,
    query: String,
) -> Result<Vec<Album>, String> {
    let session = state.read_session();
    fetch_search_albums(&session, &query).await
}

#[tauri::command]
async fn get_artist_details(
    state: State<'_, AppState>,
    artist_id: Option<String>,
    artist_name: Option<String>,
) -> Result<ArtistDetail, String> {
    let session = state.read_session();
    fetch_artist_details(&session, artist_id.as_deref(), artist_name.as_deref()).await
}

#[tauri::command]
async fn get_radio_tracks(
    state: State<'_, AppState>,
    video_id: String,
    pure_music_only: Option<bool>,
) -> Result<Vec<Track>, String> {
    let session = state.read_session();
    let tracks = fetch_radio_tracks(&session, &video_id).await?;
    if pure_music_only.unwrap_or(false) {
        Ok(filter_pure_music_tracks(tracks))
    } else {
        Ok(tracks)
    }
}

#[tauri::command]
async fn get_stream_info(
    state: State<'_, AppState>,
    video_id: String,
) -> Result<Option<StreamInfo>, String> {
    let session = state.read_session();
    fetch_stream_info(&session, &video_id).await
}

#[tauri::command]
async fn get_video_counterpart(
    state: State<'_, AppState>,
    video_id: String,
    title: Option<String>,
    artist: Option<String>,
) -> Result<VideoCounterpartInfo, String> {
    let session = state.read_session();
    fetch_video_counterpart(&session, &video_id, title.as_deref(), artist.as_deref()).await
}

const LYRICS_SQLITE_CACHE_PREFIX: &str = "tetplayer_lyrics_v2_";
const LYRICS_CACHE_TTL_SECS: u64 = 30 * 24 * 60 * 60; // 30 dias

#[derive(serde::Serialize, serde::Deserialize)]
struct CachedLyricsEntry {
    data: LyricsData,
    cached_at: u64,
}

fn current_epoch_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[tauri::command]
async fn get_track_lyrics(
    state: State<'_, AppState>,
    title: String,
    artist: String,
    video_id: String,
    duration_seconds: Option<f64>,
    force_refresh: Option<bool>,
) -> Result<LyricsData, String> {
    let bypass_cache = force_refresh.unwrap_or(false);
    let valid_cache_key = if validate_video_id(&video_id).is_ok() {
        Some(format!("{LYRICS_SQLITE_CACHE_PREFIX}{video_id}"))
    } else {
        None
    };

    // 1. Consulta cache persistente SQLite (0ms, com TTL de 30 dias e ignorado quando force_refresh = true)
    if !bypass_cache {
        if let Some(ref key) = valid_cache_key {
            let key_clone = key.clone();
            if let Ok(Ok(Some(raw_json))) =
                tokio::task::spawn_blocking(move || stats::get_cache_entry(&key_clone)).await
            {
                let now = current_epoch_secs();
                let maybe_data = match serde_json::from_str::<CachedLyricsEntry>(&raw_json) {
                    Ok(entry) if now.saturating_sub(entry.cached_at) <= LYRICS_CACHE_TTL_SECS => {
                        Some(entry.data)
                    }
                    Ok(_) => None, // Cache expirado pelo TTL de 30 dias
                    Err(_) => serde_json::from_str::<LyricsData>(&raw_json).ok(),
                };
                if let Some(cached_data) = maybe_data {
                    if cached_data
                        .synced
                        .as_deref()
                        .map(|s| !s.trim().is_empty())
                        .unwrap_or(false)
                    {
                        return Ok(cached_data);
                    }
                }
            }
        }
    }

    let session = state.read_session();
    let fetched =
        fetch_lyrics_with_duration(&session, &title, &artist, &video_id, duration_seconds).await?;

    // 2. Persiste apenas letras sincronizadas reais (com timestamp para expiração/TTL)
    if let Some(key) = valid_cache_key {
        let has_synced = fetched
            .synced
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        if has_synced {
            let entry = CachedLyricsEntry {
                data: fetched.clone(),
                cached_at: current_epoch_secs(),
            };
            if let Ok(serialized) = serde_json::to_string(&entry) {
                let _ = tokio::task::spawn_blocking(move || {
                    let _ = stats::set_cache_entry(&key, &serialized);
                });
            }
        }
    }

    Ok(fetched)
}

#[tauri::command]
async fn romanize_lyrics(lines: Vec<String>) -> Result<Vec<String>, String> {
    tokio::task::spawn_blocking(move || romanize_lyrics_lines(lines))
        .await
        .map_err(|e| format!("Erro interno ao romanizar letras: {e}"))?
}

// Stats & Cache commands (SQLite — executados fora da Main Thread via spawn_blocking)
#[tauri::command]
async fn record_track_played(track: Track) -> Result<(), String> {
    tokio::task::spawn_blocking(move || {
        stats::record_track(
            &track.id,
            &track.title,
            &track.artist,
            track.album.as_deref(),
            track.duration_seconds,
            track.artwork_url.as_deref(),
        )
    })
    .await
    .map_err(|e| format!("Erro interno ao registrar faixa: {e}"))?
}

#[tauri::command]
async fn get_playback_stats(timeframe_days: Option<i64>) -> Result<PlaybackStats, String> {
    tokio::task::spawn_blocking(move || stats::query_stats(timeframe_days))
        .await
        .map_err(|e| format!("Erro interno ao consultar estatísticas: {e}"))?
}

#[tauri::command]
async fn clear_playback_stats() -> Result<(), String> {
    tokio::task::spawn_blocking(stats::clear_stats)
        .await
        .map_err(|e| format!("Erro interno ao limpar estatísticas: {e}"))?
}

#[tauri::command]
async fn save_to_db_cache(key: String, value: String) -> Result<(), String> {
    if is_protected_cache_key(&key) {
        return Err("Acesso negado à chave interna protegida.".to_string());
    }
    tokio::task::spawn_blocking(move || stats::set_cache_entry(&key, &value))
        .await
        .map_err(|e| format!("Erro interno ao salvar cache: {e}"))?
}

#[tauri::command]
async fn get_from_db_cache(key: String) -> Result<Option<String>, String> {
    if is_protected_cache_key(&key) {
        return Err("Acesso negado à chave interna protegida.".to_string());
    }
    tokio::task::spawn_blocking(move || stats::get_cache_entry(&key))
        .await
        .map_err(|e| format!("Erro interno ao ler cache: {e}"))?
}

#[tauri::command]
async fn delete_from_db_cache(key: String) -> Result<(), String> {
    if is_protected_cache_key(&key) {
        return Err("Acesso negado à chave interna protegida.".to_string());
    }
    tokio::task::spawn_blocking(move || stats::delete_cache_entry(&key))
        .await
        .map_err(|e| format!("Erro interno ao excluir cache: {e}"))?
}

#[tauri::command]
async fn clear_all_db_cache(preserved_keys: Option<Vec<String>>) -> Result<(), String> {
    let keys = preserved_keys.unwrap_or_default();
    tokio::task::spawn_blocking(move || stats::clear_all_cache_except(&keys))
        .await
        .map_err(|e| format!("Erro interno ao limpar cache: {e}"))?
}

#[tauri::command]
async fn get_app_storage_info() -> Result<serde_json::Value, String> {
    tokio::task::spawn_blocking(|| {
        let storage_dir = stats::get_app_storage_dir();
        let music_dir = storage_dir.join("music");
        let db_path = stats::get_db_path();

        let db_size = std::fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);

        Ok(serde_json::json!({
            "storageDir": storage_dir.to_string_lossy(),
            "musicDir": music_dir.to_string_lossy(),
            "dbPath": db_path.to_string_lossy(),
            "dbSizeBytes": db_size,
        }))
    })
    .await
    .map_err(|e| format!("Erro interno ao obter informações de armazenamento: {e}"))?
}

#[tauri::command]
fn open_app_storage_dir() -> Result<(), String> {
    let storage_dir = stats::get_app_storage_dir();
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&storage_dir)
            .spawn()
            .map_err(|e| format!("Falha ao abrir pasta de armazenamento: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = storage_dir;
    }
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DownloadProgressPayload {
    pub video_id: String,
    pub percent: u8,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub status: String,
}

#[tauri::command]
async fn download_track(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    track: Track,
) -> Result<stats::DownloadedTrack, String> {
    let video_id = validate_video_id(&track.id)?.to_string();

    {
        let mut active = state
            .active_downloads
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if !active.insert(video_id.clone()) {
            return Err("Download desta faixa já está em andamento.".to_string());
        }
    }
    let _active_guard = ActiveDownloadGuard {
        active_downloads: state.active_downloads.clone(),
        video_id: video_id.clone(),
    };

    let session = state.read_session();
    let stream_info = fetch_stream_info(&session, &video_id)
        .await?
        .ok_or_else(|| "Não foi possível obter fluxo de áudio direto para download offline desta faixa.".to_string())?;

    let stream_url = stream_info.stream_url;
    let mime_type = stream_info
        .mime_type
        .unwrap_or_else(|| "audio/webm; codecs=opus".to_string());

    let ext = if mime_type.contains("mp4") || mime_type.contains("m4a") || mime_type.contains("aac") {
        "m4a"
    } else {
        "opus"
    };

    let storage_dir = stats::get_app_storage_dir();
    let music_dir = storage_dir.join("music");
    let _ = tokio::fs::create_dir_all(&music_dir).await;
    let file_name = format!("{video_id}.{ext}");
    let dest_path = music_dir.join(&file_name);
    if dest_path.parent() != Some(music_dir.as_path()) {
        return Err("Caminho de destino inválido para download.".to_string());
    }
    let temp_path = music_dir.join(format!("{video_id}.{ext}.part"));

    let mut file = tokio::fs::File::create(&temp_path)
        .await
        .map_err(|e| format!("Falha ao criar arquivo temporário de áudio offline: {e}"))?;

    let mut downloaded_bytes: u64 = 0;
    let mut total_bytes: u64 = 0;
    let mut last_emitted_percent: u8 = 0;

    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            video_id: video_id.clone(),
            percent: 0,
            downloaded_bytes: 0,
            total_bytes: 0,
            status: "downloading".to_string(),
        },
    );

    use tokio::io::AsyncWriteExt;
    let stream_res: Result<(), String> = async {
        const MAX_RANGE_REQUESTS: usize = 128;
        for _ in 0..MAX_RANGE_REQUESTS {
            let range_header = format!("bytes={downloaded_bytes}-");
            let mut resp = ytm::DOWNLOAD_CLIENT
                .get(&stream_url)
                .header(reqwest::header::RANGE, range_header)
                .header(reqwest::header::ACCEPT_ENCODING, "identity")
                .header(
                    reqwest::header::USER_AGENT,
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36",
                )
                .send()
                .await
                .map_err(|e| format!("Falha ao conectar no stream de download: {e}"))?;

            let status = resp.status();
            if !status.is_success() && status != reqwest::StatusCode::PARTIAL_CONTENT {
                return Err(format!("Servidor de áudio retornou status {status}"));
            }

            if let Some(cr_total) = parse_content_range_total(resp.headers().get(reqwest::header::CONTENT_RANGE)) {
                total_bytes = cr_total;
            } else if total_bytes == 0 {
                if let Some(cl) = resp.content_length() {
                    total_bytes = downloaded_bytes.saturating_add(cl);
                }
            }

            let mut received_this_req: u64 = 0;
            while let Some(chunk) = resp
                .chunk()
                .await
                .map_err(|e| format!("Falha ao receber pedaço do áudio: {e}"))?
            {
                if chunk.is_empty() {
                    continue;
                }
                file.write_all(&chunk)
                    .await
                    .map_err(|e| format!("Falha ao gravar dados no disco: {e}"))?;

                let chunk_len = chunk.len() as u64;
                downloaded_bytes = downloaded_bytes.saturating_add(chunk_len);
                received_this_req = received_this_req.saturating_add(chunk_len);

                if total_bytes > 0 {
                    let percent = ((downloaded_bytes as f64 / total_bytes as f64) * 100.0).clamp(0.0, 100.0) as u8;
                    if percent >= last_emitted_percent.saturating_add(10) && percent < 100 {
                        last_emitted_percent = percent;
                        let _ = app.emit(
                            "download-progress",
                            DownloadProgressPayload {
                                video_id: video_id.clone(),
                                percent,
                                downloaded_bytes,
                                total_bytes,
                                status: "downloading".to_string(),
                            },
                        );
                    }
                }
            }

            // Se o servidor retornou 206 Partial Content com total conhecido ainda não atingido, busca o próximo range
            if status == reqwest::StatusCode::PARTIAL_CONTENT
                && total_bytes > 0
                && downloaded_bytes < total_bytes
                && received_this_req > 0
            {
                continue;
            }
            break;
        }

        if downloaded_bytes == 0 {
            return Err("Stream de áudio retornou 0 bytes.".to_string());
        }

        file.flush()
            .await
            .map_err(|e| format!("Falha ao sincronizar arquivo com disco: {e}"))?;
        Ok(())
    }
    .await;

    drop(file);

    if let Err(err) = stream_res {
        let _ = tokio::fs::remove_file(&temp_path).await;
        let _ = app.emit(
            "download-progress",
            DownloadProgressPayload {
                video_id: video_id.clone(),
                percent: 0,
                downloaded_bytes,
                total_bytes,
                status: "error".to_string(),
            },
        );
        return Err(err);
    }

    if let Err(e) = tokio::fs::rename(&temp_path, &dest_path).await {
        let _ = tokio::fs::remove_file(&temp_path).await;
        let _ = app.emit(
            "download-progress",
            DownloadProgressPayload {
                video_id: video_id.clone(),
                percent: 0,
                downloaded_bytes,
                total_bytes,
                status: "error".to_string(),
            },
        );
        return Err(format!("Falha ao finalizar arquivo offline no disco: {e}"));
    }

    // Remove extensões antigas conflitantes para evitar sombra em read_offline_track
    for other_ext in ["opus", "m4a", "webm"] {
        if other_ext != ext {
            let old_path = music_dir.join(format!("{video_id}.{other_ext}"));
            let _ = tokio::fs::remove_file(&old_path).await;
        }
    }

    let file_size_bytes = downloaded_bytes;

    let record = stats::DownloadedTrack {
        video_id: video_id.clone(),
        title: track.title,
        artist: track.artist,
        artwork_url: track.artwork_url,
        duration_seconds: track.duration_seconds,
        file_path: dest_path.to_string_lossy().to_string(),
        file_size_bytes,
        mime_type,
        downloaded_at: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs() as i64,
    };

    let record_to_save = record.clone();
    let save_res = tokio::task::spawn_blocking(move || stats::save_download_record(&record_to_save))
        .await
        .map_err(|e| format!("Erro interno ao salvar download no banco: {e}"))
        .and_then(|r| r);

    if let Err(err) = save_res {
        let _ = tokio::fs::remove_file(&dest_path).await;
        let _ = app.emit(
            "download-progress",
            DownloadProgressPayload {
                video_id: video_id.clone(),
                percent: 0,
                downloaded_bytes,
                total_bytes,
                status: "error".to_string(),
            },
        );
        return Err(err);
    }

    let _ = app.emit(
        "download-progress",
        DownloadProgressPayload {
            video_id,
            percent: 100,
            downloaded_bytes: file_size_bytes,
            total_bytes: if total_bytes > 0 { total_bytes } else { file_size_bytes },
            status: "completed".to_string(),
        },
    );

    Ok(record)
}

#[tauri::command]
async fn read_offline_track(video_id: String) -> Result<tauri::ipc::Response, String> {
    let valid_id = validate_video_id(&video_id)?.to_string();
    tokio::task::spawn_blocking(move || {
        let storage_dir = stats::get_app_storage_dir();
        let music_dir = storage_dir.join("music");

        if let Ok(Some(record)) = stats::get_download_by_id(&valid_id) {
            let path = std::path::PathBuf::from(&record.file_path);
            if path.parent() == Some(music_dir.as_path()) && path.exists() {
                let data = std::fs::read(&path).map_err(|e| format!("Falha ao ler faixa offline: {e}"))?;
                return Ok(tauri::ipc::Response::new(data));
            }
        }

        let candidates = [
            music_dir.join(format!("{valid_id}.opus")),
            music_dir.join(format!("{valid_id}.m4a")),
            music_dir.join(format!("{valid_id}.webm")),
        ];

        for path in &candidates {
            if path.parent() == Some(music_dir.as_path()) && path.exists() {
                let data = std::fs::read(path).map_err(|e| format!("Falha ao ler faixa offline: {e}"))?;
                return Ok(tauri::ipc::Response::new(data));
            }
        }

        Err(format!("Arquivo offline para a faixa '{valid_id}' não encontrado em disco."))
    })
    .await
    .map_err(|e| format!("Erro interno ao ler faixa offline: {e}"))?
}

#[tauri::command]
async fn is_track_downloaded(video_id: String) -> Result<bool, String> {
    let valid_id = validate_video_id(&video_id)?.to_string();
    tokio::task::spawn_blocking(move || {
        let storage_dir = stats::get_app_storage_dir();
        let music_dir = storage_dir.join("music");

        if let Ok(Some(record)) = stats::get_download_by_id(&valid_id) {
            let p = std::path::Path::new(&record.file_path);
            if p.parent() == Some(music_dir.as_path()) && p.exists() {
                return Ok(true);
            }
        }

        if music_dir.join(format!("{valid_id}.opus")).exists()
            || music_dir.join(format!("{valid_id}.m4a")).exists()
            || music_dir.join(format!("{valid_id}.webm")).exists()
        {
            return Ok(true);
        }
        Ok(false)
    })
    .await
    .map_err(|e| format!("Erro interno ao verificar download: {e}"))?
}

#[tauri::command]
async fn get_downloaded_tracks() -> Result<Vec<stats::DownloadedTrack>, String> {
    tokio::task::spawn_blocking(|| {
        let records = stats::get_all_downloads()?;
        let storage_dir = stats::get_app_storage_dir();
        let music_dir = storage_dir.join("music");

        let mut valid = Vec::with_capacity(records.len());
        for rec in records {
            if validate_video_id(&rec.video_id).is_err() {
                continue;
            }
            let rec_path = std::path::Path::new(&rec.file_path);
            let recorded_exists = rec_path.parent() == Some(music_dir.as_path()) && rec_path.exists();
            let fallback_exists = music_dir.join(format!("{}.opus", rec.video_id)).exists()
                || music_dir.join(format!("{}.m4a", rec.video_id)).exists()
                || music_dir.join(format!("{}.webm", rec.video_id)).exists();

            if recorded_exists || fallback_exists {
                valid.push(rec);
            } else {
                let _ = stats::delete_download_record(&rec.video_id);
            }
        }
        Ok(valid)
    })
    .await
    .map_err(|e| format!("Erro interno ao listar faixas baixadas: {e}"))?
}

#[tauri::command]
async fn delete_downloaded_track(video_id: String) -> Result<bool, String> {
    let valid_id = validate_video_id(&video_id)?.to_string();
    tokio::task::spawn_blocking(move || {
        let storage_dir = stats::get_app_storage_dir();
        let music_dir = storage_dir.join("music");

        if let Ok(Some(record)) = stats::get_download_by_id(&valid_id) {
            let p = std::path::Path::new(&record.file_path);
            if p.parent() == Some(music_dir.as_path()) && p.exists() {
                let _ = std::fs::remove_file(p);
            }
        }

        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.opus")));
        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.m4a")));
        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.webm")));
        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.opus.part")));
        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.m4a.part")));
        let _ = std::fs::remove_file(music_dir.join(format!("{valid_id}.webm.part")));

        stats::delete_download_record(&valid_id)
    })
    .await
    .map_err(|e| format!("Erro interno ao remover faixa offline: {e}"))?
}

// Window commands
#[tauri::command]
fn show_main_window(window: tauri::Window) {
    MAIN_WINDOW_SHOWN.store(true, Ordering::SeqCst);
    let _ = window.show();
    let _ = window.set_focus();
}

#[tauri::command]
fn minimize_window(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn hide_to_tray(window: tauri::Window) {
    MAIN_WINDOW_SHOWN.store(true, Ordering::SeqCst);
    exit_fullscreen_if_active(&window);
    cancel_peek_cursor_watcher();
    cancel_docked_cursor_watcher();
    cancel_drag_and_snap();
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.hide();
}

#[tauri::command]
fn toggle_maximize_window(window: tauri::Window) -> bool {
    if let Ok(is_maximized) = window.is_maximized() {
        if is_maximized {
            let _ = window.unmaximize();
            return false;
        } else {
            let _ = window.maximize();
            return true;
        }
    }
    let _ = window.maximize();
    true
}

#[tauri::command]
fn close_window(window: tauri::Window) {
    MAIN_WINDOW_SHOWN.store(true, Ordering::SeqCst);
    cancel_peek_cursor_watcher();
    cancel_docked_cursor_watcher();
    cancel_drag_and_snap();
    discord::shutdown_discord_presence();
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.close();
}

#[tauri::command]
fn is_window_maximized(window: tauri::Window) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn set_window_fullscreen(window: tauri::Window, fullscreen: bool) -> bool {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::Foundation::HWND;
        use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_STYLE, HWND_NOTOPMOST,
            HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER,
            SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, WS_CAPTION, WS_MAXIMIZE, WS_THICKFRAME,
        };

        let saved_store = SAVED_FULLSCREEN_STATE.get_or_init(|| Mutex::new(None));

        if fullscreen {
            if FULLSCREEN_ACTIVE.swap(true, Ordering::SeqCst) {
                if let Ok(hwnd) = window.hwnd() {
                    win_taskbar_fs::mark_fullscreen(hwnd.0 as HWND, true);
                }
                return true;
            }

            let was_maximized = window.is_maximized().unwrap_or(false);
            let saved_pos = window
                .outer_position()
                .map(|p| (p.x, p.y))
                .unwrap_or((100, 100));
            let saved_size = window
                .outer_size()
                .map(|s| (s.width.max(800), s.height.max(550)))
                .unwrap_or((1050, 720));
            let hwnd_opt = window.hwnd().ok().map(|h| h.0 as HWND);
            let saved_style = hwnd_opt
                .map(|h| unsafe { GetWindowLongPtrW(h, GWL_STYLE) })
                .unwrap_or(0);

            if let Ok(mut guard) = saved_store.lock() {
                *guard = Some(SavedWindowFullscreenState {
                    was_maximized,
                    style: saved_style,
                    pos: saved_pos,
                    size: saved_size,
                });
            }

            // 1. Limpa WS_MAXIMIZE / WS_CAPTION / WS_THICKFRAME com SWP_FRAMECHANGED ANTES de entrar em fullscreen
            //    e desativa cantos arredondados via DWM sem chamar unmaximize() (zero flicker).
            if let Some(hwnd_raw) = hwnd_opt {
                unsafe {
                    let corner_pref: u32 = 1; // DWMWCP_DONOTROUND
                    let _ = DwmSetWindowAttribute(
                        hwnd_raw,
                        33,
                        &corner_pref as *const _ as *const _,
                        std::mem::size_of::<u32>() as u32,
                    );

                    let clean_mask = !((WS_MAXIMIZE | WS_CAPTION | WS_THICKFRAME) as isize);
                    let next_style = saved_style & clean_mask;
                    if next_style != saved_style {
                        let _ = SetWindowLongPtrW(hwnd_raw, GWL_STYLE, next_style);
                        let _ = SetWindowPos(
                            hwnd_raw,
                            0 as HWND,
                            0,
                            0,
                            0,
                            0,
                            SWP_NOMOVE
                                | SWP_NOSIZE
                                | SWP_NOZORDER
                                | SWP_NOOWNERZORDER
                                | SWP_NOACTIVATE
                                | SWP_FRAMECHANGED,
                        );
                    }
                }
            }

            // 2. Ativa fullscreen Tauri e posiciona exatamente sobre 100% da área física do monitor
            let _ = window.set_fullscreen(true);

            if let Ok(Some(monitor)) = window.current_monitor() {
                let mon_pos = monitor.position();
                let mon_size = monitor.size();

                let _ = window.set_position(tauri::Position::Physical(
                    tauri::PhysicalPosition {
                        x: mon_pos.x,
                        y: mon_pos.y,
                    },
                ));
                let _ = window.set_size(tauri::Size::Physical(tauri::PhysicalSize {
                    width: mon_size.width,
                    height: mon_size.height,
                }));

                if let Some(hwnd_raw) = hwnd_opt {
                    unsafe {
                        let cur = GetWindowLongPtrW(hwnd_raw, GWL_STYLE);
                        let clean_mask = !((WS_MAXIMIZE | WS_CAPTION | WS_THICKFRAME) as isize);
                        if (cur & !clean_mask) != 0 {
                            let _ = SetWindowLongPtrW(hwnd_raw, GWL_STYLE, cur & clean_mask);
                        }
                        let _ = SetWindowPos(
                            hwnd_raw,
                            HWND_TOPMOST,
                            mon_pos.x,
                            mon_pos.y,
                            mon_size.width as i32,
                            mon_size.height as i32,
                            SWP_FRAMECHANGED | SWP_NOOWNERZORDER | SWP_SHOWWINDOW,
                        );
                    }
                }
            }

            let _ = window.set_always_on_top(true);
            if let Some(hwnd_raw) = hwnd_opt {
                win_taskbar_fs::mark_fullscreen(hwnd_raw, true);
            }
            let _ = window.set_focus();
            return true;
        } else {
            if !FULLSCREEN_ACTIVE.swap(false, Ordering::SeqCst)
                && !window.is_fullscreen().unwrap_or(false)
            {
                return false;
            }

            let hwnd_opt = window.hwnd().ok().map(|h| h.0 as HWND);
            if let Some(hwnd_raw) = hwnd_opt {
                win_taskbar_fs::mark_fullscreen(hwnd_raw, false);
            }

            let _ = window.set_always_on_top(false);
            let _ = window.set_fullscreen(false);

            let saved = saved_store.lock().ok().and_then(|mut g| g.take());

            if let Some(hwnd_raw) = hwnd_opt {
                unsafe {
                    if let Some(ref s) = saved {
                        if s.style != 0 {
                            let base_style = s.style & !(WS_MAXIMIZE as isize);
                            let _ = SetWindowLongPtrW(hwnd_raw, GWL_STYLE, base_style);
                        }
                    }
                    let _ = SetWindowPos(
                        hwnd_raw,
                        HWND_NOTOPMOST,
                        0,
                        0,
                        0,
                        0,
                        SWP_NOMOVE
                            | SWP_NOSIZE
                            | SWP_NOOWNERZORDER
                            | SWP_NOACTIVATE
                            | SWP_FRAMECHANGED,
                    );

                    let corner_pref: u32 = 2; // DWMWCP_ROUND
                    let _ = DwmSetWindowAttribute(
                        hwnd_raw,
                        33,
                        &corner_pref as *const _ as *const _,
                        std::mem::size_of::<u32>() as u32,
                    );
                }
            }

            if let Some(saved) = saved {
                if saved.was_maximized {
                    if !window.is_maximized().unwrap_or(false) {
                        let _ = window.maximize();
                    }
                } else {
                    let _ = window.set_size(tauri::Size::Physical(tauri::PhysicalSize {
                        width: saved.size.0,
                        height: saved.size.1,
                    }));
                    let _ = window.set_position(tauri::Position::Physical(
                        tauri::PhysicalPosition {
                            x: saved.pos.0,
                            y: saved.pos.1,
                        },
                    ));
                }
            }

            return false;
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = window.set_fullscreen(fullscreen);
        let actual = window.is_fullscreen().unwrap_or(fullscreen);
        FULLSCREEN_ACTIVE.store(actual, Ordering::SeqCst);
        actual
    }
}

fn exit_fullscreen_if_active(window: &tauri::Window) {
    if FULLSCREEN_ACTIVE.load(Ordering::SeqCst) {
        let _ = set_window_fullscreen(window.clone(), false);
    }
}

#[tauri::command]
fn is_window_fullscreen(window: tauri::Window) -> bool {
    FULLSCREEN_ACTIVE.load(Ordering::SeqCst) || window.is_fullscreen().unwrap_or(false)
}

#[tauri::command]
fn start_drag_window(window: tauri::Window) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::Foundation::POINT;
        use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;

        if window.is_maximized().unwrap_or(false) {
            let mut pt = POINT { x: 0, y: 0 };
            unsafe { GetCursorPos(&mut pt) };
            let monitor = window.current_monitor().ok().flatten();
            let scale_factor = monitor.as_ref().map(|m| m.scale_factor()).unwrap_or(1.0);

            let _ = window.unmaximize();

            if let Ok(size) = window.outer_size() {
                let win_w = size.width as i32;
                let offset_y = (15.0 * scale_factor).round() as i32;
                let mut target_x = pt.x - (win_w / 2);
                let mut target_y = pt.y - offset_y;

                if let Some(mon) = monitor.as_ref() {
                    let mon_pos = mon.position();
                    let mon_size = mon.size();
                    let min_x = mon_pos.x;
                    let max_x = (mon_pos.x + mon_size.width as i32 - win_w).max(min_x);
                    let min_y = mon_pos.y;
                    let max_y = (mon_pos.y + mon_size.height as i32 - size.height as i32).max(min_y);
                    target_x = target_x.clamp(min_x, max_x);
                    target_y = target_y.clamp(min_y, max_y);
                }

                let _ = window.set_position(tauri::Position::Physical(tauri::PhysicalPosition {
                    x: target_x,
                    y: target_y,
                }));
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        if window.is_maximized().unwrap_or(false) {
            let _ = window.unmaximize();
        }
    }

    window.start_dragging().map_err(|e| e.to_string())
}

#[cfg(target_os = "windows")]
fn is_system_cursor_showing() -> bool {
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetCursorInfo, CURSORINFO, CURSOR_SHOWING};
    unsafe {
        let mut ci: CURSORINFO = std::mem::zeroed();
        ci.cbSize = std::mem::size_of::<CURSORINFO>() as u32;
        if GetCursorInfo(&mut ci) != 0 {
            // Verifica tanto a flag CURSOR_SHOWING (ShowCursor(FALSE)) quanto hCursor nulo (SetCursor(NULL))
            (ci.flags & CURSOR_SHOWING) != 0 && !ci.hCursor.is_null()
        } else {
            true
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn is_system_cursor_showing() -> bool {
    true
}

#[cfg(target_os = "windows")]
fn configure_window_dwm_frame(window: &tauri::Window, mini_mode: bool) {
    use windows_sys::Win32::Graphics::Dwm::DwmSetWindowAttribute;

    let _ = window.set_shadow(!mini_mode);

    if let Ok(hwnd) = window.hwnd() {
        let hwnd_raw = hwnd.0 as windows_sys::Win32::Foundation::HWND;
        unsafe {
            // DWMWA_WINDOW_CORNER_PREFERENCE = 33 (1 = DWMWCP_DONOTROUND, 2 = DWMWCP_ROUND)
            let corner_pref: u32 = if mini_mode { 1 } else { 2 };
            let _ = DwmSetWindowAttribute(
                hwnd_raw,
                33,
                &corner_pref as *const _ as *const _,
                std::mem::size_of::<u32>() as u32,
            );

            // DWMWA_BORDER_COLOR = 34 (0xFFFFFFFE = DWMWA_COLOR_NONE, 0xFFFFFFFF = DWMWA_COLOR_DEFAULT)
            let border_color: u32 = if mini_mode { 0xFFFFFFFE } else { 0xFFFFFFFF };
            let _ = DwmSetWindowAttribute(
                hwnd_raw,
                34,
                &border_color as *const _ as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn configure_window_dwm_frame(window: &tauri::Window, mini_mode: bool) {
    let _ = window.set_shadow(!mini_mode);
}

#[cfg(target_os = "windows")]
fn atomic_set_window_rect(
    window: &tauri::Window,
    phys_x: i32,
    phys_y: i32,
    phys_w: i32,
    phys_h: i32,
    align_right_edge: Option<i32>,
) {
    use windows_sys::Win32::Foundation::RECT;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowRect, SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER,
    };

    if let Ok(hwnd) = window.hwnd() {
        let hwnd_raw = hwnd.0 as windows_sys::Win32::Foundation::HWND;
        let zero_hwnd = 0 as windows_sys::Win32::Foundation::HWND;
        unsafe {
            let _ = SetWindowPos(
                hwnd_raw,
                zero_hwnd,
                phys_x,
                phys_y,
                phys_w,
                phys_h,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );

            if let Some(right_edge) = align_right_edge {
                let mut rect = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if GetWindowRect(hwnd_raw, &mut rect) != 0 {
                    let actual_w = rect.right - rect.left;
                    let actual_h = rect.bottom - rect.top;
                    let corrected_x = right_edge - actual_w;
                    if corrected_x != rect.left {
                        let _ = SetWindowPos(
                            hwnd_raw,
                            zero_hwnd,
                            corrected_x,
                            phys_y,
                            actual_w,
                            actual_h,
                            SWP_NOZORDER | SWP_NOACTIVATE,
                        );
                    }
                }
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
fn atomic_set_window_rect(
    window: &tauri::Window,
    phys_x: i32,
    phys_y: i32,
    phys_w: i32,
    phys_h: i32,
    _align_right_edge: Option<i32>,
) {
    let _ = window.set_size(tauri::Size::Physical(tauri::PhysicalSize {
        width: phys_w.max(1) as u32,
        height: phys_h.max(1) as u32,
    }));
    let _ = window.set_position(tauri::Position::Physical(tauri::PhysicalPosition {
        x: phys_x,
        y: phys_y,
    }));
}

static PEEK_WATCHER_GEN: AtomicU64 = AtomicU64::new(0);
static DOCKED_WATCHER_GEN: AtomicU64 = AtomicU64::new(0);
static DRAG_SNAP_GEN: AtomicU64 = AtomicU64::new(0);

fn cancel_peek_cursor_watcher() {
    PEEK_WATCHER_GEN.fetch_add(1, Ordering::SeqCst);
}

fn cancel_docked_cursor_watcher() {
    DOCKED_WATCHER_GEN.fetch_add(1, Ordering::SeqCst);
}

fn cancel_drag_and_snap() {
    DRAG_SNAP_GEN.fetch_add(1, Ordering::SeqCst);
}

#[cfg(target_os = "windows")]
fn is_primary_mouse_button_down() -> bool {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SWAPBUTTON};
    unsafe {
        let vk = if GetSystemMetrics(SM_SWAPBUTTON) != 0 { 0x02 } else { 0x01 };
        (GetAsyncKeyState(vk) as u16 & 0x8000) != 0
    }
}

#[cfg(target_os = "windows")]
fn spawn_docked_cursor_watcher(window: tauri::Window, side: String, scale_factor: f64) {
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetWindowRect};

    let my_gen = DOCKED_WATCHER_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let Ok(hwnd) = window.hwnd() else { return };
    let hwnd_isize = hwnd.0 as isize;
    let tab_w_phys = (10.0 * scale_factor).round().max(1.0) as i32;
    let tab_h_phys = (64.0 * scale_factor).round().max(1.0) as i32;

    std::thread::spawn(move || {
        let mut was_ignoring = false;
        let mut was_in_tab = false;
        let mut dragging_tab = false;
        let mut first_tick = true;
        let mut last_pt: Option<(i32, i32)> = None;
        let mut idle_ticks: u32 = 0;

        while DOCKED_WATCHER_GEN.load(Ordering::SeqCst) == my_gen {
            if first_tick {
                first_tick = false;
            } else {
                // Backoff adaptativo quando o cursor está parado fora da alça (reduz acordes de CPU sem atrasar resposta)
                let sleep_ms = if idle_ticks > 25 {
                    80
                } else if idle_ticks > 10 {
                    40
                } else {
                    20
                };
                std::thread::sleep(std::time::Duration::from_millis(sleep_ms));
                if DOCKED_WATCHER_GEN.load(Ordering::SeqCst) != my_gen {
                    break;
                }
            }

            let is_showing = is_system_cursor_showing();
            let hwnd_raw = hwnd_isize as windows_sys::Win32::Foundation::HWND;
            let mut pt = POINT { x: 0, y: 0 };
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };

            let (win_valid, in_tab, lbutton_down) = unsafe {
                if GetWindowRect(hwnd_raw, &mut rect) == 0 {
                    (false, false, false)
                } else {
                    let got_cursor = GetCursorPos(&mut pt) != 0;
                    let lb = is_primary_mouse_button_down();
                    if !got_cursor {
                        (true, false, lb)
                    } else {
                        let tab_left = if side == "left" {
                            rect.left
                        } else {
                            rect.right - tab_w_phys
                        };
                        let tab_right = tab_left + tab_w_phys;
                        let tab_top = rect.top + ((rect.bottom - rect.top) - tab_h_phys) / 2;
                        let tab_bottom = tab_top + tab_h_phys;
                        let inside = pt.x >= tab_left
                            && pt.x <= tab_right
                            && pt.y >= tab_top
                            && pt.y <= tab_bottom;
                        (true, inside, lb)
                    }
                }
            };

            if !win_valid {
                break;
            }

            let cur_pos = (pt.x, pt.y);
            if in_tab || dragging_tab || last_pt != Some(cur_pos) {
                idle_ticks = 0;
                last_pt = Some(cur_pos);
            } else {
                idle_ticks = idle_ticks.saturating_add(1);
            }

            if !was_ignoring && in_tab && is_showing && lbutton_down {
                dragging_tab = true;
            } else if !lbutton_down {
                dragging_tab = false;
            }

            let should_ignore = !is_showing || (!in_tab && !dragging_tab);
            if should_ignore && !was_ignoring {
                let _ = window.set_ignore_cursor_events(true);
                was_ignoring = true;
            } else if !should_ignore && was_ignoring {
                let _ = window.set_ignore_cursor_events(false);
                was_ignoring = false;
            }

            let can_hover_now = is_showing && in_tab && !dragging_tab;
            if can_hover_now && !was_in_tab {
                let _ = window.emit("mini-player-tab-hover", ());
            } else if !can_hover_now && was_in_tab {
                let _ = window.emit("mini-player-tab-leave", ());
            }
            was_in_tab = can_hover_now;
        }

        // Apenas restaura click-through se nenhuma nova geração de watcher docado assumiu a janela
        if was_ignoring && DOCKED_WATCHER_GEN.load(Ordering::SeqCst) == my_gen {
            let _ = window.set_ignore_cursor_events(false);
        }
    });
}

#[cfg(not(target_os = "windows"))]
fn spawn_docked_cursor_watcher(_window: tauri::Window, _side: String, _scale_factor: f64) {}

#[cfg(target_os = "windows")]
fn spawn_peek_cursor_watcher(window: tauri::Window) {
    use windows_sys::Win32::Foundation::{POINT, RECT};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetWindowRect};

    let my_gen = PEEK_WATCHER_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let Ok(hwnd) = window.hwnd() else { return };
    let hwnd_isize = hwnd.0 as isize;

    std::thread::spawn(move || {
        let mut outside_ticks: u32 = 0;
        let mut dragging_from_inside = false;
        let mut total_ticks: u32 = 0;

        while PEEK_WATCHER_GEN.load(Ordering::SeqCst) == my_gen {
            std::thread::sleep(std::time::Duration::from_millis(30));
            if PEEK_WATCHER_GEN.load(Ordering::SeqCst) != my_gen {
                break;
            }
            total_ticks += 1;

            // Se o usuário voltou para um jogo que oculta o cursor enquanto a gaveta estava aberta, recolhe imediatamente
            if !is_system_cursor_showing() {
                let _ = window.emit("mini-player-auto-collapse", "outside-click");
                break;
            }

            let hwnd_raw = hwnd_isize as windows_sys::Win32::Foundation::HWND;
            let mut pt = POINT { x: 0, y: 0 };
            let mut rect = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };

            let (win_valid, inside, any_button_down, lbutton_down) = unsafe {
                if GetWindowRect(hwnd_raw, &mut rect) == 0 {
                    (false, false, false, false)
                } else if GetCursorPos(&mut pt) == 0 {
                    (true, true, false, false)
                } else {
                    let margin = 2;
                    let is_in = pt.x >= rect.left - margin
                        && pt.x <= rect.right + margin
                        && pt.y >= rect.top - margin
                        && pt.y <= rect.bottom + margin;
                    let primary = is_primary_mouse_button_down();
                    let lb = (GetAsyncKeyState(0x01) as u16 & 0x8000) != 0;
                    let rb = (GetAsyncKeyState(0x02) as u16 & 0x8000) != 0;
                    let mb = (GetAsyncKeyState(0x04) as u16 & 0x8000) != 0;
                    (true, is_in, lb || rb || mb, primary)
                }
            };

            if !win_valid {
                break;
            }

            if inside && lbutton_down {
                dragging_from_inside = true;
            } else if !lbutton_down {
                dragging_from_inside = false;
            }

            // 1) Se clicou em qualquer lugar da tela fora do Mini Player, recolhe IMEDIATAMENTE
            if !inside && any_button_down && !dragging_from_inside {
                let _ = window.emit("mini-player-auto-collapse", "outside-click");
                break;
            }

            // 2) Se tirou o mouse de cima do Mini Player, recolhe imediatamente (60ms de confirmação física)
            if inside {
                outside_ticks = 0;
            } else if !dragging_from_inside && total_ticks >= 3 {
                outside_ticks += 1;
                if outside_ticks >= 2 {
                    let _ = window.emit("mini-player-auto-collapse", "mouse-leave");
                    break;
                }
            }
        }
    });
}

#[cfg(not(target_os = "windows"))]
fn spawn_peek_cursor_watcher(_window: tauri::Window) {}

#[tauri::command]
fn set_mini_player_mode(window: tauri::Window, enabled: bool) -> Result<(), String> {
    cancel_peek_cursor_watcher();
    cancel_docked_cursor_watcher();
    cancel_drag_and_snap();
    let _ = window.set_ignore_cursor_events(false);
    if enabled {
        exit_fullscreen_if_active(&window);
        let _ = window.unmaximize();
        let _ = window.set_resizable(false);
        let _ = window.set_maximizable(false);
        let _ = window.set_always_on_top(true);
        let _ = window.set_min_size(None::<tauri::Size>);
        configure_window_dwm_frame(&window, true);
        let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: 304.0,
            height: 84.0,
        }));
    } else {
        configure_window_dwm_frame(&window, false);
        let _ = window.set_always_on_top(false);
        let _ = window.set_resizable(true);
        let _ = window.set_maximizable(true);
        let _ = window.set_size(tauri::Size::Logical(tauri::LogicalSize {
            width: 1050.0,
            height: 720.0,
        }));
        let _ = window.set_min_size(Some(tauri::Size::Logical(tauri::LogicalSize {
            width: 800.0,
            height: 550.0,
        })));
        if let Ok(Some(monitor)) = window.current_monitor() {
            let mon_pos = monitor.position();
            let mon_size = monitor.size();
            let scale = monitor.scale_factor();
            let target_w = (1050.0 * scale).round() as i32;
            let target_h = (720.0 * scale).round() as i32;
            if let Ok(win_pos) = window.outer_position() {
                let min_x = mon_pos.x;
                let max_x = (mon_pos.x + mon_size.width as i32 - target_w).max(min_x);
                let min_y = mon_pos.y;
                let max_y = (mon_pos.y + mon_size.height as i32 - target_h).max(min_y);
                let clamped_x = win_pos.x.clamp(min_x, max_x);
                let clamped_y = win_pos.y.clamp(min_y, max_y);
                if clamped_x != win_pos.x || clamped_y != win_pos.y {
                    let _ = window.set_position(tauri::Position::Physical(tauri::PhysicalPosition {
                        x: clamped_x,
                        y: clamped_y,
                    }));
                }
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn dock_mini_player(window: tauri::Window, side: String) -> Result<String, String> {
    cancel_peek_cursor_watcher();
    cancel_docked_cursor_watcher();
    cancel_drag_and_snap();
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.unmaximize();
    let _ = window.set_resizable(false);
    let _ = window.set_maximizable(false);
    let _ = window.set_min_size(None::<tauri::Size>);
    configure_window_dwm_frame(&window, true);

    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Nenhum monitor encontrado".to_string())?;

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let scale_factor = monitor.scale_factor();

    let win_pos = window.outer_position().unwrap_or(*mon_pos);
    let win_size = window
        .outer_size()
        .unwrap_or(tauri::PhysicalSize { width: 304, height: 84 });

    // Tamanho milimetricamente idêntico à alça visual (10px de largura por 64px de altura)
    // Sem área transparente invisível ou dead-zone que interfira em jogos ou cliques na tela
    let docked_w_phys = (10.0 * scale_factor).round() as i32;
    let docked_h_phys = (64.0 * scale_factor).round() as i32;
    let expanded_threshold_phys = (50.0 * scale_factor).round() as i32;

    let base_y_phys = if (win_size.width as i32) > expanded_threshold_phys {
        win_pos.y + ((win_size.height as i32) - docked_h_phys) / 2
    } else {
        win_pos.y
    };

    let min_y = mon_pos.y;
    let max_y = (mon_pos.y + (mon_size.height as i32) - docked_h_phys).max(min_y);
    let target_y = base_y_phys.clamp(min_y, max_y);

    if side == "left" {
        atomic_set_window_rect(
            &window,
            mon_pos.x,
            target_y,
            docked_w_phys,
            docked_h_phys,
            None,
        );
    } else {
        let mon_right = mon_pos.x + (mon_size.width as i32);
        atomic_set_window_rect(
            &window,
            mon_right - docked_w_phys,
            target_y,
            docked_w_phys,
            docked_h_phys,
            Some(mon_right),
        );
    }

    spawn_docked_cursor_watcher(window.clone(), side.clone(), scale_factor);
    let _ = window.emit("mini-player-docked", &side);
    Ok(side)
}

#[tauri::command]
fn peek_docked_mini_player(window: tauri::Window, side: String) -> Result<bool, String> {
    // Validação estrita ANTES de cancelar watchers ou alterar click-through:
    // se o cursor estiver oculto por jogo (Fortnite/COD), mantém a alça protegida e recusa abrir.
    if !is_system_cursor_showing() {
        return Ok(false);
    }

    cancel_docked_cursor_watcher();
    let _ = window.set_ignore_cursor_events(false);

    let _ = window.unmaximize();
    let _ = window.set_resizable(false);
    let _ = window.set_maximizable(false);
    let _ = window.set_min_size(None::<tauri::Size>);
    configure_window_dwm_frame(&window, true);

    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Nenhum monitor encontrado".to_string())?;

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let scale_factor = monitor.scale_factor();

    let win_pos = window.outer_position().unwrap_or(*mon_pos);
    let win_size = window
        .outer_size()
        .unwrap_or(tauri::PhysicalSize { width: 10, height: 64 });

    let full_w_phys = (304.0 * scale_factor).round() as i32;
    let full_h_phys = (84.0 * scale_factor).round() as i32;
    let collapsed_threshold_phys = (50.0 * scale_factor).round() as i32;

    let base_y_phys = if (win_size.width as i32) <= collapsed_threshold_phys {
        win_pos.y - (full_h_phys - (win_size.height as i32)) / 2
    } else {
        win_pos.y
    };

    let min_y = mon_pos.y;
    let max_y = (mon_pos.y + (mon_size.height as i32) - full_h_phys).max(min_y);
    let target_y = base_y_phys.clamp(min_y, max_y);

    if side == "left" {
        atomic_set_window_rect(&window, mon_pos.x, target_y, full_w_phys, full_h_phys, None);
    } else {
        let mon_right = mon_pos.x + (mon_size.width as i32);
        atomic_set_window_rect(
            &window,
            mon_right - full_w_phys,
            target_y,
            full_w_phys,
            full_h_phys,
            Some(mon_right),
        );
    }

    spawn_peek_cursor_watcher(window);
    Ok(true)
}

#[tauri::command]
fn undock_mini_player(window: tauri::Window, side: Option<String>) -> Result<(), String> {
    cancel_peek_cursor_watcher();
    cancel_docked_cursor_watcher();
    cancel_drag_and_snap();
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.unmaximize();
    let _ = window.set_resizable(false);
    let _ = window.set_maximizable(false);
    let _ = window.set_min_size(None::<tauri::Size>);
    configure_window_dwm_frame(&window, true);

    let monitor = window
        .current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "Nenhum monitor encontrado".to_string())?;

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let scale_factor = monitor.scale_factor();

    let win_pos = window.outer_position().unwrap_or(*mon_pos);
    let win_size = window
        .outer_size()
        .unwrap_or(tauri::PhysicalSize { width: 304, height: 84 });

    let full_w_phys = (304.0 * scale_factor).round() as i32;
    let full_h_phys = (84.0 * scale_factor).round() as i32;
    let offset_phys = (16.0 * scale_factor).round() as i32;
    let collapsed_threshold_phys = (100.0 * scale_factor).round() as i32;

    let side_str = side.as_deref().unwrap_or("left");

    let target_x = if side_str == "left" {
        mon_pos.x + offset_phys
    } else {
        mon_pos.x + (mon_size.width as i32) - full_w_phys - offset_phys
    };

    let base_y_phys = if (win_size.width as i32) <= collapsed_threshold_phys {
        win_pos.y - (full_h_phys - (win_size.height as i32)) / 2
    } else {
        win_pos.y
    };

    let min_y = mon_pos.y;
    let max_y = (mon_pos.y + (mon_size.height as i32) - full_h_phys).max(min_y);
    let target_y = base_y_phys.clamp(min_y, max_y);

    atomic_set_window_rect(&window, target_x, target_y, full_w_phys, full_h_phys, None);

    Ok(())
}

#[tauri::command]
fn check_and_snap_mini_player(window: tauri::Window) -> Result<Option<String>, String> {
    let _ = window.unmaximize();

    let monitor = match window.current_monitor() {
        Ok(Some(m)) => m,
        _ => return Ok(None),
    };

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let scale_factor = monitor.scale_factor();

    let mon_logical_pos = mon_pos.to_logical::<f64>(scale_factor);
    let mon_logical_size = mon_size.to_logical::<f64>(scale_factor);

    let win_pos = match window.outer_position() {
        Ok(p) => p.to_logical::<f64>(scale_factor),
        Err(_) => return Ok(None),
    };
    let win_size = match window.outer_size() {
        Ok(s) => s.to_logical::<f64>(scale_factor),
        Err(_) => return Ok(None),
    };

    // Margem ampla de snap magnético (100px lógicos)
    let threshold = 100.0;
    let mon_left = mon_logical_pos.x;
    let mon_right = mon_logical_pos.x + mon_logical_size.width;
    let win_left = win_pos.x;
    let win_right = win_pos.x + win_size.width;

    // Se o usuário soltou para a esquerda ou jogou além da borda esquerda
    if win_left <= mon_left + threshold {
        dock_mini_player(window, "left".to_string())?;
        return Ok(Some("left".to_string()));
    }
    // Se o usuário soltou para a direita ou jogou além da borda direita
    else if win_right >= mon_right - threshold || win_left >= mon_right - threshold {
        dock_mini_player(window, "right".to_string())?;
        return Ok(Some("right".to_string()));
    }
    // Caso contrário, clamp de segurança para impedir que a janela suma da tela
    else {
        let full_w = win_size.width;
        let full_h = win_size.height;
        let clamped_x = win_pos.x.clamp(mon_left, (mon_right - full_w).max(mon_left));
        let clamped_y = win_pos
            .y
            .clamp(mon_logical_pos.y, (mon_logical_pos.y + mon_logical_size.height - full_h).max(mon_logical_pos.y));
        if (clamped_x - win_pos.x).abs() > 1.0 || (clamped_y - win_pos.y).abs() > 1.0 {
            let _ = window.set_position(tauri::Position::Logical(tauri::LogicalPosition {
                x: clamped_x,
                y: clamped_y,
            }));
        }
    }

    Ok(None)
}

#[tauri::command]
async fn start_drag_and_snap(window: tauri::Window) -> Result<Option<String>, String> {
    cancel_peek_cursor_watcher();
    let my_drag_gen = DRAG_SNAP_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let _ = window.start_dragging();

    #[cfg(target_os = "windows")]
    {
        // Aguarda o usuário soltar o botão primário do mouse (respeitando SM_SWAPBUTTON) para avaliar o snap
        tokio::task::spawn_blocking(move || {
            while is_primary_mouse_button_down() {
                if DRAG_SNAP_GEN.load(Ordering::SeqCst) != my_drag_gen {
                    return Ok(None);
                }
                std::thread::sleep(std::time::Duration::from_millis(15));
            }
            std::thread::sleep(std::time::Duration::from_millis(30));

            if DRAG_SNAP_GEN.load(Ordering::SeqCst) != my_drag_gen {
                return Ok(None);
            }

            let _ = window.unmaximize();
            check_and_snap_mini_player(window)
        })
        .await
        .map_err(|e| e.to_string())?
    }

    #[cfg(not(target_os = "windows"))]
    {
        let _ = my_drag_gen;
        check_and_snap_mini_player(window)
    }
}

#[tauri::command]
fn move_docked_tab(
    window: tauri::Window,
    side: String,
    screen_y_logical: f64,
    grab_offset_y_logical: f64,
) -> Result<(), String> {
    let monitor = match window.current_monitor() {
        Ok(Some(m)) => m,
        _ => return Ok(()),
    };

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let scale_factor = monitor.scale_factor();

    let docked_w_phys = (10.0 * scale_factor).round() as i32;
    let docked_h_phys = (64.0 * scale_factor).round() as i32;

    let min_y = mon_pos.y;
    let max_y = (mon_pos.y + (mon_size.height as i32) - docked_h_phys).max(min_y);
    let desired_y_phys = ((screen_y_logical - grab_offset_y_logical) * scale_factor).round() as i32;
    let target_y = desired_y_phys.clamp(min_y, max_y);

    if side == "left" {
        atomic_set_window_rect(
            &window,
            mon_pos.x,
            target_y,
            docked_w_phys,
            docked_h_phys,
            None,
        );
    } else {
        let mon_right = mon_pos.x + (mon_size.width as i32);
        atomic_set_window_rect(
            &window,
            mon_right - docked_w_phys,
            target_y,
            docked_w_phys,
            docked_h_phys,
            Some(mon_right),
        );
    }

    Ok(())
}


#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Inicializar banco de dados SQLite nativo antes de carregar a sessão
    let _ = stats::init_db();
    let initial_session = load_saved_google_session().unwrap_or_default();

    let shortcut_plugin = tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, shortcut, event| {
            if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                let s = shortcut.to_string();
                if s.contains("MediaStop") {
                    let _ = app.emit("tray-action", "pause");
                } else if s.contains("MediaPlayPause") || s.contains("Space") {
                    let _ = app.emit("tray-action", "toggle-play");
                } else if s.contains("MediaTrackNext") || s.contains("ArrowRight") {
                    let _ = app.emit("tray-action", "next-track");
                } else if s.contains("MediaTrackPrevious") || s.contains("ArrowLeft") {
                    let _ = app.emit("tray-action", "prev-track");
                }
            }
        })
        .build();

    let single_instance_plugin = tauri_plugin_single_instance::init(|app, _args, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
        let _ = app.emit("app-already-running", "O TetPlayer já está aberto em segundo plano!");
    });

    tauri::Builder::default()
        .plugin(single_instance_plugin)
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(shortcut_plugin)
        .manage(AppState {
            session: RwLock::new(Arc::new(initial_session)),
            active_downloads: Arc::new(Mutex::new(HashSet::new())),
        })
        .setup(|app| {

            // Inicializar Servidor Local (WebSocket + Stream Proxy + mDNS/UDP) para o TetPlayer Mobile
            server::start_mobile_hub_server(app.handle().clone());

            // Registrar atalhos globais de mídia no sistema operacional
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let shortcuts = [
                "MediaPlayPause",
                "MediaTrackNext",
                "MediaTrackPrevious",
                "MediaStop",
                "Ctrl+Alt+Space",
                "Ctrl+Alt+Right",
                "Ctrl+Alt+Left",
            ];
            for sc in shortcuts {
                if let Ok(parsed) = sc.parse::<tauri_plugin_global_shortcut::Shortcut>() {
                    let _ = app.global_shortcut().register(parsed);
                }
            }

            // Configurar System Tray com Menu de Contexto
            if let Some(default_icon) = app.default_window_icon() {
                let play_i = MenuItem::with_id(app, "play_pause", "Reproduzir / Pausar", true, None::<&str>)?;
                let next_i = MenuItem::with_id(app, "next", "Próxima Faixa", true, None::<&str>)?;
                let prev_i = MenuItem::with_id(app, "prev", "Faixa Anterior", true, None::<&str>)?;
                let toggle_win_i = MenuItem::with_id(app, "toggle_win", "Mostrar / Ocultar TetPlayer", true, None::<&str>)?;
                let mini_player_i = MenuItem::with_id(app, "mini_player", "Alternar Mini Player", true, None::<&str>)?;
                let quit_i = MenuItem::with_id(app, "quit", "Sair do TetPlayer", true, None::<&str>)?;

                let menu = Menu::with_items(
                    app,
                    &[
                        &play_i,
                        &next_i,
                        &prev_i,
                        &PredefinedMenuItem::separator(app)?,
                        &toggle_win_i,
                        &mini_player_i,
                        &PredefinedMenuItem::separator(app)?,
                        &quit_i,
                    ],
                )?;

                let _tray = TrayIconBuilder::new()
                    .icon(default_icon.clone())
                    .menu(&menu)
                    .show_menu_on_left_click(false)
                    .on_menu_event(|app, event| match event.id.as_ref() {
                        "quit" => {
                            discord::shutdown_discord_presence();
                            app.exit(0);
                        }
                        "play_pause" => {
                            let _ = app.emit("tray-action", "toggle-play");
                        }
                        "next" => {
                            let _ = app.emit("tray-action", "next-track");
                        }
                        "prev" => {
                            let _ = app.emit("tray-action", "prev-track");
                        }
                        "mini_player" => {
                            let _ = app.emit("tray-action", "toggle-mini-player");
                        }
                        "toggle_win" => {
                            if let Some(window) = app.get_webview_window("main") {
                                if let Ok(is_visible) = window.is_visible() {
                                    if is_visible {
                                        MAIN_WINDOW_SHOWN.store(true, Ordering::SeqCst);
                                        exit_fullscreen_if_active(&window.as_ref().window());
                                        cancel_peek_cursor_watcher();
                                        cancel_docked_cursor_watcher();
                                        cancel_drag_and_snap();
                                        let _ = window.set_ignore_cursor_events(false);
                                        let _ = window.hide();
                                    } else {
                                        MAIN_WINDOW_SHOWN.store(true, Ordering::SeqCst);
                                        let _ = window.show();
                                        let _ = window.unminimize();
                                        let _ = window.set_focus();
                                    }
                                }
                            }
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            let app = tray.app_handle();
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                            }
                        }
                    })
                    .build(app)?;
            }

            // Fallback de segurança para garantir exibição mesmo em caso de erro no frontend
            if let Some(main_win) = app.get_webview_window("main") {
                let win_clone = main_win.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(1500));
                    if !MAIN_WINDOW_SHOWN.swap(true, Ordering::SeqCst) {
                        let _ = win_clone.show();
                    }
                });
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" && FULLSCREEN_ACTIVE.load(Ordering::SeqCst) {
                if let tauri::WindowEvent::Focused(focused) = event {
                    let _ = window.set_always_on_top(*focused);
                    #[cfg(target_os = "windows")]
                    if let Ok(hwnd) = window.hwnd() {
                        win_taskbar_fs::mark_fullscreen(
                            hwnd.0 as windows_sys::Win32::Foundation::HWND,
                            *focused,
                        );
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            show_main_window,
            get_auth_status,
            refresh_auth,
            start_google_login,
            logout_google,
            search_tracks,
            get_quick_tracks,
            get_user_playlists,
            get_playlist_tracks,
            create_playlist,
            add_track_to_playlist,
            remove_track_from_playlist,
            edit_playlist_metadata,
            delete_playlist,
            reorder_playlist_track,
            like_track,
            unlike_track,
            get_user_albums,
            get_album_details,
            search_album_by_name,
            search_albums,
            get_artist_details,
            get_radio_tracks,
            get_stream_info,
            get_video_counterpart,
            get_track_lyrics,
            romanize_lyrics,
            record_track_played,
            get_playback_stats,
            clear_playback_stats,
            save_to_db_cache,
            get_from_db_cache,
            delete_from_db_cache,
            clear_all_db_cache,
            minimize_window,
            hide_to_tray,
            toggle_maximize_window,
            close_window,
            is_window_maximized,
            set_window_fullscreen,
            is_window_fullscreen,
            start_drag_window,
            set_mini_player_mode,
            dock_mini_player,
            peek_docked_mini_player,
            undock_mini_player,
            check_and_snap_mini_player,
            start_drag_and_snap,
            move_docked_tab,
            get_app_storage_info,
            open_app_storage_dir,
            download_track,
            read_offline_track,
            is_track_downloaded,
            get_downloaded_tracks,
            delete_downloaded_track,
            server::get_mobile_hub_info,
            server::regenerate_mobile_pairing_token,
            server::sync_mobile_hub_state,
            server::send_mobile_remote_command,
            discord::update_discord_presence,
            discord::clear_discord_presence,
            discord::get_discord_rpc_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_validate_video_id_blocks_path_traversal() {
        assert!(validate_video_id("dQw4w9WgXcQ").is_ok());
        assert!(validate_video_id("abc-123_XYZ").is_ok());
        assert!(validate_video_id("").is_err());
        assert!(validate_video_id("../secret").is_err());
        assert!(validate_video_id("..\\secret").is_err());
        assert!(validate_video_id("C:/Windows/System32").is_err());
        assert!(validate_video_id("abc/def").is_err());
        assert!(validate_video_id(&"a".repeat(65)).is_err());
    }

    #[test]
    fn test_parse_content_range_total() {
        let val = reqwest::header::HeaderValue::from_static("bytes 0-1048575/25000000");
        assert_eq!(parse_content_range_total(Some(&val)), Some(25_000_000));
        let star = reqwest::header::HeaderValue::from_static("bytes 0-100/*");
        assert_eq!(parse_content_range_total(Some(&star)), None);
        assert_eq!(parse_content_range_total(None), None);
    }

    #[test]
    fn test_protected_cache_key() {
        assert!(is_protected_cache_key("tetplayer_google_session"));
        assert!(!is_protected_cache_key("tetplayer_cache_home"));
    }
}
