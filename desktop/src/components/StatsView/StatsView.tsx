import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  BarChart3,
  Flame,
  Clock,
  Music,
  Users,
  Play,
  Trash2,
  Loader2,
  Sparkles,
  Share2,
  AlertCircle,
  RefreshCw,
  Award,
  Sun,
  Sunset,
  Moon,
  Compass,
  ChevronLeft,
  ChevronRight,
  CalendarCheck2,
  Repeat,
} from "lucide-react";
import { ListeningMilestone, PlaybackStats, Track } from "../../types";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import { humanizeApiError } from "../../utils/errors";
import { StatsShareModal, StatsShareMode } from "./StatsShareModal";
import { ConfirmDeleteModal } from "../Modals/ConfirmDeleteModal";

interface StatsViewProps {
  onPlayTrack: (track: Track, queue?: Track[], index?: number) => void;
}

function PeriodIcon({ periodId }: { periodId?: string }) {
  switch (periodId) {
    case "morning":
      return <Sun className="w-5 h-5 text-[var(--accent-text)]" />;
    case "afternoon":
      return <Sunset className="w-5 h-5 text-[var(--accent-text)]" />;
    case "dawn":
      return <Moon className="w-5 h-5 text-[var(--accent-text)]" />;
    default:
      return <Moon className="w-5 h-5 text-[var(--accent-text)]" />;
  }
}

function MilestoneIcon({ kind }: { kind: ListeningMilestone["kind"] }) {
  switch (kind) {
    case "fan":
    case "artist_fan":
      return <Award className="w-4 h-4 text-[var(--accent-text)]" />;
    case "repeat":
    case "track_obsession":
      return <Repeat className="w-4 h-4 text-[var(--accent-text)]" />;
    case "streak":
      return <Flame className="w-4 h-4 text-[var(--accent-text)]" />;
    case "explorer":
      return <Compass className="w-4 h-4 text-[var(--accent-text)]" />;
    default:
      return <Clock className="w-4 h-4 text-[var(--accent-text)]" />;
  }
}

export const StatsView = React.memo(function StatsView({ onPlayTrack }: StatsViewProps) {
  const [timeframe, setTimeframe] = useState<number | null>(30); // 7, 30, null (tudo)
  const [stats, setStats] = useState<PlaybackStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareModalMode, setShareModalMode] = useState<StatsShareMode>("summary");
  const [isConfirmClearOpen, setIsConfirmClearOpen] = useState(false);
  const [wrappedSlide, setWrappedSlide] = useState(0);
  const statsRequestIdRef = useRef(0);

  const loadStats = useCallback(async (targetTimeframe: number | null) => {
    const requestId = ++statsRequestIdRef.current;
    setIsLoading(true);
    setStatsError(null);
    try {
      const data = await invoke<PlaybackStats>("get_playback_stats", {
        timeframeDays: targetTimeframe,
      });
      if (statsRequestIdRef.current !== requestId) return;
      setStats(data);
      setWrappedSlide(0);
    } catch (err) {
      if (statsRequestIdRef.current !== requestId) return;
      console.error("Erro ao carregar estatísticas:", err);
      setStatsError(humanizeApiError(err, "Não foi possível carregar suas estatísticas locais."));
    } finally {
      if (statsRequestIdRef.current === requestId) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadStats(timeframe);
    return () => {
      statsRequestIdRef.current++;
    };
  }, [timeframe, loadStats]);

  async function handleConfirmClearStats() {
    await invoke("clear_playback_stats");
    await loadStats(timeframe);
  }

  const timeframeLabel =
    timeframe === 7 ? "Resumo Semanal" : timeframe === 30 ? "Resumo Mensal" : "Histórico Completo";

  function formatDurationTotal(seconds: number): string {
    if (!seconds || seconds <= 0) return "0 min";
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h${mins > 0 ? ` ${mins}m` : ""}`;
    }
    return `${mins} min`;
  }

  const openShareModal = useCallback((mode: StatsShareMode) => {
    setShareModalMode(mode);
    setIsShareModalOpen(true);
  }, []);

  // Construção dos Stories da Retrospectiva Local (Item 6.9)
  const wrappedStories = useMemo(() => {
    if (!stats || stats.total_plays === 0) return [];
    const slides: Array<{
      id: string;
      eyebrow: string;
      title: string;
      highlight: string;
      description: string;
      icon: React.ReactNode;
      discoveryTrack?: Track;
    }> = [];

    if (stats.favorite_period) {
      slides.push({
        id: "period",
        eyebrow: "Horário Favorito",
        title: `Sua trilha brilha na ${stats.favorite_period.label.toLowerCase()}`,
        highlight: `${stats.favorite_period.label} (${stats.favorite_period.range_label})`,
        description: `${stats.favorite_period.share_percent}% das suas reproduções (${stats.favorite_period.play_count} ${stats.favorite_period.play_count === 1 ? "música" : "músicas"}) aconteceram nessa faixa do dia.`,
        icon: <PeriodIcon periodId={stats.favorite_period.id} />,
      });
    }

    const longestStreak = stats.longest_streak_days ?? 0;
    const currentStreak = stats.current_streak_days ?? 0;
    const activeDays = stats.active_days ?? 0;
    if (longestStreak > 0 || activeDays > 0) {
      const best = Math.max(longestStreak, currentStreak, 1);
      slides.push({
        id: "streak",
        eyebrow: "Constância Musical",
        title:
          currentStreak >= 2
            ? `${currentStreak} dias seguidos ouvindo música`
            : `Sequência máxima de ${best} ${best === 1 ? "dia" : "dias"}`,
        highlight: `${activeDays || 1} ${(activeDays || 1) === 1 ? "dia ativo" : "dias ativos"} no período`,
        description:
          currentStreak >= 2
            ? `Sua sequência atual está ativa! Recorde no período: ${best} dias consecutivos.`
            : `Você ouviu ${formatDurationTotal(stats.total_time_seconds)} distribuídos em ${activeDays || 1} ${(activeDays || 1) === 1 ? "dia" : "dias"}.`,
        icon: <CalendarCheck2 className="w-5 h-5 text-[var(--accent-text)]" />,
      });
    }

    if (stats.period_discovery) {
      const d = stats.period_discovery;
      slides.push({
        id: "discovery",
        eyebrow: "Descoberta do Período",
        title: d.title,
        highlight: d.artist,
        description: `Estreou na sua rotação neste período e já tocou ${d.play_count} ${d.play_count === 1 ? "vez" : "vezes"}.`,
        icon: <Compass className="w-5 h-5 text-[var(--accent-text)]" />,
        discoveryTrack: {
          id: d.track_id,
          title: d.title,
          artist: d.artist,
          album: d.album,
          artwork_url: d.artwork_url,
        },
      });
    }

    if (stats.top_artists[0]) {
      const topA = stats.top_artists[0];
      const topT = stats.top_tracks[0];
      slides.push({
        id: "obsession",
        eyebrow: "Obsessão Sonora #1",
        title: topA.artist,
        highlight: `${topA.play_count} ${topA.play_count === 1 ? "reprodução" : "reproduções"} • ${topA.track_count} ${topA.track_count === 1 ? "música" : "músicas"}`,
        description: topT
          ? `Faixa mais repetida do período: "${topT.title}" (${topT.play_count} ${topT.play_count === 1 ? "vez" : "vezes"}).`
          : "Artista mais presente nas suas sessões.",
        icon: <Award className="w-5 h-5 text-[var(--accent-text)]" />,
      });
    }

    return slides;
  }, [stats]);

  const safeSlideIndex =
    wrappedStories.length > 0 ? Math.min(wrappedSlide, wrappedStories.length - 1) : 0;

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-view-fade">
      {/* Header do Painel de Estatísticas */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 p-5 rounded-2xl bg-gradient-to-r from-[var(--accent-subtle)] via-[#161824]/92 to-[#0e1017]/92 border border-white/[0.08] shadow-xl">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-[var(--accent-text)] uppercase tracking-wider bg-[var(--accent-subtle)] px-2.5 py-0.5 rounded-md border border-[var(--accent-border)] inline-flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[var(--accent-text)]" />
              {timeframeLabel}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Flame className="w-6 h-6 text-[var(--accent)] fill-current shrink-0" />
            <span>Estatísticas de Reprodução</span>
          </h1>
          <p className="text-xs text-[#8c91a4]">
            Seu histórico pessoal de audição salvo localmente no dispositivo.
          </p>
        </div>

        {/* Filtros de Período, Limpar e Compartilhar alinhados na mesma linha */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label="Período das estatísticas"
            className="flex items-center bg-[#141724] p-1 h-9 rounded-xl border border-[#232736] shrink-0"
          >
            <button
              type="button"
              aria-pressed={timeframe === 7}
              onClick={() => setTimeframe(7)}
              className={`px-2.5 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                timeframe === 7
                  ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-glow)]/30"
                  : "text-[#8c91a4] hover:text-white"
              }`}
            >
              7 Dias
            </button>
            <button
              type="button"
              aria-pressed={timeframe === 30}
              onClick={() => setTimeframe(30)}
              className={`px-2.5 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                timeframe === 30
                  ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-glow)]/30"
                  : "text-[#8c91a4] hover:text-white"
              }`}
            >
              30 Dias
            </button>
            <button
              type="button"
              aria-pressed={timeframe === null}
              onClick={() => setTimeframe(null)}
              className={`px-2.5 h-7 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                timeframe === null
                  ? "bg-[var(--accent)] text-white shadow-md shadow-[var(--accent-glow)]/30"
                  : "text-[#8c91a4] hover:text-white"
              }`}
            >
              Tudo
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsConfirmClearOpen(true)}
            disabled={!stats || stats.total_plays === 0}
            title="Limpar Histórico de Estatísticas"
            aria-label="Limpar Histórico de Estatísticas"
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[#71778c] hover:text-[var(--accent-text)] hover:bg-[var(--accent-subtle)] border border-[#232736] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            <Trash2 className="w-4 h-4" />
          </button>

          {stats && stats.total_plays > 0 && (
            <button
              type="button"
              onClick={() => openShareModal("summary")}
              title="Compartilhar Cartão de Estatísticas"
              className="flex items-center gap-1.5 px-3.5 h-9 rounded-xl text-xs font-bold text-white bg-[var(--accent)] hover:opacity-90 shadow-md shadow-[var(--accent-glow)]/30 border border-[var(--accent-border)] transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Compartilhar</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 flex flex-col items-center justify-center gap-3 text-[#71778c]">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
          <p className="text-sm">Carregando suas estatísticas...</p>
        </div>
      ) : statsError && !stats ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-center text-[#71778c] bg-rose-950/15 rounded-2xl border border-rose-500/25 p-6 animate-view-fade">
          <AlertCircle className="w-10 h-10 text-rose-400" />
          <p className="text-base font-semibold text-white">Erro ao carregar estatísticas</p>
          <p className="text-xs text-[#8c91a4] max-w-sm">{statsError}</p>
          <button
            type="button"
            onClick={() => loadStats(timeframe)}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : !stats || stats.total_plays === 0 ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-center text-[#71778c] bg-[#12141c]/40 rounded-2xl border border-dashed border-[#1f2434]">
          <BarChart3 className="w-12 h-12 text-[#3b4156]" />
          <p className="text-base font-semibold text-white">Nenhum dado registrado ainda</p>
          <p className="text-xs text-[#8c91a4] max-w-sm">
            Suas estatísticas e conquistas serão geradas automaticamente conforme você ouvir músicas no TetPlayer.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Grade de 4 Cards de Métricas Principais (Paleta monocromática + --accent unificada) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-[#131622] border border-white/[0.06] space-y-1 shadow-lg">
              <div className="flex items-center justify-between text-[#7f869e]">
                <span className="text-xs font-semibold uppercase tracking-wide">Reproduções</span>
                <Music className="w-4 h-4 text-[var(--accent-text)]" />
              </div>
              <p className="text-2xl font-black text-white tabular-nums">{stats.total_plays}</p>
              <p className="text-[11px] text-[#8c91a4]">músicas tocadas</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#131622] border border-white/[0.06] space-y-1 shadow-lg">
              <div className="flex items-center justify-between text-[#7f869e]">
                <span className="text-xs font-semibold uppercase tracking-wide">Tempo Total</span>
                <Clock className="w-4 h-4 text-[#9ca3ba]" />
              </div>
              <p className="text-2xl font-black text-white tabular-nums">
                {formatDurationTotal(stats.total_time_seconds)}
              </p>
              <p className="text-[11px] text-[#8c91a4]">de música reproduzida</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#131622] border border-white/[0.06] space-y-1 shadow-lg">
              <div className="flex items-center justify-between text-[#7f869e]">
                <span className="text-xs font-semibold uppercase tracking-wide">Artistas</span>
                <Users className="w-4 h-4 text-[#9ca3ba]" />
              </div>
              <p className="text-2xl font-black text-white tabular-nums">{stats.unique_artists}</p>
              <p className="text-[11px] text-[#8c91a4]">artistas distintos</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#131622] border border-white/[0.06] space-y-1 shadow-lg">
              <div className="flex items-center justify-between text-[#7f869e]">
                <span className="text-xs font-semibold uppercase tracking-wide">Músicas Únicas</span>
                <Sparkles className="w-4 h-4 text-[var(--accent-text)]" />
              </div>
              <p className="text-2xl font-black text-white tabular-nums">{stats.unique_tracks}</p>
              <p className="text-[11px] text-[#8c91a4]">músicas exploradas</p>
            </div>
          </div>

          {/* Item 6.9: Retrospectiva Musical Instantânea (Stories Carousel GPU) + Conquistas Locais */}
          {(wrappedStories.length > 0 || (stats.milestones && stats.milestones.length > 0)) && (
            <section
              aria-label="Retrospectiva Musical e Conquistas Locais"
              data-testid="offline-wrapped-section"
              className="rounded-2xl bg-[#111420]/90 border border-white/[0.07] p-5 space-y-5 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-text)]">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-white tracking-tight">
                      Retrospectiva & Conquistas
                    </h2>
                    <p className="text-[11px] text-[#8c91a4]">
                      Hábitos, sequência e marcos calculados instantaneamente no seu dispositivo
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {wrappedStories.length > 1 && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Slide anterior da retrospectiva"
                        onClick={() =>
                          setWrappedSlide(
                            (cur) => (cur - 1 + wrappedStories.length) % wrappedStories.length
                          )
                        }
                        className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] flex items-center justify-center text-[#9ca3ba] hover:text-white transition-colors cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Próximo slide da retrospectiva"
                        onClick={() =>
                          setWrappedSlide((cur) => (cur + 1) % wrappedStories.length)
                        }
                        className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] flex items-center justify-center text-[#9ca3ba] hover:text-white transition-colors cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="share-wrapped-btn"
                    onClick={() => openShareModal("wrapped")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent-subtle)] hover:bg-[var(--accent)]/25 border border-[var(--accent-border)] text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                    <span>Exportar Retrospectiva</span>
                  </button>
                </div>
              </div>

              {/* Carrossel Estilo Stories (GPU translate3d) */}
              {wrappedStories.length > 0 && (
                <div className="space-y-3">
                  {/* Barras de Progresso de Stories no Topo */}
                  {wrappedStories.length > 1 && (
                    <div
                      role="tablist"
                      aria-label="Slides da retrospectiva musical"
                      className="grid gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${wrappedStories.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {wrappedStories.map((story, i) => {
                        const active = i === safeSlideIndex;
                        return (
                          <button
                            key={story.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            aria-label={`${story.eyebrow}: ${story.title}`}
                            onClick={() => setWrappedSlide(i)}
                            className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                              active
                                ? "bg-[var(--accent)]"
                                : "bg-white/[0.10] hover:bg-white/[0.22]"
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[var(--accent-subtle)] via-[#151827] to-[#0e1019]">
                    <div
                      className="flex transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
                      style={{
                        transform: `translate3d(-${safeSlideIndex * 100}%, 0, 0)`,
                      }}
                    >
                      {wrappedStories.map((story) => (
                        <div
                          key={story.id}
                          data-testid={`wrapped-slide-${story.id}`}
                          className="w-full shrink-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-start gap-4 min-w-0">
                            {story.discoveryTrack?.artwork_url ? (
                              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#1a1d2c] border border-white/10 shrink-0 shadow-lg">
                                <img
                                  src={upgradeArtworkQuality(
                                    story.discoveryTrack.artwork_url,
                                    story.discoveryTrack.id,
                                    "thumb"
                                  )}
                                  alt={story.discoveryTrack.title}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={(e) =>
                                    handleArtworkError(e, story.discoveryTrack?.id)
                                  }
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            ) : (
                              <div className="w-12 h-12 rounded-2xl bg-[#161a29] border border-white/[0.08] flex items-center justify-center shrink-0">
                                {story.icon}
                              </div>
                            )}

                            <div className="min-w-0 space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-text)]">
                                {story.eyebrow}
                              </span>
                              <h3 className="text-lg sm:text-xl font-black text-white truncate">
                                {story.title}
                              </h3>
                              <p className="text-xs font-semibold text-[#d3d7e6] truncate">
                                {story.highlight}
                              </p>
                              <p className="text-xs text-[#8c91a4] max-w-2xl leading-relaxed">
                                {story.description}
                              </p>
                            </div>
                          </div>

                          {story.discoveryTrack && (
                            <button
                              type="button"
                              data-testid="play-discovery-track-btn"
                              onClick={() =>
                                onPlayTrack(
                                  story.discoveryTrack!,
                                  [story.discoveryTrack!],
                                  0
                                )
                              }
                              className="inline-flex items-center gap-2 px-4 h-10 rounded-full bg-[var(--accent)] hover:opacity-90 active:scale-95 text-white text-xs font-bold uppercase tracking-wider transition-[transform,opacity] shadow-lg shadow-[var(--accent-glow)]/30 cursor-pointer shrink-0 self-start sm:self-center"
                            >
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                              <span>Ouvir Descoberta</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Grade de Conquistas & Insígnias Desbloqueadas */}
              {stats.milestones && stats.milestones.length > 0 && (
                <div
                  data-testid="listening-milestones-grid"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1"
                >
                  {stats.milestones.map((milestone) => (
                    <div
                      key={milestone.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#151826]/90 border border-white/[0.06]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                          <MilestoneIcon kind={milestone.kind} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">
                            {milestone.title}
                          </p>
                          <p className="text-[11px] text-[#8c91a4] truncate">
                            {milestone.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] font-mono text-[11px] font-bold text-[var(--accent-text)] shrink-0">
                        {milestone.badge}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Seção Dividida: Top Artistas (Esq) & Top Músicas (Dir) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top Artistas */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--accent-text)]" />
                  Top Artistas Mais Ouvidos
                </h3>
              </div>

              <div className="space-y-2">
                {stats.top_artists.map((artist, idx) => {
                  const medalColors =
                    idx === 0
                      ? "text-amber-300 bg-amber-950/60 border-amber-500/40"
                      : idx === 1
                        ? "text-slate-200 bg-slate-800/60 border-slate-400/40"
                        : idx === 2
                          ? "text-amber-600 bg-amber-950/40 border-amber-700/40"
                          : "text-[#71778c] bg-[#141724] border-[#202536]";

                  const openArtist = () => {
                    if (artist.artist) {
                      window.dispatchEvent(
                        new CustomEvent("tetplayer:search-artist", {
                          detail: { query: artist.artist },
                        })
                      );
                    }
                  };

                  return (
                    <div
                      key={`artist-${artist.artist}-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={openArtist}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openArtist();
                        }
                      }}
                      title={`Ir para o artista ${artist.artist}`}
                      className="p-3 rounded-xl bg-[#12141c] border border-[#1f232e] hover:border-[var(--accent-border)] hover:bg-[#161925] transition-colors flex items-center justify-between cursor-pointer group focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border font-mono font-bold text-xs flex items-center justify-center shrink-0 ${medalColors}`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {artist.artist}
                          </p>
                          <p className="text-xs text-[#71778c]">
                            {artist.track_count} {artist.track_count === 1 ? "música ouvida" : "músicas ouvidas"}
                          </p>
                        </div>
                      </div>

                      <span className="text-xs font-mono text-[var(--accent-text)] font-semibold bg-[var(--accent-subtle)] px-2 py-1 rounded-md border border-[var(--accent-border)] shrink-0">
                        {artist.play_count} {artist.play_count === 1 ? "vez" : "vezes"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top Músicas Mais Tocadas (Progressive Disclosure no botão Play) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--accent)]" />
                  Top Músicas Mais Tocadas
                </h3>
              </div>

              <div className="space-y-2">
                {stats.top_tracks.map((track, idx) => {
                  const playTopTrack = () => {
                    const topQueue: Track[] = stats.top_tracks.map((t) => ({
                      id: t.track_id,
                      title: t.title,
                      artist: t.artist,
                      album: t.album,
                      artwork_url: t.artwork_url,
                    }));
                    onPlayTrack(topQueue[idx], topQueue, idx);
                  };

                  return (
                    <div
                      key={`top-${track.track_id}-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={playTopTrack}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          playTopTrack();
                        }
                      }}
                      className="p-2.5 rounded-xl bg-[#12141c] border border-[#1f232e] hover:border-[#2f3548] hover:bg-[#161924] transition-colors flex items-center justify-between group cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-6 text-center text-xs font-mono text-[#5e6479] group-hover:text-[var(--accent-text)] shrink-0">
                          {idx + 1}
                        </span>

                        <div className="relative w-10 h-10 rounded-lg bg-[#1a1d28] overflow-hidden shrink-0 border border-[#222736]">
                          <img
                            src={upgradeArtworkQuality(track.artwork_url, track.track_id, "thumb")}
                            alt={track.title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => handleArtworkError(e, track.track_id)}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-white truncate group-hover:text-[var(--accent-text)]">
                            {track.title}
                          </p>
                          <p className="text-[11px] text-[#8c91a4] truncate">
                            {track.artist}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 pl-2">
                        <span className="text-xs font-mono text-[#8c91a4] font-medium bg-[#1a1d2a] px-2 py-0.5 rounded-md border border-[#23283a]">
                          {track.play_count} {track.play_count === 1 ? "vez" : "vezes"}
                        </span>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playTopTrack();
                          }}
                          title={`Tocar ${track.title}`}
                          aria-label={`Tocar ${track.title}`}
                          className="w-8 h-8 rounded-full bg-[var(--accent)] hover:opacity-90 text-white flex items-center justify-center shadow-md shadow-[var(--accent-glow)]/30 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-[transform,opacity] active:scale-95 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {stats && stats.total_plays > 0 && (
        <StatsShareModal
          stats={stats}
          timeframe={timeframe}
          isOpen={isShareModalOpen}
          initialMode={shareModalMode}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}

      <ConfirmDeleteModal
        isOpen={isConfirmClearOpen}
        title="Limpar Estatísticas"
        itemName="todo o histórico de estatísticas de reprodução"
        description="Esta ação apagará permanentemente as contagens de reproduções e tempo total salvos localmente."
        onClose={() => setIsConfirmClearOpen(false)}
        onConfirm={handleConfirmClearStats}
      />
    </div>
  );
});
