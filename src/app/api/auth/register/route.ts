import { withRoute } from "@/server/with-route";
import { publicUser } from "@/server/http";

export const runtime = "nodejs";
export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/register", async ({ auth }) => Response.json({ user: publicUser(await auth.register(await request.json())) }, { status: 201 }));
}
