package com.tetplayer.mobile.network

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import com.tetplayer.mobile.data.DiscoveredHub
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress

class DeviceDiscovery(context: Context) {
    private val appContext = context.applicationContext
    private val nsdManager = appContext.getSystemService(Context.NSD_SERVICE) as? NsdManager
    private val wifiManager = appContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
    private val json = Json { ignoreUnknownKeys = true }

    private val _discoveredHubs = MutableStateFlow<List<DiscoveredHub>>(emptyList())
    val discoveredHubs: StateFlow<List<DiscoveredHub>> = _discoveredHubs.asStateFlow()

    private val _isScanning = MutableStateFlow(false)
    val isScanning: StateFlow<Boolean> = _isScanning.asStateFlow()

    private var multicastLock: WifiManager.MulticastLock? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null
    private var udpScanJob: Job? = null

    fun startDiscovery(scope: CoroutineScope) {
        stopDiscovery()
        _discoveredHubs.value = emptyList()
        _isScanning.value = true

        acquireMulticastLock()
        startNsdDiscovery()
        startUdpBroadcastProbe(scope)
    }

    fun stopDiscovery() {
        _isScanning.value = false
        udpScanJob?.cancel()
        udpScanJob = null

        discoveryListener?.let { listener ->
            try {
                nsdManager?.stopServiceDiscovery(listener)
            } catch (_: Exception) {
                // Ignora caso já esteja parado
            }
        }
        discoveryListener = null
        releaseMulticastLock()
    }

    private fun addOrUpdateHub(hub: DiscoveredHub) {
        if (!PairingUriParser.isAllowedLanHost(hub.ipAddress)) return
        _discoveredHubs.update { current ->
            val filtered = current.filterNot { it.key == hub.key }
            (filtered + hub).sortedBy { it.hostName.lowercase() }
        }
    }

    private fun acquireMulticastLock() {
        try {
            val lock = wifiManager?.createMulticastLock("tetplayer_mdns_lock")?.apply {
                setReferenceCounted(false)
                acquire()
            }
            multicastLock = lock
        } catch (_: Exception) {
            multicastLock = null
        }
    }

    private fun releaseMulticastLock() {
        try {
            if (multicastLock?.isHeld == true) {
                multicastLock?.release()
            }
        } catch (_: Exception) {
            // ignore
        } finally {
            multicastLock = null
        }
    }

    @Suppress("DEPRECATION")
    private fun startNsdDiscovery() {
        val manager = nsdManager ?: return
        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {}
            override fun onServiceLost(service: NsdServiceInfo) {}
            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}

            override fun onServiceFound(service: NsdServiceInfo) {
                try {
                    manager.resolveService(service, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
                        override fun onServiceResolved(resolved: NsdServiceInfo) {
                            val hostAddr = resolved.host?.hostAddress ?: return
                            if (resolved.host !is Inet4Address) return
                            val cleanName = resolved.serviceName
                                .removePrefix("TetPlayer-")
                                .ifBlank { "TetPlayer PC" }
                            addOrUpdateHub(
                                DiscoveredHub(
                                    hostName = cleanName,
                                    ipAddress = hostAddr,
                                    port = resolved.port,
                                    source = "mDNS",
                                )
                            )
                        }
                    })
                } catch (_: Exception) {
                    // ignore concurrent resolve error on older Android APIs
                }
            }
        }
        discoveryListener = listener
        try {
            manager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (_: Exception) {
            discoveryListener = null
        }
    }

    private fun startUdpBroadcastProbe(scope: CoroutineScope) {
        udpScanJob = scope.launch(Dispatchers.IO) {
            repeat(3) {
                if (!isActive) return@launch
                probeUdpOnce()
                delay(1800)
            }
        }
    }

    private fun probeUdpOnce() {
        var socket: DatagramSocket? = null
        try {
            socket = DatagramSocket().apply {
                broadcast = true
                soTimeout = 900
            }
            val payload = "TETPLAYER_DISCOVER_V1".toByteArray(Charsets.UTF_8)
            val targets = buildBroadcastTargets()
            for (addr in targets) {
                try {
                    val packet = DatagramPacket(payload, payload.size, addr, DISCOVERY_UDP_PORT)
                    socket.send(packet)
                } catch (_: Exception) {
                    // ignore
                }
            }

            val recvBuf = ByteArray(512)
            val deadline = System.currentTimeMillis() + 950
            while (System.currentTimeMillis() < deadline) {
                val recvPacket = DatagramPacket(recvBuf, recvBuf.size)
                try {
                    socket.receive(recvPacket)
                    val text = String(recvPacket.data, 0, recvPacket.length, Charsets.UTF_8)
                    val obj = json.parseToJsonElement(text).jsonObject
                    if (obj["service"]?.jsonPrimitive?.content == "tetplayer-hub") {
                        val hostName = obj["hostName"]?.jsonPrimitive?.content ?: "TetPlayer PC"
                        val port = obj["port"]?.jsonPrimitive?.intOrNull ?: 45825
                        val peerIp = recvPacket.address?.hostAddress ?: continue
                        addOrUpdateHub(
                            DiscoveredHub(
                                hostName = hostName,
                                ipAddress = peerIp,
                                port = port,
                                source = "Wi-Fi",
                            )
                        )
                    }
                } catch (_: Exception) {
                    break
                }
            }
        } catch (_: Exception) {
            // ignore
        } finally {
            socket?.close()
        }
    }

    @Suppress("DEPRECATION")
    private fun buildBroadcastTargets(): List<InetAddress> {
        val list = mutableListOf<InetAddress>()
        try {
            list.add(InetAddress.getByName("255.255.255.255"))
        } catch (_: Exception) {}

        try {
            val dhcp = wifiManager?.dhcpInfo
            if (dhcp != null && dhcp.ipAddress != 0) {
                val broadcastInt = (dhcp.ipAddress and dhcp.netmask) or dhcp.netmask.inv()
                val quads = ByteArray(4) { k -> ((broadcastInt shr (k * 8)) and 0xFF).toByte() }
                list.add(InetAddress.getByAddress(quads))
            }
        } catch (_: Exception) {}
        return list.distinct()
    }

    companion object {
        private const val SERVICE_TYPE = "_tetplayer._tcp."
        private const val DISCOVERY_UDP_PORT = 45826
    }
}
