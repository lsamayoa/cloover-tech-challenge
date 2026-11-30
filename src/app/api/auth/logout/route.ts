import { withRoute } from "@/server/with-route";
import { clearSessionCookie, sessionToken } from "@/server/cookies";

export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/logout", async ({ auth }) => {
    await auth.logout(sessionToken(request.headers.get("cookie")));
    return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(request) } });
  });
}
