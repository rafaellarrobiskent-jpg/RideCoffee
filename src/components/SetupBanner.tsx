import React from "react";
import { AlertTriangle } from "lucide-react";

export function SetupBanner({ configured }: { configured: boolean }) {
  if (configured) return null;

  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-950">
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 text-xs sm:text-sm">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
        <p>
          <strong>Supabase setup required:</strong> Configure{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
            NEXT_PUBLIC_SUPABASE_URL
          </code>{" "}
          and{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>{" "}
          in <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">.env.local</code>{" "}
          and execute <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-xs">supabase/schema.sql</code>{" "}
          to enable live database and authentication features.
        </p>
      </div>
    </div>
  );
}
