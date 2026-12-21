import { useRef, useState } from "react";

// Sends changes to the server.
// Use: const { save, isSaving, error, clearError } = useSave(api);
//      const saved = await save("POST", path, body);
// `saved` is the server's answer, or null if it failed.
// Inside a ValidatedForm, return getFailure() so the wrong field gets marked.
export function useSave(api) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const isRunning = useRef(false);
  const lastRequest = useRef(null);
  const lastError = useRef(null);

  async function save(method, path, body) {
    // Ignore a second press while the first one is still being saved.
    if (isRunning.current) return null;
    isRunning.current = true;
    setIsSaving(true);
    setError(null);
    lastError.current = null;

    // Trying the same change again reuses its key, so the server saves it once.
    const content = JSON.stringify([method, path, body]);
    if (lastRequest.current?.content !== content) {
      lastRequest.current = { content, key: crypto.randomUUID() };
    }

    try {
      const { data } = await api(path, {
        method,
        body: JSON.stringify(body),
        headers: { "Idempotency-Key": lastRequest.current.key },
      });
      lastRequest.current = null;
      return data;
    } catch (problem) {
      setError(problem);
      lastError.current = problem;
      return null;
    } finally {
      isRunning.current = false;
      setIsSaving(false);
    }
  }

  return {
    save,
    isSaving,
    error,
    clearError: () => setError(null),
    getFailure: () => ({ error: lastError.current }),
  };
}
