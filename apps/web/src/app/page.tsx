import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { legacySkyDestination, type SkySearch } from "./constellation/observation-query";
import { LegacyObservatoryAlias } from "./legacy-observatory-alias";
import { HomePortal } from "./home-portal";
import { PublicShell } from "./public-shell";
import { publicSiteOrigin } from "@/lib/server-api";
import { homeTitle, siteDescription, siteName } from "@/lib/site-identity";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: homeTitle },
  description: siteDescription,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName,
    title: homeTitle,
    description: siteDescription,
    url: "/",
  },
  twitter: { card: "summary", title: homeTitle, description: siteDescription },
};

export default async function Home({ searchParams }: { searchParams: Promise<SkySearch> }) {
  const destination = legacySkyDestination(await searchParams);
  if (destination) permanentRedirect(destination);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": `${publicSiteOrigin()}/#website`,
            name: siteName,
            url: `${publicSiteOrigin()}/`,
            description: siteDescription,
            inLanguage: "ko-KR",
            author: {
              "@type": "Person",
              "@id": `${publicSiteOrigin()}/about#person`,
              name: "임장혁",
              url: `${publicSiteOrigin()}/about`,
            },
          }).replace(/</g, "\\u003c"),
        }}
      />
      <PublicShell entrance />
      <main className={styles.main}>
        <LegacyObservatoryAlias />
        <HomePortal />
      </main>
    </>
  );
}
