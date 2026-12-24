import React, { useState, useRef, useEffect } from "react";
import { Music } from "lucide-react";
import { Track } from "../../types";
import { upgradeArtworkQuality, handleArtworkError } from "../../utils/artwork";
import { SettingsService } from "../../services/settings";

interface MotionCoverProps {
  track: Track | null;
  isPlaying: boolean;
  className?: string;
}

export function MotionCover({ track, isPlaying, className = "" }: MotionCoverProps) {
  const [isMotionEnabled, setIsMotionEnabled] = useState<boolean>(() => {
    return SettingsService.getSetting("motionCoverEnabled");
  });

  useEffect(() => {
    return SettingsService.subscribe((settings, key) => {
      if (!key || key === "motionCoverEnabled") {
        setIsMotionEnabled(settings.motionCoverEnabled);
      }
    });
  }, []);

  const cardRef = useRef<HTMLDivElement>(null);
  const cardRectRef = useRef<DOMRect | null>(null);
  const tiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const getCardTransform = (x: number, y: number, hovered: boolean) => {
    if (!isMotionEnabled) return "none";
    const scale = hovered ? "1.025" : isPlaying ? "1.01" : "1";
    return `perspective(1000px) rotateX(${x}deg) rotateY(${y}deg) scale3d(${scale}, ${scale}, 1)`;
  };

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!isMotionEnabled || !cardRef.current) return;
    const rect = cardRectRef.current ?? cardRef.current.getBoundingClientRect();
    cardRectRef.current = rect;
    if (rect.width === 0 || rect.height === 0) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const normX = (x - centerX) / centerX;
    const normY = (y - centerY) / centerY;

    const rx = -normY * 5.2;
    const ry = normX * 5.2;
    tiltRef.current = { x: rx, y: ry };
    cardRef.current.style.transform = getCardTransform(rx, ry, true);
  }

  function handleMouseLeave() {
    cardRectRef.current = null;
    tiltRef.current = { x: 0, y: 0 };
    setIsHovered(false);
    if (cardRef.current) {
      cardRef.current.style.transform = getCardTransform(0, 0, false);
    }
  }

  function handleMouseEnter() {
    cardRectRef.current = cardRef.current?.getBoundingClientRect() ?? null;
    setIsHovered(true);
  }

  const artworkUrl =
    track?.artwork_url || track?.id
      ? upgradeArtworkQuality(track?.artwork_url, track?.id)
      : null;

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* 1. Halo Difuso e Brilho Radiante sob a Capa (Motion Aura) */}
      {artworkUrl && isMotionEnabled && (
        <div
          className={`absolute inset-0 -m-4 rounded-3xl overflow-hidden blur-2xl transition-[opacity,transform] duration-1000 pointer-events-none ${
            isPlaying ? "opacity-65 scale-110" : "opacity-35 scale-100"
          }`}
          aria-hidden="true"
        >
          <img
            src={artworkUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={(e) => handleArtworkError(e, track?.id)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* 2. Container Card Limpo da Capa (sem botões sobrepostos) */}
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{
          perspective: "1000px",
          transform: getCardTransform(tiltRef.current.x, tiltRef.current.y, isHovered),
          transition: isHovered
            ? "transform 0.22s cubic-bezier(0.2, 0.9, 0.3, 1)"
            : "transform 1.4s cubic-bezier(0.16, 1, 0.3, 1)",
          willChange: "transform",
        }}
        className="relative group/motion z-10 w-48 h-48 sm:w-64 sm:h-64 lg:w-80 lg:h-80 xl:w-[360px] xl:h-[360px] max-w-[44vh] max-h-[44vh] aspect-square rounded-2xl sm:rounded-3xl overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] border border-white/20 shrink-0 bg-[#141724] select-none"
      >
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt={track?.title || "Capa do álbum"}
            referrerPolicy="no-referrer"
            onError={(e) => handleArtworkError(e, track?.id)}
            className={`w-full h-full object-cover transition-transform duration-700 ${
              isMotionEnabled && isPlaying ? "scale-105" : "scale-100"
            }`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Music className="w-16 h-16 text-[#5e6479]" />
          </div>
        )}

        {/* 3. Feixe de Luz Cinematográfico Contínuo (Kinetic Specular Sheen) */}
        {isMotionEnabled && (
          <div
            className={`absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-500 ${
              isPlaying ? "opacity-100" : "opacity-30"
            }`}
          >
            <div
              className={`absolute -inset-[150%] bg-gradient-to-r from-transparent via-white/12 to-transparent ${
                isPlaying ? "motion-safe:animate-motion-sweep" : "opacity-0"
              }`}
            />
          </div>
        )}

        {/* 4. Reflexo de Vidro Fixo no Topo */}
        <div className="absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/15 to-transparent pointer-events-none" />
      </div>
    </div>
  );
}
