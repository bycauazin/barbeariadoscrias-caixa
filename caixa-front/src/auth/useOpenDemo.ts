import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { useAuth } from "./AuthProvider";

export function useOpenDemo() {
  const { status } = useAuth();
  const toast = useToast();
  const [opening, setOpening] = useState(false);
  const disabled = status === "loading";

  async function openDemo() {
    if (disabled || opening) return;
    setOpening(true);
    try {
      await api("/auth/demo", { method: "POST" });
      // Reload the app with the new session cookie and fresh account data.
      window.location.assign("/hoje");
    } catch (error) {
      toast.error((error as Error).message); // api() throws ApiError (an Error)
      setOpening(false);
    }
  }

  return { openDemo, disabled, opening };
}
