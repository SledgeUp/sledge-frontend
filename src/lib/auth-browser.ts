"use client";
import { createBrowserClient } from "@supabase/ssr";
export const authConfigured = !!(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);
export function browserAuth() {
  if (!authConfigured) throw new Error("Sign-in is not configured yet.");
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        name: "vertigo-consumer-auth",
        sameSite: "lax",
        path: "/",
      },
    },
  );
}

/** Read the hosted project's public provider settings so UI availability follows production. */
export async function googleProviderEnabled(signal?: AbortSignal): Promise<boolean> {
  if (!authConfigured) return false;
  const res = await fetch(new URL("/auth/v1/settings", process.env.NEXT_PUBLIC_SUPABASE_URL!), {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    signal, cache: "no-store",
  });
  if (!res.ok) return false;
  const settings = await res.json() as { external?: { google?: boolean } };
  return settings.external?.google === true;
}
