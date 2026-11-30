import { withRoute } from "@/server/with-route";
import { publicUser, sessionCookie } from "@/server/http";

export const runtime = "nodejs";
export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/login", async ({ auth }) => {
    const { user, token } = await auth.login(await request.json());
    return Response.json({ user: publicUser(user) }, { headers: { "Set-Cookie": sessionCookie(token, request) } });
  });
}
