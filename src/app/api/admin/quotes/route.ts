import { withRoute } from "@/server/with-route";
import { quoteSummaryDto, publicUser } from "@/server/api-dto";
import { sessionToken } from "@/server/cookies";
import { quotePageQuerySchema } from "@/domain/shared/pagination";

export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/admin/quotes", async ({ auth, quotes }) => {
    const user = await auth.currentUser(sessionToken(request.headers.get("cookie")));
    const params = new URL(request.url).searchParams;
    const q = params.get("q") ?? "";
    const { page } = quotePageQuerySchema.parse({ page: params.get("page") ?? "1" });
    const result = await quotes.listAdmin(user, q, page);
    return Response.json({ quotes: result.quotes.map(({ quote, owner }) => ({ ...quoteSummaryDto(quote), owner: publicUser(owner) })), pagination: result.pagination });
  });
}
