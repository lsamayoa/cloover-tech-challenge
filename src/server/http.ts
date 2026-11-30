import "server-only";
import { ApplicationError } from "@/domain/shared/errors";

/** Reads a JSON body. Requiring the JSON content type means a cross-site HTML form cannot produce a valid request. */
export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") {
    throw new ApplicationError(415, "UNSUPPORTED_MEDIA_TYPE", "Send the body as JSON with Content-Type: application/json.");
  }
  return request.json();
}

/** A 302 browser redirect. `Response.redirect` is not used because its headers are immutable and `withRoute` adds one. */
export function found(request: Request, location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: new URL(location, request.url).href });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}
