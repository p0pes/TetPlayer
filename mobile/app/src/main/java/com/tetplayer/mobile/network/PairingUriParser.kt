package com.tetplayer.mobile.network

import java.net.URI
import java.net.URLDecoder

data class ParsedPairingConfig(
    val host: String,
    val port: Int,
    val token: String,
    val hostName: String,
)

object PairingUriParser {
    fun isAllowedLanHost(host: String): Boolean {
        val trimmed = host.trim().lowercase()
        if (trimmed.isEmpty()) return false
        if (trimmed == "localhost" || trimmed.endsWith(".local") || trimmed.endsWith(".local.")) {
            return true
        }
        val parts = trimmed.split('.')
        if (parts.size != 4) return false
        val octets = parts.map { it.toIntOrNull() ?: return false }
        if (octets.any { it !in 0..255 }) return false

        val a = octets[0]
        val b = octets[1]
        return when {
            a == 10 -> true // Inclui 10.x.x.x e 10.0.2.2 (Android Emulator -> Host)
            a == 127 -> true
            a == 192 && b == 168 -> true
            a == 172 && b in 16..31 -> true
            a == 169 && b == 254 -> true // Link-local
            a == 100 && b in 64..127 -> true // Tailscale / CGNAT
            else -> false
        }
    }

    fun parse(rawInput: String): ParsedPairingConfig? {
        val trimmed = rawInput.trim()
        if (!trimmed.startsWith("tetplayer://", ignoreCase = true)) {
            return null
        }
        return try {
            val uri = URI(trimmed)
            val params = uri.rawQuery
                ?.split('&')
                ?.mapNotNull { pair ->
                    val idx = pair.indexOf('=')
                    if (idx <= 0) null
                    else {
                        val k = URLDecoder.decode(pair.substring(0, idx), "UTF-8")
                        val v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8")
                        k to v
                    }
                }
                ?.toMap()
                .orEmpty()

            val host = params["host"]?.trim().orEmpty()
            val port = params["port"]?.trim()?.toIntOrNull() ?: 45825
            val token = params["token"]?.trim()?.uppercase().orEmpty()
            val name = params["name"]?.trim().orEmpty().ifEmpty { "TetPlayer PC" }

            if (!isAllowedLanHost(host) || port !in 1..65535 || token.isEmpty()) {
                null
            } else {
                ParsedPairingConfig(
                    host = host,
                    port = port,
                    token = token,
                    hostName = name,
                )
            }
        } catch (_: Exception) {
            null
        }
    }
}
