import { withRoute } from "@/server/with-route";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/health", async ({ em }) => {
    await em.getConnection().execute("select 1");
    return Response.json({ status: "ok" });
  });
}
