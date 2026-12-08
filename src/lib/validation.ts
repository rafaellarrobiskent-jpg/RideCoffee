import { z } from "zod";
import {
  ICE_LEVELS,
  ORDER_STATUSES,
  PRODUCT_CATEGORIES,
  SUGAR_LEVELS,
} from "./domain";

export const businessSchema = z.object({
  name: z.string().trim().min(2, "Business name is required").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "Business slug is required")
    .max(120)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug may only contain lowercase letters, numbers, and hyphens"
    ),
  description: z.string().trim().max(2000).nullable().optional(),
  business_type: z.string().trim().min(2).max(60),
  logo_url: z.string().trim().max(2000).nullable().optional(),
  address: z.string().trim().min(4, "Address is required").max(500),
  contact_number: z.string().trim().min(5, "Contact number is required").max(30),
  email: z.string().trim().email("Valid business contact email is required").max(255),
  operating_hours: z.string().trim().min(3, "Operating hours are required").max(150),
  is_active: z.boolean().optional(),
});

export const staffInviteSchema = z.object({
  invited_email: z.string().trim().email("Valid staff email is required").max(255),
  invited_role: z.enum(["manager", "barista", "staff"]),
  expires_in_days: z.number().int().min(1).max(30).default(7),
});

export const createOrderSchema = z.object({
  business_id: z.string().uuid("Valid coffee business is required"),
  promotion_id: z.string().uuid().nullable().optional(),
  customer_notes: z.string().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        product_size_id: z.string().uuid(),
        quantity: z.number().int().min(1).max(50),
        sugar_level: z.enum(SUGAR_LEVELS as [string, ...string[]]),
        ice_level: z.enum(ICE_LEVELS as [string, ...string[]]),
        addons: z
          .array(
            z.object({
              add_on_id: z.string().uuid(),
              quantity: z.number().int().min(1).max(10),
            })
          )
          .default([]),
      })
    )
    .min(1, "Your cart is empty."),
});

export const updateOrderStatusSchema = z.object({
  new_status: z.enum(ORDER_STATUSES as [string, ...string[]]),
  notes: z.string().max(500).nullable().optional(),
});

export const categorySchema = z.object({
  name: z.enum(PRODUCT_CATEGORIES, {
    message:
      "Category must be one of: Hot Coffee, Iced Coffee, Matcha, Non-Coffee, or Frappe.",
  }),
  description: z.string().trim().max(500).nullable().optional(),
  is_active: z.boolean().default(true),
});

export const productSizeInputSchema = z.object({
  id: z.string().uuid().optional(),
  size_name: z.string().trim().min(1, "Size name required").max(30),
  price: z.number().positive("Price must be greater than 0"),
  is_available: z.boolean().default(true),
});

export const productAddonInputSchema = z.object({
  add_on_id: z.string().uuid(),
  additional_price: z.number().min(0, "Additional price cannot be negative"),
});

export const productIngredientInputSchema = z.object({
  ingredient_id: z.string().uuid(),
  quantity_required: z.number().positive("Required quantity must be positive"),
});

export const productSchema = z
  .object({
    category_id: z.string().uuid("Valid category is required"),
    event_id: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(2, "Product name is required").max(120),
    description: z.string().trim().max(1000).nullable().optional(),
    image_url: z.string().trim().max(2000).nullable().optional(),
    is_available: z.boolean().default(true),
    is_featured: z.boolean().default(false),
    requires_inventory: z.boolean().default(true),
    sizes: z.array(productSizeInputSchema).min(1, "At least one product size is required"),
    add_ons: z.array(productAddonInputSchema).default([]),
    ingredients: z.array(productIngredientInputSchema).default([]),
  })
  .refine((d) => !d.requires_inventory || d.ingredients.length > 0, {
    message:
      "Inventory-tracked products must include at least one recipe ingredient (or disable inventory tracking).",
    path: ["ingredients"],
  });

export const addOnSchema = z.object({
  name: z.string().trim().min(2, "Add-on name is required").max(80),
  description: z.string().trim().max(400).nullable().optional(),
  is_available: z.boolean().default(true),
});

export const ingredientSchema = z.object({
  name: z.string().trim().min(2, "Ingredient name is required").max(100),
  unit: z.string().trim().min(1, "Unit is required").max(20),
  current_stock: z.number().min(0, "Stock cannot be negative"),
  reorder_level: z.number().min(0, "Reorder level cannot be negative"),
  is_active: z.boolean().default(true),
});

export const inventoryTransactionSchema = z.object({
  ingredient_id: z.string().uuid(),
  transaction_type: z.enum(["stock_in", "stock_out", "adjustment"]),
  quantity: z.number().refine((v) => v !== 0, "Quantity cannot be zero"),
  reason: z.string().trim().max(500).nullable().optional(),
});

export const eventSchema = z
  .object({
    title: z.string().trim().min(2, "Event title is required").max(120),
    description: z.string().trim().max(2000).nullable().optional(),
    banner_url: z.string().trim().max(2000).nullable().optional(),
    start_date: z.string().min(1, "Start date is required"),
    end_date: z.string().min(1, "End date is required"),
    event_status: z.enum(["draft", "published", "archived"]).default("draft"),
  })
  .refine((d) => new Date(d.end_date) > new Date(d.start_date), {
    message: "End date must be later than start date",
    path: ["end_date"],
  });

export const promotionSchema = z
  .object({
    event_id: z.string().uuid().nullable().optional(),
    name: z.string().trim().min(2, "Promotion name is required").max(120),
    description: z.string().trim().max(1000).nullable().optional(),
    discount_type: z.enum(["percentage", "fixed_amount"]),
    discount_value: z.number().positive("Discount value must be greater than 0"),
    minimum_order_amount: z.number().min(0).default(0),
    maximum_discount: z.number().min(0).nullable().optional(),
    usage_limit: z.number().int().positive().nullable().optional(),
    start_date: z.string().min(1),
    end_date: z.string().min(1),
    is_active: z.boolean().default(true),
  })
  .refine((d) => new Date(d.end_date) > new Date(d.start_date), {
    message: "End date must be later than start date",
    path: ["end_date"],
  })
  .refine((d) => d.discount_type !== "percentage" || d.discount_value <= 100, {
    message: "Percentage discount cannot exceed 100%",
    path: ["discount_value"],
  });

export const profileBorderSchema = z.object({
  name: z.string().trim().min(2, "Border name is required").max(100),
  description: z.string().trim().max(500).nullable().optional(),
  image_url: z.string().trim().min(1, "Border image URL is required").max(2000),
  is_active: z.boolean().default(true),
});

export const eventRewardSchema = z.object({
  event_id: z.string().uuid(),
  profile_border_id: z.string().uuid(),
  required_completed_orders: z.number().int().min(0),
});

export const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  phone_number: z.string().trim().max(20).nullable().optional(),
  avatar_url: z.string().trim().max(2000).nullable().optional(),
  equipped_border_id: z.string().uuid().nullable().optional(),
});

export const registerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email address is required.")
  .max(255, "Email address must not exceed 255 characters.")
  .email(
    "Please enter a valid email address (for example, name@gmail.com or name@yahoo.com)."
  );

export const registerSchema = z
  .object({
    full_name: z
      .string()
      .trim()
      .min(2, "Please enter your full name (at least 2 characters).")
      .max(100, "Full name must not exceed 100 characters."),
    email: registerEmailSchema,
    phone_number: z
      .string()
      .trim()
      .max(20, "Phone number must not exceed 20 characters.")
      .optional()
      .default(""),
    account_type: z.enum(["customer", "business_owner"]),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .max(128, "Password must not exceed 128 characters."),
    confirm_password: z.string().min(1, "Please confirm your password."),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export const loginSchema = z.object({
  email: registerEmailSchema,
  password: z.string().min(1, "Please enter your password."),
});

export const forgotPasswordSchema = z.object({
  email: registerEmailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(128, "New password must not exceed 128 characters."),
    confirm_password: z.string().min(1, "Please confirm your new password."),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: "Passwords do not match.",
    path: ["confirm_password"],
  });

export function formatRegistrationAuthError(
  error: { code?: string; status?: number; message: string },
  email: string
): string {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    msg.includes("already registered") ||
    msg.includes("already exists")
  ) {
    return "An account with this email address already exists. Please sign in or reset your password.";
  }

  if (
    code === "over_email_send_rate_limit" ||
    error.status === 429 ||
    msg.includes("rate limit")
  ) {
    return "Email confirmation rate limit reached on Supabase Auth. Please wait before trying again, use Continue with Google, or configure a Custom SMTP provider in Supabase Authentication settings.";
  }

  if (
    code === "email_address_not_authorized" ||
    msg.includes("not authorized")
  ) {
    return "Supabase's default email service restricts signup emails to authorized project members. Configure a Custom SMTP provider in Supabase Authentication settings or use Continue with Google.";
  }

  if (
    code === "email_address_invalid" ||
    (msg.includes("email address") && msg.includes("invalid"))
  ) {
    return `Supabase Auth rejected "${email}" during confirmation delivery (generic test addresses like test@... or bounced addresses are blocked by Supabase's email filter). Please use a real Gmail, Yahoo, or Outlook address, or continue with Google.`;
  }

  if (code === "signup_disabled" || msg.includes("signups not allowed")) {
    return "Email registration is currently disabled in Supabase Auth settings.";
  }

  return error.message || "Could not complete registration.";
}

export function formatLoginAuthError(error: {
  code?: string;
  status?: number;
  message: string;
}): string {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "invalid_credentials" ||
    msg.includes("invalid login credentials")
  ) {
    return "Invalid email address or password. Please check your credentials and try again.";
  }

  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "Please verify your email address using the confirmation link sent to your inbox before signing in.";
  }

  if (
    code === "over_request_rate_limit" ||
    error.status === 429 ||
    msg.includes("rate limit")
  ) {
    return "Too many sign-in attempts right now. Please wait a moment and try again.";
  }

  return error.message || "Unable to sign in right now.";
}

export function formatForgotPasswordAuthError(
  error: { code?: string; status?: number; message: string },
  email: string
): string | null {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  // Never reveal whether an account exists for privacy
  if (code === "user_not_found" || msg.includes("user not found")) {
    return null;
  }

  if (
    code === "over_email_send_rate_limit" ||
    error.status === 429 ||
    msg.includes("rate limit")
  ) {
    return "Password recovery email rate limit reached on Supabase Auth. Please wait before requesting another link, or verify Custom SMTP settings in Supabase.";
  }

  if (
    code === "email_address_not_authorized" ||
    msg.includes("not authorized")
  ) {
    return "Supabase's default email service restricts recovery emails to authorized project members. Configure a Custom SMTP provider in Supabase Authentication settings.";
  }

  if (
    code === "email_address_invalid" ||
    (msg.includes("email address") && msg.includes("invalid"))
  ) {
    return `Supabase Auth rejected "${email}" for password recovery delivery. Please check the email address or Supabase email settings.`;
  }

  return error.message || "Could not process your password reset request right now.";
}

export function formatResetPasswordAuthError(error: {
  code?: string;
  status?: number;
  message: string;
}): string {
  const code = (error.code ?? "").toLowerCase();
  const msg = (error.message ?? "").toLowerCase();

  if (
    code === "same_password" ||
    msg.includes("different from the old password") ||
    msg.includes("same password")
  ) {
    return "Your new password must be different from your previous password.";
  }

  if (
    code === "session_not_found" ||
    code === "session_expired" ||
    msg.includes("session missing") ||
    msg.includes("expired") ||
    msg.includes("invalid jwt")
  ) {
    return "Your password recovery session has expired or is invalid. Please request a fresh password reset link.";
  }

  return error.message || "Could not update password.";
}

export function classifyRecoveryLinkError(
  errorCode?: string | null,
  errorDescription?: string | null
): string | null {
  const code = (errorCode ?? "").toLowerCase();
  const desc = (errorDescription ?? "").toLowerCase();

  if (!code && !desc) {
    return null;
  }

  if (code === "otp_expired" || desc.includes("expired")) {
    return "This password reset link has expired or was already used. Please request a fresh reset link below.";
  }

  if (
    code === "access_denied" ||
    code === "recovery_link_invalid" ||
    code === "auth_callback_failed" ||
    desc.includes("invalid") ||
    desc.includes("already")
  ) {
    return "This password reset link is invalid, incomplete, or has already been used. Please request a new reset link.";
  }

  return errorDescription || "Unable to verify this password reset link. Please request a new one.";
}

export const equipBorderSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("equip"),
    border_id: z.string().uuid("Invalid profile border ID.").nullable(),
  }),
  z.object({
    action: z.literal("unequip"),
    border_id: z.null().optional(),
  }),
]);

export const requestOwnershipTransferSchema = z.object({
  to_user_id: z.string().uuid("Select a valid active business team member."),
  notes: z.string().trim().max(500).nullable().optional(),
  expires_in_days: z.number().int().min(1).max(30).default(7),
});

export const respondOwnershipTransferSchema = z.object({
  action: z.enum(["accept", "decline", "cancel"]),
});

export const closeBusinessSchema = z.object({
  confirm_business_name: z
    .string()
    .trim()
    .min(1, "Enter your exact business name to confirm closure.")
    .max(120),
  acknowledge_permanent: z.literal(true, {
    errorMap: () => ({
      message: "You must acknowledge that permanent closure cannot be undone.",
    }),
  }),
  reason: z.string().trim().max(500).nullable().optional(),
});
