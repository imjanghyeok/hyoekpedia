import type { Metadata } from "next";
import { publicSiteOrigin } from "@/lib/server-api";
import { homeTitle, siteDescription, siteName } from "@/lib/site-identity";
import { RecoverySession } from "./workspace/recovery-session";
import { SiteFooter } from "./site-footer";
import "./globals.css";

export const metadata: Metadata = {
  verification: { google: "U3hLDxaZf0G1gRaQ3MPcT76TxDb0wMKPiZ29nppsqd4" },
  metadataBase: new URL(publicSiteOrigin()),
  title: {
    default: homeTitle,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
  alternates: { types: { "application/rss+xml": "/rss.xml" } },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <RecoverySession />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
