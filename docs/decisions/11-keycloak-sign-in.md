Title: Decide whether and how to add Keycloak sign-in

## Question

After the required email/password flow and the rendered OpenAPI reference, should the optional Keycloak integration be included? If so, how should a Keycloak identity map to a local User and role, coexist with the current revocable session model, handle login and logout, and stay runnable in the local challenge setup?

## Context

- The challenge treats Keycloak as optional. Email/password registration and login are already implemented and must remain usable.
- Current sessions are seven-day opaque HttpOnly cookies backed by SQLite. Regular Users own Quotes; the Admin role is assigned through the environment-seeded local account.
- The OpenAPI reference documents the existing cookie-protected endpoints. No external identity provider or Keycloak configuration exists yet.
