import { PublicLink } from "./public-link";
import styles from "./site-footer.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer} aria-label="사이트 정보">
      <nav className={styles.explore} aria-label="사이트 둘러보기">
        {[
          ["Library", "/library"],
          ["Dictionary", "/dictionary"],
          ["Index", "/index"],
          ["Search", "/search"],
          ["About", "/about"],
        ].map(([label, href]) => (
          <PublicLink key={href} href={href}>
            {label}
          </PublicLink>
        ))}
      </nav>
      <div className={styles.bottom}>
        <nav className={styles.links} aria-label="구독과 링크">
          <a href="/rss.xml" type="application/rss+xml">
            RSS
          </a>
          <a href="https://github.com/imjanghyeok">GitHub</a>
          <a href="/third-party-notices.txt">오픈소스 고지</a>
        </nav>
        <small className={styles.copyright}>© 2026 임장혁.</small>
      </div>
    </footer>
  );
}
