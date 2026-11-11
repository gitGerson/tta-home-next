import type { Metadata } from "next";

// Agent PWA (installable CRM app) — CRM surfaces only
export const metadata: Metadata = {
  manifest: "/favicon/site.webmanifest",
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div>{children}</div>;
}
