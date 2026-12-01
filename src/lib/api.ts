"use client";
// Point the shared request() client at sledge-backend and attach the Supabase access token.
import { configureRequest } from "@vertigo/consumer-contracts";
import { authConfigured, browserAuth } from "./auth-browser";
import { API_URL } from "./backend";

configureRequest({
  baseUrl: API_URL,
  getToken: async () => (authConfigured ? ((await browserAuth().auth.getSession()).data.session?.access_token ?? null) : null),
});
