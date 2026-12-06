import type { Metadata } from "next";
import { aboutDescription, aboutTitle } from "@/lib/site-identity";
import { PublicShell } from "../public-shell";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: aboutTitle,
  description: aboutDescription,
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PublicShell />
      <main className={styles.main}>
        <header className={styles.introduction}>
          <p className={styles.eyebrow}>ABOUT</p>
          <h1>Hyeokpedia</h1>
          <p className={styles.description}>{aboutDescription}</p>
          <nav className={styles.links} aria-label="프로젝트 링크">
            <a href="https://github.com/imjanghyeog">GitHub ↗</a>
            <a href="/third-party-notices.txt">오픈소스 라이선스 고지</a>
          </nav>
        </header>
      </main>
    </>
  );
}
