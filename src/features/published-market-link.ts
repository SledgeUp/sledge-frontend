"use client";

import { useEffect, useState } from "react";

export function usePublishedMarketLink<T>(
  key: string,
  save: (market: T) => Promise<void>,
) {
  const [pending, setPending] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      setPending(JSON.parse(sessionStorage.getItem(key) ?? "null") as T | null);
    } catch {
      setPending(null);
    }
  }, [key]);
  const finish = async (market: T) => {
    setPending(market);
    setError("");
    setBusy(true);
    try {
      sessionStorage.setItem(key, JSON.stringify(market));
    } catch {
      /* retry remains available on this screen */
    }
    try {
      await save(market);
      setPending(null);
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* successful links are idempotent */
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Couldn’t link the published market.",
      );
    } finally {
      setBusy(false);
    }
  };
  return { pending, error, busy, finish };
}
