import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { usePrivacy } from "@/lib/privacy";

/** The "olhinho": shows or hides every amount in the app (hidden by default). */
export function PrivacyToggle({ className }: { className?: string }) {
  const [hidden, setHidden] = usePrivacy();
  return (
    <button
      type="button"
      onClick={() => setHidden(!hidden)}
      aria-pressed={!hidden}
      aria-label={hidden ? "Mostrar valores" : "Esconder valores"}
      title={hidden ? "Mostrar valores" : "Esconder valores"}
      className={cn(
        "group relative grid size-9 place-items-center overflow-hidden rounded-full border border-rule-strong text-ink transition-colors hover:border-ink active:scale-95",
        className,
      )}
    >
      <Eye className={cn("absolute size-[17px] transition-all duration-300 ease-spring", hidden ? "scale-50 opacity-0" : "scale-100 opacity-100")} aria-hidden />
      <EyeOff className={cn("absolute size-[17px] transition-all duration-300 ease-spring", hidden ? "scale-100 opacity-100" : "scale-50 opacity-0")} aria-hidden />
    </button>
  );
}
