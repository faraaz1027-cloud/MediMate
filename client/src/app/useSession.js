import { useCallback, useEffect, useRef, useState } from "react";
import { request } from "./request.js";

// Keeps track of who is signed in, and gives every page one `api` function.
export function useSession() {
  const [user, setUser] = useState(null);
  const [isReady, setIsReady] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // The server only accepts changes that carry this token.
  const csrfToken = useRef("");

  const loadToken = useCallback(async (signal) => {
    const { data } = await request("/auth/csrf", { signal });
    csrfToken.current = data.csrfToken;
  }, []);

  // When a session ends, all requests of a page are refused together. They must
  // share one new token: with two, the cookie of one and the token of the other
  // do not match, and the server refuses the next sign-in.
  const renewal = useRef(null);
  const renewToken = useCallback(() => {
    renewal.current ??= loadToken().finally(() => {
      renewal.current = null;
    });
    return renewal.current;
  }, [loadToken]);

  // Every request goes through here. It adds the token, and goes back to the
  // sign-in page when the session has ended.
  const api = useCallback(
    async (path, options = {}) => {
      const { isCurrent = () => true, headers, ...rest } = options;
      const sentToken = csrfToken.current;
      const tokenHeader = options.method ? { "X-CSRF-Token": sentToken } : {};
      try {
        return await request(path, {
          ...rest,
          headers: {
            "Content-Type": "application/json",
            ...tokenHeader,
            ...headers,
          },
        });
      } catch (error) {
        // A new token means that this was solved while we waited for the answer.
        const isSolved = csrfToken.current !== sentToken;
        if (!isCurrent() || isSolved) throw error;
        // A rejected change was not saved. Get a new token so the person can
        // press the button again. Never send the change again by ourselves.
        const hasEnded = error.status === 401;
        try {
          if (hasEnded || error.code === "CSRF_REJECTED") await renewToken();
        } finally {
          // This shows the sign-in page, which only works with the new token.
          if (hasEnded) setUser(null);
        }
        throw error;
      }
    },
    [renewToken],
  );

  const refreshUser = useCallback(async () => {
    const { data } = await api("/auth/me");
    setUser(data);
  }, [api]);

  // Runs when the app opens, and again after "Reconnect to server".
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function connect() {
      try {
        await loadToken(signal);
        setIsConnected(true);
        const { data } = await request("/auth/me", { signal });
        setUser(data);
      } catch (error) {
        if (signal.aborted) return;
        // 401 only means that nobody is signed in yet.
        if (error.status !== 401) {
          setIsConnected(false);
          setConnectionError(error.message);
        }
      }
      if (!signal.aborted) setIsReady(true);
    }
    connect();
    return () => controller.abort();
  }, [attempt, loadToken]);

  function reconnect() {
    setIsReady(false);
    setConnectionError("");
    setAttempt((count) => count + 1);
  }

  // `action` is "login" or "register".
  async function signIn(action, details) {
    const { data } = await api("/auth/" + action, {
      method: "POST",
      body: JSON.stringify(details),
    });
    csrfToken.current = data.csrfToken;
    await refreshUser();
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" });
    try {
      await renewToken();
    } finally {
      setUser(null);
    }
  }

  return {
    user,
    api,
    isReady,
    isConnected,
    connectionError,
    reconnect,
    refreshUser,
    signIn,
    signOut,
  };
}
