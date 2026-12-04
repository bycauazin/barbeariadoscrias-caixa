import { Presentation } from "lucide-react";
import { useOpenDemo } from "@/auth/useOpenDemo";
import { Button, type ButtonVariant } from "./Button";

export function DemoButton({ className, variant = "secondary" }: { className?: string; variant?: ButtonVariant }) {
  const { openDemo, disabled, opening } = useOpenDemo();
  return (
    <Button size="lg" variant={variant} className={className} onClick={openDemo} disabled={disabled} aria-busy={opening || undefined}>
      <Presentation className="size-4" aria-hidden />
      Ver demonstração
    </Button>
  );
}
