# Share domain services and Zod validation across quote flows
Status: resolved

## Question

How should New quote's live preview share validation and pricing with quote creation, and which dependencies should be singletons versus request scoped?

## Answer

- Use Zod schemas for Quote and account input validation. Domain parsing throws `ZodError` directly; the HTTP boundary formats field errors and retains the agreed 422 response. Login still returns one generic invalid-credentials response.
- Keep `QuoteRules` stateless in `src/domain/quote/rules.ts` and inject its shared instance into `QuoteUseCases`. The New quote preview uses that same Quote module and numeric schema as submission.
- Keep account schemas and Keycloak claim normalization as pure functions in `src/domain/auth/validation.ts`. `AuthService` calls them directly; an injected Auth domain class adds no useful seam because the auth parsing has no second runtime caller.
- Share the ORM connection, base structured logger, password hasher, clock, and stateless `QuoteRules` instance per process. Fork the MikroORM EntityManager and construct repositories and use cases per request so request state is isolated. The browser bundles its own `QuoteRules` instance.
- Keep the preview provisional: update consumption, system size, system price, down payment, and finance amount as the numeric draft changes. Show a neutral incomplete state for invalid inputs. Final risk band and offers remain on the saved result.

## Context

- The user requested live preview, domain services with IoC and appropriate singletons, Zod instead of custom validation checks, and direct `ZodError` use on 2026-11-30.
- This ticket records an implementation boundary adjustment after the core decisions. It does not change Quote ownership or pricing rules.
- 2026-11-30: The user requested a review and then removal of the shallow `AuthDomainService` class. The Quote module remains separate because browser preview, field checks, and schedules call it directly.

- 2026-11-30: The user renamed the shared quote rules and server use cases to `QuoteRules` and `QuoteUseCases`, clarifying their responsibilities without changing their separation.
