import { Constellation } from "../constellation/constellation";
import { parseSkySelection, type SkySearch } from "../constellation/observation-query";
import type { Metadata } from "next";
import { getPublicKnowledgePage } from "@/lib/public-server";
import { RecentWork } from "../journal/recent-work";
import styles from "../page.module.css";
import { PublicShell } from "../public-shell";
import { siteDescription, siteName } from "@/lib/site-identity";
import { DailyWord } from "../daily-word";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Main",
  description: siteDescription,
  alternates: { canonical: "/main" },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName,
    title: `Main | ${siteName}`,
    description: siteDescription,
    url: "/main",
  },
  twitter: { card: "summary", title: `Main | ${siteName}`, description: siteDescription },
};

export default async function Main({ searchParams }: { searchParams: Promise<SkySearch> }) {
  const query = await searchParams;
  const selection = parseSkySelection(query);
  const [result, sky, word, journals] = await Promise.all([
    getPublicKnowledgePage(0, 7, undefined, undefined, undefined, "UPDATED"),
    Constellation({ selection }),
    DailyWord(),
    getPublicKnowledgePage(0, 3, undefined, undefined, "JOURNAL", "UPDATED"),
  ]);

  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <div id="observatory">{sky}</div>
        <div id="from-library" className={styles.reading}>
          {word}
          <RecentWork result={result} journals={journals} />
        </div>
      </main>
    </>
  );
}
