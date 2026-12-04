import type { ServiceIcon } from "@api/shared/servicePresets.ts";
import { Brush, Eye, Flame, type LucideIcon, Paintbrush, Palette, Ruler, Scissors, ScissorsLineDashed, Sparkles, Star } from "lucide-react";

export type { ServiceIcon };

/** The icons a service may use (the keys are checked against SERVICE_ICONS in caixa-back). */
export const SERVICE_ICONS: Record<ServiceIcon, { icon: LucideIcon; label: string }> = {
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

export const serviceIcon = (name: string | null | undefined): LucideIcon => SERVICE_ICONS[name as ServiceIcon]?.icon ?? Scissors;
