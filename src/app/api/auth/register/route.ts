import { withRoute } from "@/server/with-route";
import { publicUser } from "@/server/api-dto";
import { readJson } from "@/server/http";

export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/register", async ({ auth }) => Response.json({ user: publicUser(await auth.register(await readJson(request))) }, { status: 201 }));
}
