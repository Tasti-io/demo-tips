import { useEffect, useRef, useState } from "react";

export interface Remote<T> {
  /** The latest answer. Kept while a newer one is on its way, so the page never blanks. */
  data: T | null;
  error: string | null;
  loading: boolean;
}

/**
 * Fetch whenever `key` changes, after a short pause so a slider drag is one request,
 * not forty. An older answer that arrives late is dropped.
 */
export function useRemote<T>(key: string, load: (signal: AbortSignal) => Promise<T>, delayMs = 120): Remote<T> {
  const [state, setState] = useState<Remote<T>>({ data: null, error: null, loading: true });
  const loadRef = useRef(load);
  loadRef.current = load;
  const hasData = useRef(false);

  useEffect(() => {
    // `key` is what decides when to fetch; the loader itself changes every render.
    void key;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    const timer = window.setTimeout(
      () => {
        loadRef
          .current(ctrl.signal)
          .then((data) => {
            hasData.current = true;
            setState({ data, error: null, loading: false });
          })
          .catch((err: unknown) => {
            if (ctrl.signal.aborted) return;
            setState((s) => ({ ...s, error: err instanceof Error ? err.message : String(err), loading: false }));
          });
      },
      hasData.current ? delayMs : 0,
    );
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, delayMs]);

  return state;
}
