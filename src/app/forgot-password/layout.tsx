import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Forgot Password | RideCoffee",
  },
  description:
    "Request a secure password reset email for your RideCoffee account.",
};

export default function ForgotPasswordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
