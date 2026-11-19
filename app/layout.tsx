import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Cross-platform neo-grotesque fallback for non-Apple OSes; macOS/iOS render
// native SF Pro Display & SF Pro Text first via -apple-system / BlinkMacSystemFont.
const sfFallback = Inter({
  variable: "--font-sf-fallback",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "PropertyFix AI — AI maintenance & contractor dispatch for property teams",
    template: "%s · PropertyFix AI",
  },
  description:
    "Tenants report issues in seconds. AI triages urgency and trade, drafts a clean job ticket, and dispatches the right contractor — while landlords stay informed. Built for UK property agencies.",
  openGraph: {
    title: "PropertyFix AI",
    description:
      "AI maintenance triage and contractor dispatch for property agencies, landlords, and property managers.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${sfFallback.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
