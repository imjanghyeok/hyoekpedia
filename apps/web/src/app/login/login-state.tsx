"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type LoginError = "denied" | "oauth" | "session-expired" | undefined;
type LoginCsrf = { csrfHeaderName: string; csrfToken: string };

export function LoginState({ error }: { error: LoginError }) {
  const router = useRouter();
  const [csrf, setCsrf] = useState<LoginCsrf>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | undefined>(() => loginMessage(error));
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/owner/login", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = (await response.json()) as LoginCsrf;
        if (!result.csrfHeaderName || !result.csrfToken) throw new Error();
        if (!controller.signal.aborted) {
          setCsrf(result);
          setLoadFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  function reloadCsrf() {
    setCsrf(undefined);
    setLoading(true);
    setLoadFailed(false);
    setReload((current) => current + 1);
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!csrf || pending) return;
    const data = new FormData(event.currentTarget);
    const password = data.get("password");
    if (typeof password !== "string" || !password) return;
    // Clear the DOM immediately; credentials are used only for this request, never tab recovery.
    event.currentTarget.reset();
    setPending(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/owner/session", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          [csrf.csrfHeaderName]: csrf.csrfToken,
        },
        body: new URLSearchParams({ username: "owner", password }),
      });
      if (response.status === 204) {
        router.replace("/workspace");
        router.refresh();
        return;
      }
      if (response.status === 401)
        setMessage("Sign-in failed. Check your credentials and try again.");
      else if (response.status === 429) {
        const retryAfter = response.headers.get("Retry-After");
        const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : undefined;
        setMessage(
          seconds && Number.isSafeInteger(seconds)
            ? `Too many sign-in attempts. Try again in ${seconds} seconds.`
            : "Too many sign-in attempts. Wait before trying again."
        );
      } else if (response.status === 403) {
        setMessage(
          "Sign-in was rejected. Check your trusted LAN or VPN connection, then enter your password again."
        );
        reloadCsrf();
      } else setMessage("Sign-in is temporarily unavailable. Try again later.");
    } catch {
      setMessage("Could not reach sign-in. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="login-heading">
      <p>Owner access</p>
      <h1 id="login-heading">Sign in to the Workspace</h1>
      <p>
        Use your owner password from the configured home LAN or VPN. This login is separate from
        public comments.
      </p>
      {message && <p role="alert">{message}</p>}
      {loading && <p role="status">Preparing secure sign-in…</p>}
      {loadFailed && (
        <div role="alert">
          <p>Could not prepare sign-in. Check your trusted LAN or VPN connection and try again.</p>
          <button type="button" onClick={reloadCsrf}>
            Retry sign-in setup
          </button>
        </div>
      )}
      <form onSubmit={(event) => void signIn(event)}>
        <label>
          Username
          <input name="username" defaultValue="owner" readOnly autoComplete="username" />
        </label>
        <label>
          Owner password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            disabled={!csrf || pending || loading}
          />
        </label>
        <button type="submit" disabled={!csrf || pending || loading}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </section>
  );
}

function loginMessage(error: LoginError) {
  switch (error) {
    case "denied":
      return "This session is not authorized for owner access.";
    case "oauth":
      return "Sign-in failed. Please try again.";
    case "session-expired":
      return "Your owner session expired. Sign in again to continue.";
    default:
      return undefined;
  }
}
