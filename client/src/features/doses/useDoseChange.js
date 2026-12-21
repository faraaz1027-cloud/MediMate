import { useRef, useState } from "react";

// Saves one action for a dose. The server wants the same one-time key twice: in
// the request and in the saved action, so one press can never count two doses.
export function useDoseChange(api, path, dose) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState(null);
  const lastRequest = useRef(null);

  async function change(address, fields) {
    if (isSaving) return null;
    setIsSaving(true);
    setError(null);

    // Trying the same change again reuses its key.
    const request = { ...fields, expectedRevision: dose.actionRevision };
    const content = JSON.stringify([address, request]);
    if (lastRequest.current?.content !== content) {
      lastRequest.current = { content, key: crypto.randomUUID() };
    }
    const { key } = lastRequest.current;

    try {
      const { data } = await api(path + address, {
        method: "POST",
        body: JSON.stringify({ ...request, clientRequestId: key }),
        headers: { "Idempotency-Key": key },
      });
      lastRequest.current = null;
      return data;
    } catch (problem) {
      setError(problem);
      return null;
    } finally {
      setIsSaving(false);
    }
  }

  return { change, isSaving, error };
}
