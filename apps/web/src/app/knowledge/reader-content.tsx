"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import { VisualScenes } from "../visuals/visual-scenes";
import type { PublicVisual } from "../visuals/visual-types";
import { inlineVisualParts } from "./inline-visuals";
import styles from "./knowledge.module.css";

const EMPTY_VISUALS: PublicVisual[] = [];

/** The API owns sanitization. Enhancements never parse Markdown or replace the SSR body. */
export function ReaderContent({
  html,
  policy,
  visuals = EMPTY_VISUALS,
}: {
  html: string;
  policy: string;
  visuals?: PublicVisual[];
}) {
  const readerId = useId();
  const parts = useMemo(() => inlineVisualParts(html, visuals), [html, visuals]);
  const content = useRef<HTMLDivElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const contents = useRef<HTMLDetailsElement>(null);
  const location = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const body = content.current;
    const nav = navigation.current;
    const message = status.current;
    if (!body || !nav || !message) return;
    let active = true;
    const cleanups: (() => void)[] = [];
    const list = document.createElement("ol");
    const sections: { heading: HTMLElement; link: HTMLAnchorElement }[] = [];
    function markCurrent(heading: HTMLElement) {
      for (const section of sections) {
        if (section.heading === heading) section.link.setAttribute("aria-current", "location");
        else section.link.removeAttribute("aria-current");
      }
      if (location.current) location.current.textContent = `현재 절: ${heading.textContent}`;
    }
    body.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6").forEach((heading) => {
      if (!/^section-[1-9][0-9]*$/.test(heading.id)) return;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      item.style.paddingInlineStart = `${(Number(heading.tagName.slice(1)) - 1) * 0.5}rem`;
      heading.tabIndex = -1;
      const focusHeading = () => {
        markCurrent(heading);
        heading.focus({ preventScroll: true });
      };
      sections.push({ heading, link });
      link.addEventListener("click", focusHeading);
      item.append(link);
      list.append(item);
      cleanups.push(() => {
        heading.removeAttribute("tabindex");
        link.removeEventListener("click", focusHeading);
      });
    });
    contents.current?.append(list);
    if (sections[0]) markCurrent(sections[0].heading);
    let frame: number | undefined;
    const updatePosition = () => {
      frame = undefined;
      // Above the body, keep the last reading position highlighted.
      if (!sections.length || body.getBoundingClientRect().top > 120) return;
      let current = sections[0].heading;
      for (const { heading } of sections) {
        if (heading.getBoundingClientRect().top > 120) break;
        current = heading;
      }
      markCurrent(current);
    };
    const schedulePosition = () => {
      if (frame === undefined) frame = window.requestAnimationFrame(updatePosition);
    };
    window.addEventListener("scroll", schedulePosition, { passive: true });
    window.addEventListener("resize", schedulePosition);
    schedulePosition();
    cleanups.push(() => {
      window.removeEventListener("scroll", schedulePosition);
      window.removeEventListener("resize", schedulePosition);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    });
    nav.hidden = list.childElementCount === 0;
    body.querySelectorAll<HTMLElement>("pre,table").forEach((element, index) => {
      element.tabIndex = 0;
      element.setAttribute(
        "aria-label",
        `${element.tagName === "PRE" ? "코드" : "표"} ${index + 1}, 가로 스크롤 가능`
      );
      cleanups.push(() => {
        element.removeAttribute("tabindex");
        element.removeAttribute("aria-label");
      });
    });
    body.querySelectorAll<HTMLTableElement>("table").forEach((table, index) => {
      const hint = document.createElement("p");
      hint.id = `${readerId}-table-${index}`;
      hint.className = styles.tableHint;
      hint.dataset.readerTableHint = "";
      hint.textContent =
        "표를 좌우로 밀어 읽을 수 있습니다. 키보드에서는 표에 초점을 두고 ← → 키를 누르세요.";
      const description = table.getAttribute("aria-describedby");
      const updateHint = () => {
        const overflows = table.scrollWidth > table.clientWidth + 1;
        hint.hidden = !overflows;
        if (overflows)
          table.setAttribute("aria-describedby", [description, hint.id].filter(Boolean).join(" "));
        else if (description) table.setAttribute("aria-describedby", description);
        else table.removeAttribute("aria-describedby");
      };
      table.before(hint);
      const observer = new ResizeObserver(updateHint);
      observer.observe(table);
      if (table.tBodies[0]) observer.observe(table.tBodies[0]);
      updateHint();
      cleanups.push(() => {
        observer.disconnect();
        hint.remove();
        if (description) table.setAttribute("aria-describedby", description);
        else table.removeAttribute("aria-describedby");
      });
    });
    body.querySelectorAll<HTMLElement>("pre > code").forEach((code, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = styles.copyButton;
      button.textContent = "코드 복사";
      button.setAttribute("aria-label", `코드 ${index + 1} 복사`);
      const copy = async () => {
        button.disabled = true;
        try {
          await navigator.clipboard.writeText(code.textContent ?? "");
          if (active) message.textContent = `코드 ${index + 1}을 복사했습니다.`;
        } catch {
          if (active)
            message.textContent = "복사하지 못했습니다. 코드를 선택해 직접 복사해 주세요.";
        } finally {
          if (active) button.disabled = false;
        }
      };
      button.addEventListener("click", copy);
      code.parentElement!.before(button);
      cleanups.push(() => {
        button.removeEventListener("click", copy);
        button.remove();
      });
    });
    return () => {
      active = false;
      cleanups.forEach((cleanup) => cleanup());
      list.remove();
      nav.hidden = true;
      message.textContent = "";
    };
  }, [parts, readerId]);

  return (
    <>
      <nav ref={navigation} className={styles.toc} aria-label="글 목차" hidden>
        <details ref={contents}>
          <summary id="article-contents">
            목차 <span ref={location} className={styles.readingLocation} />
          </summary>
        </details>
      </nav>
      <p ref={status} role="status" aria-live="polite" className={styles.copyStatus} />
      <div ref={content} className={styles.content} data-rendering-policy={policy}>
        {parts.map((part, index) =>
          "html" in part ? (
            <div key={index} dangerouslySetInnerHTML={{ __html: part.html }} />
          ) : (
            <section
              key={index}
              aria-label={part.visual.title}
              data-inline-visual={part.visual.slug}
            >
              <VisualScenes scenes={part.visual.scenes} inline visualSlug={part.visual.slug} />
            </section>
          )
        )}
      </div>
    </>
  );
}
