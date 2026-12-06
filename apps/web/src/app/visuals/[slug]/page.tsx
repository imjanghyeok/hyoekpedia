import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicShell } from "../../public-shell";
import { PublicLink } from "../../public-link";
import { RetryRequest } from "../../retry-request";
import { getPublicVisual } from "@/lib/public-server";
import { VisualScenes } from "../visual-scenes";
import styles from "../visuals.module.css";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await getPublicVisual((await params).slug);
  if (result.kind !== "ok" || result.data.visibility !== "PUBLIC")
    return {
      title: "시각화를 불러올 수 없습니다",
      robots: { index: false, follow: false },
    };
  const visual = result.data;
  const canonical = `/visuals/${visual.slug}`;
  return {
    title: visual.title,
    description: visual.summary,
    referrer: "no-referrer",
    alternates: { canonical },
    openGraph: {
      title: visual.title,
      description: visual.summary,
      url: canonical,
    },
  };
}
export default async function VisualPage({ params }: Props) {
  const result = await getPublicVisual((await params).slug);
  if (result.kind === "not-found" || (result.kind === "ok" && result.data.visibility !== "PUBLIC"))
    notFound();
  if (result.kind !== "ok")
    return (
      <>
        <PublicShell />
        <main className={styles.main}>
          <h1>시각화를 불러올 수 없습니다</h1>
          <p role="alert">잠시 후 다시 시도하세요.</p>
          <RetryRequest />
          <PublicLink href="/visuals">시각화 목록</PublicLink>
        </main>
      </>
    );
  const visual = result.data;
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <PublicLink href="/visuals">시각화 목록</PublicLink>
        <h1>{visual.title}</h1>
        <VisualScenes scenes={visual.scenes} />
      </main>
    </>
  );
}
