import { useCallback, useEffect, useState } from "react";

const emptyList = { path: null, rows: [], data: null, meta: null, error: null };

// Most lists are sent as a plain list. Some sit inside a larger answer.
const wholeAnswer = (data) => data;

// Loads a list a page at a time.
// Use: const list = useList(api, path); list.rows; list.loadMore();
// `getRows` says where the rows are in the answer. Define it outside the
// component, so it stays the same function.
export function useList(api, path, getRows = wholeAnswer) {
  const [list, setList] = useState(emptyList);
  const [attempt, setAttempt] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  useEffect(() => {
    if (!path) return undefined;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted;

    api(path, { signal: controller.signal, isCurrent })
      .then(({ data, meta }) => {
        if (!isCurrent()) return;
        setList({ path, rows: getRows(data), data, meta, error: null });
      })
      .catch((error) => {
        if (isCurrent()) setList({ ...emptyList, path, error });
      });
    return () => controller.abort();
  }, [api, path, attempt, getRows]);

  const current = list.path === path ? list : emptyList;
  const nextCursor = current.meta?.nextCursor || null;

  async function loadMore() {
    const separator = path.includes("?") ? "&" : "?";
    const nextPath = `${path}${separator}cursor=${encodeURIComponent(nextCursor)}`;
    setIsLoadingMore(true);
    try {
      const { data, meta } = await api(nextPath);
      setList((old) => {
        // Ignore the page if the person has changed the search meanwhile.
        if (old.path !== path) return old;
        const rows = [...old.rows, ...getRows(data)];
        return { ...old, rows, meta, error: null };
      });
    } catch (error) {
      setList((old) => (old.path === path ? { ...old, error } : old));
    } finally {
      setIsLoadingMore(false);
    }
  }

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  return {
    rows: current.rows,
    data: current.data,
    meta: current.meta,
    error: current.error,
    isLoading: Boolean(path) && list.path !== path,
    hasMore: Boolean(nextCursor),
    isLoadingMore,
    loadMore,
    reload,
  };
}
