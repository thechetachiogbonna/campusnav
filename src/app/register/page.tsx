import type { Metadata } from "next";
import AuthForm from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Create an account | CampusNav ESUT",
  description: "Create a CampusNav account to save your favourite campus places.",
};

export default function RegisterPage() {
  return <AuthForm mode="register" />;
}
