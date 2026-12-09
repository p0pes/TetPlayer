use crate::ytm::{self, Track};
use crate::{stats, validate_video_id, AppState};
use axum::body::Body;
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State as AxumState};
use axum::http::{header, HeaderMap, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use qrcode::render::svg;
use qrcode::QrCode;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio::sync::broadcast;
use tokio_util::io::ReaderStream;

pub const DEFAULT_HUB_PORT: u16 = 45825;
pub const DISCOVERY_UDP_PORT: u16 = 45826;
pub const MDNS_SERVICE_TYPE: &str = "_tetplayer._tcp.local.";

const PAIRING_ALPHABET: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const STREAM_CACHE_TTL: Duration = Duration::from_secs(3 * 3600);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectedMobileClient {
    pub id: u64,
    pub device_name: String,
    pub remote_ip: String,
    pub connected_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileHubInfo {
    pub running: bool,
    pub port: u16,
    pub discovery_port: u16,
    pub host_name: String,
    pub primary_ip: String,
    pub pairing_token: String,
    pub pairing_uri: String,
    pub qr_svg: String,
    pub connected_clients: Vec<ConnectedMobileClient>,
    pub output_route: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HubPlaybackSnapshot {
    pub track: Option<Track>,
    pub queue: Vec<Track>,
    pub current_queue_index: i32,
    pub is_playing: bool,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub volume: f64,
    pub is_muted: bool,
    pub is_shuffle: bool,
    pub repeat_mode: String,
    pub accent_theme: String,
    pub output_route: String,
    #[serde(default)]
    pub trigger_play_track: bool,
}

impl Default for HubPlaybackSnapshot {
    fn default() -> Self {
        Self {
            track: None,
            queue: Vec::new(),
            current_queue_index: -1,
            is_playing: false,
            position_ms: 0,
            duration_ms: 0,
            volume: 0.8,
            is_muted: false,
            is_shuffle: false,
            repeat_mode: "off".to_string(),
            accent_theme: "ruby".to_string(),
            output_route: "LOCAL_PC".to_string(),
            trigger_play_track: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteCommandDto {
    pub action: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub volume: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "eventType", rename_all = "SCREAMING_SNAKE_CASE")]
pub enum MobileIncomingEvent {
    #[serde(rename_all = "camelCase")]
    PlaybackCommand {
        action: String,
        position_ms: Option<u64>,
        volume: Option<f64>,
        queue_index: Option<usize>,
    },
    #[serde(rename_all = "camelCase")]
    OutputRoute { route: String },
    #[serde(rename_all = "camelCase")]
    MobileProgress {
        video_id: String,
        position_ms: u64,
        duration_ms: u64,
        is_playing: bool,
    },
    #[serde(rename_all = "camelCase")]
    MobileTrackEnded { video_id: String },
    #[serde(rename_all = "camelCase")]
    MobileStreamError { video_id: String, message: String },
    #[serde(rename_all = "camelCase")]
    AllClientsDisconnected,
}

#[derive(Debug, Clone)]
struct CachedStreamEntry {
    stream_url: String,
    mime_type: String,
    cached_at: Instant,
}

#[derive(Debug, Clone)]
struct CachedLyricsEntry {
    data: ytm::LyricsData,
    cached_at: Instant,
}

const LYRICS_CACHE_TTL: Duration = Duration::from_secs(6 * 3600);

pub struct HubServerState {
    pub app_handle: AppHandle,
    pub port: AtomicU64,
    pub running: std::sync::atomic::AtomicBool,
    pub host_name: String,
    pub pairing_token: RwLock<String>,
    pub token_generation: AtomicU64,
    pub clients: Mutex<HashMap<u64, ConnectedMobileClient>>,
    pub next_client_id: AtomicU64,
    pub snapshot: RwLock<HubPlaybackSnapshot>,
    pub ws_broadcast: broadcast::Sender<String>,
    stream_cache: Mutex<HashMap<String, CachedStreamEntry>>,
    lyrics_cache: Mutex<HashMap<String, CachedLyricsEntry>>,
}

static HUB_STATE: OnceLock<Arc<HubServerState>> = OnceLock::new();

pub fn constant_time_eq(a: &str, b: &str) -> bool {
    let a_bytes = a.as_bytes();
    let b_bytes = b.as_bytes();
    if a_bytes.len() != b_bytes.len() || a_bytes.is_empty() {
        return false;
    }
    let mut diff: u8 = 0;
    for (x, y) in a_bytes.iter().zip(b_bytes.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn generate_pairing_token() -> String {
    let mut raw = [0u8; 6];
    if getrandom::getrandom(&mut raw).is_err() {
        let fallback_nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        for (i, byte) in raw.iter_mut().enumerate() {
            *byte = ((fallback_nanos >> (i * 8)) & 0xFF) as u8;
        }
    }
    raw.iter()
        .map(|b| PAIRING_ALPHABET[(*b as usize) % PAIRING_ALPHABET.len()] as char)
        .collect()
}

pub fn detect_primary_lan_ip() -> String {
    if let Ok(sock) = std::net::UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(local_addr) = sock.local_addr() {
                let ip = local_addr.ip();
                if !ip.is_loopback() && !ip.is_unspecified() {
                    return ip.to_string();
                }
            }
        }
    }
    "127.0.0.1".to_string()
}

fn detect_host_name() -> String {
    std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "TetPlayer-PC".to_string())
}

fn url_encode_simple(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'.' {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

pub fn build_pairing_uri(ip: &str, port: u16, token: &str, host_name: &str) -> String {
    format!(
        "tetplayer://connect?host={}&port={}&token={}&name={}",
        ip,
        port,
        token,
        url_encode_simple(host_name)
    )
}

pub fn generate_qr_svg(payload: &str) -> String {
    match QrCode::new(payload.as_bytes()) {
        Ok(code) => code
            .render::<svg::Color<'_>>()
            .min_dimensions(180, 180)
            .dark_color(svg::Color("#ffffff"))
            .light_color(svg::Color("transparent"))
            .quiet_zone(false)
            .build(),
        Err(_) => String::new(),
    }
}

pub fn parse_byte_range(range_header: &str, total_len: u64) -> Option<(u64, u64)> {
    if total_len == 0 {
        return None;
    }
    let spec = range_header.strip_prefix("bytes=")?.trim();
    if spec.contains(',') {
        return None;
    }
    let (start_str, end_str) = spec.split_once('-')?;
    if start_str.is_empty() {
        let suffix_len = end_str.parse::<u64>().ok()?;
        if suffix_len == 0 {
            return None;
        }
        let start = total_len.saturating_sub(suffix_len);
        Some((start, total_len - 1))
    } else {
        let start = start_str.parse::<u64>().ok()?;
        if start >= total_len {
            return None;
        }
        let end = if end_str.is_empty() {
            total_len - 1
        } else {
            end_str.parse::<u64>().ok()?.min(total_len - 1)
        };
        if start > end {
            return None;
        }
        Some((start, end))
    }
}

impl HubServerState {
    fn verify_token(&self, candidate: &str) -> bool {
        let guard = self
            .pairing_token
            .read()
            .unwrap_or_else(|e| e.into_inner());
        constant_time_eq(&guard, &candidate.trim().to_uppercase())
    }

    pub fn to_hub_info(&self) -> MobileHubInfo {
        let port = self.port.load(Ordering::SeqCst) as u16;
        let running = self.running.load(Ordering::SeqCst);
        let primary_ip = detect_primary_lan_ip();
        let token = self
            .pairing_token
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        let pairing_uri = build_pairing_uri(&primary_ip, port, &token, &self.host_name);
        let qr_svg = generate_qr_svg(&pairing_uri);
        let mut connected_clients: Vec<ConnectedMobileClient> = self
            .clients
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .values()
            .cloned()
            .collect();
        connected_clients.sort_by_key(|c| c.id);
        let output_route = self
            .snapshot
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .output_route
            .clone();

        MobileHubInfo {
            running,
            port,
            discovery_port: DISCOVERY_UDP_PORT,
            host_name: self.host_name.clone(),
            primary_ip,
            pairing_token: token,
            pairing_uri,
            qr_svg,
            connected_clients,
            output_route,
        }
    }

    fn build_sync_state_json(&self) -> String {
        let snap = self
            .snapshot
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        let stream_path = snap
            .track
            .as_ref()
            .map(|t| format!("/stream/{}", t.id));
        serde_json::json!({
            "type": "SYNC_STATE",
            "track": snap.track,
            "queue": snap.queue,
            "currentQueueIndex": snap.current_queue_index,
            "isPlaying": snap.is_playing,
            "positionMs": snap.position_ms,
            "durationMs": snap.duration_ms,
            "volume": snap.volume,
            "isMuted": snap.is_muted,
            "isShuffle": snap.is_shuffle,
            "repeatMode": snap.repeat_mode,
            "accentTheme": snap.accent_theme,
            "outputRoute": snap.output_route,
            "streamPath": stream_path,
        })
        .to_string()
    }

    fn build_play_track_json(&self) -> Option<String> {
        let snap = self
            .snapshot
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        let track = snap.track?;
        let stream_path = format!("/stream/{}", track.id);
        Some(
            serde_json::json!({
                "type": "PLAY_TRACK",
                "track": track,
                "positionMs": snap.position_ms,
                "durationMs": snap.duration_ms,
                "isPlaying": snap.is_playing,
                "outputRoute": snap.output_route,
                "accentTheme": snap.accent_theme,
                "streamPath": stream_path,
            })
            .to_string(),
        )
    }
}

pub fn start_mobile_hub_server(app_handle: AppHandle) {
    if HUB_STATE.get().is_some() {
        return;
    }

    let (ws_tx, _) = broadcast::channel::<String>(128);
    let state = Arc::new(HubServerState {
        app_handle: app_handle.clone(),
        port: AtomicU64::new(DEFAULT_HUB_PORT as u64),
        running: std::sync::atomic::AtomicBool::new(false),
        host_name: detect_host_name(),
        pairing_token: RwLock::new(generate_pairing_token()),
        token_generation: AtomicU64::new(1),
        clients: Mutex::new(HashMap::new()),
        next_client_id: AtomicU64::new(1),
        snapshot: RwLock::new(HubPlaybackSnapshot::default()),
        ws_broadcast: ws_tx,
        stream_cache: Mutex::new(HashMap::new()),
        lyrics_cache: Mutex::new(HashMap::new()),
    });

    let _ = HUB_STATE.set(state.clone());

    tauri::async_runtime::spawn(async move {
        let mut bound_listener = None;
        let mut chosen_port = DEFAULT_HUB_PORT;
        for candidate_port in [DEFAULT_HUB_PORT, 45827, 45828, 45829, 0] {
            let addr = SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), candidate_port);
            if let Ok(listener) = tokio::net::TcpListener::bind(addr).await {
                if let Ok(local) = listener.local_addr() {
                    chosen_port = local.port();
                }
                bound_listener = Some(listener);
                break;
            }
        }

        let listener = match bound_listener {
            Some(l) => l,
            None => {
                eprintln!("[MobileHub] Falha ao fazer bind em porta TCP local.");
                return;
            }
        };

        state.port.store(chosen_port as u64, Ordering::SeqCst);
        state.running.store(true, Ordering::SeqCst);

        // 1. Anúncio mDNS (_tetplayer._tcp.local.) em thread dedicada sem bloquear Tokio
        let mdns_host_name = state.host_name.clone();
        std::thread::spawn(move || {
            if let Ok(mdns) = mdns_sd::ServiceDaemon::new() {
                let instance_name = format!("TetPlayer-{}", mdns_host_name);
                let host_fqdn = format!("{}.local.", mdns_host_name);
                let properties = [("version", "1"), ("app", "TetPlayer")];
                if let Ok(service_info) = mdns_sd::ServiceInfo::new(
                    MDNS_SERVICE_TYPE,
                    &instance_name,
                    &host_fqdn,
                    "",
                    chosen_port,
                    &properties[..],
                ) {
                    let info = service_info.enable_addr_auto();
                    let _ = mdns.register(info);
                    // Mantém o daemon mDNS vivo durante o ciclo do processo
                    loop {
                        std::thread::sleep(Duration::from_secs(3600));
                    }
                }
            }
        });

        // 2. Descoberta rápida via UDP Broadcast (porta 45826) como complemento resiliente ao mDNS
        let udp_state = state.clone();
        tauri::async_runtime::spawn(async move {
            let bind_addr = SocketAddr::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED), DISCOVERY_UDP_PORT);
            if let Ok(socket) = tokio::net::UdpSocket::bind(bind_addr).await {
                let mut buf = [0u8; 256];
                loop {
                    if let Ok((len, peer)) = socket.recv_from(&mut buf).await {
                        let msg = std::str::from_utf8(&buf[..len]).unwrap_or("").trim();
                        if msg.starts_with("TETPLAYER_DISCOVER") {
                            let reply = serde_json::json!({
                                "service": "tetplayer-hub",
                                "protocolVersion": 1,
                                "hostName": udp_state.host_name,
                                "port": udp_state.port.load(Ordering::SeqCst),
                            })
                            .to_string();
                            let _ = socket.send_to(reply.as_bytes(), peer).await;
                        }
                    }
                }
            }
        });

        let _ = state
            .app_handle
            .emit("mobile-hub-clients-changed", state.to_hub_info());

        let router = Router::new()
            .route("/health", get(health_handler))
            .route("/ws", get(ws_upgrade_handler))
            .route("/lyrics/{video_id}", get(lyrics_track_handler))
            .route(
                "/stream/{video_id}",
                get(stream_track_handler).head(stream_track_handler),
            )
            .with_state(state);

        if let Err(err) = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .await
        {
            eprintln!("[MobileHub] Servidor HTTP/WS encerrado com erro: {err}");
        }
    });
}

async fn health_handler(AxumState(state): AxumState<Arc<HubServerState>>) -> impl IntoResponse {
    Json(serde_json::json!({
        "ok": true,
        "service": "tetplayer-hub",
        "protocolVersion": 1,
        "hostName": state.host_name,
        "port": state.port.load(Ordering::SeqCst),
    }))
}

#[derive(Debug, Deserialize)]
struct WsConnectQuery {
    token: Option<String>,
    device: Option<String>,
}

async fn ws_upgrade_handler(
    ws: WebSocketUpgrade,
    Query(query): Query<WsConnectQuery>,
    axum::extract::ConnectInfo(addr): axum::extract::ConnectInfo<SocketAddr>,
    AxumState(state): AxumState<Arc<HubServerState>>,
) -> Response {
    let candidate = query.token.unwrap_or_default();
    if !state.verify_token(&candidate) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({ "error": "Código de pareamento inválido." })),
        )
            .into_response();
    }

    let initial_device_name = query
        .device
        .map(|d| d.trim().chars().take(48).collect::<String>())
        .filter(|d| !d.is_empty())
        .unwrap_or_else(|| "Smartphone Android".to_string());

    let remote_ip = addr.ip().to_string();
    let expected_gen = state.token_generation.load(Ordering::SeqCst);

    ws.on_upgrade(move |socket| {
        handle_ws_connection(socket, state, initial_device_name, remote_ip, expected_gen)
    })
}

async fn handle_ws_connection(
    socket: WebSocket,
    state: Arc<HubServerState>,
    initial_device_name: String,
    remote_ip: String,
    expected_gen: u64,
) {
    let client_id = state.next_client_id.fetch_add(1, Ordering::SeqCst);
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    {
        let mut clients = state.clients.lock().unwrap_or_else(|e| e.into_inner());
        clients.insert(
            client_id,
            ConnectedMobileClient {
                id: client_id,
                device_name: initial_device_name,
                remote_ip,
                connected_at: now_secs,
            },
        );
    }

    let _ = state
        .app_handle
        .emit("mobile-hub-clients-changed", state.to_hub_info());

    let (mut ws_sender, mut ws_receiver) = socket.split();
    let mut broadcast_rx = state.ws_broadcast.subscribe();

    // Envia estado autoritativo imediatamente ao conectar
    let initial_sync = state.build_sync_state_json();
    if ws_sender.send(Message::Text(initial_sync.into())).await.is_err() {
        cleanup_client(&state, client_id);
        return;
    }

    let state_for_writer = state.clone();
    let writer_task = tokio::spawn(async move {
        while let Ok(payload) = broadcast_rx.recv().await {
            if state_for_writer.token_generation.load(Ordering::SeqCst) != expected_gen {
                let _ = ws_sender.send(Message::Close(None)).await;
                break;
            }
            if ws_sender.send(Message::Text(payload.into())).await.is_err() {
                break;
            }
        }
    });

    while let Some(Ok(msg)) = ws_receiver.next().await {
        if state.token_generation.load(Ordering::SeqCst) != expected_gen {
            break;
        }
        match msg {
            Message::Text(text) => {
                if let Some(reply) = process_incoming_ws_message(&state, client_id, &text) {
                    let _ = state.ws_broadcast.send(reply);
                }
            }
            Message::Close(_) => break,
            _ => {}
        }
    }

    writer_task.abort();
    cleanup_client(&state, client_id);
}

fn cleanup_client(state: &Arc<HubServerState>, client_id: u64) {
    let remaining = {
        let mut clients = state.clients.lock().unwrap_or_else(|e| e.into_inner());
        clients.remove(&client_id);
        clients.len()
    };

    if remaining == 0 {
        let was_mobile_route = {
            let mut snap = state.snapshot.write().unwrap_or_else(|e| e.into_inner());
            if snap.output_route == "MOBILE_PHONE" {
                snap.is_playing = false;
                true
            } else {
                false
            }
        };
        if was_mobile_route {
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::AllClientsDisconnected,
            );
        }
    }

    let _ = state
        .app_handle
        .emit("mobile-hub-clients-changed", state.to_hub_info());
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct IncomingWsEnvelope {
    #[serde(rename = "type")]
    msg_type: String,
    client_time: Option<u64>,
    device_name: Option<String>,
    action: Option<String>,
    position_ms: Option<u64>,
    duration_ms: Option<u64>,
    volume: Option<f64>,
    queue_index: Option<usize>,
    route: Option<String>,
    video_id: Option<String>,
    is_playing: Option<bool>,
    message: Option<String>,
}

fn process_incoming_ws_message(
    state: &Arc<HubServerState>,
    client_id: u64,
    raw_text: &str,
) -> Option<String> {
    let parsed: IncomingWsEnvelope = serde_json::from_str(raw_text).ok()?;
    match parsed.msg_type.as_str() {
        "PING" => {
            let server_time = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64;
            Some(
                serde_json::json!({
                    "type": "PONG",
                    "clientTime": parsed.client_time.unwrap_or(0),
                    "serverTime": server_time,
                })
                .to_string(),
            )
        }
        "AUTH_HELLO" => {
            if let Some(name) = parsed
                .device_name
                .map(|n| n.trim().chars().take(48).collect::<String>())
                .filter(|n| !n.is_empty())
            {
                {
                    let mut clients = state.clients.lock().unwrap_or_else(|e| e.into_inner());
                    if let Some(entry) = clients.get_mut(&client_id) {
                        entry.device_name = name;
                    }
                }
                let _ = state
                    .app_handle
                    .emit("mobile-hub-clients-changed", state.to_hub_info());
            }
            Some(state.build_sync_state_json())
        }
        "REQUEST_SYNC" => Some(state.build_sync_state_json()),
        "PLAYBACK_COMMAND" => {
            let action = parsed.action?.trim().to_uppercase();
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::PlaybackCommand {
                    action,
                    position_ms: parsed.position_ms,
                    volume: parsed.volume,
                    queue_index: parsed.queue_index,
                },
            );
            None
        }
        "OUTPUT_ROUTE" => {
            let route = match parsed.route.as_deref() {
                Some("MOBILE_PHONE") => "MOBILE_PHONE".to_string(),
                _ => "LOCAL_PC".to_string(),
            };
            {
                let mut snap = state.snapshot.write().unwrap_or_else(|e| e.into_inner());
                snap.output_route = route.clone();
            }
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::OutputRoute { route },
            );
            let _ = state
                .app_handle
                .emit("mobile-hub-clients-changed", state.to_hub_info());
            None
        }
        "MOBILE_PROGRESS" => {
            let video_id = parsed.video_id?;
            let position_ms = parsed.position_ms.unwrap_or(0);
            let duration_ms = parsed.duration_ms.unwrap_or(0);
            let is_playing = parsed.is_playing.unwrap_or(false);
            {
                let mut snap = state.snapshot.write().unwrap_or_else(|e| e.into_inner());
                if snap.output_route == "MOBILE_PHONE"
                    && snap.track.as_ref().map(|t| t.id.as_str()) == Some(video_id.as_str())
                {
                    snap.position_ms = position_ms;
                    if duration_ms > 0 {
                        snap.duration_ms = duration_ms;
                    }
                    snap.is_playing = is_playing;
                }
            }
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::MobileProgress {
                    video_id,
                    position_ms,
                    duration_ms,
                    is_playing,
                },
            );
            None
        }
        "MOBILE_TRACK_ENDED" => {
            let video_id = parsed.video_id?;
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::MobileTrackEnded { video_id },
            );
            None
        }
        "MOBILE_STREAM_ERROR" => {
            let video_id = parsed.video_id?;
            // Invalida cache de URL de stream para forçar renovação na próxima tentativa
            {
                let mut cache = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
                cache.remove(&video_id);
            }
            let _ = state.app_handle.emit(
                "mobile-hub-event",
                MobileIncomingEvent::MobileStreamError {
                    video_id,
                    message: parsed
                        .message
                        .unwrap_or_else(|| "Falha ao reproduzir stream no celular.".to_string()),
                },
            );
            None
        }
        _ => None,
    }
}

#[derive(Debug, Deserialize)]
struct StreamQuery {
    token: Option<String>,
    refresh: Option<u8>,
    warm: Option<u8>,
}

#[derive(Debug, Deserialize)]
struct LyricsQuery {
    token: Option<String>,
    title: Option<String>,
    artist: Option<String>,
    refresh: Option<u8>,
}

async fn lyrics_track_handler(
    Path(video_id): Path<String>,
    Query(query): Query<LyricsQuery>,
    AxumState(state): AxumState<Arc<HubServerState>>,
) -> Response {
    let token = query.token.unwrap_or_default();
    if !state.verify_token(&token) {
        return (StatusCode::UNAUTHORIZED, "Não autorizado").into_response();
    }

    let valid_id = match validate_video_id(&video_id) {
        Ok(id) => id.to_string(),
        Err(_) => return (StatusCode::BAD_REQUEST, "videoId inválido").into_response(),
    };

    let force_refresh = query.refresh.unwrap_or(0) == 1;
    if !force_refresh {
        let guard = state.lyrics_cache.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(entry) = guard.get(&valid_id) {
            if entry.cached_at.elapsed() < LYRICS_CACHE_TTL {
                return Json(entry.data.clone()).into_response();
            }
        }
    }

    // Resolve título/artista dos parâmetros ou do snapshot atual da fila
    let (resolved_title, resolved_artist) = {
        let q_title = query.title.unwrap_or_default().trim().to_string();
        let q_artist = query.artist.unwrap_or_default().trim().to_string();
        if !q_title.is_empty() {
            (q_title, q_artist)
        } else {
            let snap = state.snapshot.read().unwrap_or_else(|e| e.into_inner());
            if let Some(ref cur) = snap.track {
                if cur.id == valid_id {
                    (cur.title.clone(), cur.artist.clone())
                } else if let Some(found) = snap.queue.iter().find(|t| t.id == valid_id) {
                    (found.title.clone(), found.artist.clone())
                } else {
                    (String::new(), String::new())
                }
            } else {
                (String::new(), String::new())
            }
        }
    };

    let app_state = state.app_handle.state::<AppState>();
    let session = app_state.read_session();
    match ytm::fetch_lyrics(&session, &resolved_title, &resolved_artist, &valid_id).await {
        Ok(lyrics) => {
            if lyrics.synced.is_some() || lyrics.plain.is_some() {
                let mut guard = state.lyrics_cache.lock().unwrap_or_else(|e| e.into_inner());
                if guard.len() >= 64 {
                    guard.retain(|_, v| v.cached_at.elapsed() < LYRICS_CACHE_TTL);
                }
                guard.insert(
                    valid_id,
                    CachedLyricsEntry {
                        data: lyrics.clone(),
                        cached_at: Instant::now(),
                    },
                );
            }
            Json(lyrics).into_response()
        }
        Err(err) => (
            StatusCode::BAD_GATEWAY,
            Json(serde_json::json!({ "error": format!("Falha ao buscar letras: {err}") })),
        )
            .into_response(),
    }
}

fn find_offline_audio_file(valid_id: &str) -> Option<(std::path::PathBuf, String)> {
    let storage_dir = stats::get_app_storage_dir();
    let music_dir = storage_dir.join("music");

    if let Ok(Some(record)) = stats::get_download_by_id(valid_id) {
        let path = std::path::PathBuf::from(&record.file_path);
        if path.parent() == Some(music_dir.as_path()) && path.exists() {
            return Some((path, record.mime_type));
        }
    }

    let candidates = [
        (music_dir.join(format!("{valid_id}.opus")), "audio/webm"),
        (music_dir.join(format!("{valid_id}.m4a")), "audio/mp4"),
        (music_dir.join(format!("{valid_id}.webm")), "audio/webm"),
    ];
    for (path, mime) in candidates {
        if path.parent() == Some(music_dir.as_path()) && path.exists() {
            return Some((path, mime.to_string()));
        }
    }
    None
}

async fn stream_track_handler(
    method: Method,
    Path(video_id): Path<String>,
    Query(query): Query<StreamQuery>,
    headers: HeaderMap,
    AxumState(state): AxumState<Arc<HubServerState>>,
) -> Response {
    let token = query.token.unwrap_or_default();
    if !state.verify_token(&token) {
        return (StatusCode::UNAUTHORIZED, "Não autorizado").into_response();
    }

    let valid_id = match validate_video_id(&video_id) {
        Ok(id) => id.to_string(),
        Err(_) => return (StatusCode::BAD_REQUEST, "videoId inválido").into_response(),
    };

    let range_header_str = headers
        .get(header::RANGE)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string());

    // 1. Verifica primeiro se a faixa está salva offline em disco (streaming 64KB com suporte a Range 206)
    let id_for_disk = valid_id.clone();
    if let Ok(Some((offline_path, mime_type))) =
        tokio::task::spawn_blocking(move || find_offline_audio_file(&id_for_disk)).await
    {
        if let Ok(mut file) = tokio::fs::File::open(&offline_path).await {
            if let Ok(meta) = file.metadata().await {
                let total_len = meta.len();
                if let Some(ref raw_range) = range_header_str {
                    if let Some((start, end)) = parse_byte_range(raw_range, total_len) {
                        if file.seek(std::io::SeekFrom::Start(start)).await.is_ok() {
                            let chunk_len = end - start + 1;
                            let content_range = format!("bytes {start}-{end}/{total_len}");
                            let body = if method == Method::HEAD {
                                Body::empty()
                            } else {
                                Body::from_stream(ReaderStream::with_capacity(
                                    file.take(chunk_len),
                                    64 * 1024,
                                ))
                            };
                            return Response::builder()
                                .status(StatusCode::PARTIAL_CONTENT)
                                .header(header::CONTENT_TYPE, mime_type)
                                .header(header::ACCEPT_RANGES, "bytes")
                                .header(header::CONTENT_LENGTH, chunk_len.to_string())
                                .header(header::CONTENT_RANGE, content_range)
                                .body(body)
                                .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
                        }
                    }
                }

                let body = if method == Method::HEAD {
                    Body::empty()
                } else {
                    Body::from_stream(ReaderStream::with_capacity(file, 64 * 1024))
                };
                return Response::builder()
                    .status(StatusCode::OK)
                    .header(header::CONTENT_TYPE, mime_type)
                    .header(header::ACCEPT_RANGES, "bytes")
                    .header(header::CONTENT_LENGTH, total_len.to_string())
                    .body(body)
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
            }
        }
    }

    // 2. Proxy de streaming online via InnerTube + YouTube CDN (com renovação automática se expirado)
    let force_refresh = query.refresh.unwrap_or(0) == 1;
    let warm_only = method == Method::HEAD && query.warm.unwrap_or(0) == 1;
    if force_refresh {
        let mut guard = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
        guard.remove(&valid_id);
    }

    for attempt in 0..2 {
        let cached = if attempt == 0 && !force_refresh {
            let guard = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
            guard.get(&valid_id).and_then(|entry| {
                if entry.cached_at.elapsed() < STREAM_CACHE_TTL {
                    Some(entry.clone())
                } else {
                    None
                }
            })
        } else {
            None
        };

        let resolved = match cached {
            Some(c) => c,
            None => {
                let app_state = state.app_handle.state::<AppState>();
                let session = app_state.read_session();
                match ytm::get_stream_info(&session, &valid_id).await {
                    Ok(Some(info)) => {
                        let entry = CachedStreamEntry {
                            stream_url: info.stream_url,
                            mime_type: info
                                .mime_type
                                .unwrap_or_else(|| "audio/webm; codecs=opus".to_string()),
                            cached_at: Instant::now(),
                        };
                        let mut guard = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
                        if guard.len() >= 64 {
                            guard.retain(|_, v| v.cached_at.elapsed() < STREAM_CACHE_TTL);
                        }
                        guard.insert(valid_id.clone(), entry.clone());
                        entry
                    }
                    Ok(None) => {
                        return (
                            StatusCode::NOT_FOUND,
                            "Fluxo de áudio direto indisponível para esta faixa.",
                        )
                            .into_response();
                    }
                    Err(err) => {
                        return (
                            StatusCode::BAD_GATEWAY,
                            format!("Falha ao resolver stream InnerTube: {err}"),
                        )
                            .into_response();
                    }
                }
            }
        };

        if warm_only {
            return Response::builder()
                .status(StatusCode::OK)
                .header(header::CONTENT_TYPE, resolved.mime_type)
                .header(header::ACCEPT_RANGES, "bytes")
                .body(Body::empty())
                .unwrap_or_else(|_| StatusCode::OK.into_response());
        }

        let mut req = if method == Method::HEAD {
            ytm::DOWNLOAD_CLIENT.head(&resolved.stream_url)
        } else {
            ytm::DOWNLOAD_CLIENT.get(&resolved.stream_url)
        };

        req = req
            .header(reqwest::header::ACCEPT_ENCODING, "identity")
            .header(
                reqwest::header::USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36",
            );

        if let Some(ref rng) = range_header_str {
            req = req.header(reqwest::header::RANGE, rng.as_str());
        } else if method == Method::GET {
            req = req.header(reqwest::header::RANGE, "bytes=0-");
        }

        match req.send().await {
            Ok(upstream) => {
                let up_status = upstream.status();
                if (up_status == reqwest::StatusCode::FORBIDDEN
                    || up_status == reqwest::StatusCode::UNAUTHORIZED)
                    && attempt == 0
                {
                    let mut guard = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
                    guard.remove(&valid_id);
                    continue;
                }

                let axum_status = StatusCode::from_u16(up_status.as_u16())
                    .unwrap_or(StatusCode::BAD_GATEWAY);
                let mut builder = Response::builder()
                    .status(axum_status)
                    .header(header::ACCEPT_RANGES, "bytes");

                let content_type = upstream
                    .headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or(&resolved.mime_type);
                builder = builder.header(header::CONTENT_TYPE, content_type);

                if let Some(cl) = upstream
                    .headers()
                    .get(reqwest::header::CONTENT_LENGTH)
                    .and_then(|v| v.to_str().ok())
                {
                    builder = builder.header(header::CONTENT_LENGTH, cl);
                }

                if let Some(cr) = upstream
                    .headers()
                    .get(reqwest::header::CONTENT_RANGE)
                    .and_then(|v| v.to_str().ok())
                {
                    builder = builder.header(header::CONTENT_RANGE, cr);
                }

                let body = if method == Method::HEAD {
                    Body::empty()
                } else {
                    Body::from_stream(upstream.bytes_stream())
                };

                return builder
                    .body(body)
                    .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response());
            }
            Err(err) => {
                if attempt == 0 {
                    let mut guard = state.stream_cache.lock().unwrap_or_else(|e| e.into_inner());
                    guard.remove(&valid_id);
                    continue;
                }
                return (
                    StatusCode::BAD_GATEWAY,
                    format!("Falha ao encaminhar stream de áudio: {err}"),
                )
                    .into_response();
            }
        }
    }

    (StatusCode::BAD_GATEWAY, "Falha ao obter stream de áudio").into_response()
}

// ============================================================================
// Comandos Tauri para o Frontend Desktop Hub
// ============================================================================

#[tauri::command]
pub fn get_mobile_hub_info() -> Result<MobileHubInfo, String> {
    let state = HUB_STATE
        .get()
        .ok_or_else(|| "Servidor Mobile Hub ainda não inicializado.".to_string())?;
    Ok(state.to_hub_info())
}

#[tauri::command]
pub fn regenerate_mobile_pairing_token() -> Result<MobileHubInfo, String> {
    let state = HUB_STATE
        .get()
        .ok_or_else(|| "Servidor Mobile Hub ainda não inicializado.".to_string())?;
    let new_token = generate_pairing_token();
    {
        let mut guard = state
            .pairing_token
            .write()
            .unwrap_or_else(|e| e.into_inner());
        *guard = new_token;
    }
    state.token_generation.fetch_add(1, Ordering::SeqCst);
    {
        let mut clients = state.clients.lock().unwrap_or_else(|e| e.into_inner());
        clients.clear();
    }
    let _ = state.ws_broadcast.send(
        serde_json::json!({
            "type": "TOKEN_ROTATED"
        })
        .to_string(),
    );
    let info = state.to_hub_info();
    let _ = state.app_handle.emit("mobile-hub-clients-changed", &info);
    Ok(info)
}

#[tauri::command]
pub fn sync_mobile_hub_state(snapshot: HubPlaybackSnapshot) -> Result<(), String> {
    let Some(state) = HUB_STATE.get() else {
        return Ok(());
    };
    let trigger_play = snapshot.trigger_play_track;
    {
        let mut guard = state.snapshot.write().unwrap_or_else(|e| e.into_inner());
        *guard = snapshot;
    }

    let has_clients = !state
        .clients
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .is_empty();
    if !has_clients {
        return Ok(());
    }

    let _ = state.ws_broadcast.send(state.build_sync_state_json());
    if trigger_play {
        if let Some(play_msg) = state.build_play_track_json() {
            let _ = state.ws_broadcast.send(play_msg);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn send_mobile_remote_command(command: RemoteCommandDto) -> Result<(), String> {
    let Some(state) = HUB_STATE.get() else {
        return Ok(());
    };
    let has_clients = !state
        .clients
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .is_empty();
    if !has_clients {
        return Ok(());
    }

    let msg = serde_json::json!({
        "type": "REMOTE_COMMAND",
        "action": command.action,
        "positionMs": command.position_ms,
        "volume": command.volume,
    })
    .to_string();
    let _ = state.ws_broadcast.send(msg);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_constant_time_eq() {
        assert!(constant_time_eq("A7F3K9", "A7F3K9"));
        assert!(!constant_time_eq("A7F3K9", "A7F3K8"));
        assert!(!constant_time_eq("A7F3K9", "A7F3K"));
        assert!(!constant_time_eq("", ""));
    }

    #[test]
    fn test_generate_pairing_token_format() {
        let token = generate_pairing_token();
        assert_eq!(token.len(), 6);
        assert!(token.chars().all(|c| PAIRING_ALPHABET.contains(&(c as u8))));
    }

    #[test]
    fn test_parse_byte_range() {
        assert_eq!(parse_byte_range("bytes=0-", 1000), Some((0, 999)));
        assert_eq!(parse_byte_range("bytes=100-499", 1000), Some((100, 499)));
        assert_eq!(parse_byte_range("bytes=500-2000", 1000), Some((500, 999)));
        assert_eq!(parse_byte_range("bytes=-200", 1000), Some((800, 999)));
        assert_eq!(parse_byte_range("bytes=1000-", 1000), None);
        assert_eq!(parse_byte_range("bytes=500-100", 1000), None);
    }

    #[test]
    fn test_build_pairing_uri_and_qr_svg() {
        let uri = build_pairing_uri("192.168.1.42", 45825, "K7M4P9", "Meu PC");
        assert_eq!(
            uri,
            "tetplayer://connect?host=192.168.1.42&port=45825&token=K7M4P9&name=Meu%20PC"
        );
        let svg = generate_qr_svg(&uri);
        assert!(svg.contains("<svg"));
    }
}
