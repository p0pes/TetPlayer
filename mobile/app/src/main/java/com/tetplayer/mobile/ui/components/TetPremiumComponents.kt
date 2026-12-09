package com.tetplayer.mobile.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tetplayer.mobile.data.ConnectionStatus
import com.tetplayer.mobile.data.MobileNavTab
import com.tetplayer.mobile.data.SleepTimerState
import com.tetplayer.mobile.data.ToastNotification
import com.tetplayer.mobile.ui.theme.LocalTetBaseBg
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetBorderSubtle
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetSurfaceElevated
import com.tetplayer.mobile.ui.theme.TetTextMuted
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlinx.coroutines.launch
import java.util.Calendar
import kotlin.math.roundToInt

/**
 * Superfície translúcida minimalista e integrada ao fundo escuro:
 * - Sem `.shadow()` pesada em dark mode (evita o aspecto "recortado/adesivo destacado").
 * - Borda hair-line quase imperceptível para definição limpa sem ruído visual.
 */
fun Modifier.tetGlassSurface(
    shape: Shape,
    containerColor: Color = Color(0xCC121520),
    topHighlightAlpha: Float = 0.08f,
    bottomBorderAlpha: Float = 0.02f,
    shadowElevation: Dp = 0.dp,
    accentRim: Color? = null,
): Modifier = this
    .let { mod ->
        if (shadowElevation > 0.dp) {
            mod.shadow(
                elevation = shadowElevation,
                shape = shape,
                ambientColor = Color.Black.copy(alpha = 0.45f),
                spotColor = Color.Black.copy(alpha = 0.45f),
            )
        } else {
            mod
        }
    }
    .clip(shape)
    .background(containerColor)
    .border(
        width = 0.75.dp,
        brush = Brush.verticalGradient(
            colors = listOf(
                (accentRim ?: Color.White).copy(alpha = topHighlightAlpha.coerceAtMost(0.14f)),
                Color.White.copy(alpha = bottomBorderAlpha.coerceAtMost(0.05f)),
            )
        ),
        shape = shape,
    )

/**
 * Feedback tátil imediato (micro-escala GPU + coreografia háptica sutil) para eliminar sensação de clique travado.
 */
fun Modifier.tetBounceClick(
    enabled: Boolean = true,
    pressedScale: Float = 0.965f,
    withHaptic: Boolean = false,
    onClick: () -> Unit,
): Modifier = composed {
    val interactionSource = remember { MutableInteractionSource() }
    val isPressed by interactionSource.collectIsPressedAsState()
    val view = LocalView.current
    val scale by animateFloatAsState(
        targetValue = if (isPressed && enabled) pressedScale else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioNoBouncy,
            stiffness = Spring.StiffnessHigh,
        ),
        label = "tet_bounce_scale",
    )

    this
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
        .clickable(
            enabled = enabled,
            interactionSource = interactionSource,
            indication = null,
            onClick = {
                if (withHaptic) {
                    TetHaptics.subtleTick(view)
                }
                onClick()
            },
        )
}

/**
 * Saudação contextual espelhada do TetPlayer Desktop ("Bom dia" / "Boa tarde" / "Boa noite").
 */
fun rememberContextualGreeting(): String {
    val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
    return when (hour) {
        in 5..11 -> "Bom dia"
        in 12..17 -> "Boa tarde"
        else -> "Boa noite"
    }
}

/**
 * Emblema oficial minimalista do TetPlayer (gradiente sutil + brilho de borda).
 */
@Composable
fun TetBrandBadge(
    size: Dp = 32.dp,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    Box(
        modifier = modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.30f))
            .background(
                Brush.linearGradient(
                    colors = listOf(
                        tokens.primary,
                        tokens.primary.copy(alpha = 0.72f),
                    )
                )
            )
            .border(
                width = 1.dp,
                color = Color.White.copy(alpha = 0.22f),
                shape = RoundedCornerShape(size * 0.30f),
            ),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = Icons.Rounded.PlayArrow,
            contentDescription = null,
            tint = TetTextWhite,
            modifier = Modifier.size(size * 0.62f),
        )
    }
}

/**
 * Mini equalizador de 3 barras animado puramente em GPU (`scaleY`),
 * idêntico ao indicador de faixa ativa do TetPlayer Desktop.
 */
@Composable
fun AnimatedMiniEqualizer(
    color: Color,
    isPlaying: Boolean,
    modifier: Modifier = Modifier,
) {
    val transition = rememberInfiniteTransition(label = "mini_eq")
    val bar1 by transition.animateFloat(
        initialValue = 0.28f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(420, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "eq1",
    )
    val bar2 by transition.animateFloat(
        initialValue = 0.95f,
        targetValue = 0.32f,
        animationSpec = infiniteRepeatable(
            animation = tween(360, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "eq2",
    )
    val bar3 by transition.animateFloat(
        initialValue = 0.40f,
        targetValue = 0.88f,
        animationSpec = infiniteRepeatable(
            animation = tween(500, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "eq3",
    )

    Row(
        modifier = modifier.height(14.dp),
        horizontalArrangement = Arrangement.spacedBy(2.5.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        val levels = if (isPlaying) floatArrayOf(bar1, bar2, bar3) else floatArrayOf(0.35f, 0.55f, 0.40f)
        for (lvl in levels) {
            Box(
                modifier = Modifier
                    .width(3.dp)
                    .height(14.dp)
                    .graphicsLayer {
                        scaleY = lvl
                        transformOrigin = TransformOrigin(0.5f, 1f)
                    }
                    .clip(RoundedCornerShape(2.dp))
                    .background(color),
            )
        }
    }
}

/**
 * Barra de navegação inferior minimalista integrada à base da tela:
 * sem caixa flutuante com sombra recortada e sem bolha pesada atrás do ícone ativo.
 */
@Composable
fun FloatingGlassNavBar(
    activeTab: MobileNavTab,
    connectionStatus: ConnectionStatus,
    onSelectTab: (MobileNavTab) -> Unit,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    val baseBg = LocalTetBaseBg.current
    val view = LocalView.current

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(baseBg.copy(alpha = 0.95f))
            .navigationBarsPadding(),
    ) {
        // Hair-line ultra-sutil separando o conteúdo da barra sem destacar como caixa flutuante
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(0.5.dp)
                .background(Color.White.copy(alpha = 0.06f))
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            GlassNavItem(
                icon = Icons.Rounded.Home,
                contentDesc = "Início",
                selected = activeTab == MobileNavTab.HOME,
                accentColor = tokens.primary,
                onClick = {
                    if (activeTab != MobileNavTab.HOME) TetHaptics.subtleTick(view)
                    onSelectTab(MobileNavTab.HOME)
                },
                modifier = Modifier.weight(1f),
            )
            GlassNavItem(
                icon = Icons.Rounded.Search,
                contentDesc = "Buscar",
                selected = activeTab == MobileNavTab.SEARCH,
                accentColor = tokens.primary,
                onClick = {
                    if (activeTab != MobileNavTab.SEARCH) TetHaptics.subtleTick(view)
                    onSelectTab(MobileNavTab.SEARCH)
                },
                modifier = Modifier.weight(1f),
            )
            GlassNavItem(
                icon = Icons.Rounded.LibraryMusic,
                contentDesc = "Biblioteca",
                selected = activeTab == MobileNavTab.LIBRARY,
                accentColor = tokens.primary,
                onClick = {
                    if (activeTab != MobileNavTab.LIBRARY) TetHaptics.subtleTick(view)
                    onSelectTab(MobileNavTab.LIBRARY)
                },
                modifier = Modifier.weight(1f),
            )
            GlassNavItem(
                icon = Icons.Rounded.Computer,
                contentDesc = "PC Sync",
                selected = activeTab == MobileNavTab.PC_SYNC,
                accentColor = if (connectionStatus == ConnectionStatus.CONNECTED) TetStatusEmerald else tokens.primary,
                showStatusDot = connectionStatus == ConnectionStatus.CONNECTED,
                onClick = {
                    if (activeTab != MobileNavTab.PC_SYNC) TetHaptics.subtleTick(view)
                    onSelectTab(MobileNavTab.PC_SYNC)
                },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun GlassNavItem(
    icon: ImageVector,
    contentDesc: String,
    selected: Boolean,
    accentColor: Color,
    showStatusDot: Boolean = false,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val iconColor by animateColorAsState(
        targetValue = if (selected) TetTextWhite else TetTextMuted,
        animationSpec = tween(200),
        label = "nav_icon",
    )
    val iconScale by animateFloatAsState(
        targetValue = if (selected) 1.08f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "nav_icon_scale",
    )
    val indicatorWidth by animateDpAsState(
        targetValue = if (selected) 14.dp else 0.dp,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "nav_ind_width",
    )
    val indicatorAlpha by animateFloatAsState(
        targetValue = if (selected) 1f else 0f,
        animationSpec = tween(180),
        label = "nav_ind_alpha",
    )

    Column(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .tetBounceClick(pressedScale = 0.90f, onClick = onClick)
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Box(
            modifier = Modifier.graphicsLayer {
                scaleX = iconScale
                scaleY = iconScale
            }
        ) {
            Icon(
                imageVector = icon,
                contentDescription = contentDesc,
                tint = iconColor,
                modifier = Modifier.size(22.dp),
            )
            if (showStatusDot) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .align(Alignment.TopEnd)
                        .clip(CircleShape)
                        .background(TetStatusEmerald)
                )
            }
        }
        Box(
            modifier = Modifier
                .width(indicatorWidth)
                .height(2.5.dp)
                .graphicsLayer { alpha = indicatorAlpha }
                .clip(CircleShape)
                .background(accentColor)
        )
    }
}

/**
 * Estado vazio artesanal com identidade TetPlayer:
 * medalhão de vidro especular sobre halo radial do tema ativo + tipografia editorial + CTA opcional.
 */
@Composable
fun TetEmptyState(
    icon: ImageVector,
    title: String,
    subtitle: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 42.dp, horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(
            modifier = Modifier
                .size(88.dp)
                .drawWithCache {
                    val halo = Brush.radialGradient(
                        colors = listOf(
                            tokens.primary.copy(alpha = 0.28f),
                            tokens.primary.copy(alpha = 0.06f),
                            Color.Transparent,
                        ),
                        center = Offset(size.width / 2f, size.height / 2f),
                        radius = size.minDimension * 0.56f,
                    )
                    onDrawBehind { drawRect(brush = halo) }
                },
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color.White.copy(alpha = 0.05f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = tokens.text,
                    modifier = Modifier.size(26.dp),
                )
            }
        }
        Text(
            text = title,
            style = TetTypography.titleMedium,
            fontWeight = FontWeight.Bold,
            color = TetTextWhite,
            textAlign = TextAlign.Center,
        )
        Text(
            text = subtitle,
            style = TetTypography.bodySmall,
            color = TetTextSecondary,
            textAlign = TextAlign.Center,
            lineHeight = 18.sp,
        )
        if (actionLabel != null && onAction != null) {
            Spacer(modifier = Modifier.height(4.dp))
            Button(
                onClick = onAction,
                colors = ButtonDefaults.buttonColors(
                    containerColor = TetTextWhite,
                    contentColor = Color.Black,
                ),
                shape = RoundedCornerShape(50),
            ) {
                Text(actionLabel, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/**
 * Toast flutuante universal em vidro especular com ação rápida "Desfazer (Undo)".
 */
@Composable
fun UndoGlassToast(
    toast: ToastNotification,
    onUndo: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    val view = LocalView.current

    Row(
        modifier = modifier
            .tetGlassSurface(
                shape = RoundedCornerShape(20.dp),
                containerColor = Color(0xF2151824),
                topHighlightAlpha = 0.10f,
                bottomBorderAlpha = 0.03f,
                shadowElevation = 0.dp,
            )
            .padding(
                start = 16.dp,
                end = if (toast.undoLabel != null) 8.dp else 16.dp,
                top = 9.dp,
                bottom = 9.dp,
            ),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = toast.message,
            style = TetTypography.bodySmall,
            fontWeight = FontWeight.Medium,
            color = TetTextWhite,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false),
        )
        if (toast.undoLabel != null) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(tokens.primary)
                    .tetBounceClick(pressedScale = 0.92f) {
                        TetHaptics.likePulse(view)
                        onUndo()
                    }
                    .padding(horizontal = 13.dp, vertical = 6.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = toast.undoLabel,
                    style = TetTypography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = TetTextWhite,
                )
            }
        }
    }
}

/**
 * Fast-Scroller lateral discreto para playlists e listas extensas (> 25 itens),
 * exibindo bolha flutuante com a letra/posição atual durante o arrasto.
 */
@Composable
fun TetFastScroller(
    listState: LazyListState,
    itemCount: Int,
    headerItemCount: Int = 1,
    labelForIndex: (Int) -> String,
    modifier: Modifier = Modifier,
) {
    if (itemCount < 25) return

    val tokens = LocalTetTokens.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    var trackHeightPx by remember { mutableIntStateOf(1) }
    var isDragging by remember { mutableStateOf(false) }
    var dragFraction by remember { mutableFloatStateOf(0f) }
    var lastHapticBucket by remember { mutableIntStateOf(-1) }

    val listFraction = remember(listState.firstVisibleItemIndex, itemCount, headerItemCount) {
        val trackIdx = (listState.firstVisibleItemIndex - headerItemCount).coerceIn(0, (itemCount - 1).coerceAtLeast(1))
        (trackIdx.toFloat() / (itemCount - 1).coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
    }

    val activeFraction = if (isDragging) dragFraction else listFraction
    val currentTargetIdx = (activeFraction * (itemCount - 1)).roundToInt().coerceIn(0, itemCount - 1)
    val bubbleLabel = remember(currentTargetIdx, itemCount) { labelForIndex(currentTargetIdx) }

    val thumbAlpha by animateFloatAsState(
        targetValue = if (isDragging || listState.isScrollInProgress) 1f else 0.38f,
        animationSpec = tween(200),
        label = "fast_scroll_alpha",
    )

    Box(
        modifier = modifier
            .fillMaxHeight()
            .width(34.dp)
            .padding(top = 84.dp, bottom = 160.dp)
            .onSizeChanged { trackHeightPx = it.height.coerceAtLeast(1) }
            .pointerInput(itemCount, headerItemCount) {
                detectVerticalDragGestures(
                    onDragStart = { offset ->
                        isDragging = true
                        val frac = (offset.y / trackHeightPx.toFloat()).coerceIn(0f, 1f)
                        dragFraction = frac
                        val idx = (frac * (itemCount - 1)).roundToInt().coerceIn(0, itemCount - 1)
                        TetHaptics.scrubDetent(view)
                        scope.launch { listState.scrollToItem(headerItemCount + idx) }
                    },
                    onVerticalDrag = { change, _ ->
                        change.consume()
                        val frac = (change.position.y / trackHeightPx.toFloat()).coerceIn(0f, 1f)
                        dragFraction = frac
                        val idx = (frac * (itemCount - 1)).roundToInt().coerceIn(0, itemCount - 1)
                        val bucket = (frac * 20).roundToInt()
                        if (bucket != lastHapticBucket) {
                            lastHapticBucket = bucket
                            TetHaptics.scrubDetent(view)
                        }
                        scope.launch { listState.scrollToItem(headerItemCount + idx) }
                    },
                    onDragEnd = {
                        isDragging = false
                        lastHapticBucket = -1
                    },
                    onDragCancel = {
                        isDragging = false
                        lastHapticBucket = -1
                    },
                )
            },
        contentAlignment = Alignment.TopEnd,
    ) {
        val thumbHeightPx = 44f
        val yPos = (activeFraction * (trackHeightPx - thumbHeightPx).coerceAtLeast(0f)).roundToInt()

        // Bolha indicadora da letra atual ao arrastar
        AnimatedVisibility(
            visible = isDragging && bubbleLabel.isNotBlank(),
            enter = fadeIn(tween(120)),
            exit = fadeOut(tween(160)),
            modifier = Modifier
                .offset { IntOffset(-138, (yPos - 10).coerceAtLeast(0)) },
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .tetGlassSurface(
                        shape = RoundedCornerShape(14.dp),
                        containerColor = Color(0xF2151826),
                        topHighlightAlpha = 0.28f,
                        accentRim = tokens.primary,
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = bubbleLabel,
                    style = TetTypography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = tokens.text,
                )
            }
        }

        // Thumb discreto na borda direita
        Box(
            modifier = Modifier
                .offset { IntOffset(0, yPos) }
                .padding(end = 4.dp)
                .width(if (isDragging) 6.dp else 4.dp)
                .height(36.dp)
                .graphicsLayer { alpha = thumbAlpha }
                .clip(CircleShape)
                .background(if (isDragging) tokens.primary else Color.White.copy(alpha = 0.55f)),
        )
    }
}

/**
 * Bloco Skeleton Shimmer em GPU (pulsação de alpha sem alocações por frame).
 */
@Composable
fun TetShimmerBox(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(10.dp),
) {
    val transition = rememberInfiniteTransition(label = "tet_shimmer")
    val alpha by transition.animateFloat(
        initialValue = 0.35f,
        targetValue = 0.72f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "shimmer_alpha",
    )
    Box(
        modifier = modifier
            .graphicsLayer { this.alpha = alpha }
            .clip(shape)
            .background(TetSurfaceElevated),
    )
}

@Composable
fun TrackListSkeleton(count: Int = 6) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        repeat(count) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                TetShimmerBox(modifier = Modifier.size(50.dp), shape = RoundedCornerShape(10.dp))
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    TetShimmerBox(
                        modifier = Modifier
                            .fillMaxWidth(0.68f)
                            .height(14.dp),
                        shape = RoundedCornerShape(6.dp),
                    )
                    TetShimmerBox(
                        modifier = Modifier
                            .fillMaxWidth(0.42f)
                            .height(11.dp),
                        shape = RoundedCornerShape(6.dp),
                    )
                }
            }
        }
    }
}

/**
 * Sheet de seleção do Sleep Timer (15, 30, 45, 60 min ou Fim da faixa com fade-out).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SleepTimerBottomSheet(
    sleepTimerState: SleepTimerState,
    onSelectMinutes: (Int) -> Unit,
    onSelectEndOfTrack: () -> Unit,
    onCancelTimer: () -> Unit,
    onDismiss: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    val presets = listOf(15, 30, 45, 60)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = Color(0xF610131C),
        dragHandle = {
            BottomSheetDefaults.DragHandle(color = Color.White.copy(alpha = 0.22f))
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .background(tokens.subtle),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Bedtime,
                            contentDescription = null,
                            tint = tokens.primary,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                    Column {
                        Text("Sleep Timer", style = TetTypography.titleLarge)
                        Text(
                            text = if (sleepTimerState.isActive) {
                                "Ativo: ${sleepTimerState.shortLabel()} (fade-out suave nos últimos 10s)"
                            } else {
                                "Pausar a música automaticamente"
                            },
                            style = TetTypography.bodySmall,
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(4.dp))

            presets.forEach { mins ->
                val selected = sleepTimerState.isActive && !sleepTimerState.endOfTrack && sleepTimerState.totalMinutes == mins
                SleepTimerOptionRow(
                    label = "$mins minutos",
                    subtitle = "Fade-out suave ao encerrar",
                    selected = selected,
                    accent = tokens.primary,
                    onClick = {
                        onSelectMinutes(mins)
                        onDismiss()
                    },
                )
            }

            SleepTimerOptionRow(
                label = "Ao fim desta faixa",
                subtitle = "Para assim que a música atual terminar",
                selected = sleepTimerState.isActive && sleepTimerState.endOfTrack,
                accent = tokens.primary,
                onClick = {
                    onSelectEndOfTrack()
                    onDismiss()
                },
            )

            if (sleepTimerState.isActive) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color(0x26EF4444))
                        .border(1.dp, Color(0x55EF4444), RoundedCornerShape(14.dp))
                        .tetBounceClick(withHaptic = true) {
                            onCancelTimer()
                            onDismiss()
                        }
                        .padding(horizontal = 14.dp, vertical = 13.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = null, tint = Color(0xFFFCA5A5), modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Desativar Sleep Timer", style = TetTypography.titleMedium, color = Color(0xFFFCA5A5))
                }
            }

            Spacer(modifier = Modifier.height(18.dp))
        }
    }
}

@Composable
private fun SleepTimerOptionRow(
    label: String,
    subtitle: String,
    selected: Boolean,
    accent: Color,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(if (selected) accent.copy(alpha = 0.14f) else TetSurfaceElevated.copy(alpha = 0.65f))
            .border(
                width = 1.dp,
                color = if (selected) accent.copy(alpha = 0.45f) else TetBorderSubtle.copy(alpha = 0.5f),
                shape = RoundedCornerShape(14.dp),
            )
            .tetBounceClick(withHaptic = true, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column {
            Text(label, style = TetTypography.titleMedium, color = TetTextWhite)
            Text(subtitle, style = TetTypography.bodySmall, color = TetTextMuted)
        }
        if (selected) {
            Icon(Icons.Rounded.Check, contentDescription = null, tint = accent, modifier = Modifier.size(20.dp))
        }
    }
}
