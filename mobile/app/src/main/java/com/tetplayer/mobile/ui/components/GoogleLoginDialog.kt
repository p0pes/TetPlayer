package com.tetplayer.mobile.ui.components

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetBgPrimary
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTypography

private const val GOOGLE_YTM_LOGIN_URL =
    "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F"

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun GoogleLoginDialog(
    onCookiesCaptured: (String) -> Boolean,
    onDismiss: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    var isPageLoading by remember { mutableStateOf(true) }
    var hasCaptured by remember { mutableStateOf(false) }
    var webViewRef by remember { mutableStateOf<WebView?>(null) }

    DisposableEffect(Unit) {
        onDispose {
            webViewRef?.apply {
                stopLoading()
                destroy()
            }
            webViewRef = null
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = true,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(TetBgPrimary)
                .statusBarsPadding(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(TetSurfaceCard)
                    .padding(horizontal = 14.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Lock,
                        contentDescription = null,
                        tint = tokens.primary,
                        modifier = Modifier.size(18.dp),
                    )
                    Column {
                        Text("Entrar com Google", style = TetTypography.titleMedium)
                        Text(
                            "Sessão criptografada no Android Keystore",
                            style = TetTypography.labelSmall,
                            color = TetTextSecondary,
                        )
                    }
                }
                IconButton(onClick = onDismiss) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Fechar login",
                        tint = TetTextSecondary,
                    )
                }
            }

            Box(modifier = Modifier.fillMaxSize()) {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { ctx ->
                        WebView(ctx).apply {
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT,
                            )
                            val cm = CookieManager.getInstance()
                            cm.setAcceptCookie(true)
                            cm.setAcceptThirdPartyCookies(this, true)

                            settings.apply {
                                javaScriptEnabled = true
                                domStorageEnabled = true
                                // Remove token "; wv" para evitar bloqueio 403 disallowed_useragent no OAuth Google
                                userAgentString = userAgentString
                                    .replace("; wv", "")
                                    .replace(Regex("Version/\\d+\\.\\d+\\s*"), "")
                            }

                            webViewClient = object : WebViewClient() {
                                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                                    isPageLoading = true
                                    tryCaptureSession(url)
                                }

                                override fun onPageFinished(view: WebView?, url: String?) {
                                    isPageLoading = false
                                    CookieManager.getInstance().flush()
                                    tryCaptureSession(url)
                                }

                                private fun tryCaptureSession(url: String?) {
                                    if (hasCaptured || url.isNullOrBlank()) return
                                    val isOnYouTube = url.contains("music.youtube.com") ||
                                        (url.contains("youtube.com") &&
                                            !url.contains("accounts.google.com") &&
                                            !url.contains("accounts.youtube.com"))
                                    if (!isOnYouTube) return

                                    val cookies = CookieManager.getInstance()
                                        .getCookie("https://music.youtube.com")
                                        .orEmpty()
                                    if (cookies.contains("SAPISID=") || cookies.contains("__Secure-3PAPISID=")) {
                                        if (onCookiesCaptured(cookies)) {
                                            hasCaptured = true
                                            onDismiss()
                                        }
                                    }
                                }
                            }

                            loadUrl(GOOGLE_YTM_LOGIN_URL)
                            webViewRef = this
                        }
                    }
                )

                if (isPageLoading) {
                    CircularProgressIndicator(
                        color = tokens.primary,
                        strokeWidth = 2.5.dp,
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(top = 16.dp)
                            .size(28.dp),
                    )
                }
            }
        }
    }
}
