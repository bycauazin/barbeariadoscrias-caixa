import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { ApiError } from "./api";
import { onDataChanged } from "./history";

/**
 * Loads data from the API with loading/error state and a `reload` function.
 * Pass `null` as path to skip loading. `T` is the answer's `data` (a type from @/types/api).
 */
export type ApiState<T> = { data: T | undefined; meta: Record<string, unknown> | undefined; error: ApiError | Error | null; loading: boolean };

export function useApi<T>(path: string | null, query?: Record<string, unknown>): ApiState<T> & { reload: () => Promise<void> } {
  const [state, setState] = useState<ApiState<T>>({ data: undefined, meta: undefined, error: null, loading: path !== null });
  const queryKey = JSON.stringify(query ?? {});
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    if (path === null) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await api<T>(path, { query: JSON.parse(queryKey), signal: controller.signal });
      setState({ data: res?.data, meta: res?.meta, error: null, loading: false });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      // api() only throws ApiError (or what fetch/json threw, an Error).
      setState((s) => ({ ...s, error: error as Error, loading: false }));
    }
  }, [path, queryKey]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);

  // Something was undone (Histórico): show the data as it is now.
  useEffect(() => onDataChanged(load), [load]);

  return { ...state, reload: load };
}
