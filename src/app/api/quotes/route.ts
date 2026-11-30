import { withRoute } from "@/server/with-route";
import { quoteDto, quoteSummaryDto, sessionToken } from "@/server/http";

export const runtime = "nodejs";
export async function POST(request: Request): Promise<Response> {
  return withRoute(request, "/api/quotes", async ({ auth, quotes }) => {
    const user = await auth.currentUser(sessionToken(request.headers.get("cookie")));
    return Response.json({ quote: quoteDto(await quotes.create(user, await request.json())) }, { status: 201 });
  });
}
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/quotes", async ({ auth, quotes }) => {
    const user = await auth.currentUser(sessionToken(request.headers.get("cookie")));
    return Response.json({ quotes: (await quotes.listOwn(user)).map(quoteSummaryDto) });
  });
}
