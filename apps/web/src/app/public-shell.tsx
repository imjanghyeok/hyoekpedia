"use client";

import { PublicLink as Link } from "./public-link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import styles from "./public-shell.module.css";

const primaryLinks = [
  ["Main", "/main"],
  ["Library", "/library"],
  ["Journal", "/journal"],
  ["Projects", "/projects"],
  ["About", "/about"],
] as const;
const navigationGroups = [
  {
    id: "reading",
    title: "Read & learn",
    links: [
      ["Library", "/library"],
      ["Journal", "/journal"],
      ["Dictionary", "/dictionary"],
      ["Series", "/reading-paths"],
    ],
  },
  {
    id: "making",
    title: "Build & play",
    links: [
      ["Projects", "/projects"],
      ["Visuals", "/visuals"],
    ],
  },
  {
    id: "directory",
    title: "Find your way",
    links: [
      ["Main", "/main"],
      ["Index", "/index"],
      ["Search", "/search"],
      ["About", "/about"],
    ],
  },
] as const;

export function PublicShell({
  children,
  entrance = false,
}: {
  children?: React.ReactNode;
  entrance?: boolean;
}) {
  const pathname = usePathname() ?? "";
  const menu = useRef<HTMLDetailsElement>(null);
  const [dark, setDark] = useState(false);
  const [owner, setOwner] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/workspace/owner", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => {
        if (!controller.signal.aborted) setOwner(response.ok);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOwner(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("hyeokpedia-theme");
    const nextDark = saved
      ? saved === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = nextDark ? "dark" : "light";
    const frame = window.requestAnimationFrame(() => setDark(nextDark));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && menu.current)
        menu.current.open = false;
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  function navigationLink([label, href]: readonly [string, string]) {
    return (
      <Link
        key={href}
        href={href}
        aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}
        onClick={() => {
          if (menu.current) menu.current.open = false;
        }}
      >
        {label}
      </Link>
    );
  }

  function toggleTheme() {
    const nextDark = !dark;
    setDark(nextDark);
    document.documentElement.dataset.theme = nextDark ? "dark" : "light";
    window.localStorage.setItem("hyeokpedia-theme", nextDark ? "dark" : "light");
  }

  return (
    <>
      <header className={styles.shell}>
        <Link className={styles.wordmark} href="/" aria-label="Hyeokpedia home">
          Hyeokpedia<span>·</span>
        </Link>
        {!entrance && (
          <nav className={styles.navigation} aria-label="Hyeokpedia navigation">
            <div className={styles.primaryLinks}>{primaryLinks.map(navigationLink)}</div>
            <details
              ref={menu}
              className={styles.more}
              onKeyDown={(event) => {
                if (event.key === "Escape" && menu.current?.open) {
                  menu.current.open = false;
                  menu.current.querySelector("summary")?.focus();
                }
              }}
            >
              <summary aria-label="전체 메뉴">
                <span className={styles.moreLabel}>
                  More <span aria-hidden="true">⌄</span>
                </span>
                <svg className={styles.menuIcon} viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </summary>
              <div className={styles.dropdown}>
                <p className={styles.directoryTitle}>Explore Hyeokpedia</p>
                <div className={styles.groups}>
                  {navigationGroups.map((group) => (
                    <section
                      className={styles.group}
                      key={group.id}
                      aria-labelledby={`navigation-${group.id}`}
                    >
                      <p className={styles.groupTitle} id={`navigation-${group.id}`}>
                        {group.title}
                      </p>
                      <ul>
                        {group.links.map((link) => (
                          <li key={link[1]}>{navigationLink(link)}</li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </div>
            </details>
          </nav>
        )}
        {!entrance && owner && (
          <nav className={styles.ownerActions} aria-label="내 블로그 관리">
            <Link href="/workspace/write">새 글 작성</Link>
            <Link href="/workspace">내 글 관리</Link>
            <Link href="/workspace/reading-paths">시리즈</Link>
            <Link href="/workspace/projects">프로젝트</Link>
          </nav>
        )}
        <button
          className={styles.theme}
          type="button"
          onClick={toggleTheme}
          aria-label={dark ? "Use light theme" : "Use dark theme"}
          aria-pressed={dark}
        >
          <span aria-hidden="true">{dark ? "◐" : "◑"}</span>
          <span className={styles.themeLabel}>{dark ? "Light" : "Dark"}</span>
        </button>
      </header>
      {children}
    </>
  );
}
