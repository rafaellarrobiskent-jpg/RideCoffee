"use client";

import React, { useEffect } from "react";
import {
  setRuntimeSupabaseConfig,
  type PublicSupabaseConfig,
} from "@/lib/supabase/config";
import { CartProvider } from "./CartContext";
import { ToastProvider } from "./ToastProvider";

export function Providers({
  children,
  supabaseConfig,
}: {
  children: React.ReactNode;
  supabaseConfig?: PublicSupabaseConfig | null;
}) {
  if (typeof window !== "undefined" && supabaseConfig) {
    setRuntimeSupabaseConfig(supabaseConfig);
  }

  useEffect(() => {
    if (supabaseConfig) {
      setRuntimeSupabaseConfig(supabaseConfig);
    }
  }, [supabaseConfig]);

  return (
    <ToastProvider>
      <CartProvider>{children}</CartProvider>
    </ToastProvider>
  );
}
