package com.tetplayer.mobile

import android.Manifest
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.tetplayer.mobile.service.PlaybackService
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil.compose.AsyncImage
import com.tetplayer.mobile.data.ConnectionStatus
import com.tetplayer.mobile.data.MobileAuthStatus
import com.tetplayer.mobile.data.MobileNavTab
import com.tetplayer.mobile.data.MobilePlaylist
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.PlayerUiState
import com.tetplayer.mobile.service.BatteryOptimizationHelper
import com.tetplayer.mobile.ui.components.AuroraBackground
import com.tetplayer.mobile.ui.components.AuroraPalette
import com.tetplayer.mobile.ui.components.DefaultAuroraPalette
import com.tetplayer.mobile.ui.components.FloatingGlassNavBar
import com.tetplayer.mobile.ui.components.GoogleLoginDialog
import com.tetplayer.mobile.ui.components.MiniPlayerBar
import com.tetplayer.mobile.ui.components.PlayerBackdrop
import com.tetplayer.mobile.ui.components.TetBrandBadge
import com.tetplayer.mobile.ui.components.TetHaptics
import com.tetplayer.mobile.ui.components.TrackActionBottomSheet
import com.tetplayer.mobile.ui.components.UndoGlassToast
import com.tetplayer.mobile.ui.components.rememberArtworkAuroraPalette
import com.tetplayer.mobile.ui.components.tetBounceClick
import com.tetplayer.mobile.ui.components.tetGlassSurface
import com.tetplayer.mobile.ui.screens.CollectionDetailScreen
import com.tetplayer.mobile.ui.screens.ConnectScreen
import com.tetplayer.mobile.ui.screens.HomeTabScreen
import com.tetplayer.mobile.ui.screens.LibraryTabScreen
import com.tetplayer.mobile.ui.screens.NowPlayingScreen
import com.tetplayer.mobile.ui.screens.SearchTabScreen
import com.tetplayer.mobile.ui.screens.SettingsBottomSheet
import com.tetplayer.mobile.ui.theme.LocalTetBaseBg
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetPlayerMobileTheme
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import com.tetplayer.mobile.viewmodel.CatalogUiState
import com.tetplayer.mobile.viewmodel.PlayerViewModel
import com.tetplayer.mobile.viewmodel.SelectedCollectionDetail
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val viewModel: PlayerViewModel by viewModels()
    private var mediaControllerFuture: ListenableFuture<MediaController>? = null

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* Opcional: Notificações Media3 e Nome Bluetooth */ }

    override fun onStart() {
        super.onStart()
        val token = SessionToken(this, ComponentName(this, PlaybackService::class.java))
        mediaControllerFuture = MediaController.Builder(this, token).buildAsync()
    }

    override fun onStop() {
        mediaControllerFuture?.let { MediaController.releaseFuture(it) }
        mediaControllerFuture = null
        super.onStop()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestedOrientation = if (viewModel.uiState.value.lockPortraitOrientation) {
            ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        } else {
            ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        }
        enableEdgeToEdge()
        requestRuntimePermissionsIfNeeded()
        handleDeepLinkIntent(intent)

        setContent {
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()
            val catalogState by viewModel.catalogState.collectAsStateWithLifecycle()
            val authStatus by viewModel.authStatus.collectAsStateWithLifecycle()
            val view = LocalView.current
            val scope = rememberCoroutineScope()

            LaunchedEffect(uiState.lockPortraitOrientation) {
                requestedOrientation = if (uiState.lockPortraitOrientation) {
                    ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                } else {
                    ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                }
            }

            var auroraPalette by remember { mutableStateOf(DefaultAuroraPalette) }
            var actionMenuTrack by remember { mutableStateOf<MobileTrack?>(null) }
            var showShellSettings by remember { mutableStateOf(false) }
            var showAccountMenu by remember { mutableStateOf(false) }
            var viewportHeightPx by remember { mutableIntStateOf(1) }

            // Controlador físico contínuo 1:1 (0f = MiniPlayer, 1f = NowPlaying expandido)
            val expandProgress = remember { Animatable(0f) }
            val expandSpring = remember {
                spring<Float>(
                    dampingRatio = 0.86f,
                    stiffness = Spring.StiffnessMediumLow,
                )
            }

            LaunchedEffect(catalogState.isNowPlayingExpanded) {
                val target = if (catalogState.isNowPlayingExpanded) 1f else 0f
                if (expandProgress.value != target) {
                    expandProgress.animateTo(target, animationSpec = expandSpring)
                }
            }

            val homeListState = rememberLazyListState()
            val searchListState = rememberLazyListState()
            var isLibraryScrolled by remember { mutableStateOf(false) }

            // Reseta estado de scroll recolhido ao sair da Biblioteca
            LaunchedEffect(catalogState.activeTab) {
                if (catalogState.activeTab != MobileNavTab.LIBRARY) {
                    isLibraryScrolled = false
                }
            }

            // Top Bar retrátil ao rolar a Home ou a Biblioteca (libera máximo espaço vertical!)
            val isTopBarVisible by remember(catalogState.activeTab, catalogState.selectedDetail) {
                derivedStateOf {
                    catalogState.selectedDetail == null && when (catalogState.activeTab) {
                        MobileNavTab.HOME -> homeListState.firstVisibleItemIndex == 0 && homeListState.firstVisibleItemScrollOffset < 64
                        MobileNavTab.LIBRARY -> !isLibraryScrolled
                        else -> true
                    }
                }
            }

            rememberArtworkAuroraPalette(uiState.currentTrack?.highResArtworkUrl()) { extracted ->
                auroraPalette = extracted
            }

            LaunchedEffect(catalogState.toast?.id) {
                val currentToast = catalogState.toast ?: return@LaunchedEffect
                delay(if (currentToast.undoLabel != null) 4200L else 2600L)
                viewModel.clearToast()
            }

            TetPlayerMobileTheme(
                themeId = uiState.effectiveThemeId,
                dynamicCoverAccent = auroraPalette.chameleonAccent,
                oledAbyss = uiState.oledAbyssEnabled,
            ) {
                val baseBg = LocalTetBaseBg.current

                AuroraBackground(
                    palette = auroraPalette,
                    enabled = uiState.auroraEnabled,
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .onSizeChanged { viewportHeightPx = it.height.coerceAtLeast(1) },
                    ) {
                        // Booleans derivados isolados: impedem recomposição da raiz a cada frame do expandProgress (120 FPS reais!)
                        val isDockVisible by remember {
                            derivedStateOf { expandProgress.value < 0.96f }
                        }
                        val isNowPlayingMounted by remember(catalogState.isNowPlayingExpanded) {
                            derivedStateOf { catalogState.isNowPlayingExpanded || expandProgress.value > 0.005f }
                        }

                        // 1. Casca Principal (lê expandProgress.value APENAS em graphicsLayer -> 0 recomposições durante o arrasto!)
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .graphicsLayer {
                                    val p = expandProgress.value
                                    val s = 1f - (0.065f * p)
                                    scaleX = s
                                    scaleY = s
                                    alpha = 1f - (0.30f * p)
                                    val cornerPx = (24.dp.toPx() * p)
                                    if (cornerPx > 0.5f) {
                                        shape = RoundedCornerShape(cornerPx)
                                        clip = true
                                    }
                                },
                        ) {
                            Column(modifier = Modifier.fillMaxSize()) {
                                // Top Bar Retrátil com statusBarsPadding constante
                                Box(modifier = Modifier.statusBarsPadding()) {
                                    androidx.compose.animation.AnimatedVisibility(
                                        visible = isTopBarVisible,
                                        enter = fadeIn(tween(180)) + expandVertically(tween(200)),
                                        exit = fadeOut(tween(140)) + shrinkVertically(tween(180)),
                                    ) {
                                        TetTopBrandBar(
                                            authStatus = authStatus,
                                            onAccountClick = {
                                                if (authStatus.isAuthenticated) showAccountMenu = true
                                                else viewModel.setShowGoogleLoginDialog(true)
                                            },
                                            onSettingsClick = { showShellSettings = true },
                                        )
                                    }
                                }

                                // Conteúdo Principal (Transição Shared-Axis sutil entre abas + Detalhe em slide GPU)
                                Box(modifier = Modifier.weight(1f)) {
                                    AnimatedContent(
                                        targetState = catalogState.activeTab,
                                        transitionSpec = {
                                            (fadeIn(tween(200, easing = FastOutSlowInEasing)) +
                                                slideInVertically(tween(200)) { it / 28 }) togetherWith
                                                (fadeOut(tween(140)))
                                        },
                                        label = "tab_shared_axis",
                                    ) { tab ->
                                        when (tab) {
                                            MobileNavTab.HOME -> HomeTabHost(
                                                viewModel = viewModel,
                                                catalogState = catalogState,
                                                authStatus = authStatus,
                                                uiState = uiState,
                                                listState = homeListState,
                                                onTrackMenu = { actionMenuTrack = it },
                                            )

                                            MobileNavTab.SEARCH -> SearchTabHost(
                                                viewModel = viewModel,
                                                catalogState = catalogState,
                                                uiState = uiState,
                                                listState = searchListState,
                                                onTrackMenu = { actionMenuTrack = it },
                                            )

                                            MobileNavTab.LIBRARY -> LibraryTabHost(
                                                viewModel = viewModel,
                                                catalogState = catalogState,
                                                authStatus = authStatus,
                                                uiState = uiState,
                                                onScrolledChanged = { isLibraryScrolled = it },
                                                onTrackMenu = { actionMenuTrack = it },
                                            )

                                            MobileNavTab.PC_SYNC -> PcSyncTabHost(
                                                viewModel = viewModel,
                                                uiState = uiState,
                                            )
                                        }
                                    }

                                    // Tela de Detalhes sobreposta com transição Shared-Axis em GPU
                                    androidx.compose.animation.AnimatedVisibility(
                                        visible = catalogState.selectedDetail != null,
                                        enter = slideInHorizontally(
                                            initialOffsetX = { it / 5 },
                                            animationSpec = tween(220, easing = FastOutSlowInEasing),
                                        ) + scaleIn(tween(220), initialScale = 0.96f) + fadeIn(tween(180)),
                                        exit = slideOutHorizontally(
                                            targetOffsetX = { it / 5 },
                                            animationSpec = tween(180, easing = FastOutSlowInEasing),
                                        ) + scaleOut(tween(180), targetScale = 0.97f) + fadeOut(tween(150)),
                                    ) {
                                        catalogState.selectedDetail?.let { detail ->
                                            Box(
                                                modifier = Modifier
                                                    .fillMaxSize()
                                                    .background(baseBg)
                                            ) {
                                                DetailScreenHost(
                                                    detail = detail,
                                                    viewModel = viewModel,
                                                    catalogState = catalogState,
                                                    uiState = uiState,
                                                    onTrackMenu = { actionMenuTrack = it },
                                                )
                                            }
                                        }
                                    }
                                }
                            }

                            // Dock Inferior Integrado: dentro de playlists/detalhes oculta a Navbar deixando só o MiniPlayer!
                            if (isDockVisible) {
                                val showBottomNav = catalogState.selectedDetail == null
                                Column(
                                    modifier = Modifier
                                        .align(Alignment.BottomCenter)
                                        .fillMaxWidth()
                                        .graphicsLayer {
                                            val p = expandProgress.value
                                            val dockFade = (1f - p * 2.1f).coerceIn(0f, 1f)
                                            alpha = dockFade
                                            translationY = p * 140f
                                        }
                                        .background(
                                            Brush.verticalGradient(
                                                colorStops = arrayOf(
                                                    0.0f to Color.Transparent,
                                                    0.28f to baseBg.copy(alpha = 0.86f),
                                                    0.62f to baseBg.copy(alpha = 0.96f),
                                                    1.0f to baseBg,
                                                )
                                            )
                                        ),
                                ) {
                                    uiState.currentTrack?.let { activeTrack ->
                                        Box(
                                            modifier = if (!showBottomNav) {
                                                Modifier
                                                    .navigationBarsPadding()
                                                    .padding(bottom = 4.dp)
                                            } else {
                                                Modifier
                                            }
                                        ) {
                                            MiniPlayerDockHost(
                                                track = activeTrack,
                                                uiState = uiState,
                                                viewModel = viewModel,
                                                onExpand = {
                                                    TetHaptics.gestureSnap(view)
                                                    viewModel.setNowPlayingExpanded(true)
                                                },
                                                onDragExpandDelta = { deltaY ->
                                                    val h = viewportHeightPx.toFloat().coerceAtLeast(1f)
                                                    val next = (expandProgress.value - deltaY / h).coerceIn(0f, 1f)
                                                    scope.launch { expandProgress.snapTo(next) }
                                                },
                                                onDragExpandEnd = {
                                                    val shouldOpen = expandProgress.value > 0.16f
                                                    if (shouldOpen) TetHaptics.gestureSnap(view)
                                                    viewModel.setNowPlayingExpanded(shouldOpen)
                                                    scope.launch {
                                                        expandProgress.animateTo(
                                                            if (shouldOpen) 1f else 0f,
                                                            animationSpec = expandSpring,
                                                        )
                                                    }
                                                },
                                            )
                                        }
                                    }

                                    androidx.compose.animation.AnimatedVisibility(
                                        visible = showBottomNav,
                                        enter = fadeIn(tween(180)) + expandVertically(tween(200)),
                                        exit = fadeOut(tween(140)) + shrinkVertically(tween(180)),
                                    ) {
                                        FloatingGlassNavBar(
                                            activeTab = catalogState.activeTab,
                                            connectionStatus = uiState.connectionStatus,
                                            onSelectTab = viewModel::selectTab,
                                        )
                                    }
                                }
                            }
                        }

                        // 2. NowPlaying Overlay em Física Contínua 1:1 com o Polegar (0 recomposições em 120 FPS!)
                        if (isNowPlayingMounted) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .graphicsLayer {
                                        val p = expandProgress.value
                                        translationY = (1f - p) * viewportHeightPx
                                        val topCornerPx = 28.dp.toPx() * (1f - p)
                                        if (topCornerPx > 0.5f) {
                                            shape = RoundedCornerShape(topStart = topCornerPx, topEnd = topCornerPx)
                                            clip = true
                                        }
                                    },
                            ) {
                                NowPlayingOverlayHost(
                                    viewModel = viewModel,
                                    uiState = uiState,
                                    auroraPalette = auroraPalette,
                                    onDragCollapseDelta = { deltaY ->
                                        val h = viewportHeightPx.toFloat().coerceAtLeast(1f)
                                        val next = (expandProgress.value - deltaY / h).coerceIn(0f, 1f)
                                        scope.launch { expandProgress.snapTo(next) }
                                    },
                                    onDragCollapseEnd = {
                                        val shouldCollapse = expandProgress.value < 0.80f
                                        if (shouldCollapse) TetHaptics.gestureSnap(view)
                                        viewModel.setNowPlayingExpanded(!shouldCollapse)
                                        scope.launch {
                                            expandProgress.animateTo(
                                                if (shouldCollapse) 0f else 1f,
                                                animationSpec = expandSpring,
                                            )
                                        }
                                    },
                                )
                            }
                        }

                        // 3. Toast Universal Flutuante com Ação "Desfazer (Undo)" acima do dock / bottom
                        AnimatedVisibility(
                            visible = catalogState.toast != null,
                            enter = fadeIn(tween(180)) + slideInVertically(initialOffsetY = { it / 2 }),
                            exit = fadeOut(tween(180)) + slideOutVertically(targetOffsetY = { it / 2 }),
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .navigationBarsPadding()
                                .padding(
                                    bottom = if (catalogState.isNowPlayingExpanded) 68.dp
                                    else if (uiState.currentTrack != null) 136.dp
                                    else 78.dp,
                                    start = 18.dp,
                                    end = 18.dp,
                                ),
                        ) {
                            catalogState.toast?.let { toastEvent ->
                                UndoGlassToast(
                                    toast = toastEvent,
                                    onUndo = viewModel::undoLastAction,
                                )
                            }
                        }
                    }

                    // Menu de Contexto da Faixa (isolado para não coletar likedIds/downloadedTracks na raiz)
                    actionMenuTrack?.let { target ->
                        TrackActionSheetHost(
                            target = target,
                            viewModel = viewModel,
                            userPlaylists = catalogState.userPlaylists,
                            onDismiss = { actionMenuTrack = null },
                        )
                    }

                    if (showShellSettings) {
                        SettingsBottomSheet(
                            uiState = uiState,
                            isBatteryUnrestricted = BatteryOptimizationHelper.isIgnoringBatteryOptimizations(this@MainActivity),
                            onToggleAurora = viewModel::setAuroraEnabled,
                            onToggleMotionCover = viewModel::setMotionCoverEnabled,
                            onSelectThemeOverride = viewModel::setThemeOverride,
                            onSelectBackdropStyle = viewModel::setBackdropStyle,
                            onToggleOledAbyss = viewModel::setOledAbyssEnabled,
                            onSelectScrubberStyle = viewModel::setScrubberStyle,
                            onSelectCrossfadeSeconds = viewModel::setCrossfadeSeconds,
                            onSelectMiniPlayerQuickAction = viewModel::setMiniPlayerQuickAction,
                            onToggleLockPortrait = viewModel::setLockPortraitOrientation,
                            onDismiss = { showShellSettings = false },
                        )
                    }

                    if (showAccountMenu) {
                        AlertDialog(
                            onDismissRequest = { showAccountMenu = false },
                            containerColor = TetSurfaceCard,
                            title = { Text(authStatus.userName ?: "Conta Google", style = TetTypography.titleMedium) },
                            text = {
                                Text(
                                    text = authStatus.email ?: "Sessão ativa no YouTube Music",
                                    style = TetTypography.bodySmall,
                                )
                            },
                            confirmButton = {
                                Button(
                                    onClick = {
                                        viewModel.logoutGoogle()
                                        showAccountMenu = false
                                    },
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                                ) {
                                    Text("Sair da Conta")
                                }
                            },
                            dismissButton = {
                                TextButton(onClick = { showAccountMenu = false }) {
                                    Text("Fechar", color = TetTextSecondary)
                                }
                            },
                        )
                    }

                    if (catalogState.showGoogleLoginDialog) {
                        GoogleLoginDialog(
                            onCookiesCaptured = viewModel::onGoogleCookiesCaptured,
                            onDismiss = { viewModel.setShowGoogleLoginDialog(false) },
                        )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleDeepLinkIntent(intent)
    }

    private fun handleDeepLinkIntent(intent: Intent?) {
        val dataStr = intent?.dataString ?: return
        if (dataStr.startsWith("tetplayer://", ignoreCase = true)) {
            viewModel.connectFromPairingUri(dataStr)
        }
    }

    private fun requestRuntimePermissionsIfNeeded() {
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.BLUETOOTH_CONNECT)
            }
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }
}

@Composable
private fun TetTopBrandBar(
    authStatus: MobileAuthStatus,
    onAccountClick: () -> Unit,
    onSettingsClick: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 18.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            TetBrandBadge(size = 30.dp)
            Text(
                text = "TetPlayer",
                style = TetTypography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = TetTextWhite,
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(Color.White.copy(alpha = 0.06f))
                    .tetBounceClick(pressedScale = 0.95f, withHaptic = true, onClick = onAccountClick)
                    .padding(horizontal = 11.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                if (authStatus.isAuthenticated && authStatus.avatarUrl != null) {
                    AsyncImage(
                        model = authStatus.avatarUrl,
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier
                            .size(20.dp)
                            .clip(CircleShape),
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Person,
                        contentDescription = null,
                        tint = if (authStatus.isAuthenticated) TetStatusEmerald else tokens.text,
                        modifier = Modifier.size(16.dp),
                    )
                }
                Text(
                    text = if (authStatus.isAuthenticated) {
                        authStatus.userName?.split(' ')?.firstOrNull() ?: "Conectado"
                    } else {
                        "Entrar"
                    },
                    style = TetTypography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = TetTextWhite,
                )
            }

            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.06f))
                    .tetBounceClick(pressedScale = 0.92f, withHaptic = true, onClick = onSettingsClick),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Tune,
                    contentDescription = "Configurações",
                    tint = TetTextSecondary,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
    }
}

@Composable
private fun HomeTabHost(
    viewModel: PlayerViewModel,
    catalogState: CatalogUiState,
    authStatus: MobileAuthStatus,
    uiState: PlayerUiState,
    listState: LazyListState,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadProgress by viewModel.downloadProgress.collectAsStateWithLifecycle()

    HomeTabScreen(
        catalogState = catalogState,
        authStatus = authStatus,
        currentTrackId = uiState.currentTrack?.id,
        isPlaying = uiState.isPlaying,
        isBuffering = uiState.isBuffering,
        downloadedTracks = downloadedTracks,
        downloadProgress = downloadProgress,
        listState = listState,
        onRefresh = { viewModel.loadHomeRecommendations(force = true) },
        onPlayTracks = viewModel::playTrackList,
        onOpenOffline = viewModel::openOfflineDownloadsDetail,
        onOpenLiked = {
            viewModel.openPlaylistDetail(
                MobilePlaylist(
                    id = "VLLM",
                    title = "Músicas Curtidas",
                    subtitle = "Sua coleção do YouTube Music",
                )
            )
        },
        onOpenPlaylist = viewModel::openPlaylistDetail,
        onTrackMenu = onTrackMenu,
    )
}

@Composable
private fun SearchTabHost(
    viewModel: PlayerViewModel,
    catalogState: CatalogUiState,
    uiState: PlayerUiState,
    listState: LazyListState,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val recentSearches by viewModel.recentSearches.collectAsStateWithLifecycle()
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadProgress by viewModel.downloadProgress.collectAsStateWithLifecycle()
    val downloadedIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }

    SearchTabScreen(
        catalogState = catalogState,
        recentSearches = recentSearches,
        currentTrackId = uiState.currentTrack?.id,
        isPlaying = uiState.isPlaying,
        isBuffering = uiState.isBuffering,
        downloadedIds = downloadedIds,
        downloadProgress = downloadProgress,
        listState = listState,
        onQueryChange = viewModel::updateSearchQuery,
        onFilterChange = viewModel::setSearchFilter,
        onSubmitSearch = viewModel::submitSearch,
        onSearchFromHistory = viewModel::searchFromHistory,
        onRemoveHistory = viewModel::removeRecentSearch,
        onClearHistory = viewModel::clearRecentSearches,
        onPlayTracks = { list, idx -> viewModel.playTrackList(list, idx, false) },
        onOpenAlbum = { alb -> viewModel.openAlbumDetail(alb.id, alb.title, alb.artworkUrl) },
        onTrackMenu = onTrackMenu,
    )
}

@Composable
private fun LibraryTabHost(
    viewModel: PlayerViewModel,
    catalogState: CatalogUiState,
    authStatus: MobileAuthStatus,
    uiState: PlayerUiState,
    onScrolledChanged: (Boolean) -> Unit,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadProgress by viewModel.downloadProgress.collectAsStateWithLifecycle()

    LibraryTabScreen(
        catalogState = catalogState,
        authStatus = authStatus,
        downloadedTracks = downloadedTracks,
        downloadProgress = downloadProgress,
        currentTrackId = uiState.currentTrack?.id,
        isPlaying = uiState.isPlaying,
        isBuffering = uiState.isBuffering,
        onSectionChange = viewModel::setLibrarySection,
        onRefresh = { viewModel.loadLibrary(force = true) },
        onOpenLogin = { viewModel.setShowGoogleLoginDialog(true) },
        onCreatePlaylist = viewModel::createPlaylist,
        onOpenPlaylist = viewModel::openPlaylistDetail,
        onOpenAlbum = { alb -> viewModel.openAlbumDetail(alb.id, alb.title, alb.artworkUrl) },
        onPlayOfflineTracks = { list, idx -> viewModel.playTrackList(list, idx, false) },
        onScrolledChanged = onScrolledChanged,
        onTrackMenu = onTrackMenu,
    )
}

@Composable
private fun DetailScreenHost(
    detail: SelectedCollectionDetail,
    viewModel: PlayerViewModel,
    catalogState: CatalogUiState,
    uiState: PlayerUiState,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadProgress by viewModel.downloadProgress.collectAsStateWithLifecycle()

    CollectionDetailScreen(
        detail = detail,
        catalogState = catalogState,
        downloadedTracks = downloadedTracks,
        downloadProgress = downloadProgress,
        currentTrackId = uiState.currentTrack?.id,
        isPlaying = uiState.isPlaying,
        isBuffering = uiState.isBuffering,
        onBack = viewModel::closeDetail,
        onRetry = viewModel::retryCurrentDetail,
        onPlayTracks = viewModel::playTrackList,
        onDownloadAll = viewModel::downloadCollectionOffline,
        onOpenAlbum = { alb -> viewModel.openAlbumDetail(alb.id, alb.title, alb.artworkUrl) },
        onTrackMenu = onTrackMenu,
    )
}

@Composable
private fun PcSyncTabHost(
    viewModel: PlayerViewModel,
    uiState: PlayerUiState,
) {
    val tokens = LocalTetTokens.current
    val discoveredHubs by viewModel.discoveredHubs.collectAsStateWithLifecycle()
    val isScanning by viewModel.isScanning.collectAsStateWithLifecycle()

    if (uiState.connectionStatus == ConnectionStatus.CONNECTED) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                text = "PC Sync",
                style = TetTypography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = TetTextWhite,
            )
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(20.dp))
                    .background(Color(0xA8141722))
                    .border(1.dp, TetStatusEmerald.copy(alpha = 0.35f), RoundedCornerShape(20.dp))
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(TetStatusEmerald)
                    )
                    Text(
                        text = uiState.connectedHubName ?: "TetPlayer PC",
                        style = TetTypography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                }
                Text(
                    text = "${uiState.connectedHubAddress} • Latência ${uiState.latencyMs ?: "..."} ms",
                    style = TetTypography.bodySmall,
                    color = TetTextSecondary,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Button(
                        onClick = { viewModel.setNowPlayingExpanded(true) },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TetTextWhite,
                            contentColor = Color.Black,
                        ),
                        shape = RoundedCornerShape(50),
                    ) {
                        Text("Abrir Player", fontWeight = FontWeight.Bold)
                    }
                    TextButton(onClick = { viewModel.disconnect(false) }) {
                        Text("Desconectar", color = TetTextSecondary)
                    }
                }
            }
        }
    } else {
        ConnectScreen(
            uiState = uiState,
            discoveredHubs = discoveredHubs,
            isScanning = isScanning,
            savedCredentials = remember { viewModel.loadSavedCredentials() },
            onRefreshScan = viewModel::startDiscovery,
            onConnect = viewModel::connectManual,
            onConnectFromUri = viewModel::connectFromPairingUri,
        )
    }
}

@Composable
private fun MiniPlayerDockHost(
    track: MobileTrack,
    uiState: PlayerUiState,
    viewModel: PlayerViewModel,
    onExpand: () -> Unit,
    onDragExpandDelta: (Float) -> Unit,
    onDragExpandEnd: () -> Unit,
) {
    val likedIds by viewModel.likedIds.collectAsStateWithLifecycle()
    MiniPlayerBar(
        track = track,
        isPlaying = uiState.isPlaying,
        isBuffering = uiState.isBuffering,
        durationMs = uiState.durationMs,
        positionMsFlow = viewModel.positionMs,
        onExpand = onExpand,
        onTogglePlayPause = viewModel::togglePlayPause,
        onSkipNext = viewModel::skipNext,
        onSkipPrevious = viewModel::skipPrevious,
        onStopPlayback = viewModel::stopPlayback,
        quickAction = uiState.miniPlayerQuickAction,
        isCurrentLiked = track.id in likedIds,
        onToggleLikeCurrent = { viewModel.toggleTrackLike(track) },
        onDragExpandDelta = onDragExpandDelta,
        onDragExpandEnd = onDragExpandEnd,
    )
}

@Composable
private fun NowPlayingOverlayHost(
    viewModel: PlayerViewModel,
    uiState: PlayerUiState,
    auroraPalette: AuroraPalette,
    onDragCollapseDelta: (Float) -> Unit,
    onDragCollapseEnd: () -> Unit,
) {
    val lyricsState by viewModel.lyricsState.collectAsStateWithLifecycle()
    val likedIds by viewModel.likedIds.collectAsStateWithLifecycle()
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadedIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }
    val curId = uiState.currentTrack?.id

    // Fundo vivo configurável: Shader AGSL Malha Viva / Blur da Capa Adaptativo / Aurora / Minimalista
    PlayerBackdrop(
        artworkUrl = uiState.currentTrack?.thumbnailArtworkUrl(),
        palette = auroraPalette,
        style = uiState.backdropStyle,
        enabled = uiState.auroraEnabled,
        isPlaying = uiState.isPlaying,
    ) {
        NowPlayingScreen(
            uiState = uiState,
            lyricsState = lyricsState,
            positionMsFlow = viewModel.positionMs,
            sleepTimerStateFlow = viewModel.sleepTimerState,
            isCurrentLiked = curId != null && curId in likedIds,
            isCurrentDownloaded = curId != null && curId in downloadedIds,
            onCollapse = { viewModel.setNowPlayingExpanded(false) },
            onTogglePlayPause = viewModel::togglePlayPause,
            onSkipNext = viewModel::skipNext,
            onSkipPrevious = viewModel::skipPrevious,
            onSeekTo = viewModel::seekTo,
            onVolumeChange = viewModel::setVolume,
            onToggleShuffle = viewModel::toggleShuffle,
            onCycleRepeat = viewModel::cycleRepeat,
            onToggleAutoplayRadio = viewModel::toggleAutoplayRadio,
            onToggleLikeCurrent = viewModel::toggleTrackLike,
            onDownloadCurrent = viewModel::downloadTrackOffline,
            onOpenArtist = viewModel::openArtistDetail,
            onSelectQueueIndex = viewModel::selectQueueIndex,
            onRemoveQueueItem = viewModel::removeQueueItem,
            onClearQueue = viewModel::clearQueue,
            onSelectOutputRoute = viewModel::setOutputRoute,
            onSelectThemeOverride = viewModel::setThemeOverride,
            onToggleAurora = viewModel::setAuroraEnabled,
            onToggleMotionCover = viewModel::setMotionCoverEnabled,
            onSelectBackdropStyle = viewModel::setBackdropStyle,
            onToggleOledAbyss = viewModel::setOledAbyssEnabled,
            onSelectScrubberStyle = viewModel::setScrubberStyle,
            onSelectCrossfadeSeconds = viewModel::setCrossfadeSeconds,
            onSelectMiniPlayerQuickAction = viewModel::setMiniPlayerQuickAction,
            onToggleLockPortrait = viewModel::setLockPortraitOrientation,
            onSetSleepTimerMinutes = viewModel::setSleepTimerMinutes,
            onSetSleepTimerEndOfTrack = viewModel::setSleepTimerEndOfTrack,
            onCancelSleepTimer = viewModel::cancelSleepTimer,
            onOpenLyrics = viewModel::loadLyrics,
            onRetryStream = viewModel::retryStream,
            onDisconnectHub = {
                viewModel.disconnect(forgetSaved = false)
                viewModel.setNowPlayingExpanded(false)
            },
            dominantGlowColor = auroraPalette.dominantGlow,
            onDragCollapseDelta = onDragCollapseDelta,
            onDragCollapseEnd = onDragCollapseEnd,
        )
    }
}

@Composable
private fun TrackActionSheetHost(
    target: MobileTrack,
    viewModel: PlayerViewModel,
    userPlaylists: List<MobilePlaylist>,
    onDismiss: () -> Unit,
) {
    val likedIds by viewModel.likedIds.collectAsStateWithLifecycle()
    val downloadedTracks by viewModel.downloadedTracks.collectAsStateWithLifecycle()
    val downloadedIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }

    TrackActionBottomSheet(
        track = target,
        isLiked = target.id in likedIds,
        isDownloaded = target.id in downloadedIds,
        userPlaylists = userPlaylists,
        onPlayNext = { viewModel.playTrackNext(target) },
        onAddToQueue = { viewModel.addTrackToQueue(target) },
        onToggleLike = { viewModel.toggleTrackLike(target) },
        onToggleDownload = { viewModel.downloadTrackOffline(target) },
        onAddToPlaylist = { pl -> viewModel.addTrackToPlaylist(pl, target) },
        onOpenArtist = { viewModel.openArtistDetail(target.artistId, target.artist) },
        onOpenAlbum = target.albumId?.let { albId ->
            { viewModel.openAlbumDetail(albId, target.album ?: "Álbum", target.highResArtworkUrl()) }
        },
        onDismiss = onDismiss,
    )
}
