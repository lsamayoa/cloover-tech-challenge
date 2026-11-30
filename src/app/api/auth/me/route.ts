import { withRoute } from "@/server/with-route";
import { publicUser } from "@/server/api-dto";
import { sessionToken } from "@/server/cookies";

export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/me", async ({ auth }) => Response.json({ user: publicUser(await auth.currentUser(sessionToken(request.headers.get("cookie")))) }));
}
