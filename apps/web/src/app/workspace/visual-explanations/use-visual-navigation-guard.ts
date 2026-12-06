"use client";
import { useEffect, useRef } from "react";

const guardKey = "visual-editor-draft-guard";
export function useVisualNavigationGuard(dirty: boolean) {
  const allowed = useRef(false);
  const dirtyRef = useRef(dirty);
  const armed = useRef(false);
  const restoring = useRef(false);
  useEffect(() => {
    dirtyRef.current = dirty;
    if (dirty && !allowed.current && !armed.current) {
      window.history.pushState(
        { ...window.history.state, [guardKey]: true },
        "",
        window.location.href
      );
      armed.current = true;
    }
  }, [dirty]);
  useEffect(() => {
    armed.current = Boolean(window.history.state?.[guardKey]);
    const confirm = () =>
      !dirtyRef.current ||
      allowed.current ||
      window.confirm("저장하지 않은 원본 또는 공개 설명 입력을 버리고 이동할까요?");
    function unload(event: BeforeUnloadEvent) {
      if (dirtyRef.current && !allowed.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    function click(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const anchor = event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (
        url.origin === location.origin &&
        url.pathname === location.pathname &&
        url.search === location.search &&
        url.hash
      )
        return;
      if (!confirm()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (dirtyRef.current) allowed.current = true;
    }
    function popstate() {
      if (restoring.current) {
        restoring.current = false;
        armed.current = true;
        return;
      }
      if (!armed.current) return;
      armed.current = false;
      if (confirm()) {
        allowed.current = true;
        window.history.back();
      } else {
        restoring.current = true;
        window.history.forward();
      }
    }
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", popstate);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", popstate);
    };
  }, []);
  return allowed;
}
