import { Presentation } from "lucide-react";
import { useOpenDemo } from "@/auth/useOpenDemo";
import { Button } from "./Button";

export function DemoButton({ className, variant = "secondary" }) {
  const { openDemo, disabled, opening } = useOpenDemo();
  return (
    <Button size="lg" variant={variant} className={className} onClick={openDemo} disabled={disabled} aria-busy={opening || undefined}>
      <Presentation className="size-4" aria-hidden />
      Ver demonstração
    </Button>
  );
}
