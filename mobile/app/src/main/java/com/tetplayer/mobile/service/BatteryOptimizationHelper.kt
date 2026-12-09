package com.tetplayer.mobile.service

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings

object BatteryOptimizationHelper {

    fun isIgnoringBatteryOptimizations(context: Context): Boolean {
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return true
        return pm.isIgnoringBatteryOptimizations(context.packageName)
    }

    fun getOemGuidanceHint(): String? {
        val brand = "${Build.MANUFACTURER} ${Build.BRAND}".lowercase()
        return when {
            "xiaomi" in brand || "redmi" in brand || "poco" in brand ->
                "Em Xiaomi/HyperOS/MIUI: defina Economia de bateria = 'Nenhuma restrição' para não cortar o Wi-Fi com a tela apagada."
            "samsung" in brand ->
                "Em Samsung One UI: em Bateria do app, marque 'Não restrito' para reprodução contínua."
            "oppo" in brand || "realme" in brand || "oneplus" in brand ->
                "Em ColorOS/OxygenOS: habilite 'Permitir atividade em segundo plano' nas informações do app."
            "motorola" in brand ->
                "Em Motorola: permita uso irrestrito em segundo plano para manter o áudio estável."
            else -> null
        }
    }

    @SuppressLint("BatteryLife")
    fun requestIgnoreBatteryOptimizations(context: Context) {
        val pkgUri = Uri.parse("package:${context.packageName}")
        val candidates = listOf(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkgUri),
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri),
        )
        for (intent in candidates) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(intent)
                return
            } catch (_: Exception) {
                // Tenta o próximo fallback de configurações do Android
            }
        }
    }
}
