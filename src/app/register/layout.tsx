import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    absolute: "Create Your RideCoffee Account",
  },
  description:
    "Register a RideCoffee customer or coffee business owner account with email and password or optional Google sign-in.",
};

export default function RegisterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
