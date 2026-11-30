/**
 * The port behind "Continue with Keycloak". `keycloak-identity-provider.ts` implements it with openid-client;
 * integration tests use a stub. The auth domain only sees validated claims, never tokens it must verify itself.
 */

/** Claims from a validated Keycloak ID token, before the auth domain normalizes them. */
export type ExternalIdentity = {
  subject: string;
  email: unknown;
  emailVerified: unknown;
  fullName: unknown;
  roles: unknown;
  idToken: string;
};

/** What the browser must carry between starting a Keycloak sign-in and its callback. */
export type SignInTransaction = { state: string; nonce: string; codeVerifier: string };

/** Raised by an identity provider when a sign-in cannot complete; `code` is safe to log. */
export class IdentityProviderError extends Error {
  constructor(readonly code: "KEYCLOAK_CANCELLED" | "KEYCLOAK_FAILED", cause?: unknown) {
    super(code === "KEYCLOAK_CANCELLED" ? "Keycloak sign-in was cancelled." : "Keycloak sign-in failed.", { cause });
    this.name = "IdentityProviderError";
  }
}

export interface IdentityProviderPort {
  startSignIn(redirectUri: string, options: { register: boolean }): Promise<{ authorizationUrl: string; transaction: SignInTransaction }>;
  /** Exchanges the callback's code and validates the ID token; throws `IdentityProviderError`. */
  completeSignIn(callbackUrl: URL, transaction: SignInTransaction): Promise<ExternalIdentity>;
  endSessionUrl(idToken: string, postLogoutRedirectUri: string): Promise<string>;
}
