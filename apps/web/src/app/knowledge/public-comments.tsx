"use client";

import { useEffect, useRef } from "react";
import styles from "./knowledge.module.css";

type PublicCommentsProps = { source: string };

export function PublicComments({ source }: PublicCommentsProps) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = container.current;
    if (!target) return;
    const origin = new URL(source).origin;
    const frame = document.createElement("iframe");
    frame.src = source;
    frame.title = "Comments";
    frame.className = "giscus-frame";
    frame.height = "400";
    frame.loading = "lazy";
    frame.sandbox.add("allow-scripts", "allow-same-origin");
    frame.referrerPolicy = "no-referrer";
    target.appendChild(frame);
    function onMessage(event: MessageEvent) {
      if (event.origin !== origin || event.source !== frame.contentWindow) return;
      const height: unknown = event.data?.knowledgeComments?.height;
      if (typeof height !== "number" || !Number.isFinite(height) || height < 100 || height > 10000)
        return;
      frame.height = String(Math.ceil(height));
    }
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      frame.remove();
    };
  }, [source]);

  return (
    <section className={styles.comments} aria-labelledby="comments-heading">
      <h2 id="comments-heading">Discussion</h2>
      <p>
        Read comments here. Open the separate comment window to sign in with GitHub and write a
        comment for this article.
      </p>
      <p>
        <a href={source} target="_blank" rel="noopener noreferrer">
          Sign in with GitHub and comment ↗
        </a>
      </p>
      <div ref={container} />
      <p>Embedded comments require JavaScript. You can also open the comment window.</p>
      <p>
        If comments are blocked or unavailable, you can still read the article and{" "}
        <a href={source} target="_blank" rel="noopener noreferrer">
          open comments for this article
        </a>
        .
      </p>
    </section>
  );
}
