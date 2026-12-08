export interface PublicSupabaseConfig {
  url: string;
  anonKey: string;
  appUrl?: string;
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

function parseHttpOrigin(
  raw?: string | null
): { origin: string; hostname: string } | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return {
      origin: parsed.origin.replace(/\/+$/, ""),
      hostname: parsed.hostname.toLowerCase(),
    };
  } catch {
    return null;
  }
}

function isLocalHostname(hostname: string): boolean {
  const clean = hostname.toLowerCase();
  return clean === "localhost" || clean === "127.0.0.1" || clean === "[::1]";
}

function isVercelHostname(hostname: string): boolean {
  const clean = hostname.toLowerCase();
  return clean === "vercel.app" || clean.endsWith(".vercel.app");
}

function getConfiguredAppOrigin(): { origin: string; hostname: string } | null {
  const raw =
    typeof window === "undefined"
      ? readDynamicServerEnv("NEXT_PUBLIC_APP_URL") ||
        (process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "")
      : readBrowserRuntimeFallback()?.appUrl ||
        (process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "");
  return parseHttpOrigin(raw);
}

export function setRuntimeSupabaseConfig(
  config: PublicSupabaseConfig | null | undefined
): void {
  if (!config) return;
  const url = config.url?.trim() ?? "";
  const anonKey = config.anonKey?.trim() ?? "";
  const appUrl = parseHttpOrigin(config.appUrl)?.origin;
  if (!url || !anonKey || isServerSecretKey(anonKey)) {
    return;
  }
  (globalThis as GlobalWithSupabaseConfig)[RUNTIME_CONFIG_SYMBOL] = {
    url,
    anonKey,
    ...(appUrl ? { appUrl } : {}),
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
  const appOrigin = getConfiguredAppOrigin();
  return {
    url,
    anonKey,
    ...(appOrigin ? { appUrl: appOrigin.origin } : {}),
  };
}

export function getAppBaseUrl(browserOrigin?: string): string {
  const configured = getConfiguredAppOrigin();
  const parsedBrowser = parseHttpOrigin(browserOrigin);

  if (parsedBrowser) {
    if (isLocalHostname(parsedBrowser.hostname)) {
      return parsedBrowser.origin;
    }
    // If a non-local canonical Production URL is configured via NEXT_PUBLIC_APP_URL
    // and the request came from a different Vercel preview/deployment URL, normalize
    // to the canonical Production origin so links never target protected deployments.
    if (
      configured &&
      !isLocalHostname(configured.hostname) &&
      parsedBrowser.origin !== configured.origin &&
      isVercelHostname(parsedBrowser.hostname)
    ) {
      return configured.origin;
    }
    return parsedBrowser.origin;
  }

  if (configured) {
    return configured.origin;
  }
  return "http://localhost:3000";
}

export function sanitizeNextPath(nextPath?: string | null): string | null {
  if (!nextPath) return null;
  // Reject control characters (CR/LF/tabs/NUL), protocol-relative paths (//),
  // and backslash tricks (/\evil.com) that browsers normalize to external URLs.
  if (
    /[\x00-\x1f\x7f]/.test(nextPath) ||
    !nextPath.startsWith("/") ||
    nextPath.startsWith("//") ||
    nextPath.startsWith("/\\")
  ) {
    return null;
  }

  try {
    const parsed = new URL(nextPath, "https://ridecoffee.local");
    if (parsed.origin !== "https://ridecoffee.local") {
      return null;
    }
    return nextPath;
  } catch {
    return null;
  }
}

export function resolveCallbackOrigin(request: Request): string {
  const requestUrl = new URL(request.url);
  const configured = getConfiguredAppOrigin();
  const forwardedHostRaw = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProtoRaw = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  let candidateOrigin = requestUrl.origin;

  if (forwardedHostRaw && /^[a-zA-Z0-9.-]+(?::\d+)?$/.test(forwardedHostRaw)) {
    const hostOnly = forwardedHostRaw.replace(/:\d+$/, "").toLowerCase();
    const isTrustedForwardedHost =
      hostOnly === requestUrl.hostname.toLowerCase() ||
      (isLocalHostname(requestUrl.hostname) && isLocalHostname(hostOnly)) ||
      (configured !== null && hostOnly === configured.hostname) ||
      (configured !== null &&
        !isLocalHostname(configured.hostname) &&
        isVercelHostname(hostOnly));

    if (isTrustedForwardedHost) {
      const defaultProto = isLocalHostname(hostOnly) ? "http" : "https";
      const configuredProto = configured?.origin.startsWith("http://")
        ? "http"
        : "https";
      const proto =
        isLocalHostname(hostOnly) &&
        (forwardedProtoRaw === "http" || forwardedProtoRaw === "https")
          ? forwardedProtoRaw
          : configured && hostOnly === configured.hostname
            ? configuredProto
            : defaultProto;
      candidateOrigin = `${proto}://${forwardedHostRaw}`;
    }
  }

  return getAppBaseUrl(candidateOrigin);
}

export function buildAuthCallbackUrl(
  nextPath?: string | null,
  browserOrigin?: string
): string {
  const callback = new URL("/auth/callback", getAppBaseUrl(browserOrigin));
  const safeNext = sanitizeNextPath(nextPath);
  if (safeNext) {
    callback.searchParams.set("next", safeNext);
  }
  return callback.toString();
}
