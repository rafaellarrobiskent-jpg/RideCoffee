import fs from "fs";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  classifyRecoveryLinkError,
  forgotPasswordSchema,
  formatForgotPasswordAuthError,
  formatLoginAuthError,
  formatRegistrationAuthError,
  formatResetPasswordAuthError,
  loginSchema,
  registerEmailSchema,
  registerSchema,
  resetPasswordSchema,
} from "../validation";
import { buildAuthCallbackUrl, getAppBaseUrl } from "../supabase/config";

const mockCreateServerSupabaseClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: (...args: unknown[]) =>
    mockCreateServerSupabaseClient(...args),
}));

vi.mock("@/lib/supabase/config", async () => {
  const actual = await vi.importActual<typeof import("@/lib/supabase/config")>(
    "@/lib/supabase/config"
  );
  return {
    ...actual,
    hasSupabaseEnv: () => true,
  };
});

import { GET as authCallbackGet } from "@/app/auth/callback/route";

const rootDir = process.cwd();

function buildPayload(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    full_name: "Maria Santos",
    email: "maria.santos@gmail.com",
    phone_number: "",
    account_type: "customer",
    password: "CoffeePassword123",
    confirm_password: "CoffeePassword123",
    ...overrides,
  };
}

describe("Registration, login, forgot-password & reset-password schemas", () => {
  it("accepts valid Gmail, Yahoo, Outlook, and custom domain emails and normalizes case/whitespace", () => {
    const validEmails = [
      "test@gmail.com",
      "  Maria.Santos+coffee@Gmail.com  ",
      "coffee.fan@yahoo.com",
      "barista_ph@yahoo.com.ph",
      "roaster@ymail.com",
      "owner@outlook.com",
      "brew@hotmail.com",
      "hello@ridecoffee.shop",
    ];

    for (const candidate of validEmails) {
      const parsedReg = registerEmailSchema.safeParse(candidate);
      expect(parsedReg.success, `Expected valid email: ${candidate}`).toBe(true);
      if (parsedReg.success) {
        expect(parsedReg.data).toBe(candidate.trim().toLowerCase());
      }

      expect(forgotPasswordSchema.safeParse({ email: candidate }).success).toBe(
        true
      );
      expect(
        loginSchema.safeParse({ email: candidate, password: "Password123" })
          .success
      ).toBe(true);
    }
  });

  it("rejects genuinely invalid email formats across auth forms", () => {
    const invalidEmails = [
      "",
      "   ",
      "not-an-email",
      "@gmail.com",
      "user@",
      "user@gmail",
      "user name@gmail.com",
      "user@.com",
      "user@@yahoo.com",
    ];

    for (const candidate of invalidEmails) {
      expect(
        registerEmailSchema.safeParse(candidate).success,
        `Expected invalid email rejection: ${candidate}`
      ).toBe(false);
      expect(forgotPasswordSchema.safeParse({ email: candidate }).success).toBe(
        false
      );
    }
  });

  it("enforces registration fields, optional phone, password length, confirmation match, and roles", () => {
    expect(registerSchema.safeParse(buildPayload({ full_name: "" })).success).toBe(
      false
    );
    expect(registerSchema.safeParse(buildPayload({ full_name: "A" })).success).toBe(
      false
    );
    expect(registerSchema.safeParse(buildPayload({ email: "" })).success).toBe(false);

    expect(
      registerSchema.safeParse(buildPayload({ phone_number: undefined })).success
    ).toBe(true);
    expect(registerSchema.safeParse(buildPayload({ phone_number: "" })).success).toBe(
      true
    );
    expect(
      registerSchema.safeParse(buildPayload({ phone_number: "09171234567" })).success
    ).toBe(true);

    expect(
      registerSchema.safeParse(
        buildPayload({ password: "short", confirm_password: "short" })
      ).success
    ).toBe(false);
    expect(
      registerSchema.safeParse(
        buildPayload({ confirm_password: "DifferentPassword123" })
      ).success
    ).toBe(false);

    expect(
      registerSchema.safeParse(buildPayload({ account_type: "customer" })).success
    ).toBe(true);
    expect(
      registerSchema.safeParse(
        buildPayload({ email: "shop@yahoo.com", account_type: "business_owner" })
      ).success
    ).toBe(true);
    expect(
      registerSchema.safeParse(buildPayload({ account_type: "staff" })).success
    ).toBe(false);
    expect(
      registerSchema.safeParse(buildPayload({ account_type: "platform_admin" }))
        .success
    ).toBe(false);
  });

  it("validates reset-password minimum length and matching confirmation", () => {
    expect(
      resetPasswordSchema.safeParse({
        password: "NewCoffeePassword123",
        confirm_password: "NewCoffeePassword123",
      }).success
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        password: "short",
        confirm_password: "short",
      }).success
    ).toBe(false);

    const mismatch = resetPasswordSchema.safeParse({
      password: "NewCoffeePassword123",
      confirm_password: "WrongConfirm123",
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.message).toBe("Passwords do not match.");
    }
  });

  it("formats registration, login, forgot-password, and recovery errors securely", () => {
    expect(
      formatRegistrationAuthError(
        { code: "user_already_exists", message: "User already registered" },
        "existing@gmail.com"
      )
    ).toContain("already exists");

    expect(
      formatRegistrationAuthError(
        {
          code: "over_email_send_rate_limit",
          status: 429,
          message: "email rate limit exceeded",
        },
        "user@yahoo.com"
      )
    ).toContain("rate limit");

    expect(
      formatRegistrationAuthError(
        {
          code: "email_address_invalid",
          message: 'Email address "test@gmail.com" is invalid',
        },
        "test@gmail.com"
      )
    ).toContain('Supabase Auth rejected "test@gmail.com"');

    expect(
      formatLoginAuthError({
        code: "invalid_credentials",
        message: "Invalid login credentials",
      })
    ).toBe(
      "Invalid email address or password. Please check your credentials and try again."
    );
    expect(
      formatLoginAuthError({
        code: "email_not_confirmed",
        message: "Email not confirmed",
      })
    ).toContain("verify your email address");

    // Privacy check: user_not_found never reveals non-registration
    expect(
      formatForgotPasswordAuthError(
        { code: "user_not_found", message: "User not found" },
        "nobody@gmail.com"
      )
    ).toBeNull();
    expect(
      formatForgotPasswordAuthError(
        { code: "over_email_send_rate_limit", status: 429, message: "limit" },
        "user@yahoo.com"
      )
    ).toContain("rate limit");

    expect(
      formatResetPasswordAuthError({
        code: "same_password",
        message: "New password should be different from the old password.",
      })
    ).toContain("different from your previous password");

    expect(classifyRecoveryLinkError("otp_expired", "Email link is invalid or has expired")).toContain(
      "expired"
    );
    expect(classifyRecoveryLinkError("access_denied", "Link invalid")).toContain(
      "invalid"
    );
  });

  it("builds local and production auth callback redirect URLs safely", () => {
    expect(
      buildAuthCallbackUrl("/reset-password", "http://localhost:3000")
    ).toBe("http://localhost:3000/auth/callback?next=%2Freset-password");
    expect(
      buildAuthCallbackUrl("/owner/onboarding", "https://ridecoffee.vercel.app/")
    ).toBe("https://ridecoffee.vercel.app/auth/callback?next=%2Fowner%2Fonboarding");
    expect(buildAuthCallbackUrl("//evil.example", "https://ridecoffee.app")).toBe(
      "https://ridecoffee.app/auth/callback"
    );
    expect(getAppBaseUrl("http://localhost:3000/")).toBe("http://localhost:3000");
  });
});

describe("Auth pages branding and /auth/callback recovery handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses RideCoffee branding across signup, login, forgot-password, and reset-password pages", () => {
    const authFiles = [
      path.join(rootDir, "src", "app", "register", "page.tsx"),
      path.join(rootDir, "src", "app", "register", "layout.tsx"),
      path.join(rootDir, "src", "app", "login", "page.tsx"),
      path.join(rootDir, "src", "app", "login", "layout.tsx"),
      path.join(rootDir, "src", "app", "forgot-password", "page.tsx"),
      path.join(rootDir, "src", "app", "forgot-password", "layout.tsx"),
      path.join(rootDir, "src", "app", "reset-password", "page.tsx"),
      path.join(rootDir, "src", "app", "reset-password", "layout.tsx"),
    ];

    for (const filePath of authFiles) {
      expect(fs.existsSync(filePath), `Expected auth file: ${filePath}`).toBe(true);
      const content = fs.readFileSync(filePath, "utf8");
      expect(content, `Unexpected old brand in ${filePath}`).not.toMatch(
        /SonatCoffee/i
      );
    }

    const registerPage = fs.readFileSync(authFiles[0], "utf8");
    const loginPage = fs.readFileSync(authFiles[2], "utf8");
    const forgotPage = fs.readFileSync(authFiles[4], "utf8");
    const resetPage = fs.readFileSync(authFiles[6], "utf8");

    expect(registerPage).toContain("Create Your RideCoffee Account");
    expect(registerPage).toContain("Continue with Google");
    expect(registerPage).toContain("Continue with GitHub");
    expect(registerPage).toContain('provider: "github"');
    expect(registerPage).toContain("data.user.identities.length === 0");
    expect(registerPage).toContain("Email Address *");
    expect(registerPage).toContain('placeholder="you@gmail.com"');
    expect(registerPage).not.toContain("yahoo.com");
    expect(registerPage).not.toContain("outlook.com");
    expect(registerPage).not.toContain("<datalist");
    expect(registerPage).not.toContain("Works with Gmail, Yahoo, Outlook");
    expect(registerPage).not.toContain("no Google account required");
    expect(loginPage).toContain("Sign In to RideCoffee");
    expect(loginPage).toContain("Email Address");
    expect(loginPage).toContain('placeholder="you@gmail.com"');
    expect(loginPage).not.toContain("yahoo.com");
    expect(loginPage).not.toContain("outlook.com");
    expect(loginPage).not.toContain("<datalist");
    expect(loginPage).toContain('href="/forgot-password"');
    expect(loginPage).toContain("Continue with Google");
    expect(loginPage).toContain("Continue with GitHub");
    expect(loginPage).toContain('provider: "github"');
    expect(forgotPage).toContain("Email Address *");
    expect(forgotPage).toContain('placeholder="you@gmail.com"');
    expect(forgotPage).not.toContain("yahoo.com");
    expect(forgotPage).not.toContain("outlook.com");
    expect(forgotPage).not.toContain("<datalist");
    expect(forgotPage).toContain("resetPasswordForEmail");
    expect(forgotPage).toContain("Send Reset Link");
    expect(forgotPage).toContain("Return to Login");
    expect(resetPage).toContain("Save New Password");
    expect(resetPage).toContain("supabase.auth.updateUser");
    expect(resetPage).toContain("supabase.auth.signOut");
  });

  it("removes user-facing SonatCoffee references across all app pages and UI components while preserving technical identifiers", () => {
    const collectFiles = (dir: string): string[] => {
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          results.push(...collectFiles(fullPath));
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          results.push(fullPath);
        }
      }
      return results;
    };

    const uiFiles = [
      ...collectFiles(path.join(rootDir, "src", "app")),
      ...collectFiles(path.join(rootDir, "src", "components")),
    ];

    for (const filePath of uiFiles) {
      const content = fs
        .readFileSync(filePath, "utf8")
        .replace(/sonatcoffee-(?:media|private)/g, "")
        .replace(/sonatcoffee_multitenant_cart_v2/g, "")
        .replace(/sonatcoffee:cart-changed/g, "");
      expect(content, `Unexpected user-facing old brand in ${filePath}`).not.toMatch(
        /sonatcoffee/i
      );
    }

    const layout = fs.readFileSync(path.join(rootDir, "src", "app", "layout.tsx"), "utf8");
    const navbar = fs.readFileSync(path.join(rootDir, "src", "components", "Navbar.tsx"), "utf8");
    const footer = fs.readFileSync(path.join(rootDir, "src", "components", "Footer.tsx"), "utf8");
    expect(layout).toContain("RideCoffee — Multi-Business Coffee Ordering & Management Platform");
    expect(navbar).toContain("RideCoffee");
    expect(footer).toContain("RideCoffee Multi-Business Platform");
  });

  it("handles valid, expired, and invalid recovery callbacks properly in /auth/callback", async () => {
    // 1. Expired recovery callback from Supabase redirects to /reset-password with error_code
    const expiredRes = await authCallbackGet(
      new Request(
        "http://localhost:3000/auth/callback?next=%2Freset-password&error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"
      )
    );
    expect(expiredRes.status).toBe(307);
    const expiredLoc = expiredRes.headers.get("location") ?? "";
    expect(expiredLoc).toContain("/reset-password");
    expect(expiredLoc).toContain("error_code=otp_expired");

    // 2. Failed PKCE code exchange for recovery redirects cleanly to /reset-password
    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({
          error: { code: "recovery_link_invalid", message: "Code expired" },
        }),
      },
    });
    const failedExchangeRes = await authCallbackGet(
      new Request(
        "http://localhost:3000/auth/callback?code=bad-code&next=%2Freset-password"
      )
    );
    expect(failedExchangeRes.status).toBe(307);
    expect(failedExchangeRes.headers.get("location")).toContain(
      "/reset-password?error_code=recovery_link_invalid"
    );

    // 3. Valid token_hash recovery link verifies OTP and redirects to /reset-password
    const verifyOtp = vi.fn().mockResolvedValue({ error: null });
    mockCreateServerSupabaseClient.mockResolvedValue({
      auth: {
        verifyOtp,
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "u-1" } } }),
      },
      rpc: vi.fn().mockResolvedValue({ data: { provisioned: true }, error: null }),
    });
    const validOtpRes = await authCallbackGet(
      new Request(
        "http://localhost:3000/auth/callback?token_hash=abcdef123456&type=recovery"
      )
    );
    expect(verifyOtp).toHaveBeenCalledWith({
      token_hash: "abcdef123456",
      type: "recovery",
    });
    expect(validOtpRes.status).toBe(307);
    expect(validOtpRes.headers.get("location")).toBe(
      "http://localhost:3000/reset-password"
    );
  });
});
