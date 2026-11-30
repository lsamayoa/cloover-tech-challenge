Title: Decide whether and how to add Keycloak sign-in

## Question

After the required email/password flow and the rendered OpenAPI reference, should the optional Keycloak integration be included? If so, how should a Keycloak identity map to a local User and role, coexist with the current revocable session model, handle login and logout, and stay runnable in the local challenge setup?

## Answer

Include Keycloak as the primary identity provider, with email/password kept as a fully usable fallback. This deliberately revises [Choose auth and ownership boundaries](03-auth-and-ownership.md) while keeping the required email/password baseline.

- **Flow:** server-side OIDC Authorization Code with PKCE against a confidential client. `GET /api/auth/keycloak/start` redirects to Keycloak; `GET /api/auth/keycloak/callback` exchanges the code, validates the ID token, then issues the existing revocable SQLite session and HttpOnly cookie. Keycloak tokens never reach the browser, and every protected route keeps resolving the User from that session alone.
- **Identity mapping:** User gains a nullable, unique `keycloakSubject`; `passwordHash` becomes nullable, so a User may have a password, a Keycloak link, or both. The first Keycloak sign-in creates a regular User from `name` and `email`. If a User already has that normalized email, link only when the ID token says `email_verified: true`; otherwise refuse the sign-in.
- **Role:** the realm role `greenquote-admin` makes a Keycloak-linked User an Admin; its absence makes them regular. Re-evaluated at each Keycloak sign-in. The environment-seeded local Admin remains the fallback Admin.
- **UI and registration:** the login page leads with "Continue with Keycloak", followed by a secondary email/password form; local registration stays. New sign-ups primarily use Keycloak realm self-registration. When the Keycloak environment variables are unset, the app shows today's email/password-only layout, so a fresh checkout runs without Docker.
- **Logout:** delete the local session, then RP-initiated logout at Keycloak's `end_session` endpoint with `id_token_hint` and a `post_logout_redirect_uri` back to `/login`. Keycloak-created sessions store the ID token in a nullable column for this.
- **Session lifetime:** the local seven-day session is independent of Keycloak's; store no refresh tokens. Role revocation and disabled accounts take effect at the next sign-in or session expiry; record this trade-off in the README.
- **Login transaction:** state, nonce, and PKCE verifier live in a 10-minute HttpOnly, SameSite=Lax cookie scoped to `/api/auth/keycloak`; the callback checks state and nonce, then clears it.
- **Failures:** cancellation, state mismatch, and token errors redirect to `/login?error=…` with a generic message; an unverified-email collision gets specific wording ("An account with this email already exists; sign in with your password"). Log reason codes through the existing logging contract, never token values.
- **Profile sync:** each Keycloak sign-in refreshes the User's name and email from claims; an email already used by another User is skipped with a warning log. Quote Contacts on saved Quotes never change.
- **Local runtime and verification:** a `compose.yaml` Keycloak container in dev mode imports a committed realm export (client, `greenquote-admin` role, one demo User and one demo Admin with documented dev-only passwords). Use `openid-client` behind an `IdentityProviderPort`; integration tests drive the callback through a stub port, and the README describes a manual round trip against real Keycloak.
- **OpenAPI:** document the start and callback endpoints as 302 browser-redirect operations under the Auth tag, noting they are for browsers rather than API clients.

## Context

- The challenge treats Keycloak as optional. Email/password registration and login are already implemented and must remain usable.
- Current sessions are seven-day opaque HttpOnly cookies backed by SQLite. Regular Users own Quotes; the Admin role is assigned through the environment-seeded local account.
- The OpenAPI reference documents the existing cookie-protected endpoints. No external identity provider or Keycloak configuration exists yet.
- The human chose Keycloak as the primary provider (over an opt-in additive button) and accepted every follow-up recommendation in the live grilling rounds.
