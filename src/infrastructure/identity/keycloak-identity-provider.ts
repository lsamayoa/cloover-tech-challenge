import "server-only";
import * as oidc from "openid-client";
import { IdentityProviderError, type ExternalIdentity, type IdentityProviderPort, type SignInTransaction } from "@/domain/auth/model";

export type KeycloakSettings = { issuer: URL; clientId: string; clientSecret: string };

/** Keycloak sign-in is on only when all three variables are set; otherwise the app is email/password only. */
export function keycloakSettingsFromEnv(env: NodeJS.ProcessEnv = process.env): KeycloakSettings | null {
  const { KEYCLOAK_ISSUER: issuer, KEYCLOAK_CLIENT_ID: clientId, KEYCLOAK_CLIENT_SECRET: clientSecret } = env;
  return issuer && clientId && clientSecret ? { issuer: new URL(issuer), clientId, clientSecret } : null;
}

const realmRoles = (claims: oidc.IDToken): unknown => {
  const realmAccess = claims.realm_access;
  return realmAccess && typeof realmAccess === "object" && !Array.isArray(realmAccess) ? realmAccess.roles : undefined;
};

/**
 * OIDC Authorization Code flow with PKCE against a Keycloak realm, as a confidential client. Discovery runs once
 * per process and is retried after a failure, so the app starts even while Keycloak is still booting.
 * The realm's client maps realm roles into the ID token's `realm_access.roles` claim.
 */
export function keycloakIdentityProvider(settings: KeycloakSettings): IdentityProviderPort {
  let configuration: Promise<oidc.Configuration> | undefined;
  const configure = async () => {
    configuration ??= oidc.discovery(
      settings.issuer, settings.clientId, settings.clientSecret, undefined,
      // The local Compose realm is served over plain HTTP; any other issuer must use HTTPS.
      settings.issuer.protocol === "http:" ? { execute: [oidc.allowInsecureRequests] } : undefined,
    ).catch((cause: unknown) => {
      configuration = undefined;
      throw new IdentityProviderError("KEYCLOAK_FAILED", cause);
    });
    return configuration;
  };

  return {
    async startSignIn(redirectUri, { register }) {
      const config = await configure();
      const transaction: SignInTransaction = { state: oidc.randomState(), nonce: oidc.randomNonce(), codeVerifier: oidc.randomPKCECodeVerifier() };
      const authorizationUrl = oidc.buildAuthorizationUrl(config, {
        redirect_uri: redirectUri,
        scope: "openid email profile",
        code_challenge: await oidc.calculatePKCECodeChallenge(transaction.codeVerifier),
        code_challenge_method: "S256",
        state: transaction.state,
        nonce: transaction.nonce,
        // OIDC "prompt=create" opens Keycloak's registration form instead of its login form.
        ...(register ? { prompt: "create" } : {}),
      });
      return { authorizationUrl: authorizationUrl.href, transaction };
    },

    async completeSignIn(callbackUrl, transaction): Promise<ExternalIdentity> {
      if (callbackUrl.searchParams.get("error") === "access_denied") throw new IdentityProviderError("KEYCLOAK_CANCELLED");
      const config = await configure();
      try {
        // Checks state, the ID token signature, issuer, audience, expiry, and nonce; redirect_uri comes from callbackUrl.
        const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
          pkceCodeVerifier: transaction.codeVerifier,
          expectedState: transaction.state,
          expectedNonce: transaction.nonce,
          idTokenExpected: true,
        });
        const claims = tokens.claims();
        if (!claims || !tokens.id_token) throw new Error("Keycloak returned no ID token.");
        return {
          subject: claims.sub,
          email: claims.email,
          emailVerified: claims.email_verified,
          fullName: claims.name,
          roles: realmRoles(claims),
          idToken: tokens.id_token,
        };
      } catch (cause) {
        throw new IdentityProviderError("KEYCLOAK_FAILED", cause);
      }
    },

    async endSessionUrl(idToken, postLogoutRedirectUri) {
      return oidc.buildEndSessionUrl(await configure(), { id_token_hint: idToken, post_logout_redirect_uri: postLogoutRedirectUri }).href;
    },
  };
}
