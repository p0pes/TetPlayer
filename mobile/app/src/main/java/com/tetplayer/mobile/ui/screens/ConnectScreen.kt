package com.tetplayer.mobile.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Computer
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tetplayer.mobile.data.ConnectionStatus
import com.tetplayer.mobile.data.DiscoveredHub
import com.tetplayer.mobile.data.PlayerUiState
import com.tetplayer.mobile.data.SavedHubCredentials
import com.tetplayer.mobile.ui.components.tetBounceClick
import com.tetplayer.mobile.ui.components.tetGlassSurface
import com.tetplayer.mobile.ui.theme.LocalTetTokens
import com.tetplayer.mobile.ui.theme.TetStatusEmerald
import com.tetplayer.mobile.ui.theme.TetTextMuted
import com.tetplayer.mobile.ui.theme.TetTextPrimary
import com.tetplayer.mobile.ui.theme.TetTextSecondary
import com.tetplayer.mobile.ui.theme.TetTextWhite
import com.tetplayer.mobile.ui.theme.TetTypography

@Composable
fun ConnectScreen(
    uiState: PlayerUiState,
    discoveredHubs: List<DiscoveredHub>,
    isScanning: Boolean,
    savedCredentials: SavedHubCredentials?,
    onRefreshScan: () -> Unit,
    onConnect: (hostName: String, ip: String, port: Int, token: String) -> Unit,
    onConnectFromUri: (String) -> Boolean,
) {
    val tokens = LocalTetTokens.current

    var selectedHostName by rememberSaveable { mutableStateOf(savedCredentials?.hostName ?: "TetPlayer PC") }
    var ipInput by rememberSaveable { mutableStateOf(savedCredentials?.ipAddress ?: "") }
    var portInput by rememberSaveable { mutableStateOf((savedCredentials?.port ?: 45825).toString()) }
    var tokenInput by rememberSaveable { mutableStateOf(savedCredentials?.token ?: "") }
    var showManualNetwork by rememberSaveable { mutableStateOf(false) }
    var uriPasteError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        onRefreshScan()
    }

    LaunchedEffect(discoveredHubs) {
        if (ipInput.isBlank() && discoveredHubs.isNotEmpty()) {
            val first = discoveredHubs.first()
            selectedHostName = first.hostName
            ipInput = first.ipAddress
            portInput = first.port.toString()
        }
    }

    val isConnecting = uiState.connectionStatus == ConnectionStatus.CONNECTING ||
        uiState.connectionStatus == ConnectionStatus.RECONNECTING

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 152.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        // Cabeçalho Clean estilo Spotify Connect / AirDrop
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "PC Sync",
                    style = TetTypography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = TetTextWhite,
                )
                Text(
                    text = "Controle ou ouça o TetPlayer Desktop no Wi-Fi",
                    style = TetTypography.bodySmall,
                    color = TetTextSecondary,
                )
            }
            IconButton(
                onClick = onRefreshScan,
                modifier = Modifier
                    .size(38.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.06f)),
            ) {
                if (isScanning && discoveredHubs.isEmpty()) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = tokens.primary,
                    )
                } else {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Buscar PCs novamente",
                        tint = TetTextSecondary,
                        modifier = Modifier.size(19.dp),
                    )
                }
            }
        }

        // Erro discreto se houver falha
        if (!uiState.connectionError.isNullOrBlank()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0x26EF4444))
                    .padding(horizontal = 14.dp, vertical = 11.dp),
            ) {
                Text(
                    text = uiState.connectionError,
                    style = TetTypography.bodySmall,
                    color = Color(0xFFFCA5A5),
                )
            }
        }

        // Dispositivos na Rede Local (sem caixotes pesados)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(if (discoveredHubs.isNotEmpty()) TetStatusEmerald else tokens.primary)
                )
                Text(
                    text = if (discoveredHubs.isNotEmpty()) {
                        "Disponíveis na rede (${discoveredHubs.size})"
                    } else {
                        "Procurando na rede local"
                    },
                    style = TetTypography.titleMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = TetTextWhite,
                )
            }

            if (discoveredHubs.isEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(Color.White.copy(alpha = 0.05f))
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(tokens.subtle),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Wifi,
                            contentDescription = null,
                            tint = tokens.primary,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                    Text(
                        text = "Abra o TetPlayer no PC e toque no ícone de celular na barra inferior — ou aponte a câmera para o QR Code.",
                        style = TetTypography.bodySmall,
                        color = TetTextSecondary,
                        lineHeight = 18.sp,
                        modifier = Modifier.weight(1f),
                    )
                }
            } else {
                discoveredHubs.forEach { hub ->
                    val isSelected = ipInput == hub.ipAddress && portInput == hub.port.toString()
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(
                                if (isSelected) tokens.primary.copy(alpha = 0.14f)
                                else Color.White.copy(alpha = 0.05f)
                            )
                            .tetBounceClick(pressedScale = 0.98f, withHaptic = true) {
                                selectedHostName = hub.hostName
                                ipInput = hub.ipAddress
                                portInput = hub.port.toString()
                            }
                            .padding(horizontal = 14.dp, vertical = 13.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(TetStatusEmerald.copy(alpha = 0.14f)),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Computer,
                                    contentDescription = null,
                                    tint = TetStatusEmerald,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = hub.hostName,
                                    style = TetTypography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = TetTextWhite,
                                )
                                Text(
                                    text = "${hub.ipAddress}:${hub.port}",
                                    style = TetTypography.labelSmall,
                                    fontFamily = FontFamily.Monospace,
                                    color = TetTextSecondary,
                                )
                            }
                        }
                        if (isSelected) {
                            Icon(
                                imageVector = Icons.Rounded.CheckCircle,
                                contentDescription = "Selecionado",
                                tint = tokens.primary,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }
                }
            }
        }

        // Código de Pareamento Minimalista + Botão Principal Sólido
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                text = "Código de pareamento",
                style = TetTypography.titleMedium,
                fontWeight = FontWeight.SemiBold,
                color = TetTextWhite,
            )

            val fieldColors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = tokens.primary.copy(alpha = 0.7f),
                unfocusedBorderColor = Color.White.copy(alpha = 0.08f),
                focusedTextColor = TetTextWhite,
                unfocusedTextColor = TetTextPrimary,
                focusedContainerColor = Color(0xB8141722),
                unfocusedContainerColor = Color(0x99141722),
                focusedLabelColor = TetTextSecondary,
                unfocusedLabelColor = TetTextMuted,
            )

            OutlinedTextField(
                value = tokenInput,
                onValueChange = { raw ->
                    uriPasteError = null
                    if (raw.trim().startsWith("tetplayer://", ignoreCase = true)) {
                        if (!onConnectFromUri(raw)) {
                            uriPasteError = "Link tetplayer:// inválido."
                        }
                    } else {
                        tokenInput = raw.uppercase().filter { it.isLetterOrDigit() }.take(8)
                    }
                },
                placeholder = {
                    Text(
                        text = "Ex: K7M4P9",
                        color = TetTextMuted,
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                },
                textStyle = TextStyle(
                    fontFamily = FontFamily.Monospace,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 4.sp,
                    textAlign = TextAlign.Center,
                    color = TetTextWhite,
                ),
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                ),
                shape = RoundedCornerShape(16.dp),
                colors = fieldColors,
                modifier = Modifier.fillMaxWidth(),
            )

            // IP e Porta recolhíveis (expande automaticamente se não achou nenhum PC e IP está vazio)
            val manualExpanded = showManualNetwork || (discoveredHubs.isEmpty() && ipInput.isBlank())
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .tetBounceClick { showManualNetwork = !manualExpanded }
                    .padding(vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (ipInput.isNotBlank()) "Endereço: $ipInput:$portInput" else "Inserir IP e porta manualmente",
                    style = TetTypography.labelMedium,
                    color = TetTextSecondary,
                )
                Icon(
                    imageVector = if (manualExpanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = null,
                    tint = TetTextMuted,
                    modifier = Modifier.size(18.dp),
                )
            }

            AnimatedVisibility(
                visible = manualExpanded,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically(),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    OutlinedTextField(
                        value = ipInput,
                        onValueChange = { ipInput = it.trim() },
                        label = { Text("IP do PC") },
                        placeholder = { Text("192.168.0.72", color = TetTextMuted) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        modifier = Modifier.weight(0.68f),
                    )

                    OutlinedTextField(
                        value = portInput,
                        onValueChange = { portInput = it.filter { c -> c.isDigit() }.take(5) },
                        label = { Text("Porta") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        modifier = Modifier.weight(0.32f),
                    )
                }
            }

            if (uriPasteError != null) {
                Text(
                    text = uriPasteError!!,
                    style = TetTypography.bodySmall,
                    color = Color(0xFFF87171),
                )
            }

            Spacer(modifier = Modifier.height(2.dp))

            Button(
                onClick = {
                    val port = portInput.toIntOrNull() ?: 45825
                    onConnect(selectedHostName, ipInput, port, tokenInput)
                },
                enabled = !isConnecting && ipInput.isNotBlank() && tokenInput.isNotBlank(),
                shape = RoundedCornerShape(50),
                colors = ButtonDefaults.buttonColors(
                    containerColor = TetTextWhite,
                    contentColor = Color.Black,
                    disabledContainerColor = Color.White.copy(alpha = 0.14f),
                    disabledContentColor = TetTextMuted,
                ),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
            ) {
                if (isConnecting) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(18.dp),
                        strokeWidth = 2.dp,
                        color = Color.Black,
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Text("Conectando...", fontWeight = FontWeight.Bold)
                } else {
                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Conectar ao PC", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
