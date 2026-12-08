export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
}

const RUNTIME_CONFIG_SYMBOL = Symbol.for("ridecoffee.supabase.publicConfig");

type GlobalWithSupabaseConfig = typeof globalThis & {
  [RUNTIME_CONFIG_SYMBOL]?: PublicSupabaseConfig;
};

function isServerSecretKey(key: string): boolean {
  return key.startsWith("sb_secret_");
}

function readDynamicServerEnv(key: string): string {
  if (typeof window !== "undefined" || typeof process === "undefined") {
    return "";
  }
  // Dynamic property lookup avoids Next.js / Turbopack build-time constant inlining on the server.
  const runtimeEnv = process.env;
  const raw = runtimeEnv[key];
  return typeof raw === "string" ? raw.trim() : "";
}

function readBrowserRuntimeFallback(): PublicSupabaseConfig | null {
  const store = (globalThis as GlobalWithSupabaseConfig)[RUNTIME_CONFIG_SYMBOL];
  return store ?? null;
}

export function setRuntimeSupabaseConfig(
  config: PublicSupabaseConfig | null | undefined
): void {
  if (!config) return;
  const url = config.url?.trim() ?? "";
  const anonKey = config.anonKey?.trim() ?? "";
  if (!url || !anonKey || isServerSecretKey(anonKey)) {
    return;
  }
  (globalThis as GlobalWithSupabaseConfig)[RUNTIME_CONFIG_SYMBOL] = {
    url,
    anonKey,
  };
}

export function clearRuntimeSupabaseConfig(): void {
  delete (globalThis as GlobalWithSupabaseConfig)[RUNTIME_CONFIG_SYMBOL];
}

export function getSupabaseUrl(): string {
  if (typeof window === "undefined") {
    return (
      readDynamicServerEnv("NEXT_PUBLIC_SUPABASE_URL") ||
      (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "")
    );
  }

  return (
    readBrowserRuntimeFallback()?.url ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "")
  );
}

export function getSupabaseAnonKey(): string {
  if (typeof window === "undefined") {
    return (
      readDynamicServerEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
      (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "")
    );
  }

  const candidate =
    readBrowserRuntimeFallback()?.anonKey ||
    (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "");

  return isServerSecretKey(candidate) ? "" : candidate;
}

export function hasSupabaseEnv(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function getPublicSupabaseConfig(): PublicSupabaseConfig | null {
  const url = getSupabaseUrl();
  const anonKey = getSupabaseAnonKey();
  if (!url || !anonKey || isServerSecretKey(anonKey)) {
    return null;
  }
  return { url, anonKey };
}

export function getAppBaseUrl(browserOrigin?: string): string {
  if (browserOrigin) {
    return browserOrigin.replace(/\/+$/, "");
  }
  const configured =
    readDynamicServerEnv("NEXT_PUBLIC_APP_URL") ||
    (process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "");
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
