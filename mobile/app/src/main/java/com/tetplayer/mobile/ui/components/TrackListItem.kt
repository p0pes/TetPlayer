package com.tetplayer.mobile.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.PlaylistAdd
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.QueuePlayNext
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.tetplayer.mobile.data.MiniPlayerQuickAction
import com.tetplayer.mobile.data.MobilePlaylist
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetBorderSubtle
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetSurfaceElevated
import com.tetplayer.mobile.ui.theme.TetTextMuted
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlinx.coroutines.flow.StateFlow

/**
 * Linha de faixa editorial limpa (sem caixas/bordas pesadas em cada item),
 * espelhando fielmente a lista limpa do TetPlayer Desktop.
 * Usa `thumbnailArtworkUrl()` (=w180-h180) para decodificação 9x mais rápida a 120 FPS.
 */
@Composable
fun TrackListItem(
    track: MobileTrack,
    isCurrent: Boolean,
    isPlaying: Boolean = false,
    isBuffering: Boolean = false,
    isDownloaded: Boolean,
    downloadPercent: Int?,
    onClick: () -> Unit,
    onMoreClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current

    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(
                if (isCurrent) tokens.primary.copy(alpha = 0.13f)
                else Color.Transparent
            )
            .tetBounceClick(pressedScale = 0.98f, withHaptic = true, onClick = onClick)
            .padding(start = 6.dp, top = 7.dp, bottom = 7.dp, end = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            modifier = Modifier
                .size(50.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(TetSurfaceElevated),
            contentAlignment = Alignment.Center,
        ) {
            AsyncImage(
                model = track.thumbnailArtworkUrl(),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.matchParentSize(),
            )
            if (isCurrent) {
                Box(
                    modifier = Modifier
                        .matchParentSize()
                        .background(Color.Black.copy(alpha = 0.50f)),
                    contentAlignment = Alignment.Center,
                ) {
                    if (isBuffering) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = tokens.primary,
                        )
                    } else {
                        AnimatedMiniEqualizer(
                            color = tokens.primary,
                            isPlaying = isPlaying,
                        )
                    }
                }
            }
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            Text(
                text = track.title,
                style = TetTypography.bodyMedium,
                fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.SemiBold,
                color = if (isCurrent) tokens.text else TetTextWhite,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                if (isDownloaded) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = "Baixada offline",
                        tint = TetStatusEmerald,
                        modifier = Modifier.size(13.dp),
                    )
                }
                Text(
                    text = buildString {
                        append(track.artist)
                        track.duration?.let { append(" • $it") }
                    },
                    style = TetTypography.bodySmall,
                    color = if (isCurrent) TetTextSecondary.copy(alpha = 0.95f) else TetTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        if (downloadPercent != null) {
            Box(contentAlignment = Alignment.Center, modifier = Modifier.size(28.dp)) {
                CircularProgressIndicator(
                    progress = { (downloadPercent / 100f).coerceIn(0.05f, 1f) },
                    modifier = Modifier.size(20.dp),
                    strokeWidth = 2.dp,
                    color = TetStatusEmerald,
                )
            }
        }

        IconButton(onClick = onMoreClick, modifier = Modifier.size(40.dp)) {
            Icon(
                imageVector = Icons.Rounded.MoreVert,
                contentDescription = "Opções da música",
                tint = TetTextMuted,
                modifier = Modifier.size(19.dp),
            )
        }
    }
}

/**
 * MiniPlayer flutuante em vidro especular ("Liquid Glass") acoplado acima da barra flutuante.
 * - Suporta gesto horizontal (deslizar para trocar de faixa), arrasto para cima (expandir 1:1)
 *   e arrasto para baixo (parar completamente a reprodução e dispensar o MiniPlayer).
 * - Botão rápido configurável (Próxima faixa ou Curtir).
 */
@Composable
fun MiniPlayerBar(
    track: MobileTrack,
    isPlaying: Boolean,
    isBuffering: Boolean,
    durationMs: Long,
    positionMsFlow: StateFlow<Long>,
    onExpand: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onSkipNext: () -> Unit,
    onSkipPrevious: () -> Unit = {},
    onStopPlayback: () -> Unit = {},
    quickAction: MiniPlayerQuickAction = MiniPlayerQuickAction.SKIP_NEXT,
    isCurrentLiked: Boolean = false,
    onToggleLikeCurrent: () -> Unit = {},
    onDragExpandDelta: ((Float) -> Unit)? = null,
    onDragExpandEnd: (() -> Unit)? = null,
    coverModifier: Modifier = Modifier,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    val view = LocalView.current
    var dragOffsetX by remember { mutableFloatStateOf(0f) }
    var dragDownOffsetY by remember { mutableFloatStateOf(0f) }
    var dragUpAccumulator by remember { mutableFloatStateOf(0f) }
    var verticalGestureMode by remember { mutableIntStateOf(0) } // 0 = livre, -1 = expandir, 1 = parar

    val animatedOffsetX by animateFloatAsState(
        targetValue = dragOffsetX,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "mini_swipe_x",
    )
    val animatedOffsetY by animateFloatAsState(
        targetValue = dragDownOffsetY,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioNoBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "mini_swipe_down_y",
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 4.dp)
            .graphicsLayer {
                translationX = animatedOffsetX
                translationY = animatedOffsetY
                if (animatedOffsetY > 0.5f) {
                    alpha = (1f - animatedOffsetY / 170f).coerceIn(0.22f, 1f)
                }
            }
            .tetGlassSurface(
                shape = RoundedCornerShape(14.dp),
                containerColor = Color(0xEB151822),
                topHighlightAlpha = 0.08f,
                bottomBorderAlpha = 0.02f,
                shadowElevation = 0.dp,
            )
            .pointerInput(track.id) {
                detectHorizontalDragGestures(
                    onDragEnd = {
                        if (dragOffsetX < -95f) {
                            TetHaptics.gestureSnap(view)
                            onSkipNext()
                        } else if (dragOffsetX > 95f) {
                            TetHaptics.gestureSnap(view)
                            onSkipPrevious()
                        }
                        dragOffsetX = 0f
                    },
                    onDragCancel = { dragOffsetX = 0f },
                    onHorizontalDrag = { _, dragAmount ->
                        dragOffsetX = (dragOffsetX + dragAmount).coerceIn(-160f, 160f)
                    },
                )
            }
            .pointerInput(track.id, onDragExpandDelta != null) {
                detectVerticalDragGestures(
                    onDragStart = {
                        verticalGestureMode = 0
                        dragUpAccumulator = 0f
                    },
                    onDragEnd = {
                        when (verticalGestureMode) {
                            1 -> {
                                if (dragDownOffsetY > 75f) {
                                    TetHaptics.gestureSnap(view)
                                    dragDownOffsetY = 0f
                                    onStopPlayback()
                                } else {
                                    dragDownOffsetY = 0f
                                }
                            }
                            -1 -> {
                                if (onDragExpandEnd != null) {
                                    onDragExpandEnd()
                                } else if (dragUpAccumulator < -55f) {
                                    TetHaptics.gestureSnap(view)
                                    onExpand()
                                }
                            }
                        }
                        verticalGestureMode = 0
                        dragUpAccumulator = 0f
                    },
                    onDragCancel = {
                        if (verticalGestureMode == -1) {
                            onDragExpandEnd?.invoke()
                        }
                        dragDownOffsetY = 0f
                        dragUpAccumulator = 0f
                        verticalGestureMode = 0
                    },
                    onVerticalDrag = { change, dragAmount ->
                        change.consume()
                        if (verticalGestureMode == 0 && kotlin.math.abs(dragAmount) > 1.5f) {
                            verticalGestureMode = if (dragAmount > 0f) 1 else -1
                        }
                        when (verticalGestureMode) {
                            1 -> {
                                dragDownOffsetY = (dragDownOffsetY + dragAmount).coerceIn(0f, 180f)
                            }
                            -1 -> {
                                if (onDragExpandDelta != null) {
                                    onDragExpandDelta(dragAmount)
                                } else {
                                    dragUpAccumulator += dragAmount
                                }
                            }
                        }
                    },
                )
            }
            .clickable(onClick = onExpand),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 8.dp, end = 6.dp, top = 7.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            AsyncImage(
                model = track.thumbnailArtworkUrl(),
                contentDescription = track.title,
                contentScale = ContentScale.Crop,
                modifier = coverModifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(TetSurfaceCard),
            )

            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = track.title,
                    style = TetTypography.bodyMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = TetTextWhite,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = track.artist,
                    style = TetTypography.bodySmall,
                    color = TetTextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(CircleShape)
                    .background(TetTextWhite)
                    .tetBounceClick(pressedScale = 0.89f) {
                        TetHaptics.playPauseClick(view)
                        onTogglePlayPause()
                    },
                contentAlignment = Alignment.Center,
            ) {
                if (isBuffering) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = Color.Black,
                    )
                } else {
                    AnimatedContent(
                        targetState = isPlaying,
                        transitionSpec = {
                            (scaleIn(tween(140), initialScale = 0.72f) + fadeIn(tween(140))) togetherWith
                                (scaleOut(tween(110), targetScale = 0.72f) + fadeOut(tween(110)))
                        },
                        label = "mini_play_morph",
                    ) { playing ->
                        Icon(
                            imageVector = if (playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (playing) "Pausar" else "Tocar",
                            tint = Color.Black,
                            modifier = Modifier.size(19.dp),
                        )
                    }
                }
            }

            if (quickAction == MiniPlayerQuickAction.LIKE) {
                val heartScale by animateFloatAsState(
                    targetValue = if (isCurrentLiked) 1.16f else 1f,
                    animationSpec = spring(
                        dampingRatio = Spring.DampingRatioMediumBouncy,
                        stiffness = Spring.StiffnessMedium,
                    ),
                    label = "mini_like_scale",
                )
                IconButton(
                    onClick = {
                        TetHaptics.likePulse(view)
                        onToggleLikeCurrent()
                    },
                    modifier = Modifier.size(34.dp),
                ) {
                    Icon(
                        imageVector = if (isCurrentLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = if (isCurrentLiked) "Remover curtida" else "Curtir",
                        tint = if (isCurrentLiked) tokens.primary else TetTextWhite,
                        modifier = Modifier
                            .size(20.dp)
                            .graphicsLayer {
                                scaleX = heartScale
                                scaleY = heartScale
                            },
                    )
                }
            } else {
                IconButton(
                    onClick = {
                        TetHaptics.gestureSnap(view)
                        onSkipNext()
                    },
                    modifier = Modifier.size(34.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipNext,
                        contentDescription = "Próxima",
                        tint = TetTextWhite,
                        modifier = Modifier.size(21.dp),
                    )
                }
            }
        }

        // Barra fina de progresso em GPU isolada (zero recomposição do MiniPlayerBar!)
        MiniProgressLine(
            positionMsFlow = positionMsFlow,
            durationMs = durationMs,
            color = tokens.primary,
        )
    }
}

@Composable
private fun MiniProgressLine(
    positionMsFlow: StateFlow<Long>,
    durationMs: Long,
    color: Color,
) {
    val posMs by positionMsFlow.collectAsStateWithLifecycle()
    val fraction = if (durationMs > 0L) {
        (posMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
    } else 0f

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(2.5.dp)
            .background(Color.White.copy(alpha = 0.08f)),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(2.5.dp)
                .graphicsLayer {
                    scaleX = fraction
                    transformOrigin = TransformOrigin(0f, 0.5f)
                }
                .background(color),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrackActionBottomSheet(
    track: MobileTrack,
    isLiked: Boolean,
    isDownloaded: Boolean,
    userPlaylists: List<MobilePlaylist>,
    onPlayNext: () -> Unit,
    onAddToQueue: () -> Unit,
    onToggleLike: () -> Unit,
    onToggleDownload: () -> Unit,
    onAddToPlaylist: (MobilePlaylist) -> Unit,
    onOpenArtist: () -> Unit,
    onOpenAlbum: (() -> Unit)?,
    onDismiss: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    var pickingPlaylist by remember { mutableStateOf(false) }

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
                .padding(horizontal = 18.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                AsyncImage(
                    model = track.thumbnailArtworkUrl(),
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(48.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(TetSurfaceElevated),
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        style = TetTypography.titleMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = track.artist,
                        style = TetTypography.bodySmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            if (pickingPlaylist) {
                Text(
                    text = "Escolha a Playlist:",
                    style = TetTypography.labelSmall,
                    modifier = Modifier.padding(vertical = 6.dp),
                )
                val editablePlaylists = userPlaylists.filterNot { it.id == "VLLM" }
                if (editablePlaylists.isEmpty()) {
                    Text(
                        text = "Nenhuma playlist pessoal encontrada (faça login no Google ou crie uma na aba Biblioteca).",
                        style = TetTypography.bodySmall,
                        modifier = Modifier.padding(vertical = 12.dp),
                    )
                } else {
                    editablePlaylists.forEach { pl ->
                        ActionMenuRow(
                            icon = Icons.AutoMirrored.Rounded.PlaylistAdd,
                            label = pl.title,
                            tint = tokens.text,
                            onClick = {
                                onAddToPlaylist(pl)
                                onDismiss()
                            },
                        )
                    }
                }
            } else {
                ActionMenuRow(
                    icon = Icons.Rounded.QueuePlayNext,
                    label = "Tocar a seguir",
                    subtitle = "Logo após a música atual",
                    tint = tokens.text,
                    onClick = { onPlayNext(); onDismiss() },
                )
                ActionMenuRow(
                    icon = Icons.AutoMirrored.Rounded.QueueMusic,
                    label = "Adicionar ao fim da fila",
                    subtitle = "No final da fila de reprodução",
                    onClick = { onAddToQueue(); onDismiss() },
                )
                ActionMenuRow(
                    icon = if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                    label = if (isLiked) "Remover das Curtidas" else "Adicionar às Curtidas",
                    tint = if (isLiked) tokens.primary else TetTextWhite,
                    onClick = { onToggleLike(); onDismiss() },
                )
                ActionMenuRow(
                    icon = if (isDownloaded) Icons.Rounded.DeleteOutline else Icons.Rounded.Download,
                    label = if (isDownloaded) "Remover download offline" else "Baixar para ouvir offline",
                    tint = if (isDownloaded) TetStatusEmerald else TetTextWhite,
                    onClick = { onToggleDownload(); onDismiss() },
                )
                ActionMenuRow(
                    icon = Icons.AutoMirrored.Rounded.PlaylistAdd,
                    label = "Adicionar a uma playlist...",
                    onClick = { pickingPlaylist = true },
                )
                ActionMenuRow(
                    icon = Icons.Rounded.Person,
                    label = "Ir para o artista (${track.artist})",
                    onClick = { onOpenArtist(); onDismiss() },
                )
                if (onOpenAlbum != null) {
                    ActionMenuRow(
                        icon = Icons.Rounded.Album,
                        label = "Ir para o álbum",
                        onClick = { onOpenAlbum(); onDismiss() },
                    )
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun ActionMenuRow(
    icon: ImageVector,
    label: String,
    subtitle: String? = null,
    tint: Color = TetTextWhite,
    onClick: () -> Unit,
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .tetBounceClick(pressedScale = 0.98f, withHaptic = true, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(20.dp),
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = label,
                style = TetTypography.bodyMedium,
                color = TetTextWhite,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = TetTypography.bodySmall,
                    color = TetTextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}
