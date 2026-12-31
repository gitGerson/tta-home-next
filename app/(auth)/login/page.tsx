import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import LoginForm from "@/modules/auth/components/LoginForm";

export const metadata: Metadata = {
  title: "Tong Tji App | Login",
  description: "Sign in with your LDAP account to access Tong Tji App",
};

interface LoginPageProps {
  searchParams?: Promise<{
    callbackUrl?: string;
  }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const session = await getSession();
  if (session) {
    redirect("/");
  }
  const { callbackUrl } = (await searchParams) || {};
  return <LoginForm callbackUrl={callbackUrl} />;
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense fallback={null}>
      <LoginContent {...props} />
    </Suspense>
  );
}
