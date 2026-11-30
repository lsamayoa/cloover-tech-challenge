import { IdentityProviderError } from "@/domain/auth/model";
import { ApplicationError } from "@/domain/shared/errors";
import { withRoute } from "@/server/with-route";
import { clearTransactionCookie, found, readTransaction, sessionCookie } from "@/server/http";

/**
 * Keycloak redirects here after sign-in. Every outcome is a browser redirect: success starts a GreenQuote session,
 * and any failure returns to the login page with a short error code. Only safe codes are logged, never tokens.
 */
export async function GET(request: Request): Promise<Response> {
  return withRoute(request, "/api/auth/keycloak/callback", async ({ auth, identity, logger }) => {
    const clearTransaction = clearTransactionCookie(request);
    const backToLogin = (error: string) => found(request, `/login?error=${error}`, [clearTransaction]);
    const transaction = readTransaction(request.headers.get("cookie"));
    if (!identity || !transaction) {
      logger.warn("auth.keycloak_rejected", { code: identity ? "KEYCLOAK_TRANSACTION_MISSING" : "KEYCLOAK_UNAVAILABLE" });
      return backToLogin(identity ? "keycloak_failed" : "keycloak_unavailable");
    }
    try {
      const { token } = await auth.signInWithIdentity(await identity.completeSignIn(new URL(request.url), transaction));
      return found(request, "/quotes/new", [clearTransaction, sessionCookie(token, request)]);
    } catch (error) {
      if (error instanceof IdentityProviderError) {
        logger.warn("auth.keycloak_rejected", { code: error.code });
        return backToLogin(error.code === "KEYCLOAK_CANCELLED" ? "keycloak_cancelled" : "keycloak_failed");
      }
      // AuthService has already logged its own rejections.
      if (error instanceof ApplicationError) return backToLogin(error.code === "ACCOUNT_EXISTS" ? "account_exists" : "keycloak_failed");
      logger.error("auth.keycloak_failed", { code: "INTERNAL_ERROR" }, error instanceof Error ? error : undefined);
      return backToLogin("keycloak_failed");
    }
  });
}
