import { Brush, Eye, Flame, Paintbrush, Palette, Ruler, Scissors, ScissorsLineDashed, Sparkles, Star } from "lucide-react";

/** The icons a service may use (same list as SERVICE_ICONS in caixa-back). */
export const SERVICE_ICONS = {
  scissors: { icon: Scissors, label: "Tesoura" },
  "scissors-line-dashed": { icon: ScissorsLineDashed, label: "Disfarçado" },
  sparkles: { icon: Sparkles, label: "Brilho" },
  brush: { icon: Brush, label: "Barba" },
  paintbrush: { icon: Paintbrush, label: "Pigmentação" },
  palette: { icon: Palette, label: "Cor" },
  flame: { icon: Flame, label: "Química" },
  eye: { icon: Eye, label: "Sobrancelha" },
  ruler: { icon: Ruler, label: "Acabamento" },
  star: { icon: Star, label: "Especial" },
};

export const serviceIcon = (name) => SERVICE_ICONS[name]?.icon ?? Scissors;
