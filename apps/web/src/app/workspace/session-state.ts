export type OwnerSession = {
  provider: "local";
  providerId: string;
  login: string;
  csrfHeaderName: string;
  csrfToken: string;
};

export type WorkspaceSessionState =
  | { kind: "loading" }
  | { kind: "authenticated"; owner: OwnerSession }
  | { kind: "denied" }
  | { kind: "sessionExpired" }
  | { kind: "loggedOut" }
  | { kind: "error" };

export function stateForResponseStatus(status: number): WorkspaceSessionState {
  if (status === 401) {
    return { kind: "sessionExpired" };
  }
  if (status === 403) {
    return { kind: "denied" };
  }
  return { kind: "error" };
}
