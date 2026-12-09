package com.tetplayer.mobile.ui.theme

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

val LocalTetTokens = staticCompositionLocalOf { TetThemePalettes.Ruby }
val LocalTetBaseBg = staticCompositionLocalOf { TetBgPrimary }

@Composable
fun TetPlayerMobileTheme(
    themeId: String = "ruby",
    dynamicCoverAccent: Color? = null,
    oledAbyss: Boolean = false,
    content: @Composable () -> Unit,
) {
    val rawTokens = TetThemePalettes.resolve(themeId, dynamicCoverAccent)
    val animSpec = tween<Color>(durationMillis = 750, easing = FastOutSlowInEasing)

    val animatedPrimary by animateColorAsState(rawTokens.primary, animSpec, label = "tet_primary")
    val animatedText by animateColorAsState(rawTokens.text, animSpec, label = "tet_text")
    val animatedSubtle by animateColorAsState(rawTokens.subtle, animSpec, label = "tet_subtle")
    val animatedBorder by animateColorAsState(rawTokens.border, animSpec, label = "tet_border")
    val animatedGlow by animateColorAsState(rawTokens.glow, animSpec, label = "tet_glow")
    val baseBg by animateColorAsState(
        targetValue = if (oledAbyss) TetBgOled else TetBgPrimary,
        animationSpec = tween(350, easing = FastOutSlowInEasing),
        label = "tet_base_bg",
    )

    val smoothTokens = rawTokens.copy(
        primary = animatedPrimary,
        text = animatedText,
        subtle = animatedSubtle,
        border = animatedBorder,
        glow = animatedGlow,
    )

    val colorScheme = darkColorScheme(
        primary = smoothTokens.primary,
        onPrimary = TetTextWhite,
        secondary = TetStatusEmerald,
        background = baseBg,
        onBackground = TetTextPrimary,
        surface = if (oledAbyss) TetSurfaceOledCard else TetSurfaceCard,
        surfaceVariant = TetSurfaceElevated,
        onSurface = TetTextPrimary,
        onSurfaceVariant = TetTextSecondary,
        outline = TetBorderSubtle,
    )

    CompositionLocalProvider(
        LocalTetTokens provides smoothTokens,
        LocalTetBaseBg provides baseBg,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = TetTypography,
            content = content,
        )
    }
}
