Title: Choose auth and ownership boundaries

> Revised by [Decide whether and how to add Keycloak sign-in](11-keycloak-sign-in.md): Keycloak becomes the primary sign-in, `passwordHash` becomes nullable, and Admin can also come from a Keycloak realm role. Email/password, sessions, and ownership rules below still hold.

## Question

How should registration, password storage, login, session lifetime, admin seeding, and server-side authorization work in this small app? Where should ownership and admin checks live so the UI and every quote endpoint enforce the same policy?

## Answer

- Public registration accepts full name, email, and password and always creates a regular **User**. Normalize email before uniqueness checks and storage. Require a password of at least 12 characters and store only an Argon2id hash. Reject duplicate normalized email; login returns a generic invalid-credentials response so it does not reveal whether an email exists.
- Successful login creates a revocable, database-backed session expiring after seven days. Carry its opaque identifier in an HttpOnly, SameSite=Lax cookie, set `Secure` when served over HTTPS, and invalidate the session on logout. Resolve the current User and role on the server for each protected request.
- A Quote's owner is the authenticated User derived from the session, never a client-supplied owner ID or the Quote Contact. Centralize authentication and authorization checks in server-side helpers used by all quote route handlers and protected pages; hiding a UI control does not authorize access.
- Regular Users may create Quotes, list only their own Quotes, and read only their own Quote details. Admin Users may read all Quotes and use the admin listing/filter. `GET /api/quotes/:id` returns 404 to a regular User for another User's Quote, avoiding disclosure of its existence. Return 401 for missing or invalid sessions and 403 for an authenticated non-admin on admin-only endpoints.
- An idempotent seed creates the initial Admin User from credentials supplied through environment variables. Public registration cannot set or acquire the admin role.

## Context

- The human accepted all four proposed decisions in the live grilling round.
- Security references: [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [OWASP Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html), and [Next.js Authentication](https://nextjs.org/docs/app/guides/authentication).
