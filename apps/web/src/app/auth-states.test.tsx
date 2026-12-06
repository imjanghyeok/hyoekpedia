import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LoginState } from "./login/login-state";
import type { OwnerSession } from "./workspace/session-state";
import { stateForResponseStatus } from "./workspace/session-state";
import { WorkspaceSessionView } from "./workspace/workspace-session-view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));

const owner: OwnerSession = {
  provider: "local",
  providerId: "123456",
  login: "synthetic-owner",
  csrfHeaderName: "X-CSRF-TOKEN",
  csrfToken: "synthetic-csrf-token",
};

describe("authentication states", () => {
  it("renders a separate owner password form without GitHub login", () => {
    const html = renderToStaticMarkup(<LoginState error={undefined} />);

    expect(html).toContain("Owner password");
    expect(html).toContain('type="password"');
    expect(html).not.toContain("/oauth2/authorization/github");
  });

  it("renders an owner denial without private information", () => {
    const html = renderToStaticMarkup(<LoginState error="denied" />);

    expect(html).toContain("not authorized for owner access");
    expect(html).not.toContain("123456");
  });

  it("renders the authenticated owner Workspace", () => {
    const html = renderToStaticMarkup(
      <WorkspaceSessionView state={{ kind: "authenticated", owner }} />
    );

    expect(html).toContain("Welcome, synthetic-owner");
    expect(html).toContain("Sign out");
  });

  it("renders the expired-session recovery action", () => {
    const html = renderToStaticMarkup(<WorkspaceSessionView state={{ kind: "sessionExpired" }} />);

    expect(html).toContain("Session expired");
    expect(html).toContain("/login?error=session-expired");
  });

  it("renders the completed logout state", () => {
    const html = renderToStaticMarkup(<WorkspaceSessionView state={{ kind: "loggedOut" }} />);

    expect(html).toContain("Signed out");
    expect(html).toContain("session has been invalidated");
  });

  it("maps unauthorized and forbidden API responses to distinct UI states", () => {
    expect(stateForResponseStatus(401)).toEqual({ kind: "sessionExpired" });
    expect(stateForResponseStatus(403)).toEqual({ kind: "denied" });
  });
});
