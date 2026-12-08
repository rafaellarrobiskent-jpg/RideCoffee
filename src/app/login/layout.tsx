import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Sign In to RideCoffee",
  },
  description:
    "Sign in to your RideCoffee customer, business owner, or staff account.",
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
