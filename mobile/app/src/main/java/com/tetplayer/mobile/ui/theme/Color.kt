package com.tetplayer.mobile.ui.theme

import androidx.compose.ui.graphics.Color

// Superfícies e Tipografia Oficiais do TetPlayer Design System
val TetBgPrimary = Color(0xFF0B0C10)
val TetBgOled = Color(0xFF000000)
val TetSurfaceCard = Color(0xFF12141C)
val TetSurfaceOledCard = Color(0xFF090A0F)
val TetSurfaceElevated = Color(0xFF171A24)
val TetBorderSubtle = Color(0xFF232733)
val TetTextWhite = Color(0xFFFFFFFF)
val TetTextPrimary = Color(0xFFE4E6F0)
val TetTextSecondary = Color(0xFF9499AE)
val TetTextMuted = Color(0xFF5D6277)
val TetStatusEmerald = Color(0xFF10B981)

data class TetThemeTokens(
    val id: String,
    val label: String,
    val primary: Color,
    val hover: Color,
    val text: Color,
    val subtle: Color,
    val border: Color,
    val glow: Color,
)

object TetThemePalettes {
    val Ruby = TetThemeTokens(
        id = "ruby",
        label = "TetPlayer Ruby",
        primary = Color(0xFFEF4444),
        hover = Color(0xFFDC2626),
        text = Color(0xFFF87171),
        subtle = Color(0x29EF4444),
        border = Color(0x66EF4444),
        glow = Color(0xD9EF4444),
    )

    val Rose = TetThemeTokens(
        id = "rose",
        label = "Neon Rose",
        primary = Color(0xFFEC4899),
        hover = Color(0xFFDB2777),
        text = Color(0xFFF472B6),
        subtle = Color(0x2EEC4899),
        border = Color(0x6BEC4899),
        glow = Color(0xD9EC4899),
    )

    val Indigo = TetThemeTokens(
        id = "indigo",
        label = "Cyber Indigo",
        primary = Color(0xFF8B5CF6),
        hover = Color(0xFF7C3AED),
        text = Color(0xFFA78BFA),
        subtle = Color(0x2E8B5CF6),
        border = Color(0x6B8B5CF6),
        glow = Color(0xD98B5CF6),
    )

    val Ocean = TetThemeTokens(
        id = "ocean",
        label = "Ocean Blue",
        primary = Color(0xFF0EA5E9),
        hover = Color(0xFF0284C7),
        text = Color(0xFF38BDF8),
        subtle = Color(0x2E0EA5E9),
        border = Color(0x6B0EA5E9),
        glow = Color(0xD90EA5E9),
    )

    val Emerald = TetThemeTokens(
        id = "emerald",
        label = "Emerald Wave",
        primary = Color(0xFF10B981),
        hover = Color(0xFF059669),
        text = Color(0xFF34D399),
        subtle = Color(0x2E10B981),
        border = Color(0x6B10B981),
        glow = Color(0xD910B981),
    )

    val Lime = TetThemeTokens(
        id = "lime",
        label = "Cyber Lime",
        primary = Color(0xFF84CC16),
        hover = Color(0xFF65A30D),
        text = Color(0xFFA3E635),
        subtle = Color(0x2E84CC16),
        border = Color(0x6B84CC16),
        glow = Color(0xD984CC16),
    )

    val Amber = TetThemeTokens(
        id = "amber",
        label = "Solar Gold",
        primary = Color(0xFFEAB308),
        hover = Color(0xFFCA8A04),
        text = Color(0xFFFACC15),
        subtle = Color(0x2EEAB308),
        border = Color(0x73EAB308),
        glow = Color(0xD9EAB308),
    )

    val Sunset = TetThemeTokens(
        id = "sunset",
        label = "Sunset Orange",
        primary = Color(0xFFF97316),
        hover = Color(0xFFEA580C),
        text = Color(0xFFFB923C),
        subtle = Color(0x2EF97316),
        border = Color(0x6BF97316),
        glow = Color(0xD9F97316),
    )

    val ChameleonDefault = Ruby.copy(id = "chameleon", label = "Camaleão (Capa)")

    val AllSelectable: List<TetThemeTokens> = listOf(
        ChameleonDefault,
        Ruby,
        Rose,
        Indigo,
        Ocean,
        Emerald,
        Lime,
        Amber,
        Sunset,
    )

    fun resolve(themeId: String, dynamicCoverAccent: Color? = null): TetThemeTokens {
        if (themeId == "chameleon" && dynamicCoverAccent != null) {
            return TetThemeTokens(
                id = "chameleon",
                label = "Camaleão (Capa)",
                primary = dynamicCoverAccent,
                hover = dynamicCoverAccent.copy(alpha = 0.9f),
                text = dynamicCoverAccent,
                subtle = dynamicCoverAccent.copy(alpha = 0.18f),
                border = dynamicCoverAccent.copy(alpha = 0.42f),
                glow = dynamicCoverAccent.copy(alpha = 0.85f),
            )
        }
        return when (themeId.lowercase()) {
            "chameleon" -> ChameleonDefault
            "ruby" -> Ruby
            "rose" -> Rose
            "indigo" -> Indigo
            "ocean" -> Ocean
            "emerald" -> Emerald
            "lime", "monochrome" -> Lime
            "amber" -> Amber
            "sunset" -> Sunset
            else -> Ruby
        }
    }
}
