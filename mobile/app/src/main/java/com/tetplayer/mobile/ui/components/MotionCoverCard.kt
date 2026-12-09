package com.tetplayer.mobile.ui.components

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.provider.Settings
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MusicNote
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import coil.compose.AsyncImage
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetSurfaceElevated
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlin.math.abs

/**
 * Capa Viva 3D ("Cover Breathing" + Sombra Colorida Projetada + Carrossel com Parallax):
 * - Escala orgânica Play ↔ Pause (0.88f pausado ↔ 1.0f tocando com Spring estilo Apple Music).
 * - Sombra difusa tingida pela cor dominante da capa, expandindo ao dar Play.
 * - Giroscópio/gravidade 3D suave (±6.5°) com auto-centralização e reflexo especular em GPU.
 * - Carrossel horizontal com peek/parallax da capa vizinha ao arrastar + háptico ao trocar faixa.
 */
@Composable
fun MotionCoverCard(
    artworkUrl: String?,
    title: String?,
    isPlaying: Boolean,
    motionEnabled: Boolean,
    onSwipeNext: () -> Unit,
    onSwipePrevious: () -> Unit,
    previousArtworkUrl: String? = null,
    nextArtworkUrl: String? = null,
    dominantGlowColor: Color? = null,
    skipDirection: Int = 1,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val view = LocalView.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val tokens = LocalTetTokens.current
    val glowColor = dominantGlowColor ?: tokens.primary

    val animationsAllowed = remember(context, motionEnabled) {
        val osScale = try {
            Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1f
            )
        } catch (_: Exception) {
            1f
        }
        motionEnabled && osScale > 0f
    }

    var dragX by remember { mutableFloatStateOf(0f) }
    var isTouching by remember { mutableStateOf(false) }

    // Alvo do sensor (50Hz) interpolado em 120Hz no VSync da GPU via withFrameNanos (0 recomposições!)
    val targetGyroRotX = remember { mutableFloatStateOf(0f) }
    val targetGyroRotY = remember { mutableFloatStateOf(0f) }
    val gyroRotXState = remember { mutableFloatStateOf(0f) }
    val gyroRotYState = remember { mutableFloatStateOf(0f) }

    LaunchedEffect(animationsAllowed) {
        if (!animationsAllowed) {
            gyroRotXState.floatValue = 0f
            gyroRotYState.floatValue = 0f
            return@LaunchedEffect
        }
        var lastNanos = 0L
        while (true) {
            withFrameNanos { frameNanos ->
                val dt = if (lastNanos == 0L) 0.0083f
                else ((frameNanos - lastNanos) / 1_000_000_000f).coerceIn(0.001f, 0.05f)
                lastNanos = frameNanos
                val alpha = (1f - kotlin.math.exp(-10.5f * dt)).coerceIn(0.04f, 0.5f)
                val curX = gyroRotXState.floatValue
                val curY = gyroRotYState.floatValue
                val tx = targetGyroRotX.floatValue
                val ty = targetGyroRotY.floatValue
                if (abs(tx - curX) > 0.005f) gyroRotXState.floatValue = curX + (tx - curX) * alpha
                if (abs(ty - curY) > 0.005f) gyroRotYState.floatValue = curY + (ty - curY) * alpha
            }
        }
    }

    DisposableEffect(context, lifecycleOwner, animationsAllowed) {
        if (!animationsAllowed) {
            targetGyroRotX.floatValue = 0f
            targetGyroRotY.floatValue = 0f
            gyroRotXState.floatValue = 0f
            gyroRotYState.floatValue = 0f
            return@DisposableEffect onDispose { }
        }

        val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val tiltSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_GRAVITY)
            ?: sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

        if (sensorManager == null || tiltSensor == null) {
            return@DisposableEffect onDispose { }
        }

        var hasBaseline = false
        var baseX = 0f
        var baseY = 0f

        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                val gx = event.values[0]
                val gy = event.values[1]

                if (!hasBaseline) {
                    baseX = gx
                    baseY = gy
                    hasBaseline = true
                } else {
                    baseX += (gx - baseX) * 0.015f
                    baseY += (gy - baseY) * 0.015f
                }

                targetGyroRotY.floatValue = ((baseX - gx) * 2.1f).coerceIn(-6.5f, 6.5f)
                targetGyroRotX.floatValue = ((gy - baseY) * 1.8f).coerceIn(-6.0f, 6.0f)
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
        }

        fun register() {
            hasBaseline = false
            sensorManager.registerListener(listener, tiltSensor, SensorManager.SENSOR_DELAY_GAME)
        }

        fun unregister() {
            sensorManager.unregisterListener(listener)
            targetGyroRotX.floatValue = 0f
            targetGyroRotY.floatValue = 0f
            gyroRotXState.floatValue = 0f
            gyroRotYState.floatValue = 0f
        }

        if (lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            register()
        }

        val lifecycleObserver = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> register()
                Lifecycle.Event.ON_PAUSE -> unregister()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(lifecycleObserver)

        onDispose {
            lifecycleOwner.lifecycle.removeObserver(lifecycleObserver)
            unregister()
        }
    }

    val breatheSpring = spring<Float>(
        dampingRatio = 0.72f,
        stiffness = Spring.StiffnessLow,
    )
    val dragSpring = spring<Float>(
        dampingRatio = Spring.DampingRatioNoBouncy,
        stiffness = Spring.StiffnessMediumLow,
    )

    val animatedDragX by animateFloatAsState(
        targetValue = if (isTouching) dragX else 0f,
        animationSpec = if (isTouching) tween(0) else dragSpring,
        label = "cover_drag_x",
    )

    val touchRotY by animateFloatAsState(
        targetValue = if (animationsAllowed && isTouching) (dragX / 30f).coerceIn(-8f, 8f) else 0f,
        animationSpec = dragSpring,
        label = "cover_rot_y",
    )

    // Cover Breathing estilo Apple Music: 0.88f pausado ↔ 1.0f tocando
    val targetScale = when {
        !animationsAllowed -> 1f
        isTouching -> 0.955f
        isPlaying -> 1.0f
        else -> 0.88f
    }
    val scale by animateFloatAsState(
        targetValue = targetScale,
        animationSpec = breatheSpring,
        label = "cover_scale",
    )
    val shadowElevation by animateDpAsState(
        targetValue = if (isPlaying) 32.dp else 14.dp,
        animationSpec = tween(360, easing = FastOutSlowInEasing),
        label = "cover_shadow",
    )

    val dragProgress = (abs(animatedDragX) / 280f).coerceIn(0f, 1f)
    val peekArtwork = when {
        animatedDragX < -12f -> nextArtworkUrl
        animatedDragX > 12f -> previousArtworkUrl
        else -> null
    }
    val peekFromRight = animatedDragX < 0f

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp)
            .aspectRatio(1f),
        contentAlignment = Alignment.Center,
    ) {
        // Peek da capa vizinha (próxima/anterior) surgindo com parallax suave durante o swipe horizontal
        if (peekArtwork != null && dragProgress > 0.04f) {
            Box(
                modifier = Modifier
                    .fillMaxSize(0.88f)
                    .graphicsLayer {
                        val sideSign = if (peekFromRight) 1f else -1f
                        translationX = sideSign * size.width * (0.28f - 0.16f * dragProgress)
                        val pScale = 0.82f + (0.12f * dragProgress)
                        scaleX = pScale
                        scaleY = pScale
                        alpha = (dragProgress * 0.78f).coerceIn(0f, 0.78f)
                    }
                    .clip(RoundedCornerShape(22.dp))
                    .background(TetSurfaceElevated)
                    .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(22.dp)),
            ) {
                AsyncImage(
                    model = peekArtwork,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }

        // Capa principal 3D com sombra colorida projetada, borda especular e transição direcional
        Box(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer {
                    val activeRotX = if (isTouching) 0f else gyroRotXState.floatValue
                    val activeRotY = if (isTouching) touchRotY else gyroRotYState.floatValue
                    translationX = animatedDragX * 0.78f
                    rotationX = activeRotX
                    rotationY = activeRotY
                    scaleX = scale
                    scaleY = scale
                    cameraDistance = 14f * density
                }
                .pointerInput(Unit) {
                    detectHorizontalDragGestures(
                        onDragStart = {
                            isTouching = true
                            dragX = 0f
                        },
                        onDragEnd = {
                            val thresholdPx = size.width * 0.22f
                            if (dragX <= -thresholdPx) {
                                TetHaptics.gestureSnap(view)
                                onSwipeNext()
                            } else if (dragX >= thresholdPx) {
                                TetHaptics.gestureSnap(view)
                                onSwipePrevious()
                            }
                            isTouching = false
                            dragX = 0f
                        },
                        onDragCancel = {
                            isTouching = false
                            dragX = 0f
                        },
                        onHorizontalDrag = { change, dragAmount ->
                            change.consume()
                            dragX = (dragX + dragAmount).coerceIn(-size.width * 0.6f, size.width * 0.6f)
                        },
                    )
                }
                .shadow(
                    elevation = shadowElevation,
                    shape = RoundedCornerShape(24.dp),
                    ambientColor = glowColor.copy(alpha = if (isPlaying) 0.75f else 0.35f),
                    spotColor = glowColor.copy(alpha = if (isPlaying) 0.85f else 0.40f),
                )
                .clip(RoundedCornerShape(24.dp))
                .background(TetSurfaceElevated)
                .border(
                    width = 1.dp,
                    brush = Brush.verticalGradient(
                        colors = listOf(
                            Color.White.copy(alpha = 0.26f),
                            Color.White.copy(alpha = 0.08f),
                            Color.White.copy(alpha = 0.04f),
                        )
                    ),
                    shape = RoundedCornerShape(24.dp),
                ),
            contentAlignment = Alignment.Center,
        ) {
            AnimatedContent(
                targetState = artworkUrl,
                transitionSpec = {
                    val dir = if (skipDirection >= 0) 1 else -1
                    (slideInHorizontally(tween(240, easing = FastOutSlowInEasing)) { dir * it / 5 } +
                        scaleIn(tween(240), initialScale = 0.94f) +
                        fadeIn(tween(220))) togetherWith
                        (slideOutHorizontally(tween(190, easing = FastOutSlowInEasing)) { -dir * it / 6 } +
                            scaleOut(tween(190), targetScale = 0.94f) +
                            fadeOut(tween(170)))
                },
                label = "cover_directional_transition",
            ) { art ->
                if (art != null) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        AsyncImage(
                            model = art,
                            contentDescription = title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                        if (animationsAllowed) {
                            // Reflexo especular dinâmico em GPU acompanhando o ângulo 3D
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .graphicsLayer {
                                        translationX = gyroRotYState.floatValue * 18f
                                        translationY = -gyroRotXState.floatValue * 18f
                                        scaleX = 1.25f
                                        scaleY = 1.25f
                                    }
                                    .drawWithCache {
                                        val sheen = Brush.linearGradient(
                                            colorStops = arrayOf(
                                                0.0f to Color.White.copy(alpha = 0.16f),
                                                0.36f to Color.White.copy(alpha = 0.03f),
                                                0.62f to Color.Transparent,
                                                1.0f to Color.Black.copy(alpha = 0.22f),
                                            ),
                                            start = Offset.Zero,
                                            end = Offset(size.width, size.height),
                                        )
                                        onDrawBehind {
                                            drawRect(brush = sheen)
                                        }
                                    }
                            )
                        }
                    }
                } else {
                    Column(
                        modifier = Modifier.fillMaxSize(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.MusicNote,
                            contentDescription = null,
                            tint = TetTextSecondary,
                            modifier = Modifier.size(56.dp),
                        )
                        Text(
                            text = "Escolha uma música",
                            style = TetTypography.bodySmall,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }
            }
        }
    }
}
