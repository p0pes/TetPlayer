import React, { useState, useEffect, useCallback, useRef } from "react";
import { useModalAnimation } from "../../hooks/useModalAnimation";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import {
  X,
  Volume2,
  Sliders,
  Palette,
  Monitor,
  Database,
  Info,
  Radio,
  Layers,
  Sparkles,
  Zap,
  Activity,
  CheckCircle2,
  RefreshCw,
  Trash2,
  Command,
  Music2,
  SlidersHorizontal,
  LogIn,
  LogOut,
  User,
  ShieldCheck,
  Download,
  ExternalLink,
  Folder,
  FolderOpen,
  Wifi,
  WifiOff,
  AlertCircle,
  Flame,
  RadioTower,
  Shuffle,
  Search,
  Disc3,
  RotateCcw,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { NetworkService, useNetworkStatus } from "../../services/network";
import {
  SettingsService,
  AppSettings,
  VisualizerStyle,
  AccentTheme,
  UiDensity,
} from "../../services/settings";
import {
  eventToShortcutBinding,
  formatShortcutBinding,
  getEffectiveBinding,
  SHORTCUT_DEFINITIONS,
  ShortcutActionId,
} from "../../services/shortcuts";
import {
  VINYL_CHASSIS_FINISHES,
  VINYL_DISC_FINISHES,
  VINYL_LED_COLORS,
  VINYL_TONEARM_FINISHES,
} from "../../services/vinylThemes";
import { LocalCacheService } from "../../services/cache";
import { AuthSession } from "../../types";
import { SpectrumVisualizer } from "../Visualizer/SpectrumVisualizer";
import {
  checkForAppUpdates,
  downloadAndInstallUpdate,
  downloadAndInstallInAppUpdate,
  formatBytes,
  openReleasePage,
  UpdateInfo,
  UpdateProgress,
  APP_VERSION,
} from "../../services/updater";

export type SettingsTabId = "audio" | "appearance" | "system" | "storage" | "about";

const SETTINGS_TAB_KEYWORDS: Record<SettingsTabId, string[]> = {
  audio: [
    "audio",
    "áudio",
    "crossfade",
    "transição",
    "autoplay",
    "rádio",
    "radio",
    "replaygain",
    "volume",
    "normalização",
    "shuffle",
    "smart",
    "anti-cluster",
    "100% música",
    "podcast",
    "shorts",
    "fila",
    "playlist",
  ],
  appearance: [
    "aparência",
    "aparencia",
    "tema",
    "cores",
    "camaleão",
    "chameleon",
    "aurora",
    "glow",
    "motion cover",
    "capa",
    "espectro",
    "visualizador",
    "vinil",
    "vitrola",
    "gabinete",
    "prensagem",
    "splatter",
    "walnut",
    "titanium",
    "chiado",
    "crackle",
    "agulha",
    "sussurro",
    "whisper",
    "relógio",
    "movimento reduzido",
    "bateria",
    "densidade",
    "compacto",
    "confortavel",
    "confortável",
    "espaçamento",
  ],
  system: [
    "sistema",
    "atalhos",
    "teclado",
    "shortcuts",
    "discord",
    "rich presence",
    "rpc",
    "client id",
    "bandeja",
    "fechar",
    "tray",
    "mini player",
    "barra lateral",
    "guia de atalhos",
  ],
  storage: [
    "sessão",
    "cache",
    "google",
    "conta",
    "login",
    "logout",
    "armazenamento",
    "offline",
    "pasta",
    "limpar",
    "sqlite",
  ],
  about: [
    "sobre",
    "versão",
    "atualização",
    "update",
    "github",
    "tauri",
    "rust",
  ],
};

function matchesSettingsTab(tab: SettingsTabId, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  if (SETTINGS_TAB_KEYWORDS[tab].some((kw) => kw.includes(q))) return true;
  if (
    tab === "system" &&
    SHORTCUT_DEFINITIONS.some(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    )
  ) {
    return true;
  }
  return false;
}

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTabId;
  onClose: () => void;
  auth: AuthSession | null;
  isCheckingAuth: boolean;
  onRefreshAuth: () => Promise<void>;
  onForceAnonymous?: () => void;
  onGoogleLogin?: () => Promise<void>;
  onGoogleLogout?: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab,
  onClose,
  auth,
  isCheckingAuth,
  onRefreshAuth,
  onForceAnonymous,
  onGoogleLogin,
  onGoogleLogout,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab || "audio");
  const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
  const [recordingActionId, setRecordingActionId] = useState<ShortcutActionId | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => SettingsService.getSettings());
  const { shouldRender, requestClose, backdropClassName, modalClassName } =
    useModalAnimation(isOpen, onClose, 140);
  const [cacheSize, setCacheSize] = useState<string>("Calculando...");
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [cacheClearSuccess, setCacheClearSuccess] = useState(false);
  const { isSimulatedOffline } = useNetworkStatus();

  // Estados reativos do Auto-Update Manual nas Configurações (Item 4.10)
  const [manualUpdateState, setManualUpdateState] = useState<"idle" | "checking" | "upToDate" | "available" | "error">("idle");
  const [manualUpdateError, setManualUpdateError] = useState<string | null>(null);
  const [manualUpdateInfo, setManualUpdateInfo] = useState<UpdateInfo | null>(null);
  const [lastCheckedTime, setLastCheckedTime] = useState<string | null>(null);
  const [inAppProgress, setInAppProgress] = useState<UpdateProgress | null>(null);
  const [appStoragePath, setAppStoragePath] = useState<string>("");
  const [hasAvatarError, setHasAvatarError] = useState(false);
  const [hoveredVisualizerStyle, setHoveredVisualizerStyle] = useState<VisualizerStyle | null>(null);
  const [discordConnected, setDiscordConnected] = useState<boolean | null>(null);
  const cacheSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backdropMouseDownRef = useRef(false);
  const modalCardRef = useRef<HTMLDivElement>(null);

  useFocusTrap(isOpen, modalCardRef);

  // Consulta o status real do IPC do Discord quando a aba Sistema está aberta
  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
    if (!isOpen) {
      setSettingsSearchQuery("");
      setRecordingActionId(null);
      SettingsService.previewAccentTheme(null);
    }
  }, [isOpen, initialTab]);

  // Captura de tecla ao regravar um atalho customizado (Item 4.6)
  useEffect(() => {
    if (!isOpen || !recordingActionId) return;
    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingActionId(null);
        return;
      }
      const binding = eventToShortcutBinding(e);
      if (!binding) return;

      const currentMap = { ...(SettingsService.getSetting("customShortcuts") || {}) };
      // Evita duplicidade: se outra ação já usava esse mesmo atalho, restaura a outra para o padrão
      for (const def of SHORTCUT_DEFINITIONS) {
        if (def.id !== recordingActionId) {
          const otherEffective = getEffectiveBinding(def.id, currentMap);
          if (otherEffective === binding) {
            delete currentMap[def.id];
          }
        }
      }

      const targetDef = SHORTCUT_DEFINITIONS.find((d) => d.id === recordingActionId);
      if (targetDef && binding === targetDef.defaultBinding) {
        delete currentMap[recordingActionId];
      } else {
        currentMap[recordingActionId] = binding;
      }

      SettingsService.updateSetting("customShortcuts", currentMap);
      setSettings(SettingsService.getSettings());
      setRecordingActionId(null);
    };

    window.addEventListener("keydown", onCapture, true);
    return () => window.removeEventListener("keydown", onCapture, true);
  }, [isOpen, recordingActionId]);

  useEffect(() => {
    const isSystemVisible =
      activeTab === "system" ||
      (Boolean(settingsSearchQuery.trim()) && matchesSettingsTab("system", settingsSearchQuery));
    if (!isOpen || !isSystemVisible || !settings.discordRpcEnabled) {
      setDiscordConnected(null);
      return;
    }

    let cancelled = false;
    const fetchStatus = () => {
      invoke<boolean>("get_discord_rpc_status")
        .then((connected) => {
          if (!cancelled && typeof connected === "boolean") {
            setDiscordConnected(connected);
          }
        })
        .catch(() => {
          if (!cancelled) setDiscordConnected(null);
        });
    };

    fetchStatus();
    const intervalId = window.setInterval(fetchStatus, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isOpen, activeTab, settings.discordRpcEnabled]);

  useEffect(() => {
    setHasAvatarError(false);
  }, [auth?.avatar_url]);

  const isInAppUpdating =
    inAppProgress?.status === "downloading" ||
    inAppProgress?.status === "installing" ||
    inAppProgress?.status === "ready";

  useEffect(() => {
    return () => {
      if (cacheSuccessTimerRef.current) clearTimeout(cacheSuccessTimerRef.current);
    };
  }, []);

  const handleOpenStorageFolder = useCallback(async () => {
    try {
      await invoke("open_app_storage_dir");
    } catch (err) {
      console.error("[Settings] Erro ao abrir pasta de armazenamento:", err);
    }
  }, []);

  const handleStartUpdate = useCallback(async (info: UpdateInfo) => {
    if (info.isNativeUpdater) {
      setInAppProgress({
        status: "downloading",
        percent: 0,
        downloadedBytes: 0,
      });
      await downloadAndInstallInAppUpdate(info, (prog) => {
        setInAppProgress(prog);
      });
    } else {
      await downloadAndInstallUpdate(info);
    }
  }, []);

  const handleManualCheckUpdates = useCallback(async () => {
    setManualUpdateState("checking");
    setManualUpdateError(null);
    try {
      const info = await checkForAppUpdates();
      setLastCheckedTime(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      if (info.hasUpdate) {
        setManualUpdateInfo(info);
        setManualUpdateState("available");
      } else {
        setManualUpdateState("upToDate");
      }
    } catch {
      setManualUpdateError("Não foi possível verificar atualizações. Verifique sua conexão com a internet.");
      setManualUpdateState("error");
    }
  }, []);

  // Recarrega configurações sempre que o modal abre
  useEffect(() => {
    if (isOpen) {
      setSettings(SettingsService.getSettings());
      setCacheSize(LocalCacheService.getEstimatedCacheSize());
      setCacheClearSuccess(false);

      invoke<{ storageDir?: string }>("get_app_storage_info")
        .then((info) => {
          if (info?.storageDir) setAppStoragePath(info.storageDir);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  // Listener para fechar com tecla Escape (bloqueado durante update in-app ativo)
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (!isInAppUpdating) {
          requestClose();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isInAppUpdating, requestClose]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      SettingsService.updateSetting(key, value);
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  async function handleClearCache() {
    setIsClearingCache(true);
    try {
      await LocalCacheService.clearCache();
      setCacheSize(LocalCacheService.getEstimatedCacheSize());
      setCacheClearSuccess(true);
      if (cacheSuccessTimerRef.current) clearTimeout(cacheSuccessTimerRef.current);
      cacheSuccessTimerRef.current = setTimeout(() => {
        cacheSuccessTimerRef.current = null;
        setCacheClearSuccess(false);
      }, 3000);
    } catch (err) {
      console.error("[Settings] Erro ao limpar cache:", err);
    } finally {
      setIsClearingCache(false);
    }
  }

  if (!shouldRender) return null;

  const trimmedSearch = settingsSearchQuery.trim();
  const isTabVisible = (tab: SettingsTabId): boolean =>
    trimmedSearch ? matchesSettingsTab(tab, trimmedSearch) : activeTab === tab;
  const anySearchMatch =
    !trimmedSearch ||
    (["audio", "appearance", "system", "storage", "about"] as SettingsTabId[]).some((t) =>
      matchesSettingsTab(t, trimmedSearch)
    );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className={`fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#05060b]/86 backdrop-blur-xs select-none cursor-pointer ${backdropClassName}`}
      onMouseDown={(e) => {
        backdropMouseDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropMouseDownRef.current && e.target === e.currentTarget && !isInAppUpdating) {
          requestClose();
        }
        backdropMouseDownRef.current = false;
      }}
    >
      <div
        ref={modalCardRef}
        className={`w-full max-w-3xl h-[650px] max-h-[88vh] bg-[#0d0f17] border border-[#232838] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-white cursor-default ${modalClassName}`}
      >
        {/* Cabeçalho do Modal */}
        <div className="h-14 px-6 border-b border-[#1f2434] flex items-center justify-between shrink-0 bg-[#111420]/80">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5 text-[var(--accent)]" />
            <h2 id="settings-modal-title" className="text-base font-bold text-white tracking-tight">
              Configurações do TetPlayer
            </h2>
          </div>
          <button
            onClick={() => {
              if (!isInAppUpdating) requestClose();
            }}
            disabled={isInAppUpdating}
            aria-label="Fechar configurações"
            className="p-1.5 rounded-xl text-[#8c91a4] hover:text-white hover:bg-[#1f2436] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo Dividido: Abas Laterais e Conteúdo */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Navegação por Abas Verticais à Esquerda + Filtro Rápido (Item 2.17) */}
          <aside className="w-52 bg-[#0b0c13] border-r border-[#1f2434] p-3 flex flex-col gap-1 shrink-0 overflow-y-auto">
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 text-[#63697e] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="settings-quick-search"
                value={settingsSearchQuery}
                onChange={(e) => setSettingsSearchQuery(e.target.value)}
                placeholder="Buscar ajuste..."
                aria-label="Buscar nas configurações"
                className="w-full h-8 pl-8 pr-7 rounded-xl bg-[#131622] border border-[#22273a] focus:border-[var(--accent)] text-[11px] text-white placeholder-[#63697e] outline-none transition-colors"
              />
              {settingsSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSettingsSearchQuery("")}
                  aria-label="Limpar busca de configurações"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#63697e] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div role="tablist" aria-orientation="vertical" aria-label="Categorias de configurações" className="flex flex-col gap-1">
              <button
                type="button"
                role="tab"
                id="settings-tab-audio"
                aria-selected={!trimmedSearch && activeTab === "audio"}
                aria-controls="settings-tabpanel"
                onClick={() => {
                  setSettingsSearchQuery("");
                  setActiveTab("audio");
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                  !trimmedSearch && activeTab === "audio"
                    ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-subtle)]"
                    : "text-[#8c91a4] hover:text-white hover:bg-[#171a26]"
                }`}
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>Áudio & Fila</span>
              </button>

              <button
                type="button"
                role="tab"
                id="settings-tab-appearance"
                aria-selected={!trimmedSearch && activeTab === "appearance"}
                aria-controls="settings-tabpanel"
                onClick={() => {
                  setSettingsSearchQuery("");
                  setActiveTab("appearance");
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                  !trimmedSearch && activeTab === "appearance"
                    ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-subtle)]"
                    : "text-[#8c91a4] hover:text-white hover:bg-[#171a26]"
                }`}
              >
                <Palette className="w-4 h-4 shrink-0" />
                <span>Aparência</span>
              </button>

              <button
                type="button"
                role="tab"
                id="settings-tab-system"
                aria-selected={!trimmedSearch && activeTab === "system"}
                aria-controls="settings-tabpanel"
                onClick={() => {
                  setSettingsSearchQuery("");
                  setActiveTab("system");
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                  !trimmedSearch && activeTab === "system"
                    ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-subtle)]"
                    : "text-[#8c91a4] hover:text-white hover:bg-[#171a26]"
                }`}
              >
                <Monitor className="w-4 h-4 shrink-0" />
                <span>Sistema & Atalhos</span>
              </button>

              <button
                type="button"
                role="tab"
                id="settings-tab-storage"
                aria-selected={!trimmedSearch && activeTab === "storage"}
                aria-controls="settings-tabpanel"
                onClick={() => {
                  setSettingsSearchQuery("");
                  setActiveTab("storage");
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                  !trimmedSearch && activeTab === "storage"
                    ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-subtle)]"
                    : "text-[#8c91a4] hover:text-white hover:bg-[#171a26]"
                }`}
              >
                <Database className="w-4 h-4 shrink-0" />
                <span>Sessão & Cache</span>
              </button>

              <div className="my-1 border-t border-[#1f2434]" role="separator" />

              <button
                type="button"
                role="tab"
                id="settings-tab-about"
                aria-selected={!trimmedSearch && activeTab === "about"}
                aria-controls="settings-tabpanel"
                onClick={() => {
                  setSettingsSearchQuery("");
                  setActiveTab("about");
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                  !trimmedSearch && activeTab === "about"
                    ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-subtle)]"
                    : "text-[#8c91a4] hover:text-white hover:bg-[#171a26]"
                }`}
              >
                <Info className="w-4 h-4 shrink-0" />
                <span>Sobre o App</span>
              </button>
            </div>
          </aside>

          {/* Painel de Conteúdo da Aba Ativa com fade inferior indicando rolagem */}
          <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
            <div
              id="settings-tabpanel"
              role="tabpanel"
              aria-labelledby={trimmedSearch ? undefined : `settings-tab-${activeTab}`}
              key={trimmedSearch ? `search-${trimmedSearch}` : activeTab}
              className="flex-1 p-6 pb-12 overflow-y-auto space-y-6 animate-view-fade"
            >
            {!anySearchMatch && (
              <div className="py-16 text-center space-y-3">
                <p className="text-sm font-bold text-white">
                  Nenhum ajuste encontrado para &ldquo;{trimmedSearch}&rdquo;
                </p>
                <p className="text-xs text-[#8c91a4]">
                  Tente buscar por termos como &ldquo;vinil&rdquo;, &ldquo;atalhos&rdquo;, &ldquo;discord&rdquo;, &ldquo;aurora&rdquo; ou &ldquo;crossfade&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setSettingsSearchQuery("")}
                  className="px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Limpar busca
                </button>
              </div>
            )}
            {/* ============================================================== */}
            {/* ABA 1: ÁUDIO & REPRODUÇÃO                                      */}
            {/* ============================================================== */}
            {isTabVisible("audio") && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[var(--accent-text)]" />
                    Transição Suave (Crossfade)
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Faz a transição gradual e contínua do volume entre o final da música atual e o
                    início da próxima.
                  </p>

                  <div className="mt-3 flex items-center gap-4">
                    <input
                      type="range"
                      min={0}
                      max={12}
                      step={1}
                      aria-label="Duração da transição suave (Crossfade) em segundos"
                      value={settings.crossfadeSeconds}
                      onChange={(e) => updateSetting("crossfadeSeconds", parseInt(e.target.value, 10))}
                      className="flex-1 h-1.5 bg-[#1f2436] rounded-full accent-[var(--accent)] cursor-pointer"
                    />
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-text)] min-w-[70px] text-center">
                      {settings.crossfadeSeconds === 0 ? "Desligado" : `${settings.crossfadeSeconds}s`}
                    </span>
                  </div>

                  {/* Predefinições Rápidas */}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    {[0, 2, 3, 5, 8, 12].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => updateSetting("crossfadeSeconds", sec)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-mono transition-colors cursor-pointer ${
                          settings.crossfadeSeconds === sec
                            ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white font-bold shadow-sm"
                            : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                        }`}
                      >
                        {sec === 0 ? "Desl." : `${sec}s`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Radio className="w-4 h-4 text-[var(--accent-text)]" />
                        Autoplay Infinito & Rádio Contínua
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Gera recomendações automáticas baseadas na música atual quando a fila terminar,
                        mantendo a reprodução sem pausas.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.isAutoplayRadio}
                        onChange={(e) => updateSetting("isAutoplayRadio", e.target.checked)}
                        aria-label="Ativar Autoplay Infinito e Rádio Contínua"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[var(--accent-text)]" />
                        Normalização de Volume (ReplayGain)
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Ajusta suavemente o ganho de volume para evitar disparidades bruscas entre
                        músicas gravadas em intensidades diferentes.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.normalizeVolume}
                        onChange={(e) => updateSetting("normalizeVolume", e.target.checked)}
                        aria-label="Ativar Normalização de Volume (ReplayGain)"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Shuffle className="w-4 h-4 text-[var(--accent-text)]" />
                        Embaralhamento Inteligente (Smart Shuffle)
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Evita tocar músicas do mesmo artista em sequência e empurra faixas ouvidas nos últimos 60 minutos mais para o fim da fila.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.smartShuffleEnabled}
                        onChange={(e) => updateSetting("smartShuffleEnabled", e.target.checked)}
                        aria-label="Ativar Smart Shuffle anti-cluster"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Music2 className="w-4 h-4 text-[var(--accent-text)]" />
                        Modo &quot;100% Música&quot; (Anti-Podcast &amp; Anti-Shorts)
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Filtra automaticamente da Rádio Contínua e das recomendações itens fora do formato musical (duração acima de 15 min ou abaixo de 45s, podcasts, #shorts, lives e compilações longas).
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.pureMusicMode}
                        onChange={(e) => updateSetting("pureMusicMode", e.target.checked)}
                        aria-label="Ativar Modo 100% Música"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--accent-text)]" />
                    Ao Reproduzir uma Playlist
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Escolha como o player deve gerenciar a fila atual ao dar play em uma nova playlist.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => updateSetting("playlistEnqueueMode", "replace")}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        settings.playlistEnqueueMode === "replace"
                          ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                          : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                      }`}
                    >
                      <p className="text-xs font-bold text-white">Substituir Fila (Padrão)</p>
                      <p className="text-[11px] text-[#8c91a4] mt-0.5">
                        Limpa a fila ativa e toca imediatamente a nova playlist.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateSetting("playlistEnqueueMode", "append")}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        settings.playlistEnqueueMode === "append"
                          ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                          : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                      }`}
                    >
                      <p className="text-xs font-bold text-white">Adicionar ao Final</p>
                      <p className="text-[11px] text-[#8c91a4] mt-0.5">
                        Preserva a reprodução em curso e anexa a playlist ao fim.
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* ABA 2: APARÊNCIA & EFEITOS VISUAIS                             */}
            {/* ============================================================== */}
            {isTabVisible("appearance") && (
              <div className="space-y-6">
                {/* Item 3.2: Temas de Cores Customizáveis (Accent Themes) */}
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[var(--accent-text)]" />
                    Variação de Cores & Tema de Acento
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Personalize o visual e todos os detalhes do TetPlayer com paletas vibrantes e distintas.
                  </p>

                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: "chameleon",
                          name: "Camaleão (Dinâmico)",
                          desc: "Muda com a capa da música",
                          color: "linear-gradient(135deg, #ef4444 0%, #8b5cf6 50%, #0ea5e9 100%)",
                          glowColor: "rgba(139, 92, 246, 0.55)",
                          borderClass: "border-purple-500",
                          activeBg: "bg-purple-950/40",
                        },
                        {
                          id: "ruby",
                          name: "Vermelho",
                          desc: "Vermelho vibrante clássico",
                          color: "#ef4444",
                          glowColor: "rgba(239, 68, 68, 0.45)",
                          borderClass: "border-red-500",
                          activeBg: "bg-red-950/40",
                        },
                        {
                          id: "rose",
                          name: "Rosa Choque",
                          desc: "Rosa elétrico com magenta",
                          color: "#ec4899",
                          glowColor: "rgba(236, 72, 153, 0.45)",
                          borderClass: "border-pink-500",
                          activeBg: "bg-pink-950/40",
                        },
                        {
                          id: "indigo",
                          name: "Roxo",
                          desc: "Roxo e violeta neon",
                          color: "#8b5cf6",
                          glowColor: "rgba(139, 92, 246, 0.45)",
                          borderClass: "border-violet-500",
                          activeBg: "bg-violet-950/40",
                        },
                        {
                          id: "ocean",
                          name: "Azul Claro",
                          desc: "Azul piscina e turquesa",
                          color: "#0ea5e9",
                          glowColor: "rgba(14, 165, 233, 0.45)",
                          borderClass: "border-sky-500",
                          activeBg: "bg-sky-950/40",
                        },
                        {
                          id: "emerald",
                          name: "Verde Claro",
                          desc: "Verde esmeralda fresco",
                          color: "#10b981",
                          glowColor: "rgba(16, 185, 129, 0.45)",
                          borderClass: "border-emerald-500",
                          activeBg: "bg-emerald-950/40",
                        },
                        {
                          id: "lime",
                          name: "Verde Limão",
                          desc: "Verde limão elétrico",
                          color: "#84cc16",
                          glowColor: "rgba(132, 204, 22, 0.45)",
                          borderClass: "border-lime-500",
                          activeBg: "bg-lime-950/40",
                        },
                        {
                          id: "amber",
                          name: "Amarelo",
                          desc: "Amarelo solar e âmbar",
                          color: "#f59e0b",
                          glowColor: "rgba(245, 158, 11, 0.45)",
                          borderClass: "border-amber-500",
                          activeBg: "bg-amber-950/40",
                        },
                        {
                          id: "sunset",
                          name: "Laranja",
                          desc: "Laranja pôr do sol",
                          color: "#f97316",
                          glowColor: "rgba(249, 115, 22, 0.45)",
                          borderClass: "border-orange-500",
                          activeBg: "bg-orange-950/40",
                        },
                      ] as Array<{
                        id: AccentTheme;
                        name: string;
                        desc: string;
                        color: string;
                        glowColor: string;
                        borderClass: string;
                        activeBg: string;
                      }>
                    ).map((theme) => {
                      const isSelected = settings.accentTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onMouseEnter={() => SettingsService.previewAccentTheme(theme.id)}
                          onMouseLeave={() => SettingsService.previewAccentTheme(null)}
                          onClick={() => {
                            updateSetting("accentTheme", theme.id);
                          }}
                          className={`relative p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between overflow-hidden group ${
                            isSelected
                              ? `${theme.activeBg} ${theme.borderClass} shadow-md`
                              : "bg-[#141724] border-[#202534] hover:border-[#2e3549] text-[#8c91a4] hover:text-white"
                          }`}
                          style={{
                            boxShadow: isSelected ? `0 0 16px ${theme.glowColor}` : undefined,
                          }}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span
                              className="w-4 h-4 rounded-full border border-white/20 shadow-sm shrink-0"
                              style={{
                                background: theme.color,
                                boxShadow: `0 0 8px ${theme.glowColor}`,
                              }}
                            />
                            {isSelected && (
                              <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-white/10 text-white font-mono">
                                Ativo
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white group-hover:text-white transition-colors">
                              {theme.name}
                            </p>
                            <p className="text-[10px] text-[#8c91a4] mt-0.5 leading-tight">
                              {theme.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
                        Intensidade do Aurora Glow Dinâmico
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Controla a luminosidade das auras difusas no fundo e do banho de luz ambiente nas bordas da barra lateral e do player inferior, sincronizados com a capa do álbum.
                        Em 0%, desativa todos os efeitos difusos para visual ultra limpo e economia de GPU.
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-4">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      aria-label="Intensidade do Aurora Glow dinâmico"
                      value={settings.auroraGlowIntensity}
                      onChange={(e) => updateSetting("auroraGlowIntensity", parseInt(e.target.value, 10))}
                      className="flex-1 h-1.5 bg-[#1f2436] rounded-full accent-[var(--accent)] cursor-pointer"
                    />
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-text)] min-w-[65px] text-center">
                      {settings.auroraGlowIntensity === 0 ? "Mínimo (0%)" : `${settings.auroraGlowIntensity}%`}
                    </span>
                  </div>
                </div>

                {/* Item 2.7: Modos de Densidade da Interface */}
                <div className="border-t border-[#1f2434] pt-5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[var(--accent-text)]" />
                    Densidade da Interface
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Ajusta a altura das linhas e o espaçamento das listas de músicas, fila de reprodução e barra lateral.
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          id: "compact",
                          label: "Compacto",
                          desc: "Linhas enxutas (42px) para grandes bibliotecas",
                        },
                        {
                          id: "default",
                          label: "Padrão",
                          desc: "Equilíbrio ideal entre leitura e densidade",
                        },
                        {
                          id: "comfortable",
                          label: "Confortável",
                          desc: "Mais respiro vertical e capas maiores",
                        },
                      ] as Array<{ id: UiDensity; label: string; desc: string }>
                    ).map((opt) => {
                      const active = settings.uiDensity === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`ui-density-${opt.id}`}
                          aria-pressed={active}
                          onClick={() => updateSetting("uiDensity", opt.id)}
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                              : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                          }`}
                        >
                          <p className="text-xs font-bold text-white">{opt.label}</p>
                          <p className="text-[10px] text-[#8c91a4] mt-0.5 leading-snug">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Flame className="w-4 h-4 text-[var(--accent-text)]" />
                        Capas Animadas 3D (Motion Cover)
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Perspectiva interativa suave ao passar o mouse e feixe de luz especular sobre a capa no modo Música.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.motionCoverEnabled}
                        onChange={(e) => updateSetting("motionCoverEnabled", e.target.checked)}
                        aria-label="Ativar Capas Animadas Motion Cover"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>


                <div className="border-t border-[#1f2434] pt-5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--accent-text)]" />
                    Estilo do Visualizador de Espectro
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Escolha a renderização gráfica do equalizador de áudio na gaveta de reprodução (cores sincronizadas com seu tema).
                  </p>

                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {[
                      { id: "bars", label: "Barras de Estúdio", desc: "Clássico vertical com reflexo espelhado" },
                      { id: "blocks", label: "Blocos Hi-Fi", desc: "LEDs segmentados estilo receiver vintage" },
                      { id: "gradient", label: "Gradiente Neon", desc: "Transição vibrante de cores aurora" },
                      { id: "pulse", label: "Pulso Central", desc: "Expansão simétrica a partir do centro" },
                    ].map((item) => {
                      const styleId = item.id as VisualizerStyle;
                      const isPreviewActive =
                        settings.visualizerStyle === styleId || hoveredVisualizerStyle === styleId;
                      return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => updateSetting("visualizerStyle", styleId)}
                        onMouseEnter={() => setHoveredVisualizerStyle(styleId)}
                        onMouseLeave={() =>
                          setHoveredVisualizerStyle((cur) => (cur === styleId ? null : cur))
                        }
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between overflow-hidden group ${
                          settings.visualizerStyle === item.id
                            ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                            : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-white group-hover:text-white transition-colors">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-[#8c91a4] mt-1 leading-snug">
                            {item.desc}
                          </p>
                        </div>
                        <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-center w-full min-h-[22px]">
                          <SpectrumVisualizer isPlaying={isPreviewActive} variant="mini" style={styleId} />
                        </div>
                      </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Zap className="w-4 h-4 text-[var(--accent-text)]" />
                        Redução de Movimento (Bateria & Conforto)
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Desativa animações contínuas e transições complexas para maximizar a autonomia
                        da bateria em notebooks.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.reducedMotion}
                        onChange={(e) => updateSetting("reducedMotion", e.target.checked)}
                        aria-label="Ativar Redução de Movimento"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>
                </div>

                {/* Modo Vinil 2.0: Estúdio Completo — LEDs, Metal, 12 Discos e 9 Gabinetes */}
                <div className="border-t border-[#1f2434] pt-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Disc3 className="w-4 h-4 text-[var(--accent-text)]" />
                      Estúdio da Vitrola &amp; Personalização do Modo Vinil
                    </h3>
                    <p className="text-xs text-[#8c91a4] mt-1">
                      Configure a iluminação LED e visor, o metal do braço e botão de volume, a prensagem do disco e o gabinete da vitrola.
                    </p>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#c7ccdc] mb-2">
                      Cor dos LEDs, Arco de Volume &amp; Visor
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      {VINYL_LED_COLORS.map((c) => {
                        const active = settings.vinylLedColor === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => updateSetting("vinylLedColor", c.id)}
                            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                              active
                                ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white"
                                : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              style={{ background: c.swatch }}
                              className="w-3.5 h-3.5 rounded-full border border-black/40 shrink-0"
                            />
                            <span>{c.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#c7ccdc] mb-2">
                      Metal do Braço Mecânico &amp; Potenciômetro
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {VINYL_TONEARM_FINISHES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateSetting("vinylTonearmFinish", m.id)}
                          className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                            settings.vinylTonearmFinish === m.id
                              ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white"
                              : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            style={{ background: m.swatch }}
                            className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                          />
                          <span className="truncate">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#c7ccdc] mb-2">Prensagem do Disco LP</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {VINYL_DISC_FINISHES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSetting("vinylDiscFinish", opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                            settings.vinylDiscFinish === opt.id
                              ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white"
                              : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            style={{ background: opt.previewBg }}
                            className="w-8 h-8 rounded-full shrink-0 border border-white/15 shadow-inner relative flex items-center justify-center"
                          >
                            <span
                              style={{ background: opt.previewCenterBg }}
                              className="w-2.5 h-2.5 rounded-full border border-black/60"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{opt.shortLabel}</p>
                            <p className="text-[10px] text-[#8c91a4] mt-0.5 line-clamp-1">{opt.desc}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-[#c7ccdc] mb-2">Acabamento do Gabinete</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {VINYL_CHASSIS_FINISHES.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSetting("vinylChassisFinish", opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                            settings.vinylChassisFinish === opt.id
                              ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white"
                              : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              background: opt.previewSurface,
                              borderColor: opt.previewBorder,
                              boxShadow: opt.previewSideAccent
                                ? `inset 3px 0 0 ${opt.previewSideAccent}, inset -3px 0 0 ${opt.previewSideAccent}`
                                : undefined,
                            }}
                            className="w-9 h-7 rounded-md shrink-0 border relative flex items-center justify-start pl-1.5"
                          >
                            <span className="w-4 h-4 rounded-full bg-[#090b10] border border-white/15" />
                            <span className="w-1 h-3 rounded-full bg-white/35 ml-auto mr-1" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{opt.shortLabel}</p>
                            <p className="text-[10px] text-[#8c91a4] mt-0.5 line-clamp-1">{opt.desc}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#141724] border border-[#202534] cursor-pointer">
                      <div className="pr-2">
                        <p className="text-xs font-semibold text-white">Sussurro de Letra (1 linha)</p>
                        <p className="text-[10px] text-[#7f869e]">Exibe o verso atual na base do Vinil</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.vinylLyricWhisper}
                        onChange={(e) => updateSetting("vinylLyricWhisper", e.target.checked)}
                        className="accent-[var(--accent)] w-4 h-4 cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between p-2.5 rounded-xl bg-[#141724] border border-[#202534] cursor-pointer">
                      <div className="pr-2">
                        <p className="text-xs font-semibold text-white">Relógio Ambiente</p>
                        <p className="text-[10px] text-[#7f869e]">Visível discretamente no auto-hide</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={settings.vinylAmbientClock}
                        onChange={(e) => updateSetting("vinylAmbientClock", e.target.checked)}
                        className="accent-[var(--accent)] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* ABA 3: SISTEMA & ATALHOS GLOBAIS                               */}
            {/* ============================================================== */}
            {isTabVisible("system") && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Monitor className="w-4 h-4 text-[var(--accent-text)]" />
                    Ação ao Clicar no Botão Fechar [X]
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Determine se a janela deve minimizar para a bandeja do sistema ou fechar totalmente o app.
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => updateSetting("closeAction", "tray")}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        settings.closeAction === "tray"
                          ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                          : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-white">Minimizar para a Bandeja</p>
                        <span className="text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-800/60 px-1.5 py-0.2 rounded font-mono">
                          Recomendado
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8c91a4] mt-1">
                        A música continua tocando em segundo plano. O app pode ser reaberto pelo ícone do relógio.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateSetting("closeAction", "exit")}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        settings.closeAction === "exit"
                          ? "bg-[var(--accent-subtle)] border-[var(--accent)] text-white shadow-sm"
                          : "bg-[#141724] border-[#202534] text-[#8c91a4] hover:text-white"
                      }`}
                    >
                      <p className="text-xs font-bold text-white">Encerrar a Aplicação</p>
                      <p className="text-[11px] text-[#8c91a4] mt-1">
                        Interrompe o áudio imediatamente e encerra todos os processos nativos.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center flex-wrap gap-2">
                        <RadioTower className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
                        <span>Discord Rich Presence (Status em Tempo Real)</span>
                        {settings.discordRpcEnabled && discordConnected !== null && (
                          <span
                            data-testid="discord-rpc-status-badge"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap shrink-0 ${
                              discordConnected
                                ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-400"
                                : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                discordConnected ? "bg-emerald-400" : "bg-amber-400"
                              }`}
                            />
                            {discordConnected ? "Conectado" : "Aguardando Discord"}
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-[#8c91a4] mt-1">
                        Exibe no seu perfil do Discord a música atual, artista, capa do álbum, barra de progresso e botão para ouvir no YouTube Music.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={settings.discordRpcEnabled}
                        onChange={(e) => updateSetting("discordRpcEnabled", e.target.checked)}
                        aria-label="Ativar Discord Rich Presence"
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1f2436] peer-focus:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-transform peer-checked:bg-[var(--accent)] transition-colors" />
                    </label>
                  </div>

                  {settings.discordRpcEnabled && (
                    <div className="mt-3 p-3 rounded-xl bg-[#141724] border border-[#202534]">
                      <label
                        htmlFor="discord-client-id-input"
                        className="block text-[11px] font-semibold text-[#c7ccdc]"
                      >
                        Client ID Personalizado do Discord (Opcional)
                      </label>
                      <p className="text-[10px] text-[#7f869e] mt-0.5">
                        Deixe em branco para usar a integração padrão pronta de YouTube Music, ou informe o Application ID numérico do seu app no Discord Developer Portal.
                      </p>
                      <input
                        id="discord-client-id-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="Padrão automático (YouTube Music)"
                        value={settings.discordClientId || ""}
                        onChange={(e) =>
                          updateSetting("discordClientId", e.target.value.replace(/[^\d]/g, "").slice(0, 22))
                        }
                        className="mt-2 w-full px-3 py-1.5 rounded-lg bg-[#0e1018] border border-[#242a3d] focus:border-[var(--accent)] focus:outline-none text-xs font-mono text-white placeholder-[#565d75]"
                      />
                    </div>
                  )}
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <Command className="w-4 h-4 text-[var(--accent-text)]" />
                        <span>Atalhos de Teclado Customizáveis</span>
                      </h3>
                      <p className="text-[11px] text-[#8c91a4] mt-0.5">
                        Clique em qualquer atalho para gravar uma nova tecla (pressione <kbd className="px-1 rounded bg-white/10 font-mono text-[10px]">?</kbd> fora de campos de texto para abrir o Guia de Atalhos).
                      </p>
                    </div>

                    {Object.keys(settings.customShortcuts || {}).length > 0 && (
                      <button
                        type="button"
                        onClick={() => updateSetting("customShortcuts", {})}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.08] text-[11px] font-semibold text-[#c7ccdc] hover:text-white transition-colors cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restaurar Padrão</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {SHORTCUT_DEFINITIONS.map((item) => {
                      const isRecording = recordingActionId === item.id;
                      const effective = getEffectiveBinding(item.id, settings.customShortcuts);
                      const isCustomized = Boolean(
                        settings.customShortcuts?.[item.id] &&
                          settings.customShortcuts[item.id] !== item.defaultBinding
                      );
                      return (
                        <div
                          key={item.id}
                          data-recording-shortcut={isRecording ? "true" : undefined}
                          className={`flex items-center justify-between gap-2 p-2 rounded-xl border transition-colors ${
                            isRecording
                              ? "bg-[var(--accent-subtle)] border-[var(--accent)]"
                              : "bg-[#141724] border-[#202534]"
                          }`}
                        >
                          <span className="text-[#c7ccdc] text-[11px] font-medium truncate" title={item.description}>
                            {item.label}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            {isCustomized && !isRecording && (
                              <button
                                type="button"
                                title="Restaurar atalho padrão"
                                aria-label={`Restaurar atalho padrão de ${item.label}`}
                                onClick={() => {
                                  const next = { ...(settings.customShortcuts || {}) };
                                  delete next[item.id];
                                  updateSetting("customShortcuts", next);
                                }}
                                className="p-1 rounded text-[#7f869e] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              data-testid={`shortcut-remap-${item.id}`}
                              onClick={() =>
                                setRecordingActionId((cur) => (cur === item.id ? null : item.id))
                              }
                              title={isRecording ? "Pressione nova tecla ou Esc para cancelar" : "Clique para alterar este atalho"}
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border transition-colors cursor-pointer ${
                                isRecording
                                  ? "bg-[var(--accent)] border-white/30 text-white animate-pulse"
                                  : isCustomized
                                  ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-text)]"
                                  : "bg-[#1f2436] hover:bg-[#282e45] text-white border-[#2e344a]"
                              }`}
                            >
                              {isRecording ? "Gravando..." : formatShortcutBinding(effective)}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* ABA 4: CONTA GOOGLE & ARMAZENAMENTO (Item 4.9)                 */}
            {/* ============================================================== */}
            {isTabVisible("storage") && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[var(--accent-text)]" />
                    Conta Google & YouTube Music
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Conexão direta através da janela de autenticação segura do Google para sincronização de playlists e reprodução sem limites.
                  </p>

                  <div className="mt-3 p-4 rounded-xl bg-[#141724] border border-[#202534] flex flex-col sm:flex-row sm:items-center justify-between gap-4 overflow-hidden">
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      {auth?.is_authenticated && auth.avatar_url && !hasAvatarError ? (
                        <img
                          src={auth.avatar_url}
                          alt="Avatar Google"
                          referrerPolicy="no-referrer"
                          onError={() => setHasAvatarError(true)}
                          className="w-11 h-11 rounded-full border border-emerald-500/50 object-cover shadow-md shadow-emerald-950/40 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[var(--accent)] to-[var(--accent-hover)] flex items-center justify-center font-bold text-white shadow-md shadow-[var(--accent-subtle)] shrink-0">
                          {auth?.is_authenticated ? (auth?.user_name?.[0] || "G") : <User className="w-5 h-5" />}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <p className="text-sm font-bold text-white truncate">
                            {auth?.is_authenticated ? (auth.user_name || "Conta Google Conectada") : "Modo Visitante / Anônimo"}
                          </p>
                          {auth?.is_authenticated && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                              Sessão Ativa
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#8c91a4] mt-0.5 leading-relaxed">
                          {auth?.is_authenticated
                            ? (auth.email || "Acesso total às suas playlists, favoritos e histórico do YouTube Music.")
                            : "Faça login com sua conta do Google para carregar suas músicas curtidas e biblioteca."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center flex-wrap sm:flex-nowrap justify-end gap-2 shrink-0">
                      {auth?.is_authenticated ? (
                        <>
                          <button
                            type="button"
                            onClick={onRefreshAuth}
                            disabled={isCheckingAuth}
                            title="Atualizar sessão e dados de perfil"
                            className="px-3 py-2 rounded-xl bg-[#1e2334] hover:bg-[#282f46] text-xs font-medium text-white transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isCheckingAuth ? "animate-spin text-[var(--accent)]" : ""}`} />
                            <span>Atualizar</span>
                          </button>
                          {(onGoogleLogout || onForceAnonymous) && (
                            <button
                              type="button"
                              onClick={onGoogleLogout || onForceAnonymous}
                              className="px-3.5 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/80 border border-red-800/50 text-red-200 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                            >
                              <LogOut className="w-3.5 h-3.5 text-red-400 shrink-0" />
                              <span>Sair da Conta</span>
                            </button>
                          )}
                        </>
                      ) : (
                        onGoogleLogin && (
                          <button
                            type="button"
                            onClick={onGoogleLogin}
                            disabled={isCheckingAuth}
                            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold transition-opacity shadow-lg shadow-[var(--accent-glow)]/30 cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-50"
                          >
                            <LogIn className="w-4 h-4" />
                            <span>Fazer Login com Google</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#1f2434] pt-5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Database className="w-4 h-4 text-[var(--accent-text)]" />
                    Gerenciamento do Cache Local
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    O cache armazena temporariamente metadados de playlists e cores de álbuns para exibição instantânea a 0ms.
                  </p>

                  <div className="mt-3 p-4 rounded-xl bg-[#141724] border border-[#202534] flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">Espaço Estimado em Disco:</p>
                      <p className="text-base font-extrabold font-mono text-emerald-400 mt-0.5">{cacheSize}</p>
                      <p className="text-[10px] text-[#8c91a4] mt-1">
                        Playlists em cache, paletas de cores da Aurora e histórico temporário.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleClearCache}
                      disabled={isClearingCache}
                      className="px-3.5 py-2 rounded-xl bg-red-950/60 hover:bg-red-900/70 border border-red-800/50 text-red-200 text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span>{isClearingCache ? "Limpando..." : "Limpar Cache Temporário"}</span>
                    </button>
                  </div>

                  {cacheClearSuccess && (
                    <div className="mt-2.5 p-2 rounded-lg bg-emerald-950/70 border border-emerald-800/60 text-emerald-300 text-xs flex items-center gap-2 animate-view-fade">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Cache limpo com sucesso! As próximas listas serão recarregadas sob demanda.</span>
                    </div>
                  )}
                </div>

                {/* Local dos Arquivos e Instalação (Armazenamento Portável) */}
                <div className="border-t border-[#1f2434] pt-5">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Folder className="w-4 h-4 text-[var(--accent-text)]" />
                    Local dos Arquivos & Armazenamento da Instalação
                  </h3>
                  <p className="text-xs text-[#8c91a4] mt-1">
                    Todos os dados do TetPlayer (banco SQLite, login salvo, estatísticas e músicas offline) ficam centralizados na pasta de instalação, permitindo controle total do espaço em disco.
                  </p>

                  <div className="mt-3 p-3.5 rounded-xl bg-[#141724] border border-[#202534] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white">Pasta de Armazenamento:</p>
                      <p className="text-xs font-mono text-[var(--accent-text)] mt-0.5 truncate select-all" title={appStoragePath || "Pasta da Instalação/data"}>
                        {appStoragePath || "Pasta da Instalação/data"}
                      </p>
                      <p className="text-[10px] text-[#8c91a4] mt-1">
                        Permanência garantida: seus dados e sessão de login nunca são deletados ao atualizar o aplicativo.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenStorageFolder}
                      className="px-3.5 py-2 rounded-xl bg-[var(--accent-subtle)] hover:opacity-90 border border-[var(--accent-border)] text-white text-xs font-semibold transition-opacity cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                      <span>Abrir Pasta de Dados</span>
                    </button>
                  </div>
                </div>

                {/* Ferramentas de Teste & Simulação Offline (Develop Only) */}
                {import.meta.env.DEV && (
                  <div className="border-t border-[#1f2434] pt-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <WifiOff className="w-4 h-4 text-amber-400" />
                          <span>Simulação de Conexão Offline</span>
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            DEVELOP ONLY
                          </span>
                        </h3>
                        <p className="text-xs text-[#8c91a4] mt-1 max-w-md">
                          Corta a conexão da aplicação com a internet para testar a reprodução offline de músicas baixadas, filtros de biblioteca e resiliência de cache sem desconectar seu computador. Atalho: <kbd className="px-1.5 py-0.5 rounded bg-black/40 text-amber-200 border border-white/10 font-mono text-[10px]">Ctrl+Alt+O</kbd>.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => NetworkService.toggleSimulatedOffline()}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
                          isSimulatedOffline
                            ? "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 shadow-lg shadow-amber-950/40"
                            : "bg-[#1e2334] hover:bg-[#282f46] text-white border border-[#2e364e]"
                        }`}
                      >
                        {isSimulatedOffline ? (
                          <>
                            <WifiOff className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                            <span>Restabelecer Conexão</span>
                          </>
                        ) : (
                          <>
                            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Cortar Conexão (Offline)</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* ABA 5: SOBRE & ATUALIZAÇÕES DO TETPLAYER (Item 4.10)           */}
            {/* ============================================================== */}
            {isTabVisible("about") && (
              <div className="space-y-5 flex flex-col items-center justify-center text-center py-2">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[var(--accent)] via-[var(--accent-hover)] to-[var(--accent-glow)] flex items-center justify-center shadow-[0_0_25px_var(--accent-glow)] ring-1 ring-white/10">
                  <Music2 className="w-8 h-8 text-white" />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xl font-extrabold text-white tracking-tight">TetPlayer</h3>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-text)] text-[10px] font-mono font-bold tracking-wider">
                      Desktop
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 font-mono text-xs text-white">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Versão Instalada: <strong>v{APP_VERSION}</strong></span>
                  </div>
                </div>

                {/* Card Reativo de Verificação e Auto-Update (Item 4.10 — Alinhado a --accent) */}
                <div className="w-full max-w-md p-4 rounded-2xl bg-[#141724] border border-[#202534] text-left">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
                      Atualizações do Sistema
                    </span>
                    {lastCheckedTime && (
                      <span className="text-[10px] text-[#71778c] font-mono">
                        Checado às {lastCheckedTime}
                      </span>
                    )}
                  </div>

                  {manualUpdateState === "idle" && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <p className="text-xs text-[#8c91a4] leading-relaxed">
                        Verifique lançamentos e novas compilações oficiais no GitHub.
                      </p>
                      <button
                        type="button"
                        onClick={handleManualCheckUpdates}
                        className="px-3.5 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 text-white text-xs font-semibold transition-opacity shadow-md shadow-[var(--accent-glow)]/30 flex items-center gap-2 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Verificar Atualizações Agora</span>
                      </button>
                    </div>
                  )}

                  {manualUpdateState === "checking" && (
                    <div className="flex items-center gap-3 py-2 text-xs text-[var(--accent-text)]">
                      <RefreshCw className="w-4 h-4 animate-spin text-[var(--accent)] shrink-0" />
                      <span>Verificando atualizações no GitHub...</span>
                    </div>
                  )}

                  {manualUpdateState === "upToDate" && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2 text-xs text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>✅ Você está usando a versão mais recente (v{APP_VERSION})</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleManualCheckUpdates}
                        className="text-xs text-[#8c91a4] hover:text-white underline cursor-pointer shrink-0"
                      >
                        Checar novamente
                      </button>
                    </div>
                  )}

                  {manualUpdateState === "error" && (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2 text-xs text-rose-400">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{manualUpdateError || "Falha ao verificar atualizações."}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleManualCheckUpdates}
                        className="text-xs text-white bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer shrink-0"
                      >
                        Tentar novamente
                      </button>
                    </div>
                  )}

                  {manualUpdateState === "available" && manualUpdateInfo && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>🚀 Nova versão v{manualUpdateInfo.latestVersion} disponível!</span>
                        </div>
                        {manualUpdateInfo.assetSize && (
                          <span className="text-[11px] font-mono text-zinc-400">
                            {formatBytes(manualUpdateInfo.assetSize)}
                          </span>
                        )}
                      </div>

                      {manualUpdateInfo.releaseNotes && (
                        <div className="bg-black/30 border border-white/5 rounded-lg p-2.5 text-[11px] text-zinc-300 max-h-20 overflow-y-auto">
                          {manualUpdateInfo.releaseNotes}
                        </div>
                      )}

                      {inAppProgress ? (
                        <div className="space-y-2 bg-black/40 border border-white/10 rounded-xl p-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-zinc-200">
                              {inAppProgress.status === "downloading" && "Baixando pacote oficial..."}
                              {inAppProgress.status === "installing" && "Instalando nova versão..."}
                              {inAppProgress.status === "ready" && "Pronto! Reiniciando o TetPlayer..."}
                              {inAppProgress.status === "error" && "Falha na atualização automática"}
                            </span>
                            <span className="font-mono text-[var(--accent-text)] font-bold">
                              {inAppProgress.percent}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="w-full h-full origin-left bg-[var(--accent)] transition-transform duration-300 ease-out will-change-transform"
                              style={{ transform: `scaleX(${Math.max(0, Math.min(1, inAppProgress.percent / 100))})` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                            <span>
                              {formatBytes(inAppProgress.downloadedBytes)}
                              {inAppProgress.totalBytes ? ` de ${formatBytes(inAppProgress.totalBytes)}` : ""}
                            </span>
                            {inAppProgress.status === "error" && (
                              <button
                                type="button"
                                onClick={() => downloadAndInstallUpdate(manualUpdateInfo)}
                                className="text-xs text-[var(--accent-text)] hover:underline"
                              >
                                Baixar pelo Navegador
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => openReleasePage(manualUpdateInfo.releaseUrl)}
                            className="text-xs text-zinc-400 hover:text-[var(--accent-text)] flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <span>Ver no GitHub</span>
                            <ExternalLink size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartUpdate(manualUpdateInfo)}
                            className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold transition-opacity shadow-lg shadow-[var(--accent-glow)]/30 flex items-center gap-2 cursor-pointer"
                          >
                            <Download size={14} />
                            <span>Atualizar Agora</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#8c91a4] max-w-sm leading-relaxed">
                  Reprodutor de música desktop de alta fidelidade desenvolvido com <strong>Tauri v2 (Rust)</strong>,{" "}
                  <strong>React 19</strong> e <strong>Tailwind CSS v4</strong>.
                </p>
              </div>
            )}
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 inset-x-0 h-11 bg-gradient-to-t from-[#0d0f17] via-[#0d0f17]/85 to-transparent"
            />
          </div>
        </div>

        {/* Rodapé com versão instalada e botão de fechar */}
        <div className="h-12 px-6 border-t border-[#1f2434] bg-[#0c0e15] flex items-center justify-between shrink-0 text-xs text-[#71778c]">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-text)] border border-[var(--accent-border)] font-medium">
              TetPlayer v{APP_VERSION}
            </span>
            <span className="hidden sm:inline">
              • Pressione <kbd className="px-1.5 py-0.5 rounded bg-[#1a1e2d] text-white font-mono text-[10px]">Esc</kbd> para fechar
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!isInAppUpdating) requestClose();
            }}
            disabled={isInAppUpdating}
            className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
