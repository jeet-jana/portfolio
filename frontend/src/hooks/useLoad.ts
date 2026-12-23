import { useCallback, useEffect, useRef, useState } from "react";

/** Loads data when `key` changes. Stale responses are ignored. */
export function useLoad<T>(loader: () => Promise<T>, key = "") {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const latest = useRef(loader);
  latest.current = loader;
  const sequence = useRef(0);

  const reload = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    try {
      const result = await latest.current();
      if (id === sequence.current) { setData(result); setError(""); }
    } catch (e) {
      if (id === sequence.current) setError((e as Error).message);
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [key, reload]);
  return { data, error, loading, reload, setData };
}
