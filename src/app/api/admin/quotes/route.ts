import { withRoute } from "@/server/with-route";
import { quoteSummaryDto, publicUser, sessionToken } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/admin/quotes", async ({ auth, quotes }) => {
    const user = await auth.currentUser(sessionToken(request.headers.get("cookie")));
    const q = new URL(request.url).searchParams.get("q") ?? "";
    return Response.json({ quotes: (await quotes.listAdmin(user, q)).map(({ quote, owner }) => ({ ...quoteSummaryDto(quote), owner: publicUser(owner) })) });
  });
}
