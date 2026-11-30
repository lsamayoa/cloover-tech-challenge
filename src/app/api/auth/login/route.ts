import { withRoute } from "@/server/with-route";
import { publicUser } from "@/server/api-dto";
import { sessionCookie } from "@/server/cookies";
import { readJson } from "@/server/http";

export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/login", async ({ auth }) => {
    const { user, token } = await auth.login(await readJson(request));
    return Response.json({ user: publicUser(user) }, { headers: { "Set-Cookie": sessionCookie(token, request) } });
  });
}
