import { IdentityProviderError } from "@/domain/auth/identity-provider";
import { withRoute } from "@/server/with-route";
import { sessionCookie } from "@/server/cookies";
import { found } from "@/server/http";
import { clearTransactionCookie, loginErrorFor, readTransaction, redirectToLogin } from "@/server/keycloak";

/**
 * Keycloak redirects here after sign-in. Every outcome is a browser redirect: success starts a GreenQuote session,
 * and any failure returns to the login page with a short error code. Only safe codes are logged, never tokens.
 */
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/keycloak/callback", async ({ auth, identity, logger }) => {
    const clearTransaction = clearTransactionCookie(request);
    if (!identity) {
      logger.warn("auth.keycloak_rejected", { code: "KEYCLOAK_UNAVAILABLE" });
      return redirectToLogin(request, "keycloak_unavailable", [clearTransaction]);
    }
    const transaction = readTransaction(request.headers.get("cookie"));
    if (!transaction) {
      logger.warn("auth.keycloak_rejected", { code: "KEYCLOAK_TRANSACTION_MISSING" });
      return redirectToLogin(request, "keycloak_failed", [clearTransaction]);
    }
    try {
      const { token } = await auth.signInWithIdentity(await identity.completeSignIn(new URL(request.url), transaction));
      return found(request, "/quotes/new", [clearTransaction, sessionCookie(token, request)]);
    } catch (error) {
      // AuthService logs its own refusals; provider failures and unexpected errors are logged here.
      if (error instanceof IdentityProviderError) logger.warn("auth.keycloak_rejected", { code: error.code });
      const loginError = loginErrorFor(error);
      if (!loginError) logger.error("auth.keycloak_failed", { code: "INTERNAL_ERROR" }, error instanceof Error ? error : undefined);
      return redirectToLogin(request, loginError ?? "keycloak_failed", [clearTransaction]);
    }
  });
}
