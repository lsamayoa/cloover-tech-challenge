import "server-only";

export const SESSION_COOKIE = "gq_session";
export const SESSION_MAX_AGE_SECONDS = 604800;

/**
 * Whether the browser reached us over HTTPS. Behind a TLS-terminating proxy such as Cloud Run the app itself sees
 * plain HTTP, so the proxy's `X-Forwarded-Proto` decides. API routes and Server Actions both use this one rule.
 */
export function isHttpsRequest(headers: Headers, url?: string): boolean {
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  return url ? new URL(url).protocol === "https:" : false;
}

/** The `; Secure` cookie attribute when the request arrived over HTTPS. */
export const secureAttribute = (request: Request) => isHttpsRequest(request.headers, request.url) ? "; Secure" : "";

/** Reads one cookie from a `Cookie` request header. */
export function cookieValue(cookieHeader: string | null, name: string): string | undefined {
  return cookieHeader?.split(";").map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

export function sessionToken(cookieHeader: string | null): string | undefined {
  return cookieValue(cookieHeader, SESSION_COOKIE);
}

export function sessionCookie(token: string, request: Request): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}${secureAttribute(request)}`;
}

export function clearSessionCookie(request: Request): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureAttribute(request)}`;
}

/** Cookie options for Server Actions, matching `sessionCookie`. `secure` follows the request protocol. */
export function sessionCookieOptions(secure: boolean, maxAge = SESSION_MAX_AGE_SECONDS) {
  return { httpOnly: true, sameSite: "lax", path: "/", maxAge, secure } as const;
}
