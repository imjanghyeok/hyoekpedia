import type { WorkspaceSessionState } from "./session-state";

type WorkspaceSessionViewProps = {
  state: WorkspaceSessionState;
  onLogout?: () => void;
};

export function WorkspaceSessionView({ state, onLogout }: WorkspaceSessionViewProps) {
  switch (state.kind) {
    case "loading":
      return <p role="status">Checking owner session…</p>;
    case "authenticated":
      return (
        <section aria-labelledby="workspace-heading">
          <p>Private Workspace</p>
          <h1 id="workspace-heading">Welcome, {state.owner.login}</h1>
          <p>Authenticated as the configured local owner.</p>
          <button type="button" onClick={onLogout}>
            Sign out
          </button>
        </section>
      );
    case "denied":
      return (
        <section aria-labelledby="denied-heading">
          <h1 id="denied-heading">Access denied</h1>
          <p>This session is not authorized for owner access.</p>
          <a href="/login">Return to sign in</a>
        </section>
      );
    case "sessionExpired":
      return (
        <section aria-labelledby="expired-heading">
          <h1 id="expired-heading">Session expired</h1>
          <p>Your owner session is no longer active.</p>
          <a href="/login?error=session-expired">Sign in again</a>
        </section>
      );
    case "loggedOut":
      return (
        <section aria-labelledby="logout-heading">
          <h1 id="logout-heading">Signed out</h1>
          <p>Your local Knowledge OS session has been invalidated.</p>
          <a href="/login">Sign in again</a>
        </section>
      );
    case "error":
      return (
        <section aria-labelledby="error-heading">
          <h1 id="error-heading">Session check failed</h1>
          <p>Check that the API is running, then reload this page.</p>
        </section>
      );
  }
}
