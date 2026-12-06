import "server-only";

export function serverApiOrigin() {
  const configured = process.env.API_ORIGIN ?? "http://localhost:8080";
  const origin = new URL(configured);

  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("API_ORIGIN must be an HTTP(S) origin without credentials or a path");
  }

  return origin.origin;
}

export function publicSiteOrigin() {
  const configured = process.env.APP_BASE_URL ?? "http://localhost:3000";
  const origin = new URL(configured);

  if (
    !["http:", "https:"].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    throw new Error("APP_BASE_URL must be an HTTP(S) origin without credentials or a path");
  }

  return origin.origin;
}
