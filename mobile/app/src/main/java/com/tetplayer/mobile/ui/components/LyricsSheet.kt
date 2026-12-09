package com.tetplayer.mobile.ui.components

import android.os.Build
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Lyrics
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.tetplayer.mobile.data.LyricsParser
import com.tetplayer.mobile.data.MobileLyricsUiState
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetTextMuted
import com.tetplayer.mobile.ui.theme.TetTextPrimary
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlinx.coroutines.flow.StateFlow
import kotlin.math.abs

private val LyricsSheetBg = Color(0xF60F111A)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LyricsSheet(
    lyricsState: MobileLyricsUiState,
    positionMsFlow: StateFlow<Long>,
    onSeekTo: (Long) -> Unit,
    onRetry: () -> Unit,
    onDismiss: () -> Unit,
) {
    val tokens = LocalTetTokens.current

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = LyricsSheetBg,
        dragHandle = {
            BottomSheetDefaults.DragHandle(color = Color.White.copy(alpha = 0.22f))
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 22.dp, vertical = 4.dp),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Lyrics,
                        contentDescription = null,
                        tint = tokens.primary,
                        modifier = Modifier.size(20.dp),
                    )
                    Text(
                        text = "Letras",
                        style = TetTypography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                }
                IconButton(onClick = onRetry, modifier = Modifier.size(36.dp)) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Recarregar letras",
                        tint = TetTextSecondary,
                    )
                }
            }

            when (lyricsState) {
                MobileLyricsUiState.Idle,
                MobileLyricsUiState.Loading -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(360.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(26.dp),
                                strokeWidth = 2.5.dp,
                                color = tokens.primary,
                            )
                            Text(
                                text = "Buscando letras sincronizadas...",
                                style = TetTypography.bodySmall,
                            )
                        }
                    }
                }

                MobileLyricsUiState.Empty -> {
                    TetEmptyState(
                        icon = Icons.Rounded.Lyrics,
                        title = "Letra indisponível",
                        subtitle = "Nenhuma letra sincronizada ou simples foi encontrada para esta faixa.",
                        actionLabel = "Tentar novamente",
                        onAction = onRetry,
                    )
                }

                is MobileLyricsUiState.Error -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(320.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ErrorOutline,
                                contentDescription = null,
                                tint = Color(0xFFF87171),
                                modifier = Modifier.size(34.dp),
                            )
                            Text(
                                text = lyricsState.message,
                                style = TetTypography.bodySmall,
                                color = Color(0xFFFCA5A5),
                            )
                            Button(
                                onClick = onRetry,
                                colors = ButtonDefaults.buttonColors(containerColor = tokens.primary),
                                shape = RoundedCornerShape(50),
                            ) {
                                Text("Tentar novamente", color = TetTextWhite)
                            }
                        }
                    }
                }

                is MobileLyricsUiState.Loaded -> {
                    if (lyricsState.syncedLines.isNotEmpty()) {
                        SyncedLyricsList(
                            lines = lyricsState.syncedLines,
                            source = lyricsState.source,
                            positionMsFlow = positionMsFlow,
                            onSeekTo = onSeekTo,
                        )
                    } else if (!lyricsState.plainText.isNullOrBlank()) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(420.dp)
                                .verticalScroll(rememberScrollState())
                                .padding(vertical = 8.dp),
                        ) {
                            Text(
                                text = lyricsState.plainText,
                                fontSize = 18.sp,
                                lineHeight = 29.sp,
                                fontWeight = FontWeight.Medium,
                                color = TetTextPrimary,
                            )
                            if (lyricsState.source.isNotBlank()) {
                                Spacer(modifier = Modifier.height(16.dp))
                                Text(
                                    text = "Fonte: ${lyricsState.source} (sem sincronia de tempo)",
                                    style = TetTypography.labelSmall,
                                    color = TetTextMuted,
                                )
                            }
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

/**
 * Letras sincronizadas estilo Apple Music:
 * - Tipografia editorial generosa (22sp Bold no verso ativo, sem caixas artificiais)
 * - Profundidade de campo ("fall-away blur") em GPU no Android 12+ para versos distantes
 * - Fade suave nas bordas superior e inferior + busca binária O(log N) via derivedStateOf.
 */
@Composable
private fun SyncedLyricsList(
    lines: List<com.tetplayer.mobile.data.LyricLine>,
    source: String,
    positionMsFlow: StateFlow<Long>,
    onSeekTo: (Long) -> Unit,
) {
    val livePosMs by positionMsFlow.collectAsStateWithLifecycle()
    val listState = rememberLazyListState()
    val haptic = LocalHapticFeedback.current
    var suppressAutoScrollUntilMs by remember { mutableLongStateOf(0L) }
    val supportsBlur = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S

    val activeIndex by remember(lines) {
        derivedStateOf {
            LyricsParser.findActiveLineIndex(lines, livePosMs)
        }
    }

    LaunchedEffect(listState.isScrollInProgress) {
        if (listState.isScrollInProgress) {
            suppressAutoScrollUntilMs = System.currentTimeMillis() + 3500L
        }
    }

    LaunchedEffect(activeIndex) {
        if (activeIndex >= 0 && System.currentTimeMillis() >= suppressAutoScrollUntilMs) {
            val targetIdx = (activeIndex - 1).coerceAtLeast(0)
            listState.animateScrollToItem(targetIdx)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(440.dp),
    ) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(top = 28.dp, bottom = 52.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            itemsIndexed(
                items = lines,
                key = { idx, line -> "${idx}_${line.timeMs}" },
            ) { index, line ->
                val isActive = index == activeIndex
                val dist = if (activeIndex < 0) 0 else abs(index - activeIndex)
                val isScrolling = listState.isScrollInProgress

                val scale by animateFloatAsState(
                    targetValue = if (isActive) 1.04f else 0.96f,
                    animationSpec = tween(durationMillis = 280),
                    label = "lyric_scale",
                )
                val alpha by animateFloatAsState(
                    targetValue = when {
                        isScrolling -> 0.85f
                        activeIndex < 0 -> 0.72f
                        isActive -> 1f
                        dist == 1 -> 0.54f
                        else -> 0.28f
                    },
                    animationSpec = tween(durationMillis = 280),
                    label = "lyric_alpha",
                )
                val blurRadius by animateDpAsState(
                    targetValue = when {
                        !supportsBlur || isScrolling || activeIndex < 0 || isActive -> 0.dp
                        dist == 1 -> 0.8.dp
                        else -> 2.dp
                    },
                    animationSpec = tween(durationMillis = 260),
                    label = "lyric_blur",
                )

                val lineModifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .clickable {
                        haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                        suppressAutoScrollUntilMs = System.currentTimeMillis() + 2000L
                        onSeekTo(line.timeMs)
                    }
                    .padding(horizontal = 4.dp, vertical = 4.dp)
                    .graphicsLayer {
                        scaleX = scale
                        scaleY = scale
                        this.alpha = alpha
                        transformOrigin = TransformOrigin(0f, 0.5f)
                    }
                    .let { base ->
                        if (blurRadius > 0.dp) base.blur(blurRadius) else base
                    }

                Box(modifier = lineModifier) {
                    Text(
                        text = line.text,
                        fontSize = 22.sp,
                        lineHeight = 30.sp,
                        fontWeight = if (isActive) FontWeight.ExtraBold else FontWeight.SemiBold,
                        color = if (isActive) TetTextWhite else TetTextPrimary,
                    )
                }
            }

            if (source.isNotBlank()) {
                item(key = "lyrics_source_footer") {
                    Text(
                        text = "Toque em qualquer verso para pular • Fonte: $source",
                        style = TetTypography.labelSmall,
                        color = TetTextMuted,
                        modifier = Modifier.padding(top = 12.dp),
                    )
                }
            }
        }

        // Fade superior suave
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp)
                .align(Alignment.TopCenter)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(LyricsSheetBg, Color.Transparent)
                    )
                )
        )
        // Fade inferior suave
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
                .align(Alignment.BottomCenter)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(Color.Transparent, LyricsSheetBg)
                    )
                )
        )
    }
}
