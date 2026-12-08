export function getSupabaseUrl(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
}

export function getSupabaseAnonKey(): string {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
}

export function hasSupabaseEnv(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function getAppBaseUrl(browserOrigin?: string): string {
  if (browserOrigin) {
    return browserOrigin.replace(/\/+$/, "");
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

export function buildAuthCallbackUrl(
  nextPath?: string | null,
  browserOrigin?: string
): string {
  const callback = new URL("/auth/callback", getAppBaseUrl(browserOrigin));
  if (nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")) {
    callback.searchParams.set("next", nextPath);
  }
  return callback.toString();
}
