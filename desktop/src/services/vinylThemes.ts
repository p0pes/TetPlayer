import React from "react";
import {
  VinylChassisFinish,
  VinylDiscFinish,
  VinylLedColor,
  VinylTonearmFinish,
} from "./settings";

export interface VinylDiscFinishOption {
  id: VinylDiscFinish;
  label: string;
  shortLabel: string;
  desc: string;
  previewBg: string;
  previewCenterBg: string;
}

export interface VinylChassisFinishOption {
  id: VinylChassisFinish;
  label: string;
  shortLabel: string;
  desc: string;
  chassisClasses: string;
  dividerClasses: string;
  titleTextClass: string;
  subTextClass: string;
  /** Estilo tátil 2D das teclas mecânicas e botões circulares */
  keyClasses: string;
  previewSurface: string;
  previewBorder: string;
  previewSideAccent?: string;
}

export interface VinylLedColorOption {
  id: VinylLedColor;
  label: string;
  swatch: string;
  primary: string;
  text: string;
  glow: string;
  subtle: string;
  border: string;
}

export interface VinylTonearmFinishOption {
  id: VinylTonearmFinish;
  label: string;
  swatch: string;
  armStops: [string, string, string];
  gimbalOuter: string;
  gimbalInner: string;
  knobSurface: string;
  knobRim: string;
}

export const VINYL_DISC_FINISHES: VinylDiscFinishOption[] = [
  {
    id: "classic",
    label: "Preto 180g Clássico",
    shortLabel: "Preto 180g",
    desc: "Sulcos acetinados clássicos",
    previewBg:
      "radial-gradient(circle, #0e1017 0%, #090b10 42%, #191d2a 44%, #090b10 68%, #1d2232 70%, #08090e 100%)",
    previewCenterBg: "#f43f5e",
  },
  {
    id: "chameleon",
    label: "Camaleão Dinâmico",
    shortLabel: "Camaleão",
    desc: "Cores vivas da capa",
    previewBg:
      "radial-gradient(circle, #0b0d13 0%, var(--aurora-1) 38%, rgba(13,16,24,0.72) 56%, var(--aurora-2) 76%, rgba(10,12,18,0.86) 100%)",
    previewCenterBg: "var(--accent)",
  },
  {
    id: "splatter",
    label: "Marmorizado Colecionador",
    shortLabel: "Marmorizado",
    desc: "Mescla bicolor da faixa",
    previewBg:
      "conic-gradient(from 20deg at 50% 50%, #0b0d13 0deg, var(--aurora-1) 24deg, #0d1018 52deg, var(--aurora-2) 110deg, #0a0c12 145deg, var(--aurora-1) 205deg, #10141f 240deg, #aurora-2 305deg, #0b0d13 360deg)".replace(
        "#aurora-2",
        "var(--aurora-2)"
      ),
    previewCenterBg: "#f8fafc",
  },
  {
    id: "picture",
    label: "Capa Estampada",
    shortLabel: "Capa Total",
    desc: "Arte impressa sob sulcos",
    previewBg:
      "conic-gradient(from 45deg at 50% 50%, #3b82f6 0deg, #a855f7 120deg, #ec4899 240deg, #3b82f6 360deg)",
    previewCenterBg: "#0f172a",
  },
  {
    id: "gold",
    label: "Disco de Ouro 24k",
    shortLabel: "Ouro 24k",
    desc: "Edição metálica dourada",
    previewBg:
      "conic-gradient(from 35deg at 50% 50%, #8a641b 0deg, #f3d27a 42deg, #9c7422 95deg, #e7be58 158deg, #745112 220deg, #f7dd91 286deg, #8a641b 360deg)",
    previewCenterBg: "#1c1917",
  },
  {
    id: "platinum",
    label: "Platina Espelhada",
    shortLabel: "Platina",
    desc: "Metal prateado espelhado",
    previewBg:
      "conic-gradient(from 25deg at 50% 50%, #475569 0deg, #e2e8f0 45deg, #64748b 98deg, #cbd5e1 162deg, #334155 224deg, #f1f5f9 290deg, #475569 360deg)",
    previewCenterBg: "#0f172a",
  },
  {
    id: "crimson",
    label: "Rubi Translúcido",
    shortLabel: "Rubi",
    desc: "Vermelho-vinho translúcido",
    previewBg:
      "radial-gradient(circle, #1c070d 0%, #7f1229 38%, #470a18 58%, #9f1239 78%, #2a060f 100%)",
    previewCenterBg: "#fda4af",
  },
  {
    id: "cobalt",
    label: "Azul Cobalto",
    shortLabel: "Cobalto",
    desc: "Azul oceano translúcido",
    previewBg:
      "radial-gradient(circle, #061226 0%, #0e4a8a 38%, #082a54 58%, #0284c7 78%, #06152d 100%)",
    previewCenterBg: "#7dd3fc",
  },
  {
    id: "emerald",
    label: "Verde Esmeralda",
    shortLabel: "Esmeralda",
    desc: "Verde jade translúcido",
    previewBg:
      "radial-gradient(circle, #041b14 0%, #065f46 38%, #063729 58%, #10b981 78%, #041e16 100%)",
    previewCenterBg: "#6ee7b7",
  },
  {
    id: "violet",
    label: "Ametista Roxo",
    shortLabel: "Ametista",
    desc: "Roxo noturno translúcido",
    previewBg:
      "radial-gradient(circle, #140826 0%, #5b21b6 38%, #321168 58%, #9333ea 78%, #18092e 100%)",
    previewCenterBg: "#d8b4fe",
  },
  {
    id: "amber",
    label: "Âmbar Fumê",
    shortLabel: "Âmbar",
    desc: "Mel alaranjado retrô",
    previewBg:
      "radial-gradient(circle, #1f1004 0%, #9a4a06 38%, #572804 58%, #d97706 78%, #261203 100%)",
    previewCenterBg: "#fcd34d",
  },
  {
    id: "frosted",
    label: "Cristal Fosco",
    shortLabel: "Cristal",
    desc: "Gelo transparente fosco",
    previewBg:
      "radial-gradient(circle, rgba(226,232,240,0.25) 0%, rgba(148,163,184,0.42) 38%, rgba(241,245,249,0.2) 58%, rgba(203,213,225,0.46) 78%, rgba(100,116,139,0.3) 100%)",
    previewCenterBg: "#f8fafc",
  },
];

export const VINYL_CHASSIS_FINISHES: VinylChassisFinishOption[] = [
  {
    id: "anodized",
    label: "Alumínio Escuro",
    shortLabel: "Alumínio Escuro",
    desc: "Alumínio fosco escuro",
    chassisClasses:
      "bg-gradient-to-b from-[#171922] via-[#13151d] to-[#0f1118] border-white/[0.09] shadow-[0_40px_100px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.1)]",
    dividerClasses: "lg:border-black/55 lg:shadow-[inset_1px_0_0_rgba(255,255,255,0.05)]",
    titleTextClass: "text-white/85",
    subTextClass: "text-[#6c738c]",
    keyClasses:
      "bg-gradient-to-b from-[#282d3d] via-[#1f2330] to-[#171a24] hover:from-[#303649] hover:via-[#252a39] hover:to-[#1b1f2b] border-white/[0.15] text-[#dce1ef] hover:text-white",
    previewSurface: "linear-gradient(145deg, #181b25, #0f1118)",
    previewBorder: "rgba(255,255,255,0.13)",
  },
  {
    id: "obsidian",
    label: "Preto Piano",
    shortLabel: "Preto Piano",
    desc: "Preto profundo espelhado",
    chassisClasses:
      "bg-gradient-to-b from-[#0d0e13] via-[#08090d] to-[#050609] border-white/[0.12] shadow-[0_44px_110px_rgba(0,0,0,0.96),inset_0_1px_0_rgba(255,255,255,0.14)]",
    dividerClasses: "lg:border-white/[0.07]",
    titleTextClass: "text-white/90",
    subTextClass: "text-[#5e657d]",
    keyClasses:
      "bg-gradient-to-b from-[#1e222e] via-[#151822] to-[#0f1118] hover:from-[#262b3a] hover:via-[#1b1f2b] hover:to-[#131620] border-white/[0.16] text-[#dce1ef] hover:text-white",
    previewSurface: "linear-gradient(160deg, #0e1016, #040507)",
    previewBorder: "rgba(255,255,255,0.2)",
  },
  {
    id: "titanium",
    label: "Titânio Escovado",
    shortLabel: "Titânio",
    desc: "Grafite metálico escovado",
    chassisClasses:
      "bg-gradient-to-br from-[#232837] via-[#181c27] to-[#11141d] border-white/[0.16] shadow-[0_40px_100px_rgba(0,0,0,0.88),inset_0_1px_0_rgba(255,255,255,0.2)]",
    dividerClasses: "lg:border-black/50 lg:shadow-[inset_1px_0_0_rgba(255,255,255,0.08)]",
    titleTextClass: "text-white/90",
    subTextClass: "text-[#858da8]",
    keyClasses:
      "bg-gradient-to-b from-[#333a4f] via-[#262c3d] to-[#1d222f] hover:from-[#3c445c] hover:via-[#2d3448] hover:to-[#222838] border-white/[0.18] text-[#e6ebf5] hover:text-white",
    previewSurface: "linear-gradient(135deg, #2d3347, #151924)",
    previewBorder: "rgba(255,255,255,0.24)",
  },
  {
    id: "cream",
    label: "Prata de Estúdio",
    shortLabel: "Prata Estúdio",
    desc: "Chassi prata-grafite",
    chassisClasses:
      "bg-gradient-to-br from-[#343a4b] via-[#272c3a] to-[#1d212c] border-slate-200/25 shadow-[0_40px_100px_rgba(0,0,0,0.86),inset_0_1px_0_rgba(255,255,255,0.28)]",
    dividerClasses: "lg:border-black/45 lg:shadow-[inset_1px_0_0_rgba(255,255,255,0.12)]",
    titleTextClass: "text-white",
    subTextClass: "text-slate-300/70",
    keyClasses:
      "bg-gradient-to-b from-[#454d63] via-[#343b4d] to-[#272d3b] hover:from-[#4f5870] hover:via-[#3d4559] hover:to-[#2e3545] border-white/25 text-white",
    previewSurface: "linear-gradient(135deg, #434b5f, #242938)",
    previewBorder: "rgba(226,232,240,0.34)",
  },
  {
    id: "ivory",
    label: "Marfim Clássico",
    shortLabel: "Marfim Clássico",
    desc: "Marfim claro acetinado",
    chassisClasses:
      "bg-gradient-to-br from-[#d9dde4] via-[#c7ccd6] to-[#b2b8c5] border-white/60 shadow-[0_40px_100px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.85)]",
    dividerClasses: "lg:border-slate-500/35 lg:shadow-[inset_1px_0_0_rgba(255,255,255,0.55)]",
    titleTextClass: "text-[#1b1f2a]",
    subTextClass: "text-[#4b5266]",
    keyClasses:
      "bg-gradient-to-b from-[#313746] via-[#242936] to-[#1b1f29] hover:from-[#3b4254] hover:via-[#2c3242] hover:to-[#212633] border-black/35 text-[#f1f5f9] hover:text-white",
    previewSurface: "linear-gradient(135deg, #dfe3ea, #b6bcc9)",
    previewBorder: "rgba(255,255,255,0.75)",
  },
  {
    id: "walnut",
    label: "Nogueira Clássica",
    shortLabel: "Nogueira",
    desc: "Laterais em nogueira",
    chassisClasses:
      "bg-gradient-to-b from-[#181414] via-[#131013] to-[#0d0c0f] border-[#855534]/55 shadow-[0_40px_100px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,220,185,0.12),inset_12px_0_0_rgba(122,72,38,0.55),inset_-12px_0_0_rgba(122,72,38,0.55)]",
    dividerClasses: "lg:border-black/60 lg:shadow-[inset_1px_0_0_rgba(255,215,180,0.06)]",
    titleTextClass: "text-[#f3eadf]",
    subTextClass: "text-[#8e7c6e]",
    keyClasses:
      "bg-gradient-to-b from-[#2e2626] via-[#221c1d] to-[#181415] hover:from-[#382e2e] hover:via-[#2a2324] hover:to-[#1f1a1b] border-[#a8724c]/30 text-[#ece2d8] hover:text-white",
    previewSurface: "linear-gradient(180deg, #1b1514, #0f0d10)",
    previewBorder: "rgba(146,92,56,0.65)",
    previewSideAccent: "#7c4926",
  },
  {
    id: "rosewood",
    label: "Mogno Real",
    shortLabel: "Mogno Real",
    desc: "Laterais em mogno",
    chassisClasses:
      "bg-gradient-to-b from-[#191215] via-[#130e12] to-[#0d0a0e] border-[#882e39]/55 shadow-[0_40px_100px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,195,195,0.12),inset_12px_0_0_rgba(116,32,42,0.55),inset_-12px_0_0_rgba(116,32,42,0.55)]",
    dividerClasses: "lg:border-black/60 lg:shadow-[inset_1px_0_0_rgba(255,190,190,0.06)]",
    titleTextClass: "text-[#f6e5e7]",
    subTextClass: "text-[#947177]",
    keyClasses:
      "bg-gradient-to-b from-[#302228] via-[#23191e] to-[#191216] hover:from-[#3b2a31] hover:via-[#2b1f25] hover:to-[#20171c] border-[#b04451]/30 text-[#f0dde0] hover:text-white",
    previewSurface: "linear-gradient(180deg, #1c1215, #0e0a0d)",
    previewBorder: "rgba(156,52,65,0.65)",
    previewSideAccent: "#7a202b",
  },
  {
    id: "midnight",
    label: "Azul Noturno",
    shortLabel: "Azul Noturno",
    desc: "Azul-marinho anodizado",
    chassisClasses:
      "bg-gradient-to-br from-[#121b2c] via-[#0e1523] to-[#090e18] border-sky-400/[0.16] shadow-[0_40px_100px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(186,230,253,0.14)]",
    dividerClasses: "lg:border-black/55 lg:shadow-[inset_1px_0_0_rgba(186,230,253,0.06)]",
    titleTextClass: "text-sky-50/90",
    subTextClass: "text-[#657b9c]",
    keyClasses:
      "bg-gradient-to-b from-[#21304b] via-[#172338] to-[#101929] hover:from-[#293b5c] hover:via-[#1d2c46] hover:to-[#152034] border-sky-300/[0.18] text-sky-100 hover:text-white",
    previewSurface: "linear-gradient(135deg, #162238, #0a101c)",
    previewBorder: "rgba(56,189,248,0.28)",
  },
  {
    id: "forest",
    label: "Verde Britânico",
    shortLabel: "Verde Britânico",
    desc: "Verde-floresta anodizado",
    chassisClasses:
      "bg-gradient-to-br from-[#11221c] via-[#0d1a16] to-[#08110e] border-emerald-400/[0.16] shadow-[0_40px_100px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(167,243,208,0.14)]",
    dividerClasses: "lg:border-black/55 lg:shadow-[inset_1px_0_0_rgba(167,243,208,0.06)]",
    titleTextClass: "text-emerald-50/90",
    subTextClass: "text-[#628578]",
    keyClasses:
      "bg-gradient-to-b from-[#1f3b31] via-[#162b24] to-[#0f1f1a] hover:from-[#26493d] hover:via-[#1c362d] hover:to-[#142821] border-emerald-300/[0.18] text-emerald-100 hover:text-white",
    previewSurface: "linear-gradient(135deg, #152b23, #09130f)",
    previewBorder: "rgba(52,211,153,0.28)",
  },
];

export const VINYL_LED_COLORS: VinylLedColorOption[] = [
  {
    id: "theme",
    label: "Tema do App",
    swatch: "var(--accent)",
    primary: "var(--accent)",
    text: "var(--accent-text)",
    glow: "var(--accent-glow)",
    subtle: "var(--accent-subtle)",
    border: "var(--accent-border)",
  },
  {
    id: "chameleon",
    label: "Cor da Capa",
    swatch: "linear-gradient(135deg, var(--aurora-1), var(--aurora-2))",
    primary: "var(--aurora-1)",
    text: "var(--aurora-1)",
    glow: "var(--aurora-1-glow)",
    subtle: "rgba(255,255,255,0.1)",
    border: "var(--aurora-1)",
  },
  {
    id: "ruby",
    label: "Vermelho Rubi",
    swatch: "#f43f5e",
    primary: "#f43f5e",
    text: "#fb7185",
    glow: "rgba(244,63,94,0.85)",
    subtle: "rgba(244,63,94,0.16)",
    border: "rgba(244,63,94,0.45)",
  },
  {
    id: "amber",
    label: "Âmbar Quente",
    swatch: "#f59e0b",
    primary: "#f59e0b",
    text: "#fbbf24",
    glow: "rgba(245,158,11,0.85)",
    subtle: "rgba(245,158,11,0.16)",
    border: "rgba(245,158,11,0.45)",
  },
  {
    id: "emerald",
    label: "Verde Estúdio",
    swatch: "#10b981",
    primary: "#10b981",
    text: "#34d399",
    glow: "rgba(16,185,129,0.85)",
    subtle: "rgba(16,185,129,0.16)",
    border: "rgba(16,185,129,0.45)",
  },
  {
    id: "cyan",
    label: "Azul Ciano",
    swatch: "#06b6d4",
    primary: "#06b6d4",
    text: "#22d3ee",
    glow: "rgba(6,182,212,0.85)",
    subtle: "rgba(6,182,212,0.16)",
    border: "rgba(6,182,212,0.45)",
  },
  {
    id: "violet",
    label: "Violeta",
    swatch: "#a855f7",
    primary: "#a855f7",
    text: "#c084fc",
    glow: "rgba(168,85,247,0.85)",
    subtle: "rgba(168,85,247,0.18)",
    border: "rgba(168,85,247,0.45)",
  },
  {
    id: "gold",
    label: "Dourado",
    swatch: "#eab308",
    primary: "#eab308",
    text: "#fde047",
    glow: "rgba(234,179,8,0.85)",
    subtle: "rgba(234,179,8,0.16)",
    border: "rgba(234,179,8,0.45)",
  },
  {
    id: "white",
    label: "Branco Puro",
    swatch: "#f1f5f9",
    primary: "#f1f5f9",
    text: "#ffffff",
    glow: "rgba(241,245,249,0.8)",
    subtle: "rgba(241,245,249,0.14)",
    border: "rgba(241,245,249,0.42)",
  },
];

export const VINYL_TONEARM_FINISHES: VinylTonearmFinishOption[] = [
  {
    id: "stealth",
    label: "Grafite Fosco",
    swatch: "linear-gradient(135deg, #4b5266, #1d212b)",
    armStops: ["#3a4052", "#757e96", "#272b38"],
    gimbalOuter: "#161922",
    gimbalInner: "#0c0e14",
    knobSurface:
      "conic-gradient(from 45deg, #222633 0deg, #383f52 45deg, #1b1e28 110deg, #32384a 180deg, #1d202b 245deg, #3a4054 310deg, #222633 360deg)",
    knobRim: "rgba(255,255,255,0.18)",
  },
  {
    id: "silver",
    label: "Alumínio Polido",
    swatch: "linear-gradient(135deg, #f1f5f9, #64748b)",
    armStops: ["#8d95ab", "#e2e8f0", "#646d84"],
    gimbalOuter: "#262b38",
    gimbalInner: "#141720",
    knobSurface:
      "conic-gradient(from 45deg, #475063 0deg, #8a94aa 50deg, #3a4254 115deg, #7d879e 180deg, #3e4659 245deg, #929cb3 310deg, #475063 360deg)",
    knobRim: "rgba(255,255,255,0.3)",
  },
  {
    id: "brass",
    label: "Ouro Escovado",
    swatch: "linear-gradient(135deg, #f7dd91, #8a641b)",
    armStops: ["#8d6b24", "#f1d17a", "#6e5015"],
    gimbalOuter: "#2b2213",
    gimbalInner: "#171209",
    knobSurface:
      "conic-gradient(from 45deg, #574114 0deg, #b8913b 50deg, #42310e 115deg, #a6802f 180deg, #4a3711 245deg, #c79f46 310deg, #574114 360deg)",
    knobRim: "rgba(247,221,145,0.38)",
  },
  {
    id: "accent",
    label: "Anodizado LED",
    swatch: "var(--vinyl-led, var(--accent))",
    armStops: ["#292e3d", "var(--vinyl-led, var(--accent))", "#1f2330"],
    gimbalOuter: "#1a1e29",
    gimbalInner: "#0e1017",
    knobSurface:
      "radial-gradient(circle at 35% 35%, var(--vinyl-led-subtle, rgba(244,63,94,0.24)), #1a1e29 75%)",
    knobRim: "var(--vinyl-led-border, rgba(255,255,255,0.24))",
  },
];

export function getVinylDiscFinishOption(id: VinylDiscFinish): VinylDiscFinishOption {
  return VINYL_DISC_FINISHES.find((o) => o.id === id) ?? VINYL_DISC_FINISHES[0];
}

export function getVinylChassisFinishOption(id: VinylChassisFinish): VinylChassisFinishOption {
  return VINYL_CHASSIS_FINISHES.find((o) => o.id === id) ?? VINYL_CHASSIS_FINISHES[0];
}

export function getVinylLedColorOption(id: VinylLedColor): VinylLedColorOption {
  return VINYL_LED_COLORS.find((o) => o.id === id) ?? VINYL_LED_COLORS[0];
}

export function getVinylTonearmFinishOption(id: VinylTonearmFinish): VinylTonearmFinishOption {
  return VINYL_TONEARM_FINISHES.find((o) => o.id === id) ?? VINYL_TONEARM_FINISHES[0];
}

export function buildVinylLedCssVars(id: VinylLedColor): React.CSSProperties {
  const opt = getVinylLedColorOption(id);
  return {
    ["--vinyl-led" as string]: opt.primary,
    ["--vinyl-led-text" as string]: opt.text,
    ["--vinyl-led-glow" as string]: opt.glow,
    ["--vinyl-led-subtle" as string]: opt.subtle,
    ["--vinyl-led-border" as string]: opt.border,
  };
}

export function getDiscBackgroundStyle(finish: VinylDiscFinish): string {
  switch (finish) {
    case "chameleon":
      return "radial-gradient(circle, #0b0d13 0%, #0d1018 30%, var(--aurora-1) 36%, rgba(13,16,24,0.78) 52%, var(--aurora-2) 68%, rgba(10,12,18,0.88) 89%, var(--accent-border) 100%)";
    case "splatter":
      return "conic-gradient(from 22deg at 50% 50%, #0b0d13 0deg, var(--aurora-1) 20deg, #0c0e15 44deg, #131722 82deg, var(--aurora-2) 104deg, #0a0c12 136deg, var(--aurora-1) 196deg, #0c0f17 228deg, var(--aurora-2) 294deg, #0b0d13 330deg, #0b0d13 360deg)";
    case "picture":
      return "radial-gradient(circle, #0b0d13 0%, #0e1118 100%)";
    case "gold":
      return "conic-gradient(from 32deg at 50% 50%, #6d4f13 0deg, #d8b253 38deg, #8b661a 88deg, #f0d077 148deg, #5e420e 210deg, #e5bf5c 278deg, #7c5b18 326deg, #6d4f13 360deg)";
    case "platinum":
      return "conic-gradient(from 24deg at 50% 50%, #3f4b5b 0deg, #cbd5e1 40deg, #64748b 92deg, #e2e8f0 152deg, #334155 216deg, #cbd5e1 282deg, #475569 328deg, #3f4b5b 360deg)";
    case "crimson":
      return "radial-gradient(circle, #18060c 0%, #1d070e 31%, #7e112b 37%, #450918 54%, #9c1738 71%, #2c0610 92%, rgba(251,113,133,0.45) 100%)";
    case "cobalt":
      return "radial-gradient(circle, #061020 0%, #081832 31%, #0d4a8a 37%, #072952 54%, #0284c7 71%, #071936 92%, rgba(125,211,252,0.42) 100%)";
    case "emerald":
      return "radial-gradient(circle, #041610 0%, #062118 31%, #065f46 37%, #053829 54%, #059669 71%, #051e16 92%, rgba(110,231,183,0.42) 100%)";
    case "violet":
      return "radial-gradient(circle, #120622 0%, #1b0a33 31%, #5b21b6 37%, #34126b 54%, #7e22ce 71%, #1a0930 92%, rgba(216,180,254,0.42) 100%)";
    case "amber":
      return "radial-gradient(circle, #1a0d03 0%, #261304 31%, #9a4a06 37%, #572804 54%, #d97706 71%, #261203 92%, rgba(252,211,77,0.42) 100%)";
    case "frosted":
      return "radial-gradient(circle, rgba(203,213,225,0.24) 0%, rgba(148,163,184,0.36) 35%, rgba(241,245,249,0.22) 55%, rgba(148,163,184,0.4) 76%, rgba(226,232,240,0.48) 95%, rgba(255,255,255,0.52) 100%)";
    case "classic":
    default:
      return "radial-gradient(circle, #0c0e14 0%, #0a0b10 36%, #141722 37%, #0a0c11 53%, #151824 54%, #090b10 71%, #161a26 72%, #080a0e 94%, #202536 100%)";
  }
}
