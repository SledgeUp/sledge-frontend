import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
export function configuredOrigin() {
  const raw = process.env.CONSUMER_APP_ORIGIN ?? "http://127.0.0.1:3200";
  const u = new URL(raw);
  if (u.origin !== raw || !["http:", "https:"].includes(u.protocol))
    throw new Error("Configure an exact consumer origin.");
  if (
    u.protocol !== "https:" &&
    !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)
  )
    throw new Error("Hosted consumer origins require HTTPS.");
  return raw;
}
export async function serverAuth() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      name: "vertigo-consumer-auth",
      sameSite: "lax",
      secure: configuredOrigin().startsWith("https:"),
      path: "/",
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items)
          store.set(name, value, options);
      },
    },
  });
}
