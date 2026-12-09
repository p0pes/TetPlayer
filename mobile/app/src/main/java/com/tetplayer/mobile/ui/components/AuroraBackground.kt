package com.tetplayer.mobile.ui.components

import android.graphics.Bitmap
import android.graphics.RuntimeShader
import android.graphics.drawable.BitmapDrawable
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.BlurredEdgeTreatment
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.graphics.ColorUtils
import androidx.palette.graphics.Palette
import coil.compose.AsyncImage
import coil.imageLoader
import coil.request.ImageRequest
import coil.request.SuccessResult
import com.tetplayer.mobile.data.BackdropStyle
import com.tetplayer.mobile.ui.theme.LocalTetBaseBg
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.concurrent.ConcurrentHashMap

@Immutable
data class AuroraPalette(
    val color1: Color,
    val color2: Color,
    val color3: Color,
    val chameleonAccent: Color,
    val meshColor1: Color = color1.copy(alpha = 1f),
    val meshColor2: Color = color2.copy(alpha = 1f),
    val meshColor3: Color = color3.copy(alpha = 1f),
    val meshColor4: Color = Color(0xFF141827),
    val dominantGlow: Color = chameleonAccent,
    val averageLuminance: Float = 0.18f,
) {
    val isLightArtwork: Boolean get() = averageLuminance >= 0.46f
}

@Immutable
data class AdaptiveScrimSpec(
    val blurImageAlpha: Float,
    val topAlpha: Float,
    val midAlpha: Float,
    val lowerMidAlpha: Float,
    val bottomAlpha: Float,
)

/**
 * Resolve o clássico problema de contraste quebrado sobre capas brancas/amarelas (YouTube Music):
 * ajusta dinamicamente a intensidade da vinheta e do blur conforme a luminância média real da capa.
 */
object AdaptiveScrimCalculator {
    fun compute(averageLuminance: Float): AdaptiveScrimSpec {
        val lum = averageLuminance.coerceIn(0f, 1f)
        // Interpola suavemente entre capa escura (lum <= 0.20) e capa muito clara (lum >= 0.72)
        val t = ((lum - 0.20f) / 0.52f).coerceIn(0f, 1f)
        return AdaptiveScrimSpec(
            blurImageAlpha = lerp(0.68f, 0.36f, t),
            topAlpha = lerp(0.42f, 0.74f, t),
            midAlpha = lerp(0.30f, 0.68f, t),
            lowerMidAlpha = lerp(0.74f, 0.89f, t),
            bottomAlpha = lerp(0.92f, 0.97f, t),
        )
    }

    private fun lerp(a: Float, b: Float, t: Float): Float = a + (b - a) * t
}

val DefaultAuroraPalette = AuroraPalette(
    color1 = Color(0x38DC2626),
    color2 = Color(0x286366F1),
    color3 = Color(0x2014B8A6),
    chameleonAccent = Color(0xFFEF4444),
    meshColor1 = Color(0xFF5A1624),
    meshColor2 = Color(0xFF1C234B),
    meshColor3 = Color(0xFF10373A),
    meshColor4 = Color(0xFF11131D),
    dominantGlow = Color(0xFFEF4444),
    averageLuminance = 0.18f,
)

private val paletteMemoryCache = ConcurrentHashMap<String, AuroraPalette>()

private fun normalizeVibrantAccent(argb: Int): Color {
    val hsl = FloatArray(3)
    ColorUtils.colorToHSL(argb, hsl)
    hsl[1] = hsl[1].coerceIn(0.55f, 0.90f)
    hsl[2] = hsl[2].coerceIn(0.54f, 0.66f)
    return Color(ColorUtils.HSLToColor(hsl))
}

private fun normalizeMeshColor(argb: Int, maxLightness: Float = 0.34f, minSat: Float = 0.30f): Color {
    val hsl = FloatArray(3)
    ColorUtils.colorToHSL(argb, hsl)
    hsl[1] = hsl[1].coerceIn(minSat, 0.85f)
    hsl[2] = hsl[2].coerceIn(0.10f, maxLightness)
    return Color(ColorUtils.HSLToColor(hsl))
}

private fun computeBitmapAverageLuminance(bitmap: Bitmap): Float {
    val w = bitmap.width
    val h = bitmap.height
    if (w <= 0 || h <= 0) return 0.2f
    val stepX = (w / 12).coerceAtLeast(1)
    val stepY = (h / 12).coerceAtLeast(1)
    var sum = 0.0
    var count = 0
    var y = 0
    while (y < h) {
        var x = 0
        while (x < w) {
            sum += ColorUtils.calculateLuminance(bitmap.getPixel(x, y))
            count++
            x += stepX
        }
        y += stepY
    }
    return if (count > 0) (sum / count).toFloat().coerceIn(0f, 1f) else 0.2f
}

@Composable
fun rememberArtworkAuroraPalette(artworkUrl: String?, onExtracted: (AuroraPalette) -> Unit) {
    val context = LocalContext.current
    LaunchedEffect(artworkUrl) {
        if (artworkUrl.isNullOrBlank()) {
            onExtracted(DefaultAuroraPalette)
            return@LaunchedEffect
        }
        paletteMemoryCache[artworkUrl]?.let { cached ->
            onExtracted(cached)
            return@LaunchedEffect
        }

        val extracted = withContext(Dispatchers.IO) {
            try {
                val req = ImageRequest.Builder(context)
                    .data(artworkUrl)
                    .allowHardware(false)
                    .size(96)
                    .build()
                val res = context.imageLoader.execute(req)
                val bitmap = (res as? SuccessResult)?.drawable?.let { it as? BitmapDrawable }?.bitmap
                if (bitmap != null) {
                    val p = Palette.from(bitmap).maximumColorCount(12).generate()
                    val avgLum = computeBitmapAverageLuminance(bitmap)
                    val c1 = p.getVibrantColor(p.getDominantColor(0xFFDC2626.toInt()))
                    val c2 = p.getDarkVibrantColor(p.getMutedColor(0xFF6366F1.toInt()))
                    val c3 = p.getLightVibrantColor(p.getLightMutedColor(0xFF14B8A6.toInt()))
                    val c4 = p.getDarkMutedColor(0xFF10131F.toInt())

                    // Se a capa for muito clara, modera o alpha da Aurora e a luminosidade da Malha
                    val maxMeshL = if (avgLum > 0.50f) 0.24f else 0.34f
                    val auroraScale = if (avgLum > 0.50f) 0.72f else 1.0f

                    AuroraPalette(
                        color1 = Color(c1).copy(alpha = 0.24f * auroraScale),
                        color2 = Color(c2).copy(alpha = 0.16f * auroraScale),
                        color3 = Color(c3).copy(alpha = 0.12f * auroraScale),
                        chameleonAccent = normalizeVibrantAccent(c1),
                        meshColor1 = normalizeMeshColor(c1, maxLightness = maxMeshL, minSat = 0.38f),
                        meshColor2 = normalizeMeshColor(c2, maxLightness = maxMeshL * 0.90f, minSat = 0.30f),
                        meshColor3 = normalizeMeshColor(c3, maxLightness = maxMeshL * 0.82f, minSat = 0.28f),
                        meshColor4 = normalizeMeshColor(c4, maxLightness = 0.14f, minSat = 0.15f),
                        dominantGlow = normalizeVibrantAccent(c1),
                        averageLuminance = avgLum,
                    )
                } else {
                    DefaultAuroraPalette
                }
            } catch (_: Exception) {
                DefaultAuroraPalette
            }
        }
        if (paletteMemoryCache.size >= 48) {
            paletteMemoryCache.clear()
        }
        paletteMemoryCache[artworkUrl] = extracted
        onExtracted(extracted)
    }
}

/**
 * Fundo Aurora atmosférico fiel ao TetPlayer Desktop:
 * - Irmão folha isolado (0 recomposições da árvore principal)
 * - Respeita OLED Abyss (#000000) quando ativado.
 */
@Composable
fun AuroraBackground(
    palette: AuroraPalette,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val baseBg = LocalTetBaseBg.current
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(baseBg)
    ) {
        if (enabled) {
            AuroraLayer(palette = palette)
        }
        content()
    }
}

@Composable
private fun AuroraLayer(palette: AuroraPalette) {
    val context = LocalContext.current
    val animatorScale = remember(context) {
        try {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            )
        } catch (_: Exception) {
            1f
        }
    }

    val colorSpec = tween<Color>(durationMillis = 750, easing = FastOutSlowInEasing)
    val c1 by animateColorAsState(palette.color1, colorSpec, label = "aurora1")
    val c2 by animateColorAsState(palette.color2, colorSpec, label = "aurora2")
    val c3 by animateColorAsState(palette.color3, colorSpec, label = "aurora3")

    val shouldAnimate = animatorScale > 0f
    val infinite = rememberInfiniteTransition(label = "aurora_breathe")
    val breathe by infinite.animateFloat(
        initialValue = 0f,
        targetValue = if (shouldAnimate) 1f else 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 12000, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "breathe_phase",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer {
                alpha = 0.86f + (breathe * 0.14f)
            }
            .drawWithCache {
                val w = size.width.coerceAtLeast(1f)
                val h = size.height.coerceAtLeast(1f)

                val topAmbient = Brush.radialGradient(
                    colorStops = arrayOf(
                        0.0f to c1,
                        0.45f to c1.copy(alpha = c1.alpha * 0.42f),
                        0.85f to c1.copy(alpha = c1.alpha * 0.08f),
                        1.0f to Color.Transparent,
                    ),
                    center = Offset(w * 0.25f, h * 0.08f),
                    radius = w * 1.15f,
                )
                val rightAmbient = Brush.radialGradient(
                    colorStops = arrayOf(
                        0.0f to c2,
                        0.50f to c2.copy(alpha = c2.alpha * 0.35f),
                        1.0f to Color.Transparent,
                    ),
                    center = Offset(w * 0.88f, h * 0.28f),
                    radius = w * 0.95f,
                )
                val bottomAmbient = Brush.radialGradient(
                    colorStops = arrayOf(
                        0.0f to c3,
                        0.55f to c3.copy(alpha = c3.alpha * 0.30f),
                        1.0f to Color.Transparent,
                    ),
                    center = Offset(w * 0.50f, h * 0.88f),
                    radius = w * 0.90f,
                )

                onDrawBehind {
                    drawRect(brush = topAmbient)
                    drawRect(brush = rightAmbient)
                    drawRect(brush = bottomAmbient)
                }
            }
    )
}

/**
 * Fundo unificado do NowPlayingScreen com seleção de estilo:
 * - `MESH_SHADER`: Shader AGSL RuntimeShader (API 33+) com malha viva orgânica (pausa quando áudio pausa!)
 *   + fallback automático para Blur/Aurora em APIs anteriores.
 * - `ARTWORK_BLUR`: Capa ampliada em GPU (`RenderEffect` API 31+) + vinheta adaptativa por luminância.
 * - `AURORA`: Gradientes radiais suaves estilo Desktop.
 * - `MINIMAL`: Fundo limpo escuro / OLED Abyss puro com vinheta sutil.
 */
@Composable
fun PlayerBackdrop(
    artworkUrl: String?,
    palette: AuroraPalette,
    style: BackdropStyle,
    enabled: Boolean,
    isPlaying: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val baseBg = LocalTetBaseBg.current
    val scrim = remember(palette.averageLuminance) {
        AdaptiveScrimCalculator.compute(palette.averageLuminance)
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(baseBg)
    ) {
        if (enabled && style != BackdropStyle.MINIMAL) {
            when (style) {
                BackdropStyle.MESH_SHADER -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        AgslMeshGradientLayer(
                            palette = palette,
                            isPlaying = isPlaying,
                            baseBg = baseBg,
                        )
                    } else if (!artworkUrl.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        ArtworkBlurLayer(
                            artworkUrl = artworkUrl,
                            scrim = scrim,
                            baseBg = baseBg,
                        )
                    } else {
                        AuroraLayer(palette = palette)
                    }
                }

                BackdropStyle.ARTWORK_BLUR -> {
                    if (!artworkUrl.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        ArtworkBlurLayer(
                            artworkUrl = artworkUrl,
                            scrim = scrim,
                            baseBg = baseBg,
                        )
                    } else {
                        AuroraLayer(palette = palette)
                    }
                }

                BackdropStyle.AURORA -> {
                    AuroraLayer(palette = palette)
                }

                BackdropStyle.MINIMAL -> Unit
            }
        }
        content()
    }
}

/**
 * Fundo vivo estilo Apple Music / SimpMusic (usado também no Hero de CollectionDetailScreen),
 * agora equipado com escurecimento adaptativo por luminância (Tópico 4).
 */
@Composable
fun ArtworkBlurBackground(
    artworkUrl: String?,
    fallbackPalette: AuroraPalette,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val baseBg = LocalTetBaseBg.current
    val scrim = remember(fallbackPalette.averageLuminance) {
        AdaptiveScrimCalculator.compute(fallbackPalette.averageLuminance)
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(baseBg)
    ) {
        if (enabled && !artworkUrl.isNullOrBlank() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ArtworkBlurLayer(
                artworkUrl = artworkUrl,
                scrim = scrim,
                baseBg = baseBg,
            )
        } else if (enabled) {
            AuroraLayer(palette = fallbackPalette)
        }
        content()
    }
}

@Composable
private fun ArtworkBlurLayer(
    artworkUrl: String,
    scrim: AdaptiveScrimSpec,
    baseBg: Color,
) {
    Crossfade(
        targetState = artworkUrl,
        animationSpec = tween(durationMillis = 480, easing = FastOutSlowInEasing),
        label = "blur_backdrop_crossfade",
    ) { art ->
        AsyncImage(
            model = art,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    scaleX = 1.45f
                    scaleY = 1.45f
                    alpha = scrim.blurImageAlpha
                }
                .blur(
                    radius = 72.dp,
                    edgeTreatment = BlurredEdgeTreatment.Unbounded,
                ),
        )
    }

    // Vinheta escura multi-stop adaptada à luminância real da capa (100% contraste em capas brancas)
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colorStops = arrayOf(
                        0.0f to baseBg.copy(alpha = scrim.topAlpha),
                        0.36f to baseBg.copy(alpha = scrim.midAlpha),
                        0.72f to baseBg.copy(alpha = scrim.lowerMidAlpha),
                        1.0f to baseBg.copy(alpha = scrim.bottomAlpha),
                    )
                )
            )
    )
}

private const val MESH_GRADIENT_AGSL = """
uniform float2 uResolution;
uniform float uTime;
uniform float4 uColor1;
uniform float4 uColor2;
uniform float4 uColor3;
uniform float4 uColor4;
uniform float4 uBaseBg;
uniform float uDimFactor;

float hash12(float2 p) {
    float3 p3 = fract(float3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

half4 main(float2 fragCoord) {
    float2 uv = fragCoord / max(uResolution, float2(1.0, 1.0));
    float t = uTime * 0.28;

    // 4 centros orgânicos orbitando lentamente
    float2 p1 = float2(0.24 + 0.16 * sin(t * 0.9), 0.18 + 0.10 * cos(t * 0.7));
    float2 p2 = float2(0.80 + 0.14 * cos(t * 0.8), 0.30 + 0.14 * sin(t * 1.1));
    float2 p3 = float2(0.32 + 0.18 * sin(t * 0.6 + 1.9), 0.72 + 0.12 * cos(t * 0.9));
    float2 p4 = float2(0.75 + 0.12 * cos(t * 0.5 + 3.1), 0.84 + 0.10 * sin(t * 0.6));

    // Distorção suave de fluxo para sensação de tinta líquida
    float2 warped = uv + 0.045 * float2(
        sin(uv.y * 3.8 + t * 1.1),
        cos(uv.x * 3.4 - t * 0.9)
    );

    float w1 = exp(-3.4 * distance(warped, p1) * distance(warped, p1));
    float w2 = exp(-3.8 * distance(warped, p2) * distance(warped, p2));
    float w3 = exp(-3.6 * distance(warped, p3) * distance(warped, p3));
    float w4 = exp(-2.8 * distance(warped, p4) * distance(warped, p4));

    float total = max(w1 + w2 + w3 + w4 + 0.35, 0.001);
    float3 mesh = (uColor1.rgb * w1 + uColor2.rgb * w2 + uColor3.rgb * w3 + uColor4.rgb * w4 + uBaseBg.rgb * 0.35) / total;

    // Vinheta vertical elegante garantindo contraste absoluto nos controles inferiores e topo
    float bottomShade = smoothstep(0.42, 0.96, uv.y);
    float topShade = 1.0 - smoothstep(0.0, 0.22, uv.y);
    float shade = clamp(uDimFactor + bottomShade * 0.55 + topShade * 0.22, 0.0, 0.96);

    float3 finalRgb = mix(mesh, uBaseBg.rgb, shade);

    // Micro-dither imperceptível para eliminar faixas de banding em telas AMOLED
    float dither = (hash12(fragCoord) - 0.5) / 255.0;
    finalRgb = clamp(finalRgb + dither, 0.0, 1.0);
    return half4(finalRgb, 1.0);
}
"""

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
@Composable
private fun AgslMeshGradientLayer(
    palette: AuroraPalette,
    isPlaying: Boolean,
    baseBg: Color,
) {
    val context = LocalContext.current
    val animatorScale = remember(context) {
        try {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            )
        } catch (_: Exception) {
            1f
        }
    }

    val colorSpec = tween<Color>(durationMillis = 850, easing = FastOutSlowInEasing)
    val c1 by animateColorAsState(palette.meshColor1, colorSpec, label = "mesh_c1")
    val c2 by animateColorAsState(palette.meshColor2, colorSpec, label = "mesh_c2")
    val c3 by animateColorAsState(palette.meshColor3, colorSpec, label = "mesh_c3")
    val c4 by animateColorAsState(palette.meshColor4, colorSpec, label = "mesh_c4")

    val timeState = remember { mutableFloatStateOf(0f) }
    val shouldTick = isPlaying && animatorScale > 0f

    LaunchedEffect(shouldTick) {
        if (!shouldTick) return@LaunchedEffect
        var lastNanos = 0L
        while (true) {
            withFrameNanos { frameNanos ->
                if (lastNanos != 0L) {
                    val deltaSec = ((frameNanos - lastNanos) / 1_000_000_000f).coerceIn(0f, 0.05f)
                    timeState.floatValue = (timeState.floatValue + deltaSec) % 6283f
                }
                lastNanos = frameNanos
            }
        }
    }

    val shader = remember { RuntimeShader(MESH_GRADIENT_AGSL) }
    val dimFactor = remember(palette.averageLuminance) {
        if (palette.isLightArtwork) 0.34f else 0.16f
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .drawWithCache {
                val brush = ShaderBrush(shader)
                onDrawBehind {
                    shader.setFloatUniform("uResolution", size.width.coerceAtLeast(1f), size.height.coerceAtLeast(1f))
                    shader.setFloatUniform("uTime", timeState.floatValue)
                    shader.setFloatUniform("uColor1", c1.red, c1.green, c1.blue, 1f)
                    shader.setFloatUniform("uColor2", c2.red, c2.green, c2.blue, 1f)
                    shader.setFloatUniform("uColor3", c3.red, c3.green, c3.blue, 1f)
                    shader.setFloatUniform("uColor4", c4.red, c4.green, c4.blue, 1f)
                    shader.setFloatUniform("uBaseBg", baseBg.red, baseBg.green, baseBg.blue, 1f)
                    shader.setFloatUniform("uDimFactor", dimFactor)
                    drawRect(brush = brush)
                }
            }
    )
}
