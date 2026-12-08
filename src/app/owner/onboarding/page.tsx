import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireAuthenticatedContext } from "@/lib/auth";
import { BusinessOnboardingForm } from "@/components/owner/BusinessOnboardingForm";

export const dynamic = "force-dynamic";

export default async function OwnerOnboardingPage() {
  const ctx = await requireAuthenticatedContext("/owner/onboarding");

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
      <Link
        href="/owner"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#65432F] hover:text-[#2D211B]"
      >
        <ArrowLeft className="h-4 w-4" /> Back to My Businesses
      </Link>

      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-[#A47756]">
          Business Onboarding
        </span>
        <h1 className="mt-1 font-display text-3xl font-bold text-[#2D211B]">
          Register Your Coffee Business
        </h1>
        <p className="mt-1 text-sm text-[#65432F]">
          Submit your coffee shop details to immediately activate your live
          storefront, menu catalog, inventory tracker, pickup order queue, and
          staff workspace.
        </p>
      </div>

      <BusinessOnboardingForm
        userId={ctx.userId}
        defaultEmail={ctx.email ?? ctx.profile.email ?? ""}
      />
    </div>
  );
}
