import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Reset Password | RideCoffee",
  },
  description: "Set a new password for your RideCoffee account.",
};

export default function ResetPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
