import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseAnonKey, getSupabaseUrl, hasSupabaseEnv } from "./config";

export function createClient() {
  if (!hasSupabaseEnv()) {
    throw new Error(
      "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local."
    );
  }
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (anonKey.startsWith("sb_secret_")) {
    throw new Error(
      "Refusing to initialize browser Supabase client with a secret key."
    );
  }
  return createBrowserClient(url, anonKey);
}
