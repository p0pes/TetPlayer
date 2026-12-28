import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Download,
  Copy,
  Check,
  X,
  Loader2,
  Share2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  BarChart3,
} from "lucide-react";
import { PlaybackStats } from "../../types";
import { SettingsService, THEME_PALETTES } from "../../services/settings";
import { APP_VERSION } from "../../services/updater";
import { useFocusTrap } from "../../hooks/useFocusTrap";

export type StatsShareMode = "summary" | "wrapped";

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (!text) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = `${text.slice(0, mid)}...`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return `${text.slice(0, Math.max(1, low))}...`;
}

function formatPlayCountUnit(count: number): string {
  return `${count} ${count === 1 ? "vez" : "vezes"}`;
}

interface StatsShareModalProps {
  stats: PlaybackStats;
  timeframe: number | null;
  isOpen: boolean;
  initialMode?: StatsShareMode;
  onClose: () => void;
}

export function StatsShareModal({
  stats,
  timeframe,
  isOpen,
  initialMode = "summary",
  onClose,
}: StatsShareModalProps) {
  const [shareMode, setShareMode] = useState<StatsShareMode>(initialMode);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const objectUrlRef = useRef<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const modalCardRef = useRef<HTMLDivElement>(null);

  useFocusTrap(isOpen, modalCardRef);

  useEffect(() => {
    if (isOpen) {
      setShareMode(initialMode);
    }
  }, [isOpen, initialMode]);

  const revokeCurrentObjectUrl = () => {
    if (objectUrlRef.current) {
      try {
        URL.revokeObjectURL(objectUrlRef.current);
      } catch {
        // ignore
      }
      objectUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokeCurrentObjectUrl();
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (downloadTimerRef.current !== null) window.clearTimeout(downloadTimerRef.current);
    };
  }, []);

  const timeframeLabel =
    timeframe === 7
      ? "Últimos 7 dias"
      : timeframe === 30
        ? "Últimos 30 dias"
        : "Histórico Completo";

  const periodTitle =
    shareMode === "wrapped"
      ? "Retrospectiva Musical"
      : timeframe === 7
        ? "Resumo Semanal"
        : timeframe === 30
          ? "Resumo Mensal"
          : "Histórico Completo";

  const periodBadgeText =
    shareMode === "wrapped"
      ? "RETROSPECTIVA & CONQUISTAS"
      : timeframe === 7
        ? "RESUMO SEMANAL"
        : timeframe === 30
          ? "RESUMO MENSAL"
          : "HISTÓRICO COMPLETO";

  const periodFileSlug =
    shareMode === "wrapped"
      ? timeframe === 7
        ? "retrospectiva-7d"
        : timeframe === 30
          ? "retrospectiva-30d"
          : "retrospectiva-completa"
      : timeframe === 7
        ? "resumo-semanal-7d"
        : timeframe === 30
          ? "resumo-mensal-30d"
          : "resumo-historico-completo";

  function formatDuration(seconds: number): string {
    if (!seconds || seconds <= 0) return "0 min";
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}m` : ""}`;
    }
    return `${mins} min`;
  }

  useEffect(() => {
    if (!isOpen) {
      revokeCurrentObjectUrl();
      setImageBlob(null);
      setImageUrl(null);
      setIsGenerating(false);
      setRenderError(null);
      setCopied(false);
      setDownloaded(false);
      return;
    }

    let cancelled = false;
    generateCard(() => cancelled, shareMode);

    return () => {
      cancelled = true;
      revokeCurrentObjectUrl();
    };
  }, [isOpen, stats, timeframe, shareMode, retryCount]);

  // Fechar com a tecla Escape isolando de handlers inferiores
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  async function generateCard(isCancelled: () => boolean, mode: StatsShareMode) {
    setIsGenerating(true);
    setRenderError(null);
    try {
      const activeThemeKey = SettingsService.getSetting("accentTheme") || "ruby";
      const fallbackTheme = THEME_PALETTES[activeThemeKey] || THEME_PALETTES.ruby;
      const computedRoot = getComputedStyle(document.documentElement);
      const cssVar = (name: string, fallback: string) =>
        computedRoot.getPropertyValue(name).trim() || fallback;

      const theme = {
        primary: cssVar("--accent", fallbackTheme.primary),
        text: cssVar("--accent-text", fallbackTheme.text),
        glow: cssVar("--accent-glow", fallbackTheme.glow),
        subtle: cssVar("--accent-subtle", fallbackTheme.subtle),
        border: cssVar("--accent-border", fallbackTheme.border),
      };

      const width = 1200;
      const height = 675;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        if (!isCancelled()) {
          setRenderError("Não foi possível inicializar o renderizador de imagem.");
          setIsGenerating(false);
        }
        return;
      }

      // 1. Fundo escuro Obsidian
      ctx.fillStyle = "#0b0c10";
      ctx.fillRect(0, 0, width, height);

      // 2. Aurora Glows com o tema ativo
      const gradTL = ctx.createRadialGradient(160, 140, 20, 160, 140, 480);
      gradTL.addColorStop(0, theme.glow.replace("0.85", "0.38"));
      gradTL.addColorStop(0.6, theme.subtle);
      gradTL.addColorStop(1, "rgba(11, 12, 16, 0)");
      ctx.fillStyle = gradTL;
      ctx.fillRect(0, 0, width, height);

      const gradBR = ctx.createRadialGradient(1040, 520, 20, 1040, 520, 420);
      gradBR.addColorStop(0, theme.glow.replace("0.85", "0.28"));
      gradBR.addColorStop(0.7, theme.subtle);
      gradBR.addColorStop(1, "rgba(11, 12, 16, 0)");
      ctx.fillStyle = gradBR;
      ctx.fillRect(0, 0, width, height);

      // 3. Moldura Exterior com Vidro Escuro
      const pad = 32;
      const wInner = width - pad * 2;
      const hInner = height - pad * 2;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(pad, pad, wInner, hInner, 24);
      ctx.stroke();

      // 4. Header: Badge dinâmico conforme modo/período selecionado
      ctx.font = "bold 12px Inter, system-ui, sans-serif";
      const badgeWidth = Math.max(175, Math.ceil(ctx.measureText(periodBadgeText).width) + 28);
      ctx.fillStyle = theme.subtle;
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(64, 60, badgeWidth, 30, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = theme.text;
      ctx.fillText(periodBadgeText, 78, 80);

      // Logotipo TetPlayer no canto direito
      ctx.fillStyle = theme.primary;
      ctx.font = "bold 22px Inter, system-ui, sans-serif";
      ctx.fillText("TetPlayer", 1020, 82);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px Inter, system-ui, sans-serif";
      ctx.fillText("•", 1120, 82);

      // Título Principal & Subtítulo
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 34px Inter, system-ui, sans-serif";
      ctx.fillText(
        mode === "wrapped" ? "Minha Retrospectiva Musical" : "Meu Resumo Musical",
        64,
        130
      );

      ctx.fillStyle = "#94a3b8";
      ctx.font = "14px Inter, system-ui, sans-serif";
      ctx.fillText(
        `Período: ${timeframeLabel} • Ouvido no TetPlayer Desktop v${APP_VERSION}`,
        64,
        158
      );

      if (mode === "wrapped") {
        // Modo 6.9: Retrospectiva & Conquistas Locais
        const favPeriodLabel = stats.favorite_period?.label || "Noite";
        const favPeriodRange = stats.favorite_period?.range_label || "18h – 00h";
        const bestStreak = Math.max(
          stats.longest_streak_days || 0,
          stats.current_streak_days || 0,
          stats.active_days ? 1 : 0
        );

        const wrappedMetrics = [
          {
            label: "Horário Favorito",
            val: favPeriodLabel,
            sub: favPeriodRange,
            color: "#ffffff",
          },
          {
            label: "Sequência Sonora",
            val: `${bestStreak} ${bestStreak === 1 ? "dia" : "dias"}`,
            sub: `${stats.active_days || 1} ${(stats.active_days || 1) === 1 ? "dia ativo" : "dias ativos"}`,
            color: theme.text,
          },
          {
            label: "Tempo & Reproduções",
            val: formatDuration(stats.total_time_seconds),
            sub: formatPlayCountUnit(stats.total_plays),
            color: "#ffffff",
          },
        ];

        const cardW = 340;
        const cardH = 104;
        const cardY = 186;

        wrappedMetrics.forEach((m, i) => {
          const cX = 64 + i * (cardW + 28);
          ctx.fillStyle = "rgba(18, 21, 32, 0.85)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(cX, cardY, cardW, cardH, 16);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#8c91a4";
          ctx.font = "bold 11px Inter, system-ui, sans-serif";
          ctx.fillText(m.label.toUpperCase(), cX + 20, cardY + 28);

          ctx.fillStyle = m.color;
          ctx.font = "bold 26px Inter, system-ui, sans-serif";
          ctx.fillText(truncateCanvasText(ctx, m.val, cardW - 40), cX + 20, cardY + 62);

          ctx.fillStyle = "#94a3b8";
          ctx.font = "12px Inter, system-ui, sans-serif";
          ctx.fillText(truncateCanvasText(ctx, m.sub, cardW - 40), cX + 20, cardY + 86);
        });

        // Coluna Esquerda: Destaques & Descoberta do Período
        const colY = 314;
        const colW = 524;
        const colH = 297;

        ctx.fillStyle = "rgba(16, 18, 28, 0.65)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(64, colY, colW, colH, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.font = "bold 13px Inter, system-ui, sans-serif";
        ctx.fillText("DESTAQUES DO PERÍODO", 84, colY + 34);

        const topArtist = stats.top_artists[0];
        const topTrack = stats.top_tracks[0];
        const discovery = stats.period_discovery || topTrack;

        const spotlightRows = [
          {
            tag: "ARTISTA #1",
            title: topArtist ? topArtist.artist : "—",
            right: topArtist ? formatPlayCountUnit(topArtist.play_count) : "",
          },
          {
            tag: "NO REPEAT",
            title: topTrack ? `${topTrack.title} — ${topTrack.artist}` : "—",
            right: topTrack ? formatPlayCountUnit(topTrack.play_count) : "",
          },
          {
            tag: "DESCOBERTA",
            title: discovery ? `${discovery.title} — ${discovery.artist}` : "—",
            right: discovery ? formatPlayCountUnit(discovery.play_count) : "",
          },
        ];

        spotlightRows.forEach((item, idx) => {
          const rowY = colY + 54 + idx * 74;
          ctx.fillStyle = "rgba(24, 28, 42, 0.72)";
          ctx.beginPath();
          ctx.roundRect(84, rowY, colW - 40, 62, 12);
          ctx.fill();

          ctx.fillStyle = theme.text;
          ctx.font = "bold 10px Inter, system-ui, sans-serif";
          ctx.fillText(item.tag, 102, rowY + 22);

          ctx.fillStyle = "#cbd5e1";
          ctx.font = "bold 12px Inter, system-ui, sans-serif";
          const rWidth = ctx.measureText(item.right).width;
          const rEdge = 84 + colW - 56;
          if (item.right) {
            ctx.fillText(item.right, rEdge - rWidth, rowY + 22);
          }

          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 14px Inter, system-ui, sans-serif";
          ctx.fillText(
            truncateCanvasText(ctx, item.title, colW - 76),
            102,
            rowY + 46
          );
        });

        // Coluna Direita: Conquistas Desbloqueadas
        const colX2 = 612;
        ctx.fillStyle = "rgba(16, 18, 28, 0.65)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(colX2, colY, colW, colH, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.font = "bold 13px Inter, system-ui, sans-serif";
        ctx.fillText("CONQUISTAS DESBLOQUEADAS", colX2 + 20, colY + 34);

        const milestones = (stats.milestones && stats.milestones.length > 0
          ? stats.milestones
          : [
              {
                id: "listener",
                title: "Ouvinte Ativo",
                subtitle: `${formatPlayCountUnit(stats.total_plays)} registradas localmente`,
                badge: `${stats.total_plays}`,
                kind: "time",
              },
            ]
        ).slice(0, 3);

        milestones.forEach((m, idx) => {
          const rowY = colY + 54 + idx * 74;
          ctx.fillStyle = "rgba(24, 28, 42, 0.72)";
          ctx.beginPath();
          ctx.roundRect(colX2 + 20, rowY, colW - 40, 62, 12);
          ctx.fill();

          ctx.fillStyle = theme.text;
          ctx.font = "bold 12px Inter, system-ui, sans-serif";
          const bWidth = ctx.measureText(m.badge).width;
          const bEdge = colX2 + colW - 36;
          ctx.fillText(m.badge, bEdge - bWidth, rowY + 25);

          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 14px Inter, system-ui, sans-serif";
          ctx.fillText(
            truncateCanvasText(ctx, m.title, Math.max(140, bEdge - bWidth - (colX2 + 38) - 14)),
            colX2 + 38,
            rowY + 25
          );

          ctx.fillStyle = "#8c91a4";
          ctx.font = "12px Inter, system-ui, sans-serif";
          ctx.fillText(
            truncateCanvasText(ctx, m.subtitle, colW - 76),
            colX2 + 38,
            rowY + 46
          );
        });
      } else {
        // Modo Padrão: Resumo Musical (Unidade padronizada "N vezes" / "1 vez" nas duas colunas — #04)
        const metrics = [
          { label: "Músicas Reproduzidas", val: String(stats.total_plays), color: "#ffffff" },
          {
            label: "Tempo Total Ouvido",
            val: formatDuration(stats.total_time_seconds),
            color: theme.text,
          },
          { label: "Artistas Distintos", val: String(stats.unique_artists), color: "#ffffff" },
        ];

        const cardW = 340;
        const cardH = 88;
        const cardY = 186;

        metrics.forEach((m, i) => {
          const cX = 64 + i * (cardW + 28);
          ctx.fillStyle = "rgba(18, 21, 32, 0.85)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(cX, cardY, cardW, cardH, 16);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#8c91a4";
          ctx.font = "12px Inter, system-ui, sans-serif";
          ctx.fillText(m.label.toUpperCase(), cX + 20, cardY + 30);

          ctx.fillStyle = m.color;
          ctx.font = "bold 28px Inter, system-ui, sans-serif";
          ctx.fillText(m.val, cX + 20, cardY + 66);
        });

        const colY = 300;
        const colW = 524;
        const colH = 265;

        // Coluna Esquerda: Top Artistas
        ctx.fillStyle = "rgba(16, 18, 28, 0.65)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(64, colY, colW, colH, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.font = "bold 13px Inter, system-ui, sans-serif";
        ctx.fillText("TOP ARTISTAS MAIS OUVIDOS", 84, colY + 34);

        const topArtists = stats.top_artists.slice(0, 3);
        topArtists.forEach((a, i) => {
          const rowY = colY + 54 + i * 62;
          ctx.fillStyle = "rgba(24, 28, 42, 0.7)";
          ctx.beginPath();
          ctx.roundRect(84, rowY, colW - 40, 50, 12);
          ctx.fill();

          const medalColor = i === 0 ? "#f59e0b" : i === 1 ? "#e2e8f0" : "#d97706";
          ctx.fillStyle = medalColor;
          ctx.font = "bold 15px Inter, system-ui, sans-serif";
          ctx.fillText(`#${i + 1}`, 104, rowY + 31);

          const playsLabel = formatPlayCountUnit(a.play_count);
          ctx.fillStyle = theme.text;
          ctx.font = "bold 13px Inter, system-ui, sans-serif";
          const playsWidth = ctx.measureText(playsLabel).width;
          const playsRightEdge = 84 + colW - 56;
          ctx.fillText(playsLabel, playsRightEdge - playsWidth, rowY + 31);

          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 15px Inter, system-ui, sans-serif";
          const maxArtistWidth = Math.max(120, playsRightEdge - playsWidth - 142 - 14);
          const truncatedArtist = truncateCanvasText(ctx, a.artist, maxArtistWidth);
          ctx.fillText(truncatedArtist, 142, rowY + 31);
        });

        // Coluna Direita: Top Músicas (Unidade padronizada "N vezes" / "1 vez")
        const colX2 = 612;
        ctx.fillStyle = "rgba(16, 18, 28, 0.65)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.beginPath();
        ctx.roundRect(colX2, colY, colW, colH, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = theme.primary;
        ctx.font = "bold 13px Inter, system-ui, sans-serif";
        ctx.fillText("TOP MÚSICAS MAIS TOCADAS", colX2 + 20, colY + 34);

        const topTracks = stats.top_tracks.slice(0, 3);
        topTracks.forEach((t, i) => {
          const rowY = colY + 54 + i * 62;
          ctx.fillStyle = "rgba(24, 28, 42, 0.7)";
          ctx.beginPath();
          ctx.roundRect(colX2 + 20, rowY, colW - 40, 50, 12);
          ctx.fill();

          ctx.fillStyle = "#71778c";
          ctx.font = "bold 14px Inter, system-ui, sans-serif";
          ctx.fillText(`#${i + 1}`, colX2 + 36, rowY + 31);

          const countLabel = formatPlayCountUnit(t.play_count);
          ctx.fillStyle = theme.text;
          ctx.font = "bold 13px Inter, system-ui, sans-serif";
          const countWidth = ctx.measureText(countLabel).width;
          const countRightEdge = colX2 + colW - 36;
          ctx.fillText(countLabel, countRightEdge - countWidth, rowY + 31);

          const maxTrackTextWidth = Math.max(
            120,
            countRightEdge - countWidth - (colX2 + 74) - 14
          );
          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 14px Inter, system-ui, sans-serif";
          const truncatedTitle = truncateCanvasText(ctx, t.title, maxTrackTextWidth);
          ctx.fillText(truncatedTitle, colX2 + 74, rowY + 23);

          ctx.fillStyle = "#8c91a4";
          ctx.font = "12px Inter, system-ui, sans-serif";
          const truncatedSub = truncateCanvasText(ctx, t.artist, maxTrackTextWidth);
          ctx.fillText(truncatedSub, colX2 + 74, rowY + 41);
        });
      }

      canvas.toBlob((blob) => {
        if (isCancelled()) return;
        if (blob) {
          revokeCurrentObjectUrl();
          const url = URL.createObjectURL(blob);
          objectUrlRef.current = url;
          setImageBlob(blob);
          setImageUrl(url);
        } else {
          setRenderError("Não foi possível exportar a imagem PNG do cartão.");
        }
        setIsGenerating(false);
      }, "image/png");
    } catch (err) {
      console.error("Falha ao gerar cartão de estatísticas:", err);
      if (!isCancelled()) {
        setRenderError("Erro inesperado ao gerar o cartão de estatísticas.");
        setIsGenerating(false);
      }
    }
  }

  async function handleCopy() {
    if (!imageBlob) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "image/png": imageBlob,
        }),
      ]);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.warn("Falha ao copiar imagem para clipboard nativo:", err);
    }
  }

  function handleDownload() {
    if (!imageUrl) return;
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = `${periodFileSlug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setDownloaded(true);
    if (downloadTimerRef.current !== null) window.clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = window.setTimeout(() => setDownloaded(false), 2500);
  }

  if (!isOpen) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-share-modal-title"
      data-testid="stats-share-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#05060b]/86 backdrop-blur-xs animate-backdrop-in select-none"
    >
      <div
        ref={modalCardRef}
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0f111a] border border-[#23283a] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 animate-modal-in text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Modal + Alternador de Cartão (Resumo vs Retrospectiva 6.9) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#1f2436]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-text)] shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="stats-share-modal-title" className="text-base sm:text-lg font-bold truncate">
                Compartilhar {periodTitle}
              </h2>
              <p className="text-xs text-[#8c91a4]">
                Imagem em alta resolução pronta para redes sociais e Discord
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Estilo do cartão para compartilhar"
              className="inline-flex items-center p-1 rounded-xl bg-[#151826] border border-[#252b3f]"
            >
              <button
                type="button"
                aria-pressed={shareMode === "summary"}
                onClick={() => setShareMode("summary")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  shareMode === "summary"
                    ? "bg-[var(--accent)] text-white"
                    : "text-[#8c91a4] hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Resumo</span>
              </button>
              <button
                type="button"
                aria-pressed={shareMode === "wrapped"}
                onClick={() => setShareMode("wrapped")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  shareMode === "wrapped"
                    ? "bg-[var(--accent)] text-white"
                    : "text-[#8c91a4] hover:text-white"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Retrospectiva</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela de compartilhamento"
              className="p-1.5 rounded-xl text-[#71778c] hover:text-white hover:bg-[#1a1e2d] transition-colors cursor-pointer"
              title="Fechar (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Pré-visualização do Cartão */}
        <div className="rounded-2xl overflow-hidden border border-[#232738] bg-[#0b0c10] shadow-xl flex items-center justify-center min-h-[240px]">
          {renderError ? (
            <div className="flex flex-col items-center gap-3 text-center p-6 animate-view-fade">
              <AlertCircle className="w-8 h-8 text-rose-400" />
              <p className="text-sm font-semibold text-white">Falha ao gerar cartão</p>
              <p className="text-xs text-[#8c91a4] max-w-sm">{renderError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : isGenerating || !imageUrl ? (
            <div className="flex flex-col items-center gap-3 text-[#71778c] py-12">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              <p className="text-sm font-medium">Renderizando cartão em alta definição...</p>
            </div>
          ) : (
            <img
              src={imageUrl}
              alt={`Cartão de ${periodTitle}`}
              className="w-full h-auto object-contain max-h-[380px] select-none"
            />
          )}
        </div>

        {/* Ações de Download e Cópia */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#71778c]">
            {timeframeLabel} • Resolução 1200×675 PNG
          </span>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleCopy}
              disabled={isGenerating || !imageBlob}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50 ${
                copied
                  ? "bg-emerald-600 text-white shadow-lg shadow-emerald-950/60"
                  : "bg-[#1a1e2e] hover:bg-[#252b40] text-white border border-[#2d344d]"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#8c91a4]" />
                  <span>Copiar Imagem</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isGenerating || !imageUrl}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs transition-opacity shadow-lg cursor-pointer disabled:opacity-50 ${
                downloaded
                  ? "bg-emerald-600 text-white shadow-emerald-950/60"
                  : "bg-[var(--accent)] hover:opacity-90 text-white shadow-[var(--accent-glow)]/30"
              }`}
            >
              {downloaded ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>Download Concluído!</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-white" />
                  <span>Baixar PNG</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
