package com.tetplayer.mobile.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Album
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.LibraryMusic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Shuffle
import androidx.compose.material.icons.rounded.SortByAlpha
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.tetplayer.mobile.data.DownloadedTrackRecord
import com.tetplayer.mobile.data.MobileAlbum
import com.tetplayer.mobile.data.MobileAuthStatus
import com.tetplayer.mobile.data.MobilePlaylist
import com.tetplayer.mobile.data.MobileTrack
import com.tetplayer.mobile.data.TrackFilterAndSort
import com.tetplayer.mobile.data.TrackSortOrder
import com.tetplayer.mobile.ui.components.ArtworkBlurBackground
import com.tetplayer.mobile.ui.components.AuroraPalette
import com.tetplayer.mobile.ui.components.TetEmptyState
import com.tetplayer.mobile.ui.components.TetFastScroller
import com.tetplayer.mobile.ui.components.TetShimmerBox
import com.tetplayer.mobile.ui.components.TrackListItem
import com.tetplayer.mobile.ui.components.TrackListSkeleton
import com.tetplayer.mobile.ui.components.rememberArtworkAuroraPalette
import com.tetplayer.mobile.ui.components.rememberContextualGreeting
import com.tetplayer.mobile.ui.components.tetBounceClick
import com.tetplayer.mobile.ui.components.tetGlassSurface
import kotlinx.coroutines.launch
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetBorderSubtle
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetSurfaceCard
import com.tetplayer.mobile.ui.theme.TetSurfaceElevated
import com.tetplayer.mobile.ui.theme.TetTextMuted
import com.tetplayer.mobile.ui.theme.TetTextPrimary
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography
import com.tetplayer.mobile.viewmodel.CatalogUiState
import com.tetplayer.mobile.viewmodel.SelectedCollectionDetail

@Composable
fun HomeTabScreen(
    catalogState: CatalogUiState,
    authStatus: MobileAuthStatus,
    currentTrackId: String?,
    isPlaying: Boolean,
    isBuffering: Boolean,
    downloadedTracks: List<DownloadedTrackRecord>,
    downloadProgress: Map<String, Int>,
    listState: LazyListState = rememberLazyListState(),
    onRefresh: () -> Unit,
    onPlayTracks: (List<MobileTrack>, Int, Boolean) -> Unit,
    onOpenOffline: () -> Unit,
    onOpenLiked: () -> Unit,
    onOpenPlaylist: (MobilePlaylist) -> Unit,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val tokens = LocalTetTokens.current
    val downloadedIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }
    val greeting = remember { rememberContextualGreeting() }
    val firstName = authStatus.userName?.split(' ')?.firstOrNull()?.takeIf { authStatus.isAuthenticated }

    // Páginas de 4 faixas para o HorizontalPager estilo YouTube Music ("Escolhas Rápidas")
    val quickPickPages = remember(catalogState.homeTracks) {
        catalogState.homeTracks.take(20).chunked(4)
    }
    val featuredTracks = remember(catalogState.homeTracks) {
        catalogState.homeTracks.drop(4).take(10).ifEmpty { catalogState.homeTracks.take(8) }
    }
    val quickPlaylists = remember(catalogState.userPlaylists) {
        catalogState.userPlaylists.filterNot { it.id == "VLLM" }.take(4)
    }

    LazyColumn(
        state = listState,
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(top = 8.dp, bottom = 156.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        // 1. Saudação + Grade Rápida 2×3 estilo Spotify (memória muscular em 1 toque)
        item(key = "spotify_quick_grid") {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text(
                    text = if (firstName != null) "$greeting, $firstName" else greeting,
                    style = TetTypography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = TetTextWhite,
                )

                val shortcutTiles: List<QuickGridTileData> = buildList {
                    add(
                        QuickGridTileData(
                            title = "Curtidas",
                            artworkUrl = null,
                            icon = Icons.Rounded.Favorite,
                            iconTint = tokens.primary,
                            onClick = onOpenLiked,
                        )
                    )
                    add(
                        QuickGridTileData(
                            title = if (downloadedTracks.isEmpty()) "Offline" else "Offline (${downloadedTracks.size})",
                            artworkUrl = downloadedTracks.firstOrNull()?.artworkUrl,
                            icon = Icons.Rounded.Download,
                            iconTint = TetStatusEmerald,
                            onClick = onOpenOffline,
                        )
                    )
                    quickPlaylists.forEach { pl ->
                        add(
                            QuickGridTileData(
                                title = pl.title,
                                artworkUrl = pl.artworkUrl,
                                icon = Icons.Rounded.Album,
                                iconTint = TetTextSecondary,
                                onClick = { onOpenPlaylist(pl) },
                            )
                        )
                    }
                    // Se ainda não chegou a 6 tiles, preenche com as primeiras faixas da Home
                    val needed = (6 - size).coerceAtLeast(0)
                    catalogState.homeTracks.take(needed).forEachIndexed { idx, t ->
                        add(
                            QuickGridTileData(
                                title = t.title,
                                artworkUrl = t.thumbnailArtworkUrl(),
                                icon = Icons.Rounded.PlayArrow,
                                iconTint = tokens.primary,
                                onClick = { onPlayTracks(catalogState.homeTracks, idx, false) },
                            )
                        )
                    }
                }.take(6)

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    shortcutTiles.chunked(2).forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            pair.forEach { tile ->
                                QuickGridTile(
                                    tile = tile,
                                    modifier = Modifier.weight(1f),
                                )
                            }
                            if (pair.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
        }

        // 2. Carregamento (Skeleton Shimmer) ou Erro
        if (catalogState.isLoadingHome && catalogState.homeTracks.isEmpty()) {
            item(key = "home_shimmer_carousel") {
                Column(
                    modifier = Modifier.padding(horizontal = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    TetShimmerBox(modifier = Modifier.width(150.dp).height(18.dp))
                    TrackListSkeleton(count = 4)
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        repeat(3) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                TetShimmerBox(modifier = Modifier.size(142.dp), shape = RoundedCornerShape(16.dp))
                                TetShimmerBox(modifier = Modifier.width(110.dp).height(13.dp))
                            }
                        }
                    }
                }
            }
        } else if (catalogState.homeError != null && catalogState.homeTracks.isEmpty()) {
            item(key = "home_error") {
                Box(modifier = Modifier.padding(horizontal = 18.dp)) {
                    ErrorRetryCard(
                        message = catalogState.homeError,
                        onRetry = onRefresh,
                    )
                }
            }
        } else {
            // 3. "Escolhas Rápidas" em HorizontalPager de 4 linhas (estilo YouTube Music!)
            if (quickPickPages.isNotEmpty()) {
                item(key = "ytm_quick_picks_pager") {
                    val pagerState = rememberPagerState(pageCount = { quickPickPages.size })

                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 18.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = "Escolhas rápidas",
                                style = TetTypography.titleLarge,
                                fontWeight = FontWeight.Bold,
                                color = TetTextWhite,
                            )
                            Text(
                                text = "Tocar mix",
                                style = TetTypography.labelMedium,
                                color = TetTextPrimary,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(50))
                                    .background(Color.White.copy(alpha = 0.08f))
                                    .tetBounceClick(withHaptic = true) {
                                        onPlayTracks(catalogState.homeTracks, 0, true)
                                    }
                                    .padding(horizontal = 12.dp, vertical = 5.dp),
                            )
                        }

                        HorizontalPager(
                            state = pagerState,
                            contentPadding = PaddingValues(start = 12.dp, end = 34.dp),
                            pageSpacing = 8.dp,
                        ) { pageIdx ->
                            val pageTracks = quickPickPages[pageIdx]
                            val baseIndex = pageIdx * 4
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                pageTracks.forEachIndexed { localIdx, track ->
                                    val globalIdx = baseIndex + localIdx
                                    val isCur = track.id == currentTrackId
                                    TrackListItem(
                                        track = track,
                                        isCurrent = isCur,
                                        isPlaying = isCur && isPlaying,
                                        isBuffering = isCur && isBuffering,
                                        isDownloaded = track.id in downloadedIds,
                                        downloadPercent = downloadProgress[track.id],
                                        onClick = { onPlayTracks(catalogState.homeTracks, globalIdx, false) },
                                        onMoreClick = { onTrackMenu(track) },
                                    )
                                }
                            }
                        }

                        // Indicador elástico animado de páginas do Pager
                        if (quickPickPages.size > 1) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.Center,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                repeat(quickPickPages.size) { dotIdx ->
                                    val selected = pagerState.currentPage == dotIdx
                                    val dotWidth by animateDpAsState(
                                        targetValue = if (selected) 18.dp else 5.dp,
                                        animationSpec = spring(
                                            dampingRatio = Spring.DampingRatioMediumBouncy,
                                            stiffness = Spring.StiffnessMedium,
                                        ),
                                        label = "pager_dot_w",
                                    )
                                    Box(
                                        modifier = Modifier
                                            .padding(horizontal = 3.dp)
                                            .width(dotWidth)
                                            .height(5.dp)
                                            .clip(CircleShape)
                                            .background(
                                                if (selected) tokens.primary
                                                else Color.White.copy(alpha = 0.22f)
                                            )
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 4. Carrossel Horizontal de Capas Grandes ("Ouvir de novo")
            if (featuredTracks.isNotEmpty()) {
                item(key = "featured_carousel_section") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = "Ouvir de novo",
                            style = TetTypography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = TetTextWhite,
                            modifier = Modifier.padding(horizontal = 18.dp),
                        )

                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 18.dp),
                            horizontalArrangement = Arrangement.spacedBy(13.dp),
                        ) {
                            itemsIndexed(
                                items = featuredTracks,
                                key = { idx, t -> "feat_${idx}_${t.id}" }
                            ) { _, track ->
                                val realIdx = catalogState.homeTracks.indexOfFirst { it.id == track.id }.coerceAtLeast(0)
                                FeaturedCoverCard(
                                    track = track,
                                    isCurrent = track.id == currentTrackId,
                                    onClick = { onPlayTracks(catalogState.homeTracks, realIdx, false) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private data class QuickGridTileData(
    val title: String,
    val artworkUrl: String?,
    val icon: ImageVector,
    val iconTint: Color,
    val onClick: () -> Unit,
)

@Composable
private fun QuickGridTile(
    tile: QuickGridTileData,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier
            .height(54.dp)
            .clip(RoundedCornerShape(10.dp))
            .background(Color.White.copy(alpha = 0.06f))
            .tetBounceClick(pressedScale = 0.96f, withHaptic = true, onClick = tile.onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(54.dp)
                .background(Color.White.copy(alpha = 0.06f)),
            contentAlignment = Alignment.Center,
        ) {
            if (tile.artworkUrl != null) {
                AsyncImage(
                    model = tile.artworkUrl,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(
                    imageVector = tile.icon,
                    contentDescription = null,
                    tint = tile.iconTint,
                    modifier = Modifier.size(22.dp),
                )
            }
        }
        Text(
            text = tile.title,
            style = TetTypography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = TetTextWhite,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier
                .weight(1f)
                .padding(horizontal = 10.dp),
        )
    }
}

@Composable
private fun FeaturedCoverCard(
    track: MobileTrack,
    isCurrent: Boolean,
    onClick: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    Column(
        modifier = Modifier
            .width(146.dp)
            .tetBounceClick(pressedScale = 0.95f, withHaptic = true, onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        Box(
            modifier = Modifier
                .size(146.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(TetSurfaceElevated)
                .then(
                    if (isCurrent) {
                        Modifier.border(1.5.dp, tokens.primary, RoundedCornerShape(14.dp))
                    } else {
                        Modifier
                    }
                ),
        ) {
            AsyncImage(
                model = track.highResArtworkUrl(),
                contentDescription = track.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(8.dp)
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(if (isCurrent) tokens.primary else Color(0xCC0B0C10)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.PlayArrow,
                    contentDescription = null,
                    tint = TetTextWhite,
                    modifier = Modifier.size(18.dp),
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = track.title,
                style = TetTypography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = if (isCurrent) tokens.text else TetTextWhite,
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
    }
}

@Composable
fun SearchTabScreen(
    catalogState: CatalogUiState,
    recentSearches: List<String>,
    currentTrackId: String?,
    isPlaying: Boolean,
    isBuffering: Boolean,
    downloadedIds: Set<String>,
    downloadProgress: Map<String, Int>,
    listState: LazyListState = rememberLazyListState(),
    onQueryChange: (String) -> Unit,
    onFilterChange: (String) -> Unit,
    onSubmitSearch: () -> Unit,
    onSearchFromHistory: (String) -> Unit,
    onRemoveHistory: (String) -> Unit,
    onClearHistory: () -> Unit,
    onPlayTracks: (List<MobileTrack>, Int) -> Unit,
    onOpenAlbum: (MobileAlbum) -> Unit,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val tokens = LocalTetTokens.current
    val keyboard = LocalSoftwareKeyboardController.current

    val exploreMoods = remember {
        listOf(
            "Anime & J-Pop" to Color(0xFFEC4899),
            "Lo-Fi & Foco" to Color(0xFF0EA5E9),
            "Rock & Indie" to Color(0xFFEF4444),
            "Pop & Hits" to Color(0xFF8B5CF6),
            "Eletrônica" to Color(0xFF10B981),
            "Acústico" to Color(0xFFF59E0B),
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        // Barra de busca slim minimalista (44dp, single-line, integrada ao fundo escuro)
        CompactGlassSearchBar(
            query = catalogState.searchQuery,
            onQueryChange = onQueryChange,
            placeholder = "Músicas, artistas ou álbuns...",
            onSearchSubmit = {
                keyboard?.hide()
                onSubmitSearch()
            },
        )

        // Controle segmentado balanceado 50/50 (sem espaço vazio jogado para a direita)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp)
                .clip(RoundedCornerShape(11.dp))
                .background(Color.White.copy(alpha = 0.05f))
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            SearchSegmentTab(
                label = "Músicas",
                selected = catalogState.searchFilter == "tracks",
                onClick = { onFilterChange("tracks") },
                modifier = Modifier.weight(1f),
            )
            SearchSegmentTab(
                label = "Álbuns",
                selected = catalogState.searchFilter == "albums",
                onClick = { onFilterChange("albums") },
                modifier = Modifier.weight(1f),
            )
        }

        Box(
            modifier = Modifier
                .weight(1f)
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                .drawWithContent {
                    drawContent()
                    val fadePx = 16.dp.toPx()
                    val stop = (fadePx / size.height.coerceAtLeast(1f)).coerceIn(0.01f, 0.2f)
                    drawRect(
                        brush = Brush.verticalGradient(
                            colorStops = arrayOf(
                                0.0f to Color.Transparent,
                                stop to Color.Black,
                                1.0f to Color.Black,
                            )
                        ),
                        blendMode = BlendMode.DstIn,
                    )
                },
        ) {
            if (catalogState.isSearching) {
                TrackListSkeleton(count = 7)
            } else if (catalogState.searchError != null) {
                ErrorRetryCard(message = catalogState.searchError, onRetry = onSubmitSearch)
            } else if (!catalogState.hasSearchedOnce || catalogState.searchQuery.isBlank()) {
                LazyColumn(
                    contentPadding = PaddingValues(top = 12.dp, bottom = 156.dp),
                    verticalArrangement = Arrangement.spacedBy(18.dp),
                ) {
                    if (recentSearches.isNotEmpty()) {
                        item(key = "recent_header") {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(bottom = 2.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "Buscas recentes",
                                        style = TetTypography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = TetTextWhite,
                                    )
                                    Text(
                                        text = "Limpar",
                                        style = TetTypography.labelMedium,
                                        color = TetTextSecondary,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(8.dp))
                                            .tetBounceClick(onClick = onClearHistory)
                                            .padding(horizontal = 8.dp, vertical = 4.dp),
                                    )
                                }
                                recentSearches.take(5).forEach { query ->
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .tetBounceClick(withHaptic = true) {
                                                keyboard?.hide()
                                                onSearchFromHistory(query)
                                            }
                                            .padding(horizontal = 4.dp, vertical = 7.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.History,
                                            contentDescription = null,
                                            tint = TetTextMuted,
                                            modifier = Modifier.size(18.dp),
                                        )
                                        Text(
                                            text = query,
                                            style = TetTypography.bodyMedium,
                                            color = TetTextPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f),
                                        )
                                        IconButton(
                                            onClick = { onRemoveHistory(query) },
                                            modifier = Modifier.size(28.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Close,
                                                contentDescription = "Remover",
                                                tint = TetTextMuted,
                                                modifier = Modifier.size(15.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Grade editorial de estilos para explorar (elimina o vazio no meio da tela!)
                    item(key = "explore_moods_section") {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text(
                                text = "Explorar",
                                style = TetTypography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = TetTextWhite,
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                exploreMoods.chunked(2).forEach { rowPair ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        rowPair.forEach { (moodLabel, moodAccent) ->
                                            Row(
                                                modifier = Modifier
                                                    .weight(1f)
                                                    .height(48.dp)
                                                    .clip(RoundedCornerShape(12.dp))
                                                    .background(
                                                        Brush.horizontalGradient(
                                                            colors = listOf(
                                                                moodAccent.copy(alpha = 0.22f),
                                                                Color.White.copy(alpha = 0.04f),
                                                            )
                                                        )
                                                    )
                                                    .tetBounceClick(pressedScale = 0.96f, withHaptic = true) {
                                                        keyboard?.hide()
                                                        onSearchFromHistory(moodLabel)
                                                    }
                                                    .padding(horizontal = 12.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            ) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(8.dp)
                                                        .clip(CircleShape)
                                                        .background(moodAccent)
                                                )
                                                Text(
                                                    text = moodLabel,
                                                    style = TetTypography.labelMedium,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = TetTextWhite,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Sugestões rápidas já carregadas da Home (0 chamadas extras)
                    if (catalogState.homeTracks.isNotEmpty()) {
                        item(key = "search_quick_suggestions") {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = "Sugestões para você",
                                    style = TetTypography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = TetTextWhite,
                                    modifier = Modifier.padding(bottom = 4.dp),
                                )
                                val preview = remember(catalogState.homeTracks) { catalogState.homeTracks.take(5) }
                                preview.forEachIndexed { idx, track ->
                                    val isCur = track.id == currentTrackId
                                    TrackListItem(
                                        track = track,
                                        isCurrent = isCur,
                                        isPlaying = isCur && isPlaying,
                                        isBuffering = isCur && isBuffering,
                                        isDownloaded = track.id in downloadedIds,
                                        downloadPercent = downloadProgress[track.id],
                                        onClick = { onPlayTracks(catalogState.homeTracks, idx) },
                                        onMoreClick = { onTrackMenu(track) },
                                    )
                                }
                            }
                        }
                    }
                }
            } else if (catalogState.searchFilter == "albums") {
                if (catalogState.searchAlbums.isEmpty()) {
                    TetEmptyState(
                        icon = Icons.Rounded.Album,
                        title = "Nenhum álbum encontrado",
                        subtitle = "Tente outro termo ou alterne para o filtro de músicas.",
                    )
                } else {
                    LazyVerticalGrid(
                        columns = GridCells.Fixed(2),
                        contentPadding = PaddingValues(top = 6.dp, bottom = 168.dp),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        items(catalogState.searchAlbums, key = { it.id }) { album ->
                            AlbumGridCard(album = album, onClick = { onOpenAlbum(album) })
                        }
                    }
                }
            } else {
                if (catalogState.searchTracks.isEmpty()) {
                    TetEmptyState(
                        icon = Icons.Rounded.Search,
                        title = "Nenhuma música encontrada",
                        subtitle = "Verifique a grafia ou tente buscar pelo nome do artista.",
                    )
                } else {
                    LazyColumn(
                        state = listState,
                        contentPadding = PaddingValues(top = 6.dp, bottom = 168.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        itemsIndexed(
                            items = catalogState.searchTracks,
                            key = { idx, item -> "s_${idx}_${item.id}" }
                        ) { index, track ->
                            val isCur = track.id == currentTrackId
                            TrackListItem(
                                track = track,
                                isCurrent = isCur,
                                isPlaying = isCur && isPlaying,
                                isBuffering = isCur && isBuffering,
                                isDownloaded = track.id in downloadedIds,
                                downloadPercent = downloadProgress[track.id],
                                onClick = { onPlayTracks(catalogState.searchTracks, index) },
                                onMoreClick = { onTrackMenu(track) },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SearchSegmentTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .clip(RoundedCornerShape(8.dp))
            .background(if (selected) TetTextWhite else Color.Transparent)
            .tetBounceClick(pressedScale = 0.96f, withHaptic = true, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = TetTypography.labelMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) Color.Black else TetTextSecondary,
            maxLines = 1,
        )
    }
}

@Composable
fun LibraryTabScreen(
    catalogState: CatalogUiState,
    authStatus: MobileAuthStatus,
    downloadedTracks: List<DownloadedTrackRecord>,
    downloadProgress: Map<String, Int>,
    currentTrackId: String?,
    isPlaying: Boolean,
    isBuffering: Boolean,
    onSectionChange: (String) -> Unit,
    onRefresh: () -> Unit,
    onOpenLogin: () -> Unit,
    onCreatePlaylist: (String, String?) -> Unit,
    onOpenPlaylist: (MobilePlaylist) -> Unit,
    onOpenAlbum: (MobileAlbum) -> Unit,
    onPlayOfflineTracks: (List<MobileTrack>, Int) -> Unit,
    onScrolledChanged: (Boolean) -> Unit = {},
    onTrackMenu: (MobileTrack) -> Unit,
) {
    val tokens = LocalTetTokens.current
    var showCreateDialog by remember { mutableStateOf(false) }
    var libraryFilterQuery by remember { mutableStateOf("") }
    var librarySortAZ by remember { mutableStateOf(false) }

    val playlistsGridState = rememberLazyGridState()
    val albumsGridState = rememberLazyGridState()
    val offlineListState = rememberLazyListState()

    val isScrolled by remember(catalogState.librarySection) {
        derivedStateOf {
            when (catalogState.librarySection) {
                "albums" -> albumsGridState.firstVisibleItemIndex > 0 || albumsGridState.firstVisibleItemScrollOffset > 36
                "offline" -> offlineListState.firstVisibleItemIndex > 0 || offlineListState.firstVisibleItemScrollOffset > 36
                else -> playlistsGridState.firstVisibleItemIndex > 0 || playlistsGridState.firstVisibleItemScrollOffset > 36
            }
        }
    }
    LaunchedEffect(isScrolled) {
        onScrolledChanged(isScrolled)
    }

    val filteredPlaylists = remember(catalogState.userPlaylists, libraryFilterQuery, librarySortAZ) {
        val q = libraryFilterQuery.trim().lowercase()
        val base = if (q.isEmpty()) catalogState.userPlaylists
        else catalogState.userPlaylists.filter {
            it.title.lowercase().contains(q) || (it.subtitle?.lowercase()?.contains(q) == true)
        }
        if (librarySortAZ) base.sortedBy { it.title.lowercase() } else base
    }
    val filteredAlbums = remember(catalogState.userAlbums, libraryFilterQuery, librarySortAZ) {
        val q = libraryFilterQuery.trim().lowercase()
        val base = if (q.isEmpty()) catalogState.userAlbums
        else catalogState.userAlbums.filter {
            it.title.lowercase().contains(q) || it.artist.lowercase().contains(q)
        }
        if (librarySortAZ) base.sortedBy { it.title.lowercase() } else base
    }
    val offlineAllTracks = remember(downloadedTracks) { downloadedTracks.map { it.toMobileTrack() } }
    val filteredOfflineTracks = remember(offlineAllTracks, libraryFilterQuery, librarySortAZ) {
        TrackFilterAndSort.apply(
            tracks = offlineAllTracks,
            query = libraryFilterQuery,
            sortOrder = if (librarySortAZ) TrackSortOrder.TITLE_AZ else TrackSortOrder.DEFAULT,
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
    ) {
        // Cabeçalho retrátil (Banner Google + Chips Playlists/Álbuns/Offline/AZ/+ somem ao rolar para baixo!)
        AnimatedVisibility(
            visible = !isScrolled,
            enter = fadeIn(tween(180)) + expandVertically(tween(200)),
            exit = fadeOut(tween(140)) + shrinkVertically(tween(180)),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (!authStatus.isAuthenticated) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.White.copy(alpha = 0.06f))
                            .tetBounceClick(withHaptic = true, onClick = onOpenLogin)
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("Conecte sua conta Google", style = TetTypography.titleMedium, color = TetTextWhite)
                            Text("Sincronize suas playlists, álbuns e curtidas", style = TetTypography.bodySmall)
                        }
                        Text(
                            text = "Entrar",
                            style = TetTypography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = TetTextWhite,
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(tokens.primary)
                                .padding(horizontal = 14.dp, vertical = 7.dp),
                        )
                    }
                }

                // Chips de seção + ordenação A–Z + botão Nova Playlist
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                        FilterPillChip(
                            label = "Playlists",
                            selected = catalogState.librarySection == "playlists",
                            onClick = { onSectionChange("playlists") },
                        )
                        FilterPillChip(
                            label = "Álbuns",
                            selected = catalogState.librarySection == "albums",
                            onClick = { onSectionChange("albums") },
                        )
                        FilterPillChip(
                            label = "Offline (${downloadedTracks.size})",
                            selected = catalogState.librarySection == "offline",
                            onClick = { onSectionChange("offline") },
                        )
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(CircleShape)
                                .background(if (librarySortAZ) tokens.subtle else Color.White.copy(alpha = 0.06f))
                                .tetBounceClick(withHaptic = true) { librarySortAZ = !librarySortAZ },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.SortByAlpha,
                                contentDescription = "Ordenar A–Z",
                                tint = if (librarySortAZ) tokens.primary else TetTextSecondary,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        if (authStatus.isAuthenticated && catalogState.librarySection == "playlists") {
                            Box(
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(CircleShape)
                                    .background(tokens.subtle)
                                    .tetBounceClick(withHaptic = true) { showCreateDialog = true },
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = "Nova playlist", tint = tokens.text, modifier = Modifier.size(19.dp))
                            }
                        }
                    }
                }
            }
        }

        // Barra de busca fixa e slim (mantida sozinha no topo ao rolar!)
        CompactGlassSearchBar(
            query = libraryFilterQuery,
            onQueryChange = { libraryFilterQuery = it },
            placeholder = when (catalogState.librarySection) {
                "albums" -> "Filtrar álbuns na biblioteca..."
                "offline" -> "Filtrar músicas baixadas..."
                else -> "Filtrar suas playlists..."
            },
            modifier = Modifier.padding(top = if (isScrolled) 6.dp else 0.dp, bottom = 2.dp),
        )

        // Conteúdo com máscara de alpha real (BlendMode.DstIn) no topo:
        // ao rolar, as capas dissolvem suavemente revelando a Aurora exata sem faixa preta artificial!
        val topFadeDp by animateDpAsState(
            targetValue = if (isScrolled) 24.dp else 0.dp,
            animationSpec = tween(220),
            label = "lib_top_fade",
        )
        Box(
            modifier = Modifier
                .weight(1f)
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                .drawWithContent {
                    drawContent()
                    val fadePx = topFadeDp.toPx()
                    if (fadePx > 1f) {
                        val stop = (fadePx / size.height.coerceAtLeast(1f)).coerceIn(0.01f, 0.25f)
                        drawRect(
                            brush = Brush.verticalGradient(
                                colorStops = arrayOf(
                                    0.0f to Color.Transparent,
                                    stop to Color.Black,
                                    1.0f to Color.Black,
                                )
                            ),
                            blendMode = BlendMode.DstIn,
                        )
                    }
                },
        ) {
            Crossfade(
                targetState = catalogState.librarySection,
                animationSpec = tween(180),
                label = "library_section_fade",
            ) { section ->
                when (section) {
                "offline" -> {
                    if (downloadedTracks.isEmpty()) {
                        TetEmptyState(
                            icon = Icons.Rounded.CloudOff,
                            title = "Nenhuma música offline ainda",
                            subtitle = "Toque nos ⋮ de qualquer música ou em Baixar Tudo numa playlist para ouvir sem internet.",
                        )
                    } else if (filteredOfflineTracks.isEmpty()) {
                        TetEmptyState(
                            icon = Icons.Rounded.Search,
                            title = "Nenhum resultado em Offline",
                            subtitle = "Limpe o filtro para ver todas as ${downloadedTracks.size} músicas baixadas.",
                            actionLabel = "Limpar filtro",
                            onAction = { libraryFilterQuery = "" },
                        )
                    } else {
                        val offlineIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }
                        LazyColumn(
                            state = offlineListState,
                            contentPadding = PaddingValues(top = 12.dp, bottom = 168.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            item(key = "offline_play_bar") {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(bottom = 8.dp),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Button(
                                        onClick = { onPlayOfflineTracks(filteredOfflineTracks, 0) },
                                        colors = ButtonDefaults.buttonColors(containerColor = TetTextWhite, contentColor = Color.Black),
                                        shape = RoundedCornerShape(50),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text("Tocar offline", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                            itemsIndexed(filteredOfflineTracks, key = { idx, t -> "off_${idx}_${t.id}" }) { idx, track ->
                                val isCur = track.id == currentTrackId
                                TrackListItem(
                                    track = track,
                                    isCurrent = isCur,
                                    isPlaying = isCur && isPlaying,
                                    isBuffering = isCur && isBuffering,
                                    isDownloaded = track.id in offlineIds,
                                    downloadPercent = downloadProgress[track.id],
                                    onClick = { onPlayOfflineTracks(filteredOfflineTracks, idx) },
                                    onMoreClick = { onTrackMenu(track) },
                                )
                            }
                        }
                    }
                }

                "albums" -> {
                    if (catalogState.isLoadingLibrary && catalogState.userAlbums.isEmpty()) {
                        Box(modifier = Modifier.padding(top = 12.dp)) { TrackListSkeleton(count = 5) }
                    } else if (filteredAlbums.isEmpty()) {
                        TetEmptyState(
                            icon = Icons.Rounded.Album,
                            title = if (libraryFilterQuery.isNotBlank()) "Nenhum álbum corresponde ao filtro" else "Nenhum álbum salvo",
                            subtitle = if (libraryFilterQuery.isNotBlank()) "Tente outro termo ou limpe o filtro." else "Os álbuns curtidos na sua conta aparecerão aqui.",
                            actionLabel = if (libraryFilterQuery.isNotBlank()) "Limpar filtro" else null,
                            onAction = if (libraryFilterQuery.isNotBlank()) ({ libraryFilterQuery = "" }) else null,
                        )
                    } else {
                        LazyVerticalGrid(
                            state = albumsGridState,
                            columns = GridCells.Fixed(2),
                            contentPadding = PaddingValues(top = 12.dp, bottom = 168.dp),
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            items(filteredAlbums, key = { it.id }) { album ->
                                AlbumGridCard(album = album, onClick = { onOpenAlbum(album) })
                            }
                        }
                    }
                }

                else -> {
                    if (catalogState.isLoadingLibrary && catalogState.userPlaylists.isEmpty()) {
                        Box(modifier = Modifier.padding(top = 12.dp)) { TrackListSkeleton(count = 6) }
                    } else if (catalogState.libraryError != null && catalogState.userPlaylists.isEmpty()) {
                        Box(modifier = Modifier.padding(top = 12.dp)) { ErrorRetryCard(message = catalogState.libraryError, onRetry = onRefresh) }
                    } else if (filteredPlaylists.isEmpty()) {
                        TetEmptyState(
                            icon = Icons.Rounded.LibraryMusic,
                            title = if (libraryFilterQuery.isNotBlank()) "Nenhuma playlist encontrada" else "Sua biblioteca está vazia",
                            subtitle = if (libraryFilterQuery.isNotBlank()) "Limpe o filtro para ver todas as suas playlists." else "Crie uma playlist ou conecte sua conta Google.",
                            actionLabel = if (libraryFilterQuery.isNotBlank()) "Limpar filtro" else null,
                            onAction = if (libraryFilterQuery.isNotBlank()) ({ libraryFilterQuery = "" }) else null,
                        )
                    } else {
                        LazyVerticalGrid(
                            state = playlistsGridState,
                            columns = GridCells.Fixed(2),
                            contentPadding = PaddingValues(top = 12.dp, bottom = 168.dp),
                            horizontalArrangement = Arrangement.spacedBy(14.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp),
                        ) {
                            items(filteredPlaylists, key = { it.id }) { pl ->
                                PlaylistGridCard(playlist = pl, onClick = { onOpenPlaylist(pl) })
                            }
                        }
                    }
                }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreatePlaylistDialog(
            onCreate = { title, desc ->
                onCreatePlaylist(title, desc)
                showCreateDialog = false
            },
            onDismiss = { showCreateDialog = false },
        )
    }
}

@Composable
fun CollectionDetailScreen(
    detail: SelectedCollectionDetail,
    catalogState: CatalogUiState,
    downloadedTracks: List<DownloadedTrackRecord>,
    downloadProgress: Map<String, Int>,
    currentTrackId: String?,
    isPlaying: Boolean,
    isBuffering: Boolean,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onPlayTracks: (List<MobileTrack>, Int, Boolean) -> Unit,
    onDownloadAll: (List<MobileTrack>) -> Unit,
    onOpenAlbum: (MobileAlbum) -> Unit,
    onTrackMenu: (MobileTrack) -> Unit,
) {
    BackHandler(onBack = onBack)

    val tokens = LocalTetTokens.current
    val downloadedIds = remember(downloadedTracks) { downloadedTracks.map { it.videoId }.toSet() }

    val headerTitle = when (detail) {
        is SelectedCollectionDetail.Playlist -> detail.playlist.title
        is SelectedCollectionDetail.Album -> catalogState.detailAlbum?.title ?: detail.titleHint
        is SelectedCollectionDetail.Artist -> catalogState.detailArtist?.name ?: detail.artistName
        is SelectedCollectionDetail.OfflineDownloads -> "Downloads Offline"
    }
    val headerSubtitle = when (detail) {
        is SelectedCollectionDetail.Playlist -> detail.playlist.subtitle ?: "${catalogState.detailPlaylistTracks.size} músicas"
        is SelectedCollectionDetail.Album -> catalogState.detailAlbum?.let {
            listOfNotNull(it.artist, it.year).joinToString(" • ")
        } ?: "Álbum"
        is SelectedCollectionDetail.Artist -> catalogState.detailArtist?.subscribers
            ?: catalogState.detailArtist?.monthlyListeners ?: "Artista"
        is SelectedCollectionDetail.OfflineDownloads -> "${downloadedTracks.size} músicas salvas no celular"
    }
    val headerArt = when (detail) {
        is SelectedCollectionDetail.Playlist -> detail.playlist.artworkUrl
        is SelectedCollectionDetail.Album -> catalogState.detailAlbum?.artworkUrl ?: detail.artworkHint
        is SelectedCollectionDetail.Artist -> catalogState.detailArtist?.artworkUrl
        is SelectedCollectionDetail.OfflineDownloads -> downloadedTracks.firstOrNull()?.artworkUrl
    }

    val tracks: List<MobileTrack> = when (detail) {
        is SelectedCollectionDetail.Playlist -> catalogState.detailPlaylistTracks
        is SelectedCollectionDetail.Album -> catalogState.detailAlbum?.tracks.orEmpty()
        is SelectedCollectionDetail.Artist -> catalogState.detailArtist?.tracks.orEmpty()
        is SelectedCollectionDetail.OfflineDownloads -> downloadedTracks.map { it.toMobileTrack() }
    }

    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()
    var filterQuery by remember(detail) { mutableStateOf("") }
    var sortOrder by remember(detail) { mutableStateOf(TrackSortOrder.DEFAULT) }
    var stickySearchOpen by remember(detail) { mutableStateOf(false) }

    val displayedTracks = remember(tracks, filterQuery, sortOrder, downloadedIds) {
        TrackFilterAndSort.apply(
            tracks = tracks,
            query = filterQuery,
            sortOrder = sortOrder,
            downloadedIds = downloadedIds,
        )
    }

    val showStickyTopBar by remember {
        derivedStateOf { listState.firstVisibleItemIndex > 0 || stickySearchOpen }
    }

    // Extrai cor e luminância do Hero para gradiente imersivo com contraste adaptativo (Tópico 4)
    var heroPalette by remember(headerArt) {
        mutableStateOf(
            AuroraPalette(
                color1 = tokens.primary.copy(alpha = 0.35f),
                color2 = Color.Transparent,
                color3 = Color.Transparent,
                chameleonAccent = tokens.primary,
            )
        )
    }
    rememberArtworkAuroraPalette(headerArt) { heroPalette = it }

    ArtworkBlurBackground(
        artworkUrl = headerArt,
        fallbackPalette = heroPalette,
        enabled = true,
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            LazyColumn(
                state = listState,
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 104.dp),
            ) {
                // Hero Imersivo com Capa Central + Sombra Colorida + Busca/Ordenação sempre visíveis (Tópico 5)
                item(key = "detail_hero") {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(38.dp)
                                        .clip(CircleShape)
                                        .background(Color.Black.copy(alpha = 0.34f))
                                        .tetBounceClick(withHaptic = true, onClick = onBack),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                        contentDescription = "Voltar",
                                        tint = TetTextWhite,
                                        modifier = Modifier.size(20.dp),
                                    )
                                }
                            }

                            // Capa Central Grande com sombra colorida projetada e borda especular
                            val artShape = if (detail is SelectedCollectionDetail.Artist) CircleShape
                            else RoundedCornerShape(22.dp)
                            Box(
                                modifier = Modifier
                                    .size(186.dp)
                                    .shadow(
                                        elevation = 24.dp,
                                        shape = artShape,
                                        ambientColor = heroPalette.dominantGlow.copy(alpha = 0.65f),
                                        spotColor = heroPalette.dominantGlow.copy(alpha = 0.75f),
                                    )
                                    .clip(artShape)
                                    .background(TetSurfaceElevated)
                                    .border(
                                        width = 1.dp,
                                        brush = Brush.verticalGradient(
                                            listOf(Color.White.copy(alpha = 0.26f), Color.White.copy(alpha = 0.06f))
                                        ),
                                        shape = artShape,
                                    ),
                                contentAlignment = Alignment.Center,
                            ) {
                                if (headerArt != null) {
                                    AsyncImage(
                                        model = headerArt,
                                        contentDescription = null,
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                } else {
                                    Icon(
                                        imageVector = if (detail is SelectedCollectionDetail.OfflineDownloads) Icons.Rounded.Download else Icons.Rounded.Album,
                                        contentDescription = null,
                                        tint = tokens.primary,
                                        modifier = Modifier.size(56.dp),
                                    )
                                }
                            }

                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                                modifier = Modifier.padding(horizontal = 8.dp),
                            ) {
                                Text(
                                    text = headerTitle,
                                    style = TetTypography.headlineSmall,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = TetTextWhite,
                                    textAlign = TextAlign.Center,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = headerSubtitle,
                                    style = TetTypography.bodySmall,
                                    color = TetTextSecondary,
                                    textAlign = TextAlign.Center,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }

                            // Botões de ação premium (Tocar, Aleatório SmartShuffle, Baixar Tudo)
                            if (tracks.isNotEmpty()) {
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.padding(top = 4.dp, bottom = 4.dp),
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(50))
                                            .background(TetTextWhite)
                                            .tetBounceClick(withHaptic = true) { onPlayTracks(displayedTracks.ifEmpty { tracks }, 0, false) }
                                            .padding(horizontal = 24.dp, vertical = 11.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = Color.Black, modifier = Modifier.size(20.dp))
                                        Text("Tocar", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color.Black)
                                    }

                                    Box(
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(CircleShape)
                                            .background(Color.White.copy(alpha = 0.08f))
                                            .tetBounceClick(withHaptic = true) { onPlayTracks(displayedTracks.ifEmpty { tracks }, 0, true) },
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Icon(Icons.Rounded.Shuffle, contentDescription = "Aleatório", tint = TetTextWhite, modifier = Modifier.size(20.dp))
                                    }

                                    if (detail !is SelectedCollectionDetail.OfflineDownloads) {
                                        Box(
                                            modifier = Modifier
                                                .size(44.dp)
                                                .clip(CircleShape)
                                                .background(Color.White.copy(alpha = 0.08f))
                                                .tetBounceClick(withHaptic = true) { onDownloadAll(tracks) },
                                            contentAlignment = Alignment.Center,
                                        ) {
                                            Icon(Icons.Rounded.Download, contentDescription = "Baixar tudo offline", tint = TetStatusEmerald, modifier = Modifier.size(20.dp))
                                        }
                                    }
                                }

                                // Busca instantânea sempre visível + chips de ordenação (Tópico 5)
                                if (tracks.size >= 4) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = 6.dp),
                                        verticalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        CompactGlassSearchBar(
                                            query = filterQuery,
                                            onQueryChange = { filterQuery = it },
                                            placeholder = "Buscar nas ${tracks.size} músicas desta lista...",
                                        )
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(7.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            TrackSortOrder.entries.forEach { order ->
                                                FilterPillChip(
                                                    label = order.label,
                                                    selected = sortOrder == order,
                                                    onClick = { sortOrder = order },
                                                )
                                            }
                                        }
                                        if (filterQuery.isNotBlank()) {
                                            Text(
                                                text = "Mostrando ${displayedTracks.size} de ${tracks.size} músicas",
                                                style = TetTypography.labelSmall,
                                                color = TetTextSecondary,
                                                modifier = Modifier.padding(start = 4.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (catalogState.isLoadingDetail && tracks.isEmpty()) {
                    item(key = "detail_loading") {
                        Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                            TrackListSkeleton(count = 6)
                        }
                    }
                } else if (catalogState.detailError != null && tracks.isEmpty()) {
                    item(key = "detail_error") {
                        Box(modifier = Modifier.padding(horizontal = 16.dp)) {
                            ErrorRetryCard(message = catalogState.detailError, onRetry = onRetry)
                        }
                    }
                } else if (displayedTracks.isEmpty() && filterQuery.isNotBlank()) {
                    item(key = "detail_filter_empty") {
                        TetEmptyState(
                            icon = Icons.Rounded.Search,
                            title = "Nenhuma faixa encontrada",
                            subtitle = "Nenhuma música nesta coleção corresponde a \"$filterQuery\".",
                            actionLabel = "Limpar busca",
                            onAction = { filterQuery = "" },
                        )
                    }
                } else {
                    itemsIndexed(displayedTracks, key = { idx, t -> "det_${idx}_${t.id}" }) { idx, track ->
                        val isCur = track.id == currentTrackId
                        TrackListItem(
                            track = track,
                            isCurrent = isCur,
                            isPlaying = isCur && isPlaying,
                            isBuffering = isCur && isBuffering,
                            isDownloaded = track.id in downloadedIds,
                            downloadPercent = downloadProgress[track.id],
                            onClick = { onPlayTracks(displayedTracks, idx, false) },
                            onMoreClick = { onTrackMenu(track) },
                            modifier = Modifier.padding(horizontal = 12.dp),
                        )
                    }

                    // Discografia Limpa em Telas de Artista (separa Álbuns de EPs & Singles)
                    if (detail is SelectedCollectionDetail.Artist) {
                        val artistAlbums = catalogState.detailArtist?.albums.orEmpty()
                        if (artistAlbums.isNotEmpty()) {
                            val singles = artistAlbums.filter {
                                val t = it.albumType?.lowercase().orEmpty()
                                t.contains("single") || t.contains("ep")
                            }
                            val fullAlbums = artistAlbums.filterNot { it in singles }

                            if (fullAlbums.isNotEmpty()) {
                                item(key = "artist_full_albums") {
                                    ArtistDiscographyRow(
                                        title = if (singles.isNotEmpty()) "Álbuns" else "Álbuns & Singles",
                                        albums = fullAlbums,
                                        onOpenAlbum = onOpenAlbum,
                                    )
                                }
                            }
                            if (singles.isNotEmpty()) {
                                item(key = "artist_singles_eps") {
                                    ArtistDiscographyRow(
                                        title = "EPs & Singles",
                                        albums = singles,
                                        onOpenAlbum = onOpenAlbum,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Barra Superior Flutuante (aparece ao rolar coleções longas, garantindo acesso à busca em 1 toque!)
            AnimatedVisibility(
                visible = showStickyTopBar,
                enter = fadeIn(tween(160)) + slideInVertically(initialOffsetY = { -it / 2 }),
                exit = fadeOut(tween(140)) + slideOutVertically(targetOffsetY = { -it / 2 }),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 6.dp),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .tetGlassSurface(
                            shape = RoundedCornerShape(18.dp),
                            containerColor = Color(0xF00E1019),
                            topHighlightAlpha = 0.22f,
                            shadowElevation = 12.dp,
                        )
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        IconButton(onClick = onBack, modifier = Modifier.size(34.dp)) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Voltar",
                                tint = TetTextWhite,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                        Text(
                            text = headerTitle,
                            style = TetTypography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = TetTextWhite,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        if (tracks.size >= 4) {
                            IconButton(
                                onClick = {
                                    stickySearchOpen = !stickySearchOpen
                                    if (!stickySearchOpen && filterQuery.isEmpty()) {
                                        scope.launch { listState.animateScrollToItem(0) }
                                    }
                                },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    imageVector = if (stickySearchOpen) Icons.Rounded.Close else Icons.Rounded.Search,
                                    contentDescription = "Buscar na playlist",
                                    tint = if (filterQuery.isNotBlank() || stickySearchOpen) tokens.primary else TetTextWhite,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                    }
                    if (stickySearchOpen) {
                        CompactGlassSearchBar(
                            query = filterQuery,
                            onQueryChange = { filterQuery = it },
                            placeholder = "Filtrar em $headerTitle...",
                        )
                    }
                }
            }

            // Fast-Scroller lateral para playlists extensas (>= 25 faixas)
            TetFastScroller(
                listState = listState,
                itemCount = displayedTracks.size,
                headerItemCount = 1,
                labelForIndex = { idx ->
                    displayedTracks.getOrNull(idx)?.let {
                        TrackFilterAndSort.fastScrollLabel(it, sortOrder, idx)
                    } ?: "#"
                },
                modifier = Modifier.align(Alignment.CenterEnd),
            )
        }
    }
}

@Composable
private fun CompactGlassSearchBar(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    onSearchSubmit: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val tokens = LocalTetTokens.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .height(44.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(Color.White.copy(alpha = 0.065f))
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(
            imageVector = Icons.Rounded.Search,
            contentDescription = null,
            tint = if (query.isNotEmpty()) tokens.primary else TetTextSecondary,
            modifier = Modifier.size(18.dp),
        )
        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (query.isEmpty()) {
                Text(
                    text = placeholder,
                    style = TetTypography.bodyMedium,
                    color = TetTextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            BasicTextField(
                value = query,
                onValueChange = onQueryChange,
                singleLine = true,
                textStyle = TetTypography.bodyMedium.copy(color = TetTextWhite),
                cursorBrush = SolidColor(tokens.primary),
                keyboardOptions = KeyboardOptions(
                    imeAction = if (onSearchSubmit != null) ImeAction.Search else ImeAction.Done
                ),
                keyboardActions = KeyboardActions(
                    onSearch = { onSearchSubmit?.invoke() },
                    onDone = { onSearchSubmit?.invoke() },
                ),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        if (query.isNotEmpty()) {
            Box(
                modifier = Modifier
                    .size(22.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.12f))
                    .tetBounceClick { onQueryChange("") },
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "Limpar filtro",
                    tint = TetTextWhite,
                    modifier = Modifier.size(13.dp),
                )
            }
        }
    }
}

@Composable
private fun ArtistDiscographyRow(
    title: String,
    albums: List<MobileAlbum>,
    onOpenAlbum: (MobileAlbum) -> Unit,
) {
    Column(
        modifier = Modifier.padding(top = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = title,
            style = TetTypography.titleLarge,
            fontWeight = FontWeight.Bold,
            color = TetTextWhite,
            modifier = Modifier.padding(horizontal = 18.dp),
        )
        LazyRow(
            contentPadding = PaddingValues(horizontal = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            items(albums, key = { "${title}_${it.id}" }) { alb ->
                Box(modifier = Modifier.width(146.dp)) {
                    AlbumGridCard(album = alb, onClick = { onOpenAlbum(alb) })
                }
            }
        }
    }
}

@Composable
private fun FilterPillChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) TetTextWhite else Color.White.copy(alpha = 0.06f))
            .tetBounceClick(pressedScale = 0.95f, withHaptic = true, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = TetTypography.labelMedium,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            color = if (selected) Color.Black else TetTextSecondary,
            maxLines = 1,
        )
    }
}

@Composable
private fun PlaylistGridCard(
    playlist: MobilePlaylist,
    onClick: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .tetBounceClick(pressedScale = 0.96f, withHaptic = true, onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(14.dp))
                .background(TetSurfaceElevated),
            contentAlignment = Alignment.Center,
        ) {
            if (playlist.id == "VLLM" || playlist.artworkUrl == null) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.linearGradient(
                                colors = if (playlist.id == "VLLM") {
                                    listOf(
                                        tokens.primary.copy(alpha = 0.78f),
                                        tokens.primary.copy(alpha = 0.28f),
                                        Color(0xFF141724),
                                    )
                                } else {
                                    listOf(tokens.primary.copy(alpha = 0.35f), TetSurfaceCard)
                                }
                            )
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(
                        imageVector = if (playlist.id == "VLLM") Icons.Rounded.Favorite else Icons.Rounded.Album,
                        contentDescription = null,
                        tint = TetTextWhite,
                        modifier = Modifier.size(48.dp),
                    )
                }
            } else {
                AsyncImage(
                    model = playlist.artworkUrl,
                    contentDescription = playlist.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = playlist.title,
                style = TetTypography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = TetTextWhite,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = playlist.subtitle ?: playlist.trackCount ?: "Playlist",
                style = TetTypography.bodySmall,
                color = TetTextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun AlbumGridCard(
    album: MobileAlbum,
    onClick: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .tetBounceClick(pressedScale = 0.96f, withHaptic = true, onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(7.dp),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f)
                .clip(RoundedCornerShape(16.dp))
                .background(TetSurfaceElevated)
                .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(16.dp)),
            contentAlignment = Alignment.Center,
        ) {
            if (album.artworkUrl != null) {
                AsyncImage(
                    model = album.artworkUrl,
                    contentDescription = album.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            } else {
                Icon(Icons.Rounded.Album, contentDescription = null, tint = TetTextMuted, modifier = Modifier.size(40.dp))
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = album.title,
                style = TetTypography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
                color = TetTextWhite,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = listOfNotNull(album.artist.takeIf { it.isNotBlank() }, album.year).joinToString(" • "),
                style = TetTypography.bodySmall,
                color = TetTextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun ErrorRetryCard(message: String, onRetry: () -> Unit) {
    val tokens = LocalTetTokens.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(Color(0xCC141722))
            .border(1.dp, Color.White.copy(alpha = 0.08f), RoundedCornerShape(18.dp))
            .padding(18.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(message, style = TetTypography.bodySmall, color = TetTextSecondary, textAlign = TextAlign.Center)
        Button(
            onClick = onRetry,
            colors = ButtonDefaults.buttonColors(containerColor = tokens.primary),
            shape = RoundedCornerShape(50),
        ) {
            Text("Tentar novamente", color = TetTextWhite, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun CreatePlaylistDialog(
    onCreate: (String, String?) -> Unit,
    onDismiss: () -> Unit,
) {
    val tokens = LocalTetTokens.current
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = TetSurfaceCard,
        title = { Text("Nova Playlist", style = TetTypography.titleLarge) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Nome da playlist") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                )
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Descrição (opcional)") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { if (title.isNotBlank()) onCreate(title.trim(), description.trim().ifEmpty { null }) },
                enabled = title.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = tokens.primary),
            ) {
                Text("Criar", color = TetTextWhite)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar", color = TetTextSecondary)
            }
        },
    )
}
