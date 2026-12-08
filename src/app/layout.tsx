import type { Metadata } from "next";
import { connection } from "next/server";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { SetupBanner } from "@/components/SetupBanner";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { getCurrentUserContext } from "@/lib/auth";
import { getPublicSupabaseConfig, hasSupabaseEnv } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: {
    default: "RideCoffee — Multi-Business Coffee Ordering & Management Platform",
    template: "%s | RideCoffee",
  },
  description:
    "Discover independent coffee businesses on RideCoffee, customize pickup orders, manage your own coffee shop workspace, and collect permanent profile borders.",
  openGraph: {
    title: "RideCoffee — Multi-Business Coffee Ordering & Management Platform",
    description:
      "Discover independent coffee businesses on RideCoffee, customize pickup orders, manage your own coffee shop workspace, and collect permanent profile borders.",
    siteName: "RideCoffee",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "RideCoffee — Multi-Business Coffee Ordering & Management Platform",
    description:
      "Discover independent coffee businesses on RideCoffee, customize pickup orders, manage your own coffee shop workspace, and collect permanent profile borders.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const configured = hasSupabaseEnv();
  const publicSupabaseConfig = configured ? getPublicSupabaseConfig() : null;
  const ctx = configured ? await getCurrentUserContext() : null;

  return (
    <html lang="en" className="h-full scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col bg-[#F4EFE8] text-[#2D211B] antialiased">
        <Providers supabaseConfig={publicSupabaseConfig}>
          <SetupBanner configured={configured} />
          <Navbar
            profile={ctx?.profile ?? null}
            memberships={ctx?.memberships ?? []}
            supabaseConfigured={configured}
          />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
