import { IdentityProviderError } from "@/domain/auth/model";
import { withRoute } from "@/server/with-route";
import { KEYCLOAK_CALLBACK_PATH, found, transactionCookie } from "@/server/http";

/** Browser entry point for "Continue with Keycloak". `?register=1` opens Keycloak's registration form. */
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/keycloak/start", async ({ identity, logger }) => {
    if (!identity) return found(request, "/login?error=keycloak_unavailable");
    try {
      const { authorizationUrl, transaction } = await identity.startSignIn(new URL(KEYCLOAK_CALLBACK_PATH, request.url).href, {
        register: new URL(request.url).searchParams.get("register") === "1",
      });
      return found(request, authorizationUrl, [transactionCookie(transaction, request)]);
    } catch (error) {
      if (!(error instanceof IdentityProviderError)) throw error;
      logger.warn("auth.keycloak_rejected", { code: error.code });
      return found(request, "/login?error=keycloak_failed");
    }
  });
}
