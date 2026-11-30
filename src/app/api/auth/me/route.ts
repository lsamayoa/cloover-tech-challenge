import { withRoute } from "@/server/with-route";
import { publicUser, sessionToken } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/me", async ({ auth }) => Response.json({ user: publicUser(await auth.currentUser(sessionToken(request.headers.get("cookie")))) }));
}
