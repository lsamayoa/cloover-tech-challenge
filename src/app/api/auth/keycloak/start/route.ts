import { IdentityProviderError } from "@/domain/auth/identity-provider";
import { withRoute } from "@/server/with-route";
import { found } from "@/server/http";
import { KEYCLOAK_CALLBACK_PATH, redirectToLogin, transactionCookie } from "@/server/keycloak";

/** Browser entry point for "Continue with Keycloak". `?register=1` opens Keycloak's registration form. */
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/keycloak/start", async ({ identity, logger }) => {
    if (!identity) return redirectToLogin(request, "keycloak_unavailable");
    const register = new URL(request.url).searchParams.get("register") === "1";
    try {
      const { authorizationUrl, transaction } = await identity.startSignIn(new URL(KEYCLOAK_CALLBACK_PATH, request.url).href, { register });
      return found(request, authorizationUrl, [transactionCookie(transaction, request)]);
    } catch (error) {
      if (!(error instanceof IdentityProviderError)) throw error;
      logger.warn("auth.keycloak_rejected", { code: error.code });
      return redirectToLogin(request, "keycloak_failed");
    }
  });
}
