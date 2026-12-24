use serde::Deserialize;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

pub const DEFAULT_DISCORD_CLIENT_ID: &str = "463151177836658699";
const MAX_IPC_FRAME_BYTES: usize = 64 * 1024;

const OPCODE_HANDSHAKE: u32 = 0;
const OPCODE_FRAME: u32 = 1;
const OPCODE_CLOSE: u32 = 2;
const IPC_READ_TIMEOUT: Duration = Duration::from_secs(2);

static DISCORD_CONNECTED: AtomicBool = AtomicBool::new(false);
static DISCORD_WORKER_TX: OnceLock<Mutex<Option<Sender<DiscordCommand>>>> = OnceLock::new();

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordPresencePayload {
    pub title: String,
    pub artist: String,
    pub album: Option<String>,
    pub video_id: Option<String>,
    pub artwork_url: Option<String>,
    pub is_playing: bool,
    pub elapsed_seconds: Option<f64>,
    pub duration_seconds: Option<f64>,
    pub client_id: Option<String>,
}

enum DiscordCommand {
    SetPresence(DiscordPresencePayload),
    Clear,
    Shutdown,
}

/// Sanitiza campos de texto do Discord RPC (mínimo 2 caracteres, máximo 120 caracteres UTF-8).
pub fn sanitize_discord_text(input: &str, fallback: &str) -> String {
    let base = {
        let trimmed = input.trim();
        if trimmed.is_empty() {
            fallback.trim()
        } else {
            trimmed
        }
    };

    let char_count = base.chars().count();
    if char_count == 0 {
        return "TetPlayer".to_string();
    }
    if char_count == 1 {
        return format!("{base} ");
    }
    if char_count > 120 {
        let truncated: String = base.chars().take(119).collect();
        return format!("{truncated}…");
    }
    base.to_string()
}

pub fn is_valid_video_id_for_url(id: &str) -> bool {
    let len = id.len();
    (1..=32).contains(&len)
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

pub fn resolve_client_id(custom: Option<&str>) -> String {
    if let Some(raw) = custom {
        let trimmed = raw.trim();
        if (17..=22).contains(&trimmed.len()) && trimmed.chars().all(|c| c.is_ascii_digit()) {
            return trimmed.to_string();
        }
    }
    DEFAULT_DISCORD_CLIENT_ID.to_string()
}

/// Resolve uma URL HTTPS válida com no máximo 256 bytes (limite estrito de `assets.large_image` no Discord).
/// Caso a URL do `lh3.googleusercontent.com` ultrapasse 256 bytes, faz fallback seguro para `i.ytimg.com`.
pub fn resolve_discord_artwork_url(
    artwork_url: Option<&str>,
    video_id: Option<&str>,
) -> Option<String> {
    if let Some(url) = artwork_url.map(str::trim) {
        if url.starts_with("https://") && url.len() <= 256 {
            return Some(url.to_string());
        }
    }
    if let Some(vid) = video_id.map(str::trim).filter(|id| is_valid_video_id_for_url(id)) {
        return Some(format!("https://i.ytimg.com/vi/{vid}/hqdefault.jpg"));
    }
    None
}

pub fn encode_ipc_frame(opcode: u32, payload: &Value) -> Result<Vec<u8>, String> {
    let body = serde_json::to_vec(payload)
        .map_err(|e| format!("Falha ao serializar payload Discord IPC: {e}"))?;
    if body.len() > MAX_IPC_FRAME_BYTES {
        return Err("Payload Discord IPC excedeu limite seguro de 64 KiB".to_string());
    }
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(body.len() as u32).to_le_bytes());
    frame.extend_from_slice(&body);
    Ok(frame)
}

pub fn build_set_activity_payload(
    payload: &DiscordPresencePayload,
    now_unix: u64,
    pid: u32,
    nonce: u64,
) -> Value {
    let details = sanitize_discord_text(&payload.title, "TetPlayer");
    let artist_clean = payload.artist.trim();
    let state_raw = if payload.is_playing {
        if artist_clean.is_empty() {
            "YouTube Music".to_string()
        } else {
            artist_clean.to_string()
        }
    } else if artist_clean.is_empty() {
        "Pausado".to_string()
    } else {
        format!("Pausado • {artist_clean}")
    };
    let state = sanitize_discord_text(&state_raw, "YouTube Music");

    let large_text_source = payload
        .album
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("TetPlayer Desktop");
    let large_text = sanitize_discord_text(large_text_source, "TetPlayer Desktop");

    let mut assets = json!({
        "large_text": large_text,
    });
    if let Some(img_url) =
        resolve_discord_artwork_url(payload.artwork_url.as_deref(), payload.video_id.as_deref())
    {
        assets["large_image"] = Value::String(img_url);
    }

    let mut activity = json!({
        "type": 2, // Listening
        "details": details,
        "state": state,
        "assets": assets,
    });

    if payload.is_playing {
        let elapsed = payload
            .elapsed_seconds
            .filter(|v| v.is_finite() && *v >= 0.0)
            .unwrap_or(0.0);
        let start = now_unix.saturating_sub(elapsed.round() as u64);

        if let Some(dur) = payload
            .duration_seconds
            .filter(|v| v.is_finite() && *v > 1.0)
        {
            let dur_u64 = dur.round() as u64;
            let end = start.saturating_add(dur_u64.max(elapsed.round() as u64));
            activity["timestamps"] = json!({
                "start": start,
                "end": end,
            });
        } else {
            activity["timestamps"] = json!({
                "start": start,
            });
        }
    }

    if let Some(vid) = payload
        .video_id
        .as_deref()
        .map(str::trim)
        .filter(|id| is_valid_video_id_for_url(id))
    {
        activity["buttons"] = json!([
            {
                "label": "Ouvir no YouTube Music",
                "url": format!("https://music.youtube.com/watch?v={vid}"),
            }
        ]);
    }

    json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": pid,
            "activity": activity,
        },
        "nonce": format!("tetplayer-rpc-{nonce}"),
    })
}

pub fn build_clear_activity_payload(pid: u32, nonce: u64) -> Value {
    json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": pid,
            "activity": Value::Null,
        },
        "nonce": format!("tetplayer-clear-{nonce}"),
    })
}

trait IpcStream: Read + Write + Send {
    fn read_frame_timeout(&mut self, timeout: Duration) -> Option<(u32, Vec<u8>)>;
}

#[cfg(unix)]
impl IpcStream for std::os::unix::net::UnixStream {
    fn read_frame_timeout(&mut self, timeout: Duration) -> Option<(u32, Vec<u8>)> {
        let _ = self.set_read_timeout(Some(timeout));
        let mut header = [0u8; 8];
        self.read_exact(&mut header).ok()?;
        let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
        let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
        if len > MAX_IPC_FRAME_BYTES {
            return None;
        }
        let mut buf = vec![0u8; len];
        if len > 0 {
            self.read_exact(&mut buf).ok()?;
        }
        Some((opcode, buf))
    }
}

struct DiscordConnection {
    stream: Box<dyn IpcStream>,
    client_id: String,
}

impl DiscordConnection {
    fn connect(client_id: &str) -> Option<Self> {
        let mut stream = open_platform_ipc_pipe()?;
        let handshake = json!({
            "v": 1,
            "client_id": client_id,
        });
        let frame = encode_ipc_frame(OPCODE_HANDSHAKE, &handshake).ok()?;
        stream.write_all(&frame).ok()?;
        stream.flush().ok()?;
        // Lê a resposta DISPATCH READY do handshake com timeout seguro (sem bloquear indefinidamente)
        let _ = stream.read_frame_timeout(IPC_READ_TIMEOUT)?;
        DISCORD_CONNECTED.store(true, Ordering::SeqCst);
        Some(Self {
            stream,
            client_id: client_id.to_string(),
        })
    }

    fn send_json(&mut self, opcode: u32, payload: &Value) -> bool {
        let Ok(frame) = encode_ipc_frame(opcode, payload) else {
            return false;
        };
        if self.stream.write_all(&frame).is_err() {
            DISCORD_CONNECTED.store(false, Ordering::SeqCst);
            return false;
        }
        if self.stream.flush().is_err() {
            DISCORD_CONNECTED.store(false, Ordering::SeqCst);
            return false;
        }
        if opcode == OPCODE_FRAME {
            if self.stream.read_frame_timeout(IPC_READ_TIMEOUT).is_none() {
                DISCORD_CONNECTED.store(false, Ordering::SeqCst);
                return false;
            }
        }
        true
    }

    fn close_gracefully(&mut self) {
        let bye = json!({});
        let _ = self.send_json(OPCODE_CLOSE, &bye);
        DISCORD_CONNECTED.store(false, Ordering::SeqCst);
    }
}

#[cfg(target_os = "windows")]
fn wait_for_windows_pipe_bytes(file: &std::fs::File, min_bytes: u32, timeout: Duration) -> bool {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::System::Pipes::PeekNamedPipe;

    let handle = file.as_raw_handle() as _;
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        let mut bytes_avail: u32 = 0;
        let ok = unsafe {
            PeekNamedPipe(
                handle,
                std::ptr::null_mut(),
                0,
                std::ptr::null_mut(),
                &mut bytes_avail,
                std::ptr::null_mut(),
            )
        };
        if ok == 0 {
            return false;
        }
        if bytes_avail >= min_bytes {
            return true;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    false
}

#[cfg(target_os = "windows")]
struct WinNamedPipe(std::fs::File);

#[cfg(target_os = "windows")]
impl Read for WinNamedPipe {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        self.0.read(buf)
    }
}

#[cfg(target_os = "windows")]
impl Write for WinNamedPipe {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.write(buf)
    }

    fn flush(&mut self) -> std::io::Result<()> {
        self.0.flush()
    }
}

#[cfg(target_os = "windows")]
impl IpcStream for WinNamedPipe {
    fn read_frame_timeout(&mut self, timeout: Duration) -> Option<(u32, Vec<u8>)> {
        // 1. Aguarda o header de 8 bytes sem bloquear indefinidamente
        if !wait_for_windows_pipe_bytes(&self.0, 8, timeout) {
            return None;
        }
        let mut header = [0u8; 8];
        self.0.read_exact(&mut header).ok()?;
        let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
        let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
        if len > MAX_IPC_FRAME_BYTES {
            return None;
        }
        let mut buf = vec![0u8; len];
        if len > 0 {
            if !wait_for_windows_pipe_bytes(&self.0, len as u32, timeout) {
                return None;
            }
            self.0.read_exact(&mut buf).ok()?;
        }
        Some((opcode, buf))
    }
}

#[cfg(target_os = "windows")]
fn open_platform_ipc_pipe() -> Option<Box<dyn IpcStream>> {
    use std::fs::OpenOptions;
    for idx in 0..10 {
        let pipe_path = format!(r"\\.\pipe\discord-ipc-{idx}");
        if let Ok(file) = OpenOptions::new().read(true).write(true).open(&pipe_path) {
            return Some(Box::new(WinNamedPipe(file)));
        }
    }
    None
}

#[cfg(unix)]
fn open_platform_ipc_pipe() -> Option<Box<dyn IpcStream>> {
    use std::env;
    use std::os::unix::net::UnixStream;
    let dirs = [
        env::var("XDG_RUNTIME_DIR").ok(),
        env::var("TMPDIR").ok(),
        env::var("TMP").ok(),
        env::var("TEMP").ok(),
        Some("/tmp".to_string()),
    ];
    for dir in dirs.into_iter().flatten() {
        for idx in 0..10 {
            let candidates = [
                format!("{dir}/discord-ipc-{idx}"),
                format!("{dir}/app/com.discordapp.Discord/discord-ipc-{idx}"),
                format!("{dir}/snap.discord/discord-ipc-{idx}"),
            ];
            for path in candidates {
                if let Ok(sock) = UnixStream::connect(&path) {
                    let _ = sock.set_read_timeout(Some(std::time::Duration::from_secs(2)));
                    let _ = sock.set_write_timeout(Some(std::time::Duration::from_secs(2)));
                    return Some(Box::new(sock));
                }
            }
        }
    }
    None
}

#[cfg(not(any(target_os = "windows", unix)))]
fn open_platform_ipc_pipe() -> Option<Box<dyn IpcStream>> {
    None
}

fn current_unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn run_discord_worker(rx: Receiver<DiscordCommand>) {
    let pid = std::process::id();
    let mut conn: Option<DiscordConnection> = None;
    let mut nonce: u64 = 1;

    while let Ok(mut cmd) = rx.recv() {
        // Drena comandos intermediários acumulados para aplicar sempre o último estado (0 fila atrasada)
        while let Ok(newer) = rx.try_recv() {
            if matches!(newer, DiscordCommand::Shutdown) {
                cmd = DiscordCommand::Shutdown;
                break;
            }
            cmd = newer;
        }

        match cmd {
            DiscordCommand::SetPresence(payload) => {
                let desired_client_id = resolve_client_id(payload.client_id.as_deref());

                // Se o client_id mudou, reinicia a sessão IPC
                if let Some(existing) = conn.as_mut() {
                    if existing.client_id != desired_client_id {
                        existing.close_gracefully();
                        conn = None;
                    }
                }

                if conn.is_none() {
                    conn = DiscordConnection::connect(&desired_client_id);
                }

                let Some(active_conn) = conn.as_mut() else {
                    continue;
                };

                nonce = nonce.wrapping_add(1);
                let frame_json =
                    build_set_activity_payload(&payload, current_unix_seconds(), pid, nonce);

                if !active_conn.send_json(OPCODE_FRAME, &frame_json) {
                    // Tenta 1 reconexão silenciosa caso o Discord tenha sido reiniciado
                    conn = DiscordConnection::connect(&desired_client_id);
                    if let Some(reconnected) = conn.as_mut() {
                        nonce = nonce.wrapping_add(1);
                        let retry_json = build_set_activity_payload(
                            &payload,
                            current_unix_seconds(),
                            pid,
                            nonce,
                        );
                        if !reconnected.send_json(OPCODE_FRAME, &retry_json) {
                            conn = None;
                        }
                    }
                }
            }
            DiscordCommand::Clear => {
                if let Some(mut active_conn) = conn.take() {
                    nonce = nonce.wrapping_add(1);
                    let clear_json = build_clear_activity_payload(pid, nonce);
                    let _ = active_conn.send_json(OPCODE_FRAME, &clear_json);
                    active_conn.close_gracefully();
                } else {
                    DISCORD_CONNECTED.store(false, Ordering::SeqCst);
                }
            }
            DiscordCommand::Shutdown => {
                if let Some(mut active_conn) = conn.take() {
                    nonce = nonce.wrapping_add(1);
                    let clear_json = build_clear_activity_payload(pid, nonce);
                    let _ = active_conn.send_json(OPCODE_FRAME, &clear_json);
                    active_conn.close_gracefully();
                } else {
                    DISCORD_CONNECTED.store(false, Ordering::SeqCst);
                }
                break;
            }
        }
    }
    DISCORD_CONNECTED.store(false, Ordering::SeqCst);
}

fn get_or_spawn_discord_sender() -> Sender<DiscordCommand> {
    let slot = DISCORD_WORKER_TX.get_or_init(|| Mutex::new(None));
    let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(ref existing) = *guard {
        return existing.clone();
    }
    let (tx, rx) = mpsc::channel::<DiscordCommand>();
    let _ = std::thread::Builder::new()
        .name("tetplayer-discord-rpc".to_string())
        .spawn(move || run_discord_worker(rx));
    *guard = Some(tx.clone());
    tx
}

pub fn shutdown_discord_presence() {
    if let Some(slot) = DISCORD_WORKER_TX.get() {
        let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(tx) = guard.take() {
            let _ = tx.send(DiscordCommand::Shutdown);
        }
    }
    DISCORD_CONNECTED.store(false, Ordering::SeqCst);
}

#[tauri::command]
pub fn update_discord_presence(payload: DiscordPresencePayload) -> Result<(), String> {
    let tx = get_or_spawn_discord_sender();
    if let Err(mpsc::SendError(unsent)) = tx.send(DiscordCommand::SetPresence(payload)) {
        // Caso o worker tenha encerrado, reinicia sob demanda uma única vez preservando o payload real
        if let Some(slot) = DISCORD_WORKER_TX.get() {
            let mut guard = slot.lock().unwrap_or_else(|e| e.into_inner());
            *guard = None;
        }
        let _ = get_or_spawn_discord_sender().send(unsent);
    }
    Ok(())
}

#[tauri::command]
pub fn clear_discord_presence() -> Result<(), String> {
    if let Some(slot) = DISCORD_WORKER_TX.get() {
        let guard = slot.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(ref tx) = *guard {
            let _ = tx.send(DiscordCommand::Clear);
        }
    }
    DISCORD_CONNECTED.store(false, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub fn get_discord_rpc_status() -> bool {
    DISCORD_CONNECTED.load(Ordering::SeqCst)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_discord_text_bounds_and_utf8() {
        assert_eq!(sanitize_discord_text("X", "TetPlayer"), "X ");
        assert_eq!(sanitize_discord_text("  ", "Fallback"), "Fallback");
        let long_jp = "あ".repeat(140);
        let sanitized = sanitize_discord_text(&long_jp, "Fallback");
        assert_eq!(sanitized.chars().count(), 120);
        assert!(sanitized.ends_with('…'));
    }

    #[test]
    fn test_resolve_artwork_url_handles_oversized_lh3_urls() {
        let short_url = "https://lh3.googleusercontent.com/short=w544-h544";
        assert_eq!(
            resolve_discord_artwork_url(Some(short_url), Some("dQw4w9WgXcQ")),
            Some(short_url.to_string())
        );

        let huge_url = format!("https://lh3.googleusercontent.com/{}", "a".repeat(300));
        assert_eq!(
            resolve_discord_artwork_url(Some(&huge_url), Some("dQw4w9WgXcQ")),
            Some("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg".to_string())
        );

        // Bloqueia video_id malicioso
        assert_eq!(
            resolve_discord_artwork_url(None, Some("../evil")),
            None
        );
    }

    #[test]
    fn test_encode_ipc_frame_and_set_activity_payload() {
        let payload = DiscordPresencePayload {
            title: "ミステリー - Mystery".to_string(),
            artist: "MIMI".to_string(),
            album: Some("Single".to_string()),
            video_id: Some("abc_123-XYZ".to_string()),
            artwork_url: Some("https://i.ytimg.com/vi/abc_123-XYZ/hqdefault.jpg".to_string()),
            is_playing: true,
            elapsed_seconds: Some(36.0),
            duration_seconds: Some(173.0),
            client_id: None,
        };

        let msg = build_set_activity_payload(&payload, 1_700_000_100, 4242, 7);
        assert_eq!(msg["cmd"], "SET_ACTIVITY");
        assert_eq!(msg["args"]["pid"], 4242);
        assert_eq!(msg["args"]["activity"]["type"], 2);
        assert_eq!(msg["args"]["activity"]["details"], "ミステリー - Mystery");
        assert_eq!(msg["args"]["activity"]["state"], "MIMI");
        assert_eq!(msg["args"]["activity"]["timestamps"]["start"], 1_700_000_064);
        assert_eq!(msg["args"]["activity"]["timestamps"]["end"], 1_700_000_237);
        assert_eq!(
            msg["args"]["activity"]["buttons"][0]["url"],
            "https://music.youtube.com/watch?v=abc_123-XYZ"
        );

        // Quando pausado, remove timestamps e marca "Pausado • MIMI"
        let mut paused = payload.clone();
        paused.is_playing = false;
        let paused_msg = build_set_activity_payload(&paused, 1_700_000_100, 4242, 8);
        assert!(paused_msg["args"]["activity"].get("timestamps").is_none());
        assert_eq!(paused_msg["args"]["activity"]["state"], "Pausado • MIMI");

        let frame = encode_ipc_frame(OPCODE_FRAME, &msg).expect("frame válido");
        let op = u32::from_le_bytes([frame[0], frame[1], frame[2], frame[3]]);
        let len = u32::from_le_bytes([frame[4], frame[5], frame[6], frame[7]]) as usize;
        assert_eq!(op, OPCODE_FRAME);
        assert_eq!(len, frame.len() - 8);
    }
}
