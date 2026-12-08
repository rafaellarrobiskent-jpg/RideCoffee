import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRuntimeSupabaseConfig,
  getPublicSupabaseConfig,
  getSupabaseAnonKey,
  getSupabaseUrl,
  hasSupabaseEnv,
  setRuntimeSupabaseConfig,
} from "../supabase/config";

const mockCreateBrowserClient = vi.fn();

vi.mock("@supabase/ssr", async () => {
  const actual = await vi.importActual<typeof import("@supabase/ssr")>("@supabase/ssr");
  return {
    ...actual,
    createBrowserClient: (...args: unknown[]) => mockCreateBrowserClient(...args),
  };
});

import { createClient } from "../supabase/client";

const TEST_URL = "https://exampleproject.supabase.co";
const TEST_PUBLISHABLE_KEY = "sb_publishable_example_public_key_12345";

describe("Supabase runtime environment configuration and client initialization", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    vi.clearAllMocks();
    clearRuntimeSupabaseConfig();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    clearRuntimeSupabaseConfig();
    vi.unstubAllEnvs();
    if (originalWindow === undefined) {
      // @ts-expect-error restoring undefined server-like global window
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  });

  it("accepts NEXT_PUBLIC_SUPABASE_URL and sb_publishable_ NEXT_PUBLIC_SUPABASE_ANON_KEY at server runtime", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", `  ${TEST_URL}  `);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", `  ${TEST_PUBLISHABLE_KEY}  `);

    expect(getSupabaseUrl()).toBe(TEST_URL);
    expect(getSupabaseAnonKey()).toBe(TEST_PUBLISHABLE_KEY);
    expect(hasSupabaseEnv()).toBe(true);
    expect(getPublicSupabaseConfig()).toEqual({
      url: TEST_URL,
      anonKey: TEST_PUBLISHABLE_KEY,
    });
  });

  it("reports unconfigured when either required Supabase variable is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", TEST_PUBLISHABLE_KEY);

    expect(hasSupabaseEnv()).toBe(false);
    expect(getPublicSupabaseConfig()).toBeNull();

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", TEST_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(hasSupabaseEnv()).toBe(false);
    expect(getPublicSupabaseConfig()).toBeNull();
  });

  it("supports browser client initialization from hydrated runtime public config when process.env is empty", () => {
    // Simulate browser environment where build-time NEXT_PUBLIC_* was empty
    // @ts-expect-error minimal browser global marker for unit test
    globalThis.window = {};
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");

    expect(hasSupabaseEnv()).toBe(false);
    expect(() => createClient()).toThrow(
      "Supabase environment variables are not configured."
    );

    setRuntimeSupabaseConfig({
      url: TEST_URL,
      anonKey: TEST_PUBLISHABLE_KEY,
    });

    expect(hasSupabaseEnv()).toBe(true);
    expect(getSupabaseUrl()).toBe(TEST_URL);
    expect(getSupabaseAnonKey()).toBe(TEST_PUBLISHABLE_KEY);

    mockCreateBrowserClient.mockReturnValue({ auth: {} });
    createClient();
    expect(mockCreateBrowserClient).toHaveBeenCalledWith(
      TEST_URL,
      TEST_PUBLISHABLE_KEY
    );
  });

  it("refuses secret keys in public/browser configuration and never passes secrets from RootLayout", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", TEST_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_secret_should_never_expose");

    expect(getPublicSupabaseConfig()).toBeNull();

    // @ts-expect-error minimal browser global marker for unit test
    globalThis.window = {};
    setRuntimeSupabaseConfig({
      url: TEST_URL,
      anonKey: "sb_secret_should_never_expose",
    });
    expect(getSupabaseAnonKey()).toBe("");
    expect(hasSupabaseEnv()).toBe(false);

    const rootDir = process.cwd();
    const configSrc = fs.readFileSync(
      path.join(rootDir, "src", "lib", "supabase", "config.ts"),
      "utf8"
    );
    const clientSrc = fs.readFileSync(
      path.join(rootDir, "src", "lib", "supabase", "client.ts"),
      "utf8"
    );
    const providersSrc = fs.readFileSync(
      path.join(rootDir, "src", "components", "Providers.tsx"),
      "utf8"
    );
    const layoutSrc = fs.readFileSync(
      path.join(rootDir, "src", "app", "layout.tsx"),
      "utf8"
    );

    expect(configSrc).not.toContain("SERVICE_ROLE");
    expect(clientSrc).not.toContain("SERVICE_ROLE");
    expect(providersSrc).not.toContain("SERVICE_ROLE");
    expect(layoutSrc).toContain("await connection()");
    expect(layoutSrc).toContain("getPublicSupabaseConfig()");
    expect(layoutSrc).toContain("<Providers supabaseConfig={publicSupabaseConfig}>");
    expect(layoutSrc).toContain("<SetupBanner configured={configured} />");
  });
});
