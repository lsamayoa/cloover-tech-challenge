import { withRoute } from "@/server/with-route";
import { quoteDto, quoteSummaryDto, sessionToken } from "@/server/http";
import { quotePageQuerySchema } from "@/application/pagination";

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
    const { page } = quotePageQuerySchema.parse({ page: new URL(request.url).searchParams.get("page") ?? "1" });
    const result = await quotes.listOwn(user, page);
    return Response.json({ quotes: result.quotes.map(quoteSummaryDto), pagination: result.pagination });
  });
}
