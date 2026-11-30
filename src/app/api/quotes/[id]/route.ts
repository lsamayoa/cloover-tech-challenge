import { withRoute } from "@/server/with-route";
import { quoteDto, sessionToken } from "@/server/http";

export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  return withRoute(request, "/api/quotes/:id", async ({ auth, quotes }) => {
    const user = await auth.currentUser(sessionToken(request.headers.get("cookie")));
    return Response.json({ quote: quoteDto(await quotes.detail(user, (await params).id)) });
  });
}
