"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { API_URL } from "../lib/backend";
import { type ExploreFeed } from "@vertigo/consumer-contracts";

let pending: Promise<ExploreFeed> | undefined;
function read() {
  return (pending ??= fetch(API_URL + "/api/v1/explore", {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  })
    .then(async (response) => {
      const body = await response.json();
      if (!response.ok || !body.ok || !Array.isArray(body.data?.pools))
        throw new Error("Feed unavailable");
      return body.data as ExploreFeed;
    })
    .finally(() => {
      pending = undefined;
    }));
}

export function useFeed(initial: ExploreFeed | null = null) {
  const [feed, setFeed] = useState(initial);
  const [updated, setUpdated] = useState(0);
  const [error, setError] = useState("");
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const version = ++sequence.current;
    try {
      const next = await read();
      if (version !== sequence.current) return;
      setFeed(next);
      setUpdated(Date.parse(next.asOf ?? "") || Date.now());
      setError("");
    } catch {
      if (version === sequence.current) setError("Couldn’t refresh pools.");
    }
  }, []);
  useEffect(() => {
    function refresh() {
      if (!document.hidden) void load();
    }
    refresh();
    const id = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      sequence.current++;
      clearInterval(id);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);
  return { feed, updated, error, load };
}
