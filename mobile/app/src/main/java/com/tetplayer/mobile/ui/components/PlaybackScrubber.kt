package com.tetplayer.mobile.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tetplayer.mobile.data.ScrubberStyle
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.PI
import kotlin.math.roundToInt
import kotlin.math.sin

fun formatDurationMs(ms: Long): String {
    val totalSeconds = (ms.coerceAtLeast(0L) / 1000L)
    val minutes = totalSeconds / 60L
    val seconds = totalSeconds % 60L
    return "%d:%02d".format(minutes, seconds)
}

/**
 * Scrubber elástico e artesanal (folha isolada para 0 recomposições no NowPlayingScreen):
 * - Suporta estilo Onda Orgânica (*Squiggly* estilo Pixel Media, achatando suavemente ao pausar)
 *   e estilo Ultra-Fino clássico do Desktop.
 * - Expande a espessura da trilha ao arrastar, mostra tooltip flutuante com o tempo exato
 *   e dispara detents hápticos nas extremidades 0% / 100%.
 */
@Composable
fun PlaybackScrubber(
    positionMsFlow: StateFlow<Long>,
    durationMs: Long,
    enabled: Boolean,
    onSeekTo: (Long) -> Unit,
    isPlaying: Boolean = true,
    scrubberStyle: ScrubberStyle = ScrubberStyle.SQUIGGLY,
    modifier: Modifier = Modifier,
) {
    val livePositionMs by positionMsFlow.collectAsStateWithLifecycle()
    val tokens = LocalTetTokens.current
    val view = LocalView.current
    val density = LocalDensity.current

    var isDragging by remember { mutableStateOf(false) }
    var dragFraction by remember { mutableFloatStateOf(0f) }
    var hitBoundaryEdge by remember { mutableIntStateOf(0) } // -1 esquerda, +1 direita, 0 meio
    var containerWidthPx by remember { mutableIntStateOf(1) }

    val safeDuration = durationMs.coerceAtLeast(1L)
    val liveFraction = if (durationMs > 0L) {
        (livePositionMs.toFloat() / safeDuration.toFloat()).coerceIn(0f, 1f)
    } else {
        0f
    }

    // Interpolação linear suave entre ticks de 320ms: deslize contínuo a 120 FPS mantendo polling leve de bateria
    var lastLiveFraction by remember { mutableFloatStateOf(liveFraction) }
    val isSmallForwardTick = isPlaying && !isDragging &&
        liveFraction >= lastLiveFraction &&
        (liveFraction - lastLiveFraction) < 0.04f
    lastLiveFraction = liveFraction

    val smoothLiveFraction by animateFloatAsState(
        targetValue = liveFraction,
        animationSpec = if (isSmallForwardTick) {
            tween(durationMillis = 320, easing = LinearEasing)
        } else {
            tween(durationMillis = 0)
        },
        label = "scrubber_smooth_120fps",
    )

    val displayedFraction = if (isDragging) dragFraction else smoothLiveFraction
    val displayedTimeMs = if (isDragging) {
        (dragFraction * safeDuration).toLong()
    } else {
        livePositionMs
    }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .onSizeChanged { containerWidthPx = it.width.coerceAtLeast(1) },
    ) {
        // Tooltip flutuante acompanhando o dedo durante o arrasto
        AnimatedVisibility(
            visible = isDragging && durationMs > 0L,
            enter = fadeIn(tween(110)) + scaleIn(tween(120), initialScale = 0.85f),
            exit = fadeOut(tween(140)) + scaleOut(tween(120), targetScale = 0.85f),
            modifier = Modifier
                .align(Alignment.TopStart)
                .offset {
                    val tooltipHalfPx = with(density) { 28.dp.roundToPx() }
                    val centerX = (displayedFraction * containerWidthPx).roundToInt()
                    val clampedX = (centerX - tooltipHalfPx).coerceIn(0, (containerWidthPx - tooltipHalfPx * 2).coerceAtLeast(0))
                    val liftY = with(density) { (-30).dp.roundToPx() }
                    IntOffset(clampedX, liftY)
                },
        ) {
            Box(
                modifier = Modifier
                    .tetGlassSurface(
                        shape = RoundedCornerShape(10.dp),
                        containerColor = Color(0xF2141724),
                        topHighlightAlpha = 0.28f,
                        shadowElevation = 10.dp,
                        accentRim = tokens.primary,
                    )
                    .padding(horizontal = 9.dp, vertical = 4.dp),
            ) {
                Text(
                    text = formatDurationMs(displayedTimeMs),
                    style = TetTypography.labelSmall.copy(fontFeatureSettings = "tnum"),
                    fontWeight = FontWeight.Bold,
                    color = TetTextWhite,
                )
            }
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            ThinTrackSlider(
                fraction = displayedFraction,
                enabled = enabled && durationMs > 0L,
                activeColor = tokens.primary,
                isDragging = isDragging,
                isPlaying = isPlaying,
                squiggly = scrubberStyle == ScrubberStyle.SQUIGGLY,
                onDragStart = { frac ->
                    isDragging = true
                    dragFraction = frac
                    hitBoundaryEdge = 0
                    TetHaptics.scrubDetent(view)
                },
                onDrag = { frac ->
                    dragFraction = frac
                    val edge = when {
                        frac <= 0.005f -> -1
                        frac >= 0.995f -> 1
                        else -> 0
                    }
                    if (edge != 0 && edge != hitBoundaryEdge) {
                        TetHaptics.scrubDetent(view)
                    }
                    hitBoundaryEdge = edge
                },
                onDragEnd = { frac ->
                    if (durationMs > 0L) {
                        onSeekTo((frac * safeDuration).toLong())
                    }
                    hitBoundaryEdge = 0
                    isDragging = false
                },
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = formatDurationMs(displayedTimeMs),
                    style = TetTypography.labelSmall.copy(fontFeatureSettings = "tnum"),
                    color = if (isDragging) TetTextWhite else TetTextSecondary,
                )
                Text(
                    text = if (durationMs > 0L) formatDurationMs(durationMs) else "--:--",
                    style = TetTypography.labelSmall.copy(fontFeatureSettings = "tnum"),
                    color = TetTextSecondary,
                )
            }
        }
    }
}

/**
 * Controle deslizante reutilizável com física tátil (engrossa ao arrastar) e onda orgânica opcional (*Squiggly*).
 */
@Composable
fun ThinTrackSlider(
    fraction: Float,
    enabled: Boolean,
    activeColor: Color,
    isDragging: Boolean = false,
    isPlaying: Boolean = false,
    squiggly: Boolean = false,
    onDragStart: (Float) -> Unit = {},
    onDrag: (Float) -> Unit = {},
    onDragEnd: (Float) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    var localDragging by remember { mutableStateOf(false) }
    var lastFrac by remember { mutableFloatStateOf(fraction) }
    val activeDrag = isDragging || localDragging

    val thumbScale by animateFloatAsState(
        targetValue = if (activeDrag) 1.38f else 1f,
        animationSpec = tween(140),
        label = "thin_thumb_scale",
    )
    val trackHeightDp by animateDpAsState(
        targetValue = if (activeDrag) 6.dp else 3.5.dp,
        animationSpec = tween(150),
        label = "thin_track_height",
    )

    // Amplitude da onda orgânica: suave enquanto toca e achata para linha reta ao pausar ou arrastar
    val waveAmplitudeFactor by animateFloatAsState(
        targetValue = if (squiggly && isPlaying && !activeDrag) 1f else 0f,
        animationSpec = tween(320),
        label = "squiggly_amp",
    )

    val phase = if (squiggly && waveAmplitudeFactor > 0.01f) {
        val infinite = rememberInfiniteTransition(label = "squiggly_phase_anim")
        val animatedPhase by infinite.animateFloat(
            initialValue = 0f,
            targetValue = (2.0 * PI).toFloat(),
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 1500, easing = LinearEasing),
                repeatMode = RepeatMode.Restart,
            ),
            label = "squiggly_phase",
        )
        animatedPhase
    } else {
        0f
    }

    val wavePath = remember { Path() }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(30.dp)
            .pointerInput(enabled) {
                if (!enabled) return@pointerInput
                detectTapGestures { offset ->
                    val frac = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                    onDragStart(frac)
                    onDragEnd(frac)
                }
            }
            .pointerInput(enabled) {
                if (!enabled) return@pointerInput
                detectHorizontalDragGestures(
                    onDragStart = { offset ->
                        localDragging = true
                        val frac = (offset.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        lastFrac = frac
                        onDragStart(frac)
                    },
                    onHorizontalDrag = { change, _ ->
                        change.consume()
                        val frac = (change.position.x / size.width.coerceAtLeast(1)).coerceIn(0f, 1f)
                        lastFrac = frac
                        onDrag(frac)
                    },
                    onDragEnd = {
                        localDragging = false
                        onDragEnd(lastFrac)
                    },
                    onDragCancel = {
                        localDragging = false
                        onDragEnd(lastFrac)
                    },
                )
            },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val trackHeight = trackHeightDp.toPx()
            val cy = size.height / 2f
            val corner = CornerRadius(trackHeight / 2f, trackHeight / 2f)
            val clamped = fraction.coerceIn(0f, 1f)
            val activeWidth = size.width * clamped

            // Trilha inativa (da posição atual até o fim, ou toda a largura no modo reto)
            if (squiggly && waveAmplitudeFactor > 0.01f && activeWidth > 0f) {
                val remainingStart = (activeWidth + 3.dp.toPx()).coerceAtMost(size.width)
                val remainingWidth = (size.width - remainingStart).coerceAtLeast(0f)
                if (remainingWidth > 0f) {
                    drawRoundRect(
                        color = Color.White.copy(alpha = 0.18f),
                        topLeft = Offset(remainingStart, cy - trackHeight / 2f),
                        size = Size(remainingWidth, trackHeight),
                        cornerRadius = corner,
                    )
                }

                // Trilha ativa em onda senoidal suave (Squiggly)
                val ampPx = 2.7.dp.toPx() * waveAmplitudeFactor
                val waveLenPx = 24.dp.toPx()
                val stepPx = 3.dp.toPx()
                wavePath.reset()
                var x = 0f
                var started = false
                while (x <= activeWidth) {
                    // Atenua a amplitude suavemente perto da extremidade esquerda e do polegar
                    val edgeFade = (x / 10.dp.toPx()).coerceIn(0f, 1f) *
                        ((activeWidth - x) / 10.dp.toPx()).coerceIn(0f, 1f)
                    val y = cy + sin((x / waveLenPx) * (2.0 * PI).toFloat() - phase) * ampPx * edgeFade
                    if (!started) {
                        wavePath.moveTo(x, y)
                        started = true
                    } else {
                        wavePath.lineTo(x, y)
                    }
                    x += stepPx
                }
                if (started) {
                    wavePath.lineTo(activeWidth, cy)
                    drawPath(
                        path = wavePath,
                        color = activeColor,
                        style = Stroke(
                            width = trackHeight,
                            cap = StrokeCap.Round,
                            join = StrokeJoin.Round,
                        ),
                    )
                }
            } else {
                // Trilha inativa translúcida
                drawRoundRect(
                    color = Color.White.copy(alpha = 0.18f),
                    topLeft = Offset(0f, cy - trackHeight / 2f),
                    size = Size(size.width, trackHeight),
                    cornerRadius = corner,
                )

                // Trilha ativa reta elástica
                if (activeWidth > 0f) {
                    drawRoundRect(
                        color = activeColor,
                        topLeft = Offset(0f, cy - trackHeight / 2f),
                        size = Size(activeWidth, trackHeight),
                        cornerRadius = corner,
                    )
                }
            }

            // Polegar tátil com halo especular ao arrastar
            val thumbRadius = 5.dp.toPx() * thumbScale
            val thumbX = activeWidth.coerceIn(thumbRadius, (size.width - thumbRadius).coerceAtLeast(thumbRadius))
            if (activeDrag) {
                drawCircle(
                    color = activeColor.copy(alpha = 0.28f),
                    radius = thumbRadius * 1.95f,
                    center = Offset(thumbX, cy),
                )
            }
            drawCircle(
                color = TetTextWhite,
                radius = thumbRadius,
                center = Offset(thumbX, cy),
            )
        }
    }
}
