import type { Metadata } from "next";
import { NativeArticles } from "../library/native-articles";
import { cataloguePageNumber } from "../library/catalogue-navigation";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Journal",
  description: "질문과 문제를 흐름대로 설명하는 기술 글",
};
type Props = {
  searchParams: Promise<{
    articlePage?: string | string[];
  }>;
};
export default async function JournalPage({ searchParams }: Props) {
  const p = await searchParams;
  return <NativeArticles section="JOURNAL" page={cataloguePageNumber(p.articlePage)} />;
}
