import { useCallback, useEffect, useState } from "react";

const nothingLoaded = { path: null, data: null, meta: null, error: null };

// Loads one address and keeps the answer.
// Use: const { data, error, isLoading, reload } = useLoad(api, path);
// Pass null as the path when there is nothing to load yet.
// When `refreshWhen` changes, the same address is loaded again.
export function useLoad(api, path, refreshWhen = null) {
  const [result, setResult] = useState(nothingLoaded);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted;

    api(path, { signal: controller.signal, isCurrent })
      .then(({ data, meta }) => {
        if (isCurrent()) setResult({ path, data, meta, error: null });
      })
      .catch((error) => {
        if (isCurrent()) setResult({ path, data: null, meta: null, error });
      });
    return () => controller.abort();
  }, [api, path, attempt, refreshWhen]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  // An answer for an earlier address must never be shown for this one.
  const current = result.path === path ? result : nothingLoaded;
  return {
    data: current.data,
    meta: current.meta,
    error: current.error,
    isLoading: Boolean(path) && result.path !== path,
    reload,
  };
}
