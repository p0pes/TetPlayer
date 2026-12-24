import { useEffect, useState } from "react";
import {
  Smartphone,
  Monitor,
  Wifi,
  Copy,
  Check,
  RefreshCw,
  X,
  AlertCircle,
  Loader2,
  QrCode,
} from "lucide-react";
import { useModalAnimation } from "../../hooks/useModalAnimation";
import { MobileHubInfo, MobileHubService, OutputRoute } from "../../services/mobileHub";

interface MobileHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  hubInfo: MobileHubInfo | null;
  outputRoute: OutputRoute;
  onSelectOutputRoute: (route: OutputRoute) => void;
  onHubInfoUpdated: (info: MobileHubInfo) => void;
}

export function MobileHubModal({
  isOpen,
  onClose,
  hubInfo,
  outputRoute,
  onSelectOutputRoute,
  onHubInfoUpdated,
}: MobileHubModalProps) {
  const { shouldRender, requestClose, backdropClassName, modalClassName } =
    useModalAnimation(isOpen, onClose);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<"token" | "ip" | null>(null);
  const [isRotating, setIsRotating] = useState(false);

  const fetchLatestHubInfo = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const info = await MobileHubService.getHubInfo();
      if (info) {
        onHubInfoUpdated(info);
      } else {
        setErrorMsg("Servidor Mobile Hub indisponível neste ambiente.");
      }
    } catch {
      setErrorMsg("Não foi possível consultar o servidor local do TetPlayer Hub.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchLatestHubInfo();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        requestClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, requestClose]);

  if (!shouldRender) return null;

  const handleCopy = (text: string, field: "token" | "ip") => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedField(field);
        setTimeout(() => setCopiedField(null), 1800);
      })
      .catch(() => {});
  };

  const handleRotateToken = async () => {
    if (isRotating) return;
    setIsRotating(true);
    try {
      const updated = await MobileHubService.regeneratePairingToken();
      if (updated) {
        onHubInfoUpdated(updated);
      }
    } catch {
      setErrorMsg("Falha ao gerar um novo código de pareamento.");
    } finally {
      setIsRotating(false);
    }
  };

  const connectedCount = hubInfo?.connectedClients.length ?? 0;

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 ${backdropClassName}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Conexão com TetPlayer Mobile"
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#12141c] border border-white/10 shadow-2xl p-5 sm:p-6 text-[#e0e2ec] ${modalClassName}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-text)]">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">TetPlayer Mobile Hub</h2>
              <p className="text-xs text-[#8c91a4]">
                Transmita o áudio via Wi-Fi para seu celular e fone Bluetooth
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Fechar modal Mobile Hub"
            className="p-2 rounded-xl text-[#8c91a4] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Seletor de Saída de Áudio (PC <-> Celular) */}
        <div className="mt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8c91a4] mb-2">
            Rota de Saída de Áudio
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSelectOutputRoute("LOCAL_PC")}
              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                outputRoute === "LOCAL_PC"
                  ? "bg-[var(--accent-subtle)] border-[var(--accent-border)] text-white"
                  : "bg-[#171a24] border-white/[0.06] text-[#8c91a4] hover:text-white hover:border-white/15"
              }`}
            >
              <Monitor className="w-4 h-4 shrink-0 text-[var(--accent-text)]" />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">Neste PC</p>
                <p className="text-[10px] text-[#8c91a4] truncate">Caixas / Fone local</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectOutputRoute("MOBILE_PHONE")}
              disabled={connectedCount === 0 && outputRoute !== "MOBILE_PHONE"}
              title={
                connectedCount === 0
                  ? "Conecte o app TetPlayer no seu celular primeiro"
                  : "Redirecionar áudio para o celular conectado"
              }
              className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                outputRoute === "MOBILE_PHONE"
                  ? "bg-emerald-500/15 border-emerald-500/40 text-white"
                  : "bg-[#171a24] border-white/[0.06] text-[#8c91a4] hover:text-white hover:border-white/15"
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0 text-emerald-400" />
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">No Celular</p>
                <p className="text-[10px] text-[#8c91a4] truncate">
                  {connectedCount > 0 ? "Wi-Fi → Bluetooth" : "Aguardando celular"}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* Conteúdo Principal: Loading / Error / Hub Info */}
        {isLoading && !hubInfo ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#8c91a4]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
            <p className="text-xs">Inicializando servidor local...</p>
          </div>
        ) : errorMsg && !hubInfo ? (
          <div className="my-5 p-4 rounded-xl bg-red-500/10 border border-red-500/25 flex flex-col items-center text-center gap-2.5">
            <AlertCircle className="w-6 h-6 text-red-400" />
            <p className="text-xs text-red-200">{errorMsg}</p>
            <button
              type="button"
              onClick={fetchLatestHubInfo}
              className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        ) : hubInfo ? (
          <div className="mt-4 space-y-4">
            {/* QR Code + Dados de Conexão */}
            <div className="grid grid-cols-1 sm:grid-cols-[156px_1fr] gap-4 p-4 rounded-xl bg-[#171a24] border border-white/[0.06] items-center">
              <div className="mx-auto w-[148px] h-[148px] rounded-xl bg-[#0b0c10] border border-white/10 p-3 flex items-center justify-center">
                {hubInfo.qrSvg ? (
                  <div
                    className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                    dangerouslySetInnerHTML={{ __html: hubInfo.qrSvg }}
                  />
                ) : (
                  <QrCode className="w-10 h-10 text-[#555a6d]" />
                )}
              </div>

              <div className="space-y-3 min-w-0">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-[#8c91a4]">Código de Pareamento</span>
                    <button
                      type="button"
                      onClick={handleRotateToken}
                      disabled={isRotating}
                      title="Gerar novo código e desconectar sessões antigas"
                      className="inline-flex items-center gap-1 text-[11px] text-[#8c91a4] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRotating ? "animate-spin" : ""}`} />
                      Novo código
                    </button>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0b0c10] border border-white/[0.08]">
                    <span className="font-mono text-lg font-bold tracking-[0.28em] text-white">
                      {hubInfo.pairingToken}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(hubInfo.pairingToken, "token")}
                      className="p-1.5 rounded-md text-[#8c91a4] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                      title="Copiar código"
                    >
                      {copiedField === "token" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-[11px] text-[#8c91a4]">
                    Endereço na Rede Local ({hubInfo.hostName})
                  </span>
                  <div className="mt-1 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0b0c10] border border-white/[0.08]">
                    <span className="font-mono text-xs text-[#e0e2ec] truncate">
                      {hubInfo.primaryIp}:{hubInfo.port}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(`${hubInfo.primaryIp}:${hubInfo.port}`, "ip")}
                      className="p-1 rounded-md text-[#8c91a4] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                      title="Copiar IP e porta"
                    >
                      {copiedField === "ip" ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Dispositivos Conectados */}
            <div className="rounded-xl bg-[#171a24] border border-white/[0.06] p-3.5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-white flex items-center gap-2">
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  Dispositivos Conectados ({connectedCount})
                </span>
                <span className="text-[11px] text-emerald-400 font-medium">
                  {hubInfo.running ? "Hub Ativo (mDNS + WS)" : "Offline"}
                </span>
              </div>

              {connectedCount === 0 ? (
                <p className="text-xs text-[#8c91a4] py-2">
                  Abra o app <strong className="text-white">TetPlayer Mobile</strong> no celular na
                  mesma rede Wi-Fi: este PC aparecerá automaticamente (ou digite o IP e o código
                  acima).
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {hubInfo.connectedClients.map((client) => (
                    <li
                      key={client.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#0b0c10] border border-emerald-500/25"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                        <span className="text-xs font-medium text-white truncate">
                          {client.deviceName}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#8c91a4] shrink-0">
                        {client.remoteIp}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
