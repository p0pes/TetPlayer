package com.tetplayer.mobile.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.basicMarquee
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.QueueMusic
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.BatterySaver
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.BluetoothAudio
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.DeleteSweep
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.GraphicEq
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.Lyrics
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Radio
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.RepeatOne
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.material.icons.rounded.SkipPrevious
import androidx.compose.material.icons.rounded.Smartphone
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.tetplayer.mobile.data.BackdropStyle
import com.tetplayer.mobile.data.ConnectionStatus
import com.tetplayer.mobile.data.MiniPlayerQuickAction
import com.tetplayer.mobile.data.MobileLyricsUiState
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.OutputRoute
import com.tetplayer.mobile.data.PlaybackMode
import com.tetplayer.mobile.data.PlayerUiState
import com.tetplayer.mobile.data.ScrubberStyle
import com.tetplayer.mobile.data.SleepTimerState
import com.tetplayer.mobile.service.BatteryOptimizationHelper
import com.tetplayer.mobile.ui.components.LyricsSheet
import com.tetplayer.mobile.ui.components.MotionCoverCard
import com.tetplayer.mobile.ui.components.PlaybackScrubber
import com.tetplayer.mobile.ui.components.SleepTimerBottomSheet
import com.tetplayer.mobile.ui.components.TetEmptyState
import com.tetplayer.mobile.ui.components.TetHaptics
import com.tetplayer.mobile.ui.components.ThinTrackSlider
import com.tetplayer.mobile.ui.components.tetBounceClick
import com.tetplayer.mobile.ui.components.tetGlassSurface
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetBorderSubtle
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetSurfaceElevated
import com.tetplayer.mobile.ui.theme.TetTextPrimary
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetThemePalettes
import com.tetplayer.mobile.ui.theme.TetTypography
import kotlinx.coroutines.flow.StateFlow

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NowPlayingScreen(
    uiState: PlayerUiState,
    lyricsState: MobileLyricsUiState,
    positionMsFlow: StateFlow<Long>,
    sleepTimerStateFlow: StateFlow<SleepTimerState>,
    isCurrentLiked: Boolean,
    isCurrentDownloaded: Boolean,
    onCollapse: () -> Unit,
    onTogglePlayPause: () -> Unit,
    onSkipNext: () -> Unit,
    onSkipPrevious: () -> Unit,
    onSeekTo: (Long) -> Unit,
    onVolumeChange: (Float) -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleAutoplayRadio: () -> Unit,
    onToggleLikeCurrent: (MobileTrack) -> Unit,
    onDownloadCurrent: (MobileTrack) -> Unit,
    onOpenArtist: (String?, String) -> Unit,
    onSelectQueueIndex: (Int) -> Unit,
    onRemoveQueueItem: (Int) -> Unit = {},
    onClearQueue: () -> Unit = {},
    onSelectOutputRoute: (OutputRoute) -> Unit,
    onSelectThemeOverride: (String?) -> Unit,
    onToggleAurora: (Boolean) -> Unit,
    onToggleMotionCover: (Boolean) -> Unit,
    onSelectBackdropStyle: (BackdropStyle) -> Unit = {},
    onToggleOledAbyss: (Boolean) -> Unit = {},
    onSelectScrubberStyle: (ScrubberStyle) -> Unit = {},
    onSelectCrossfadeSeconds: (Int) -> Unit = {},
    onSelectMiniPlayerQuickAction: (MiniPlayerQuickAction) -> Unit = {},
    onToggleLockPortrait: (Boolean) -> Unit = {},
    onSetSleepTimerMinutes: (Int) -> Unit,
    onSetSleepTimerEndOfTrack: () -> Unit,
    onCancelSleepTimer: () -> Unit,
    onOpenLyrics: (forceRefresh: Boolean) -> Unit,
    onRetryStream: () -> Unit,
    onDisconnectHub: () -> Unit,
    dominantGlowColor: Color? = null,
    onDragCollapseDelta: ((Float) -> Unit)? = null,
    onDragCollapseEnd: (() -> Unit)? = null,
    coverModifier: Modifier = Modifier,
) {
    BackHandler(onBack = onCollapse)
    val context = LocalContext.current
    val view = LocalView.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val tokens = LocalTetTokens.current

    var showQueueSheet by remember { mutableStateOf(false) }
    var showLyricsSheet by remember { mutableStateOf(false) }
    var showSettingsSheet by remember { mutableStateOf(false) }
    var showSleepTimerSheet by remember { mutableStateOf(false) }
    var dismissDragY by remember { mutableFloatStateOf(0f) }
    val animatedDismissY by animateFloatAsState(
        targetValue = dismissDragY,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioNoBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "now_playing_dismiss_y",
    )
    var isBatteryUnrestricted by remember {
        mutableStateOf(BatteryOptimizationHelper.isIgnoringBatteryOptimizations(context))
    }

    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                isBatteryUnrestricted =
                    BatteryOptimizationHelper.isIgnoringBatteryOptimizations(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val track = uiState.currentTrack
    val isPcHubMode = uiState.playbackMode == PlaybackMode.PC_HUB &&
        uiState.connectionStatus == ConnectionStatus.CONNECTED
    val isLocalPhoneAudio = !isPcHubMode || uiState.outputRoute == OutputRoute.MOBILE_PHONE
    val prevArt = remember(uiState.queue, uiState.currentQueueIndex) {
        uiState.queue.getOrNull(uiState.currentQueueIndex - 1)?.highResArtworkUrl()
    }
    val nextArt = remember(uiState.queue, uiState.currentQueueIndex) {
        uiState.queue.getOrNull(uiState.currentQueueIndex + 1)?.highResArtworkUrl()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .graphicsLayer {
                if (onDragCollapseDelta == null) {
                    translationY = animatedDismissY
                    alpha = (1f - (animatedDismissY / 900f)).coerceIn(0.65f, 1f)
                }
            }
            .pointerInput(onDragCollapseDelta != null) {
                detectVerticalDragGestures(
                    onDragEnd = {
                        if (onDragCollapseEnd != null) {
                            onDragCollapseEnd()
                        } else if (dismissDragY > 140f) {
                            dismissDragY = 0f
                            TetHaptics.gestureSnap(view)
                            onCollapse()
                        } else {
                            dismissDragY = 0f
                        }
                    },
                    onDragCancel = {
                        onDragCollapseEnd?.invoke()
                        dismissDragY = 0f
                    },
                    onVerticalDrag = { change, dragAmount ->
                        change.consume()
                        if (onDragCollapseDelta != null) {
                            onDragCollapseDelta(dragAmount)
                        } else {
                            dismissDragY = (dismissDragY + dragAmount).coerceIn(0f, 360f)
                        }
                    },
                )
            }
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.SpaceBetween,
    ) {
        // Top Bar: Recolher + Status Badges + Ajustes
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f),
                ) {
                    IconButton(onClick = onCollapse, modifier = Modifier.size(36.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.KeyboardArrowDown,
                            contentDescription = "Recolher player",
                            tint = TetTextWhite,
                            modifier = Modifier.size(26.dp),
                        )
                    }

                    if (isPcHubMode) {
                        StatusBadge(
                            icon = Icons.Rounded.Wifi,
                            label = buildString {
                                append(uiState.connectedHubName ?: "PC Hub")
                                uiState.latencyMs?.let { append(" • ${it}ms") }
                            },
                            active = true,
                        )
                    } else if (isCurrentDownloaded) {
                        StatusBadge(
                            icon = Icons.Rounded.CheckCircle,
                            label = "Offline",
                            active = true,
                        )
                    }

                    if (uiState.isBluetoothAudioActive) {
                        Icon(
                            imageVector = Icons.Rounded.BluetoothAudio,
                            contentDescription = "Bluetooth conectado",
                            tint = TetStatusEmerald,
                            modifier = Modifier
                                .padding(horizontal = 4.dp)
                                .size(18.dp),
                        )
                    }
                    if (!isPcHubMode && !isCurrentDownloaded) {
                        Text(
                            text = (track?.album?.takeIf { it.isNotBlank() } ?: "TOCANDO AGORA").uppercase(),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 1.1.sp,
                            color = TetTextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(start = if (uiState.isBluetoothAudioActive) 2.dp else 6.dp),
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
                    SleepTimerTopBadge(
                        sleepTimerStateFlow = sleepTimerStateFlow,
                        onClick = { showSleepTimerSheet = true },
                    )
                    IconButton(onClick = { showSettingsSheet = true }) {
                        Icon(
                            imageVector = Icons.Rounded.Tune,
                            contentDescription = "Ajustes, Temas e Bateria",
                            tint = TetTextSecondary,
                        )
                    }
                    if (isPcHubMode) {
                        IconButton(onClick = onDisconnectHub) {
                            Icon(
                                imageVector = Icons.Rounded.LinkOff,
                                contentDescription = "Desconectar do PC",
                                tint = TetTextSecondary,
                            )
                        }
                    }
                }
            }

            if (!uiState.streamErrorMessage.isNullOrBlank()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0x26EF4444))
                        .border(1.dp, Color(0x66EF4444), RoundedCornerShape(12.dp))
                        .clickable { onRetryStream() }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = uiState.streamErrorMessage,
                        style = TetTypography.labelSmall,
                        color = Color(0xFFFCA5A5),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Tentar novamente",
                        tint = TetTextWhite,
                        modifier = Modifier.size(16.dp),
                    )
                }
            }
        }

        // Motion Cover 3D Viva ("Cover Breathing" + Sombra Colorida + Carrossel com Parallax)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .padding(vertical = 8.dp),
            contentAlignment = Alignment.Center,
        ) {
            if (uiState.auroraEnabled) {
                CoverRadiantAura(
                    color = dominantGlowColor ?: tokens.primary,
                    isPlaying = uiState.isPlaying,
                )
            }
            MotionCoverCard(
                artworkUrl = track?.highResArtworkUrl(),
                title = track?.title,
                isPlaying = uiState.isPlaying,
                motionEnabled = uiState.motionCoverEnabled,
                onSwipeNext = onSkipNext,
                onSwipePrevious = onSkipPrevious,
                previousArtworkUrl = prevArt,
                nextArtworkUrl = nextArt,
                dominantGlowColor = dominantGlowColor ?: tokens.primary,
                skipDirection = uiState.lastSkipDirection,
                modifier = coverModifier,
            )
        }

        // Metadados (com slide direcional sincronizado) + Curtir com burst + Scrubber Squiggly + Controles
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                AnimatedContent(
                    targetState = track,
                    transitionSpec = {
                        val dir = if (uiState.lastSkipDirection >= 0) 1 else -1
                        (slideInHorizontally(tween(220, easing = FastOutSlowInEasing)) { dir * it / 6 } +
                            fadeIn(tween(200))) togetherWith
                            (slideOutHorizontally(tween(160, easing = FastOutSlowInEasing)) { -dir * it / 8 } +
                                fadeOut(tween(140)))
                    },
                    label = "track_metadata_slide",
                    modifier = Modifier.weight(1f),
                ) { animatedTrack ->
                    Column(
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(end = 6.dp),
                    ) {
                        Text(
                            text = animatedTrack?.title ?: "Nenhuma música selecionada",
                            style = TetTypography.headlineMedium,
                            maxLines = 1,
                            modifier = Modifier
                                .fillMaxWidth()
                                .graphicsLayer {
                                    compositingStrategy = CompositingStrategy.Offscreen
                                }
                                .drawWithContent {
                                    drawContent()
                                    drawRect(
                                        brush = Brush.horizontalGradient(
                                            colorStops = arrayOf(
                                                0.0f to Color.Black,
                                                0.90f to Color.Black,
                                                1.0f to Color.Transparent,
                                            )
                                        ),
                                        blendMode = BlendMode.DstIn,
                                    )
                                }
                                .basicMarquee(
                                    iterations = Int.MAX_VALUE,
                                    initialDelayMillis = 1800,
                                    velocity = 34.dp,
                                ),
                        )
                        Text(
                            text = animatedTrack?.artist ?: "Escolha uma música no catálogo",
                            style = TetTypography.bodyMedium,
                            color = TetTextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.clickable(enabled = animatedTrack != null && !isPcHubMode) {
                                animatedTrack?.let {
                                    onCollapse()
                                    onOpenArtist(it.artistId, it.artist)
                                }
                            }
                        )
                    }
                }

                if (track != null && !isPcHubMode) {
                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        IconButton(
                            onClick = {
                                TetHaptics.subtleTick(view)
                                onDownloadCurrent(track)
                            },
                            modifier = Modifier.size(44.dp),
                        ) {
                            Icon(
                                imageVector = if (isCurrentDownloaded) Icons.Rounded.CheckCircle else Icons.Rounded.Download,
                                contentDescription = "Baixar offline",
                                tint = if (isCurrentDownloaded) TetStatusEmerald else TetTextSecondary,
                            )
                        }
                        AnimatedLikeBurstButton(
                            isLiked = isCurrentLiked,
                            accentColor = tokens.primary,
                            onClick = {
                                TetHaptics.likePulse(view)
                                onToggleLikeCurrent(track)
                            },
                        )
                    }
                }
            }

            if (isPcHubMode) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(TetSurfaceCard.copy(alpha = 0.88f))
                        .border(1.dp, TetBorderSubtle, RoundedCornerShape(14.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    RouteSegmentButton(
                        selected = uiState.outputRoute == OutputRoute.MOBILE_PHONE,
                        icon = Icons.Rounded.Smartphone,
                        label = "Áudio neste Celular",
                        activeColor = TetStatusEmerald,
                        onClick = { onSelectOutputRoute(OutputRoute.MOBILE_PHONE) },
                        modifier = Modifier.weight(1f),
                    )
                    RouteSegmentButton(
                        selected = uiState.outputRoute == OutputRoute.LOCAL_PC,
                        icon = Icons.Rounded.Computer,
                        label = "Áudio no PC",
                        activeColor = tokens.primary,
                        onClick = { onSelectOutputRoute(OutputRoute.LOCAL_PC) },
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            PlaybackScrubber(
                positionMsFlow = positionMsFlow,
                durationMs = uiState.durationMs,
                enabled = track != null,
                isPlaying = uiState.isPlaying,
                scrubberStyle = uiState.scrubberStyle,
                onSeekTo = onSeekTo,
            )

            // Controles Principais com coreografia háptica dedicada
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(
                    onClick = {
                        TetHaptics.subtleTick(view)
                        onToggleShuffle()
                    },
                    enabled = uiState.queue.isNotEmpty(),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Shuffle,
                        contentDescription = "Modo aleatório",
                        tint = if (uiState.isShuffle) tokens.primary else TetTextSecondary,
                    )
                }

                IconButton(
                    onClick = {
                        TetHaptics.gestureSnap(view)
                        onSkipPrevious()
                    },
                    enabled = uiState.queue.isNotEmpty(),
                    modifier = Modifier.size(50.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipPrevious,
                        contentDescription = "Faixa anterior",
                        tint = TetTextWhite,
                        modifier = Modifier.size(34.dp),
                    )
                }

                Box(
                    modifier = Modifier
                        .size(68.dp)
                        .clip(CircleShape)
                        .background(TetTextWhite)
                        .tetBounceClick(
                            enabled = track != null,
                            pressedScale = 0.90f,
                            onClick = {
                                TetHaptics.playPauseClick(view)
                                onTogglePlayPause()
                            },
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (uiState.isBuffering && isLocalPhoneAudio) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(26.dp),
                            strokeWidth = 2.5.dp,
                            color = Color.Black,
                        )
                    } else {
                        AnimatedContent(
                            targetState = uiState.isPlaying,
                            transitionSpec = {
                                (scaleIn(spring(dampingRatio = 0.65f, stiffness = Spring.StiffnessMedium), initialScale = 0.68f) +
                                    fadeIn(tween(140))) togetherWith
                                    (scaleOut(tween(110), targetScale = 0.68f) + fadeOut(tween(110)))
                            },
                            label = "main_play_morph",
                        ) { playing ->
                            Icon(
                                imageVector = if (playing) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = if (playing) "Pausar" else "Reproduzir",
                                tint = Color.Black,
                                modifier = Modifier.size(36.dp),
                            )
                        }
                    }
                }

                IconButton(
                    onClick = {
                        TetHaptics.gestureSnap(view)
                        onSkipNext()
                    },
                    enabled = uiState.queue.isNotEmpty(),
                    modifier = Modifier.size(50.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SkipNext,
                        contentDescription = "Próxima faixa",
                        tint = TetTextWhite,
                        modifier = Modifier.size(34.dp),
                    )
                }

                IconButton(
                    onClick = {
                        TetHaptics.subtleTick(view)
                        onCycleRepeat()
                    },
                    enabled = uiState.queue.isNotEmpty(),
                ) {
                    Icon(
                        imageVector = if (uiState.repeatMode == "one") Icons.Rounded.RepeatOne else Icons.Rounded.Repeat,
                        contentDescription = "Modo repetição",
                        tint = if (uiState.repeatMode != "off") tokens.primary else TetTextSecondary,
                    )
                }
            }

            // Barra Inferior Clean: Volume remoto apenas quando controlando áudio no PC;
            // no modo Standalone, apenas ações limpas (Rádio, Letras, Fila) sem poluição visual.
            if (isPcHubMode && uiState.outputRoute == OutputRoute.LOCAL_PC) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.VolumeUp,
                        contentDescription = "Volume do PC",
                        tint = TetTextSecondary,
                        modifier = Modifier.size(18.dp),
                    )
                    ThinTrackSlider(
                        fraction = if (uiState.isMuted) 0f else uiState.volume,
                        enabled = true,
                        activeColor = tokens.primary,
                        onDragStart = onVolumeChange,
                        onDrag = onVolumeChange,
                        onDragEnd = onVolumeChange,
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            // Ações inferiores minimalistas integradas diretamente ao fundo (sem caixas/bordas/sombras)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceEvenly,
            ) {
                if (!isPcHubMode) {
                    NowPlayingActionTab(
                        icon = Icons.Rounded.Radio,
                        label = "Rádio",
                        active = uiState.isAutoplayRadio,
                        activeColor = tokens.primary,
                        onClick = onToggleAutoplayRadio,
                        modifier = Modifier.weight(1f),
                    )
                }

                NowPlayingActionTab(
                    icon = Icons.Rounded.Lyrics,
                    label = "Letras",
                    active = false,
                    activeColor = tokens.primary,
                    enabled = track != null,
                    onClick = {
                        onOpenLyrics(false)
                        showLyricsSheet = true
                    },
                    modifier = Modifier.weight(1f),
                )

                NowPlayingActionTab(
                    icon = Icons.AutoMirrored.Rounded.QueueMusic,
                    label = if (uiState.queue.isNotEmpty()) "Fila · ${uiState.queue.size}" else "Fila",
                    active = false,
                    activeColor = tokens.primary,
                    onClick = { showQueueSheet = true },
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }

    if (showSleepTimerSheet) {
        val currentTimer by sleepTimerStateFlow.collectAsStateWithLifecycle()
        SleepTimerBottomSheet(
            sleepTimerState = currentTimer,
            onSelectMinutes = onSetSleepTimerMinutes,
            onSelectEndOfTrack = onSetSleepTimerEndOfTrack,
            onCancelTimer = onCancelSleepTimer,
            onDismiss = { showSleepTimerSheet = false },
        )
    }

    if (showLyricsSheet) {
        LyricsSheet(
            lyricsState = lyricsState,
            positionMsFlow = positionMsFlow,
            onSeekTo = onSeekTo,
            onRetry = { onOpenLyrics(true) },
            onDismiss = { showLyricsSheet = false },
        )
    }

    if (showQueueSheet) {
        ModalBottomSheet(
            onDismissRequest = { showQueueSheet = false },
            containerColor = Color(0xF610131C),
            dragHandle = {
                BottomSheetDefaults.DragHandle(color = Color.White.copy(alpha = 0.22f))
            },
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 8.dp),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column {
                        Text(
                            text = "Fila de Reprodução (${uiState.queue.size})",
                            style = TetTypography.titleMedium,
                        )
                        if (uiState.isShuffle) {
                            Text(
                                text = "Smart Shuffle ativo • sem repetição seguida",
                                style = TetTypography.labelSmall,
                                color = tokens.text,
                            )
                        }
                    }
                    if (!isPcHubMode && uiState.queue.size > 1) {
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Color.White.copy(alpha = 0.07f))
                                .tetBounceClick(withHaptic = true) {
                                    onClearQueue()
                                }
                                .padding(horizontal = 11.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.DeleteSweep,
                                contentDescription = "Limpar próximas faixas",
                                tint = TetTextSecondary,
                                modifier = Modifier.size(16.dp),
                            )
                            Text("Limpar", style = TetTypography.labelSmall, color = TetTextPrimary)
                        }
                    }
                }
                if (uiState.queue.isEmpty()) {
                    TetEmptyState(
                        icon = Icons.AutoMirrored.Rounded.QueueMusic,
                        title = "Sua fila está vazia",
                        subtitle = "Toque em qualquer faixa ou use ⋮ para adicionar músicas à fila.",
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.height(380.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        itemsIndexed(
                            items = uiState.queue,
                            key = { idx, item -> "${idx}_${item.id}" }
                        ) { index, item ->
                            val isCurrent = index == uiState.currentQueueIndex
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(if (isCurrent) tokens.subtle else TetSurfaceElevated)
                                    .border(
                                        width = 1.dp,
                                        color = if (isCurrent) tokens.border else Color.Transparent,
                                        shape = RoundedCornerShape(12.dp),
                                    )
                                    .clickable {
                                        onSelectQueueIndex(index)
                                        showQueueSheet = false
                                    }
                                    .padding(start = 10.dp, top = 8.dp, bottom = 8.dp, end = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                AsyncImage(
                                    model = item.thumbnailArtworkUrl(),
                                    contentDescription = null,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(42.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(TetSurfaceCard),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = item.title,
                                        style = TetTypography.bodyMedium,
                                        fontWeight = if (isCurrent) FontWeight.Bold else FontWeight.Normal,
                                        color = if (isCurrent) tokens.text else TetTextWhite,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        text = item.artist,
                                        style = TetTypography.bodySmall,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                if (isCurrent) {
                                    Icon(
                                        imageVector = Icons.Rounded.GraphicEq,
                                        contentDescription = "Tocando agora",
                                        tint = tokens.primary,
                                        modifier = Modifier
                                            .padding(end = 6.dp)
                                            .size(18.dp),
                                    )
                                } else if (!isPcHubMode) {
                                    IconButton(
                                        onClick = {
                                            TetHaptics.subtleTick(view)
                                            onRemoveQueueItem(index)
                                        },
                                        modifier = Modifier.size(32.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Close,
                                            contentDescription = "Remover da fila",
                                            tint = TetTextSecondary,
                                            modifier = Modifier.size(17.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }

    if (showSettingsSheet) {
        SettingsBottomSheet(
            uiState = uiState,
            isBatteryUnrestricted = isBatteryUnrestricted,
            onToggleAurora = onToggleAurora,
            onToggleMotionCover = onToggleMotionCover,
            onSelectThemeOverride = onSelectThemeOverride,
            onSelectBackdropStyle = onSelectBackdropStyle,
            onToggleOledAbyss = onToggleOledAbyss,
            onSelectScrubberStyle = onSelectScrubberStyle,
            onSelectCrossfadeSeconds = onSelectCrossfadeSeconds,
            onSelectMiniPlayerQuickAction = onSelectMiniPlayerQuickAction,
            onToggleLockPortrait = onToggleLockPortrait,
            onDismiss = { showSettingsSheet = false },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsBottomSheet(
    uiState: PlayerUiState,
    isBatteryUnrestricted: Boolean,
    onToggleAurora: (Boolean) -> Unit,
    onToggleMotionCover: (Boolean) -> Unit,
    onSelectThemeOverride: (String?) -> Unit,
    onSelectBackdropStyle: (BackdropStyle) -> Unit = {},
    onToggleOledAbyss: (Boolean) -> Unit = {},
    onSelectScrubberStyle: (ScrubberStyle) -> Unit = {},
    onSelectCrossfadeSeconds: (Int) -> Unit = {},
    onSelectMiniPlayerQuickAction: (MiniPlayerQuickAction) -> Unit = {},
    onToggleLockPortrait: (Boolean) -> Unit = {},
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val tokens = LocalTetTokens.current
    val oemHint = remember { BatteryOptimizationHelper.getOemGuidanceHint() }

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
                .height(480.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "Ajustes, Bateria & Diagnóstico",
                style = TetTypography.titleMedium,
            )

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(TetSurfaceElevated)
                    .border(1.dp, TetBorderSubtle, RoundedCornerShape(14.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = if (isBatteryUnrestricted) Icons.Rounded.CheckCircle else Icons.Rounded.BatterySaver,
                            contentDescription = null,
                            tint = if (isBatteryUnrestricted) TetStatusEmerald else Color(0xFFFACC15),
                            modifier = Modifier.size(18.dp),
                        )
                        Text(
                            text = if (isBatteryUnrestricted) "Segundo Plano Sem Restrições" else "Otimização de Bateria Ativa",
                            style = TetTypography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    if (!isBatteryUnrestricted) {
                        Text(
                            text = "Liberar",
                            style = TetTypography.labelSmall,
                            color = tokens.text,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(tokens.subtle)
                                .clickable {
                                    BatteryOptimizationHelper.requestIgnoreBatteryOptimizations(context)
                                }
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                        )
                    }
                }
                Text(
                    text = if (isBatteryUnrestricted) {
                        "O Android está autorizado a manter a reprodução ativa mesmo com a tela bloqueada."
                    } else {
                        "Recomendado liberar a bateria para tocar por horas com a tela apagada."
                    },
                    style = TetTypography.bodySmall,
                )
                if (oemHint != null && !isBatteryUnrestricted) {
                    Text(
                        text = oemHint,
                        style = TetTypography.labelSmall,
                        color = Color(0xFFFEF08A),
                    )
                }
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(TetSurfaceElevated)
                    .border(1.dp, TetBorderSubtle, RoundedCornerShape(14.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text("Diagnóstico de Sessão", style = TetTypography.labelSmall)
                Text(
                    text = "Modo: ${uiState.playbackMode.name} • Pré-buffer: ${if (uiState.prebufferedTrackId != null) "Pronto" else "Aguardando"}",
                    style = TetTypography.bodySmall,
                    fontFamily = FontFamily.Monospace,
                )
                if (uiState.playbackMode == PlaybackMode.PC_HUB) {
                    Text(
                        text = "Hub: ${uiState.connectedHubAddress ?: "-"} • RTT: ${uiState.latencyMs?.let { "${it} ms" } ?: "..."}",
                        style = TetTypography.bodySmall,
                        fontFamily = FontFamily.Monospace,
                    )
                }
                Text(
                    text = "Saída Bluetooth: ${uiState.bluetoothDeviceName ?: "Alto-falante do aparelho"}",
                    style = TetTypography.bodySmall,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Fundo Dinâmico", style = TetTypography.bodyMedium)
                    Text("Atmosfera reativa à capa na Home e Player", style = TetTypography.bodySmall)
                }
                Switch(
                    checked = uiState.auroraEnabled,
                    onCheckedChange = onToggleAurora,
                    colors = SwitchDefaults.colors(checkedTrackColor = tokens.primary),
                )
            }

            // Seletor de Estilo de Fundo do Player (Malha AGSL / Blur / Aurora / Minimalista)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Fundo do Player (Now Playing)", style = TetTypography.labelSmall)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    BackdropStyle.entries.forEach { style ->
                        SettingsChoicePill(
                            label = style.label,
                            selected = uiState.backdropStyle == style,
                            accent = tokens.primary,
                            onClick = { onSelectBackdropStyle(style) },
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Modo OLED Abyss (#000000)", style = TetTypography.bodyMedium)
                    Text("Preto puro que desliga pixels em telas AMOLED", style = TetTypography.bodySmall)
                }
                Switch(
                    checked = uiState.oledAbyssEnabled,
                    onCheckedChange = onToggleOledAbyss,
                    colors = SwitchDefaults.colors(checkedTrackColor = tokens.primary),
                )
            }

            // Seletor de Estilo do Scrubber (Onda Orgânica Squiggly vs Ultra-Fino)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Barra de Progresso (Scrubber)", style = TetTypography.labelSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ScrubberStyle.entries.forEach { style ->
                        SettingsChoicePill(
                            label = style.label,
                            selected = uiState.scrubberStyle == style,
                            accent = tokens.primary,
                            onClick = { onSelectScrubberStyle(style) },
                        )
                    }
                }
            }

            // Seletor de Ação Rápida do MiniPlayer
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Ação Rápida no MiniPlayer", style = TetTypography.labelSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    MiniPlayerQuickAction.entries.forEach { action ->
                        SettingsChoicePill(
                            label = action.label,
                            selected = uiState.miniPlayerQuickAction == action,
                            accent = tokens.primary,
                            onClick = { onSelectMiniPlayerQuickAction(action) },
                        )
                    }
                }
            }

            // Seletor de Transição entre Faixas: Gapless 0ms ou Crossfade equal-power
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Transição entre Faixas (Gapless & Crossfade)", style = TetTypography.labelSmall)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf(0, 2, 4, 6, 8, 12).forEach { secs ->
                        SettingsChoicePill(
                            label = if (secs == 0) "Gapless (0s)" else "${secs}s",
                            selected = uiState.crossfadeSeconds == secs,
                            accent = tokens.primary,
                            onClick = { onSelectCrossfadeSeconds(secs) },
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Motion Cover 3D & Cover Breathing", style = TetTypography.bodyMedium)
                    Text("Giroscópio 3D, escala Play/Pause e parallax", style = TetTypography.bodySmall)
                }
                Switch(
                    checked = uiState.motionCoverEnabled,
                    onCheckedChange = onToggleMotionCover,
                    colors = SwitchDefaults.colors(checkedTrackColor = tokens.primary),
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("Bloquear rotação de tela", style = TetTypography.bodyMedium)
                    Text("Mantém o app sempre na vertical (retrato)", style = TetTypography.bodySmall)
                }
                Switch(
                    checked = uiState.lockPortraitOrientation,
                    onCheckedChange = onToggleLockPortrait,
                    colors = SwitchDefaults.colors(checkedTrackColor = tokens.primary),
                )
            }

            Text(text = "Tema de Destaque", style = TetTypography.labelSmall)

            TetThemePalettes.AllSelectable.forEach { palette ->
                val selected = (uiState.localThemeOverride ?: uiState.hubAccentTheme) == palette.id
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (selected) palette.subtle else TetSurfaceElevated)
                        .clickable { onSelectThemeOverride(palette.id) }
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(14.dp)
                                .clip(CircleShape)
                                .background(palette.primary)
                        )
                        Text(palette.label, style = TetTypography.bodyMedium)
                    }
                    if (selected) {
                        Text("Ativo", style = TetTypography.labelSmall, color = palette.text)
                    }
                }
            }
            Spacer(modifier = Modifier.height(16.dp))
        }
    }
}

@Composable
private fun NowPlayingActionTab(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    active: Boolean,
    activeColor: Color,
    enabled: Boolean = true,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val contentColor = when {
        !enabled -> TetTextSecondary.copy(alpha = 0.42f)
        active -> activeColor
        else -> TetTextPrimary.copy(alpha = 0.78f)
    }
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .tetBounceClick(enabled = enabled, pressedScale = 0.92f, withHaptic = true, onClick = onClick)
            .padding(vertical = 8.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = contentColor,
                modifier = Modifier.size(17.dp),
            )
            Text(
                text = label,
                style = TetTypography.labelMedium,
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                color = if (active) TetTextWhite else contentColor,
                maxLines = 1,
            )
        }
        Box(
            modifier = Modifier
                .size(width = if (active) 14.dp else 0.dp, height = 2.dp)
                .clip(CircleShape)
                .background(activeColor)
        )
    }
}

@Composable
private fun StatusBadge(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    active: Boolean,
) {
    Row(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(Color.White.copy(alpha = if (active) 0.06f else 0.04f))
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (active) TetStatusEmerald else TetTextSecondary,
            modifier = Modifier.size(13.dp),
        )
        Text(
            text = label,
            style = TetTypography.labelSmall,
            color = if (active) TetTextPrimary else TetTextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun RouteSegmentButton(
    selected: Boolean,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    label: String,
    activeColor: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .background(if (selected) activeColor.copy(alpha = 0.18f) else Color.Transparent)
            .border(
                width = 1.dp,
                color = if (selected) activeColor.copy(alpha = 0.45f) else Color.Transparent,
                shape = RoundedCornerShape(10.dp),
            )
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp, horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (selected) activeColor else TetTextSecondary,
            modifier = Modifier.size(15.dp),
        )
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = label,
            style = TetTypography.labelSmall,
            color = if (selected) TetTextWhite else TetTextSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/**
 * Leaf composable isolado para o Sleep Timer: atualiza o badge a cada segundo
 * sem disparar recomposição no restante do NowPlayingScreen.
 */
@Composable
private fun SleepTimerTopBadge(
    sleepTimerStateFlow: StateFlow<SleepTimerState>,
    onClick: () -> Unit,
) {
    val timer by sleepTimerStateFlow.collectAsStateWithLifecycle()
    val tokens = LocalTetTokens.current

    if (timer.isActive) {
        Row(
            modifier = Modifier
                .clip(RoundedCornerShape(50))
                .background(tokens.subtle)
                .border(1.dp, tokens.border, RoundedCornerShape(50))
                .tetBounceClick(withHaptic = true, onClick = onClick)
                .padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.Bedtime,
                contentDescription = "Sleep Timer ativo",
                tint = tokens.primary,
                modifier = Modifier.size(14.dp),
            )
            Text(
                text = timer.shortLabel(),
                style = TetTypography.labelSmall,
                color = tokens.text,
            )
        }
    } else {
        IconButton(onClick = onClick) {
            Icon(
                imageVector = Icons.Rounded.Bedtime,
                contentDescription = "Sleep Timer",
                tint = TetTextSecondary,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

/**
 * Aura radiante pulsante atrás da capa do álbum (espelhando .aurora-cover-aura-1 do Desktop),
 * usando drawWithCache + graphicsLayer puro em GPU (0 alocações por frame).
 */
@Composable
private fun CoverRadiantAura(
    color: Color,
    isPlaying: Boolean,
) {
    val transition = rememberInfiniteTransition(label = "cover_aura")
    val pulse by transition.animateFloat(
        initialValue = 0f,
        targetValue = if (isPlaying) 1f else 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 4800, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "cover_aura_pulse",
    )

    Box(
        modifier = Modifier
            .size(310.dp)
            .graphicsLayer {
                val s = 1.02f + (pulse * 0.12f)
                scaleX = s
                scaleY = s
                alpha = if (isPlaying) 0.55f + (pulse * 0.25f) else 0.24f
            }
            .drawWithCache {
                val brush = Brush.radialGradient(
                    colors = listOf(
                        color.copy(alpha = 0.55f),
                        color.copy(alpha = 0.18f),
                        Color.Transparent,
                    ),
                    center = Offset(size.width / 2f, size.height / 2f),
                    radius = size.minDimension * 0.52f,
                )
                onDrawBehind {
                    drawRect(brush = brush)
                }
            }
    )
}

/**
 * Botão Curtir com micro-explosão radial (anel + 6 partículas em GPU) e mola elástica ao curtir.
 */
@Composable
private fun AnimatedLikeBurstButton(
    isLiked: Boolean,
    accentColor: Color,
    onClick: () -> Unit,
) {
    val burstProgress = remember { Animatable(0f) }
    var lastLiked by remember { mutableStateOf(isLiked) }

    LaunchedEffect(isLiked) {
        if (isLiked && !lastLiked) {
            burstProgress.snapTo(0f)
            burstProgress.animateTo(
                targetValue = 1f,
                animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
            )
            burstProgress.snapTo(0f)
        }
        lastLiked = isLiked
    }

    val likeScale by animateFloatAsState(
        targetValue = if (isLiked) 1.15f else 1f,
        animationSpec = spring(
            dampingRatio = 0.52f,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "like_heart_bounce",
    )

    Box(
        modifier = Modifier.size(44.dp),
        contentAlignment = Alignment.Center,
    ) {
        // Lê burstProgress.value exclusivamente dentro da fase de desenho do Canvas (0 recomposições a 120 FPS)
        Canvas(modifier = Modifier.size(44.dp)) {
            val p = burstProgress.value
            if (p <= 0f || p >= 1f) return@Canvas
            val cx = size.width / 2f
            val cy = size.height / 2f
            val maxR = size.minDimension * 0.48f
            val ringAlpha = (1f - p).coerceIn(0f, 1f)
            drawCircle(
                color = accentColor.copy(alpha = ringAlpha * 0.65f),
                radius = maxR * (0.35f + 0.65f * p),
                center = Offset(cx, cy),
                style = Stroke(width = (2.4.dp.toPx() * (1f - p)).coerceAtLeast(0.5f)),
            )
            for (i in 0 until 6) {
                val angle = (i * (2.0 * PI) / 6.0) - (PI / 6.0)
                val dist = maxR * (0.42f + 0.68f * p)
                val px = cx + (cos(angle) * dist).toFloat()
                val py = cy + (sin(angle) * dist).toFloat()
                drawCircle(
                    color = accentColor.copy(alpha = ringAlpha),
                    radius = (2.5.dp.toPx() * (1f - p * 0.6f)).coerceAtLeast(0.6f),
                    center = Offset(px, py),
                )
            }
        }
        IconButton(onClick = onClick, modifier = Modifier.size(44.dp)) {
            Icon(
                imageVector = if (isLiked) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                contentDescription = "Curtir música",
                tint = if (isLiked) accentColor else TetTextSecondary,
                modifier = Modifier.graphicsLayer {
                    scaleX = likeScale
                    scaleY = likeScale
                },
            )
        }
    }
}

@Composable
private fun SettingsChoicePill(
    label: String,
    selected: Boolean,
    accent: Color,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) accent.copy(alpha = 0.22f) else TetSurfaceElevated)
            .border(
                width = 1.dp,
                color = if (selected) accent.copy(alpha = 0.60f) else TetBorderSubtle,
                shape = RoundedCornerShape(50),
            )
            .tetBounceClick(pressedScale = 0.94f, withHaptic = true, onClick = onClick)
            .padding(horizontal = 13.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = TetTypography.labelSmall,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) TetTextWhite else TetTextSecondary,
            maxLines = 1,
        )
    }
}
