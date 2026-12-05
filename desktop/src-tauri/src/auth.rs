use base64::Engine;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuthSession {
    pub is_authenticated: bool,
    pub user_name: Option<String>,
    pub email: Option<String>,
    pub avatar_url: Option<String>,
    pub cookie_header: String,
    pub sapisid: Option<String>,
    pub auth_user: Option<String>,
    pub browser: String,
    pub profile: String,
}

/// DTO seguro enviado ao frontend via IPC e eventos, sem expor credenciais sensíveis (`cookie_header`/`sapisid`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicAuthStatus {
    pub is_authenticated: bool,
    pub user_name: Option<String>,
    pub email: Option<String>,
    pub avatar_url: Option<String>,
    pub auth_user: Option<String>,
    pub browser: String,
    pub profile: String,
}

impl From<&AuthSession> for PublicAuthStatus {
    fn from(session: &AuthSession) -> Self {
        Self {
            is_authenticated: session.is_authenticated,
            user_name: session.user_name.clone(),
            email: session.email.clone(),
            avatar_url: session.avatar_url.clone(),
            auth_user: session.auth_user.clone(),
            browser: session.browser.clone(),
            profile: session.profile.clone(),
        }
    }
}

impl Default for AuthSession {
    fn default() -> Self {
        Self {
            is_authenticated: false,
            user_name: None,
            email: None,
            avatar_url: None,
            cookie_header: String::new(),
            sapisid: None,
            auth_user: Some("0".to_string()),
            browser: "Conta Google".to_string(),
            profile: "Default".to_string(),
        }
    }
}

pub fn generate_sapisid_hash(sapisid: &str, origin: &str) -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let to_hash = format!("{now} {sapisid} {origin}");
    let mut hasher = Sha1::new();
    hasher.update(to_hash.as_bytes());
    let hash = hex::encode(hasher.finalize());
    format!("SAPISIDHASH {now}_{hash}")
}

/// Verifica se um cookie é estritamente relevante para a autenticação e sessão do YouTube Music.
/// Descarta cookies de outros serviços Google (ex: Docs, Drive, Gmail, Ads, Cloud)
/// que chegam a acumular 70KB+ e disparam o erro HTTP 413 (Payload Too Large).
pub fn is_relevant_youtube_cookie(name: &str) -> bool {
    matches!(
        name,
        "SAPISID"
            | "__Secure-1PAPISID"
            | "__Secure-3PAPISID"
            | "APISID"
            | "SSID"
            | "HSID"
            | "SID"
            | "__Secure-1PSID"
            | "__Secure-3PSID"
            | "LOGIN_INFO"
            | "VISITOR_INFO1_LIVE"
            | "VISITOR_PRIVACY_METADATA"
            | "YSC"
            | "PREF"
            | "wide"
            | "SIDCC"
            | "__Secure-1PSIDCC"
            | "__Secure-3PSIDCC"
            | "__Secure-1PSIDTS"
            | "__Secure-3PSIDTS"
            | "__Secure-ROLLOUT_TOKEN"
            | "__Secure-OSID"
            | "SOCS"
            | "CONSENT"
            | "DEVICE_INFO"
            | "GPS"
    )
}

/// Valida se o valor do cookie é ASCII válido para uso em cabeçalhos HTTP
pub fn is_valid_cookie_val(v: &str) -> bool {
    !v.is_empty() && v.bytes().all(|b| b >= 0x20 && b <= 0x7E && b != b';')
}

pub const GOOGLE_AUTH_CACHE_KEY: &str = "tetplayer_google_session";
const DPAPI_PREFIX: &str = "__dpapi__:";

#[cfg(target_os = "windows")]
mod dpapi {
    use core::ffi::c_void;

    #[repr(C)]
    pub struct DataBlob {
        pub cb_data: u32,
        pub pb_data: *mut u8,
    }

    pub const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;

    #[link(name = "crypt32")]
    unsafe extern "system" {
        pub fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *const c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;

        pub fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut c_void,
            p_prompt_struct: *const c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }
}

#[cfg(target_os = "windows")]
fn protect_session_payload(plaintext: &str) -> Result<String, String> {
    use windows_sys::Win32::Foundation::LocalFree;

    let bytes = plaintext.as_bytes();
    let in_blob = dpapi::DataBlob {
        cb_data: u32::try_from(bytes.len()).map_err(|_| "Payload de sessão excede limite DPAPI.".to_string())?,
        pb_data: bytes.as_ptr() as *mut u8,
    };
    let mut out_blob = dpapi::DataBlob {
        cb_data: 0,
        pb_data: std::ptr::null_mut(),
    };

    let ok = unsafe {
        dpapi::CryptProtectData(
            &in_blob,
            std::ptr::null(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null(),
            dpapi::CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
    };

    if ok == 0 || out_blob.pb_data.is_null() {
        return Err("Falha ao criptografar sessão Google com Windows DPAPI.".to_string());
    }

    let encrypted = unsafe {
        let slice = std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize);
        let vec = slice.to_vec();
        LocalFree(out_blob.pb_data.cast());
        vec
    };

    let encoded = base64::engine::general_purpose::STANDARD.encode(encrypted);
    Ok(format!("{DPAPI_PREFIX}{encoded}"))
}

#[cfg(not(target_os = "windows"))]
fn protect_session_payload(plaintext: &str) -> Result<String, String> {
    Ok(plaintext.to_string())
}

#[cfg(target_os = "windows")]
fn unprotect_session_payload(stored: &str) -> Result<String, String> {
    use windows_sys::Win32::Foundation::LocalFree;

    let Some(b64) = stored.strip_prefix(DPAPI_PREFIX) else {
        return Ok(stored.to_string());
    };

    let encrypted = base64::engine::general_purpose::STANDARD
        .decode(b64)
        .map_err(|e| format!("Sessão criptografada corrompida (base64): {e}"))?;

    let in_blob = dpapi::DataBlob {
        cb_data: u32::try_from(encrypted.len()).map_err(|_| "Sessão criptografada excede limite DPAPI.".to_string())?,
        pb_data: encrypted.as_ptr() as *mut u8,
    };
    let mut out_blob = dpapi::DataBlob {
        cb_data: 0,
        pb_data: std::ptr::null_mut(),
    };

    let ok = unsafe {
        dpapi::CryptUnprotectData(
            &in_blob,
            std::ptr::null_mut(),
            std::ptr::null(),
            std::ptr::null_mut(),
            std::ptr::null(),
            dpapi::CRYPTPROTECT_UI_FORBIDDEN,
            &mut out_blob,
        )
    };

    if ok == 0 || out_blob.pb_data.is_null() {
        return Err("Falha ao descriptografar sessão Google com Windows DPAPI.".to_string());
    }

    let decrypted = unsafe {
        let slice = std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize);
        let vec = slice.to_vec();
        LocalFree(out_blob.pb_data.cast());
        vec
    };

    String::from_utf8(decrypted).map_err(|e| format!("Sessão descriptografada não é UTF-8 válido: {e}"))
}

#[cfg(not(target_os = "windows"))]
fn unprotect_session_payload(stored: &str) -> Result<String, String> {
    Ok(stored.strip_prefix(DPAPI_PREFIX).unwrap_or(stored).to_string())
}

/// Carrega a sessão salva da conta Google persistida no SQLite do app (suporta migração transparente de texto claro para DPAPI)
pub fn load_saved_google_session() -> Option<AuthSession> {
    if let Ok(Some(raw_stored)) = crate::stats::get_cache_entry(GOOGLE_AUTH_CACHE_KEY) {
        let was_plaintext = !raw_stored.starts_with(DPAPI_PREFIX);
        let json_str = match unprotect_session_payload(&raw_stored) {
            Ok(s) => s,
            Err(_) => {
                let _ = clear_saved_google_session();
                return None;
            }
        };

        if let Ok(session) = serde_json::from_str::<AuthSession>(&json_str) {
            // Requer obrigatoriamente LOGIN_INFO para garantir que a sessão é válida no YouTube Music
            if session.is_authenticated
                && session.cookie_header.contains("LOGIN_INFO")
                && (!session.cookie_header.is_empty() || session.sapisid.is_some())
            {
                if was_plaintext {
                    // Migra silenciosamente sessões legadas em texto claro para DPAPI
                    let _ = save_google_session(&session);
                }
                return Some(session);
            } else {
                // Descarta sessões gravadas incompletas (ex: fechamento antes do redirect ao YTM)
                let _ = clear_saved_google_session();
            }
        }
    }
    None
}

/// Salva a sessão ativa da conta Google no SQLite cifrada via Windows DPAPI
pub fn save_google_session(session: &AuthSession) -> Result<(), String> {
    let json_str = serde_json::to_string(session)
        .map_err(|e| format!("Erro ao serializar sessão Google: {e}"))?;
    let protected = protect_session_payload(&json_str)?;
    crate::stats::set_cache_entry(GOOGLE_AUTH_CACHE_KEY, &protected)
}

/// Remove a sessão da conta Google (logout completo)
pub fn clear_saved_google_session() -> Result<(), String> {
    crate::stats::delete_cache_entry(GOOGLE_AUTH_CACHE_KEY)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_relevant_youtube_cookie_filter() {
        assert!(is_relevant_youtube_cookie("SAPISID"));
        assert!(is_relevant_youtube_cookie("__Secure-3PAPISID"));
        assert!(is_relevant_youtube_cookie("LOGIN_INFO"));
        assert!(is_relevant_youtube_cookie("VISITOR_INFO1_LIVE"));

        // Cookies irrelevantes/ruidosos de outros serviços Google que devem ser filtrados
        assert!(!is_relevant_youtube_cookie("ST-1099qfh"));
        assert!(!is_relevant_youtube_cookie("__Host-GMAIL_SCH_GML"));
        assert!(!is_relevant_youtube_cookie("django_language"));
        assert!(!is_relevant_youtube_cookie("ACCOUNT_CHOOSER"));
        assert!(!is_relevant_youtube_cookie("_GRECAPTCHA"));
    }

    #[test]
    fn test_valid_cookie_val() {
        assert!(is_valid_cookie_val("valid_value_123_abc"));
        assert!(!is_valid_cookie_val(""));
        assert!(!is_valid_cookie_val("val;with;semicolon"));
    }

    #[test]
    fn test_auth_session_default() {
        let session = AuthSession::default();
        assert!(!session.is_authenticated);
        assert_eq!(session.browser, "Conta Google");
    }

    #[test]
    fn test_public_auth_status_redacts_secrets() {
        let session = AuthSession {
            is_authenticated: true,
            user_name: Some("Tester".to_string()),
            email: Some("tester@example.com".to_string()),
            avatar_url: None,
            cookie_header: "SAPISID=secret123; LOGIN_INFO=supersecret".to_string(),
            sapisid: Some("secret123".to_string()),
            auth_user: Some("0".to_string()),
            browser: "Conta Google".to_string(),
            profile: "Default".to_string(),
        };
        let public_status = PublicAuthStatus::from(&session);
        let serialized = serde_json::to_string(&public_status).unwrap();
        assert!(!serialized.contains("cookie_header"));
        assert!(!serialized.contains("sapisid"));
        assert!(!serialized.contains("secret123"));
        assert!(!serialized.contains("supersecret"));
    }

    #[test]
    fn test_dpapi_payload_roundtrip() {
        let sample = r#"{"is_authenticated":true,"cookie_header":"LOGIN_INFO=abc"}"#;
        let protected = protect_session_payload(sample).unwrap();
        #[cfg(target_os = "windows")]
        {
            assert!(protected.starts_with(DPAPI_PREFIX));
            assert!(!protected.contains("LOGIN_INFO"));
        }
        let restored = unprotect_session_payload(&protected).unwrap();
        assert_eq!(restored, sample);
    }
}
