import { openApiDocument } from "@/server/openapi";
import { withRoute } from "@/server/with-route";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/openapi", async () => Response.json(openApiDocument));
}
