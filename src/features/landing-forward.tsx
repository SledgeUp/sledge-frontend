"use client";
// Links shared before the landing page existed (sledgeup.vercel.app/#invite=…, /#/g/…, /#pool=…)
// keep working: any app hash route on "/" is forwarded to the app at /app with the same hash.
import { useEffect } from "react";

const APP_HASH = /^#(\/|(invite|pool|stream|slip|practice|parlay)=)/;

export function LandingForward() {
  useEffect(() => {
    const forward = () => {
      const { hash, search } = window.location;
      if (APP_HASH.test(hash) || new URLSearchParams(search).has("authError")) window.location.replace("/app" + search + hash);
    };
    forward();
    window.addEventListener("hashchange", forward);
    return () => window.removeEventListener("hashchange", forward);
  }, []);
  return null;
}
