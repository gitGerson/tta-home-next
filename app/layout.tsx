import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Theme } from "@radix-ui/themes";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Tong Tji - Customer Relationship Management (CRM)",
  description: "Tong Tji Customer Relationship Management (CRM)",
  icons: {
    icon: [
      { url: "/favicon/favicon.ico" },
      { url: "/favicon/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  // PWA manifest is declared only by the CRM layouts ((auth), (dashboard)),
  // so customer-facing pages are never installable as the agent app.
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={plusJakartaSans.variable}
      style={{ margin: 0, padding: 0 }}
    >
      <body className={plusJakartaSans.className} style={{ margin: 0, padding: 0 }}>
        <Theme
          accentColor="jade"
          grayColor="sage"
          radius="medium"
          scaling="100%"
          style={
            {
              "--default-font-family": "var(--font-plus-jakarta-sans), sans-serif",
              "--heading-font-family": "var(--font-plus-jakarta-sans), sans-serif",
            } as CSSProperties
          }
        >
          {children}
        </Theme>
      </body>
    </html>
  );
}
