import { z } from "zod";
import { registrationSchema, loginSchema } from "@/domain/auth/validation";
import { quoteRequestSchema } from "@/domain/quote/validation";
import { quotePageQuerySchema } from "@/domain/shared/pagination";
import { apiResponseSchemas } from "./api-contract";

const toSchema = (schema: z.ZodType, io: "input" | "output" = "output") => {
  const { $schema: _dialect, ...jsonSchema } = z.toJSONSchema(schema, { io });
  void _dialect;
  return jsonSchema;
};

const schemas = {
  RegisterRequest: toSchema(registrationSchema, "input"),
  LoginRequest: toSchema(loginSchema, "input"),
  QuoteRequest: toSchema(quoteRequestSchema, "input"),
  PageQuery: toSchema(quotePageQuerySchema, "input"),
  HealthResponse: toSchema(apiResponseSchemas.health),
  UserResponse: toSchema(apiResponseSchemas.user),
  OkResponse: toSchema(apiResponseSchemas.ok),
  QuoteResponse: toSchema(apiResponseSchemas.quote),
  QuotesResponse: toSchema(apiResponseSchemas.quotes),
  AdminQuotesResponse: toSchema(apiResponseSchemas.adminQuotes),
  ErrorResponse: toSchema(apiResponseSchemas.error),
};

const ref = (name: keyof typeof schemas) => ({ $ref: `#/components/schemas/${name}` });
const requestBody = (name: "RegisterRequest" | "LoginRequest" | "QuoteRequest", description?: string, example?: Record<string, unknown>) => ({
  required: true,
  ...(description ? { description } : {}),
  content: { "application/json": { schema: ref(name), ...(example ? { example } : {}) } },
});
const response = (name: keyof typeof schemas, description: string) => ({
  description,
  headers: { "X-Request-Id": { description: "Correlation ID for the request log.", schema: { type: "string" } } },
  content: { "application/json": { schema: ref(name) } },
});
const error = (description: string) => response("ErrorResponse", description);
const redirect = (description: string) => ({
  description,
  headers: {
    Location: { description: "Where the browser goes next.", schema: { type: "string" } },
    "X-Request-Id": { description: "Correlation ID for the request log.", schema: { type: "string" } },
  },
});
const sessionSecurity = [{ sessionCookie: [] }];
const pageSchema = schemas.PageQuery.properties?.page;
if (!pageSchema || typeof pageSchema !== "object") throw new Error("OpenAPI page schema is missing.");
const pageParameter = {
  name: "page", in: "query", required: false,
  description: "One-based page number. Defaults to 1; each page contains at most 10 quotes.",
  schema: { ...pageSchema, default: "1" },
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "GreenQuote API",
    version: "0.1.0",
    description: "Residential solar financing pre-qualification. Amounts are EUR with at most two decimals; `apr` is a percentage. Quote Contact can differ from the owning User.",
  },
  servers: [{ url: "/" }],
  tags: [{ name: "Health" }, { name: "Authentication" }, { name: "Quotes" }, { name: "Administration" }, { name: "Documentation" }],
  paths: {
    "/api/health": { get: {
      tags: ["Health"], operationId: "health", summary: "Check SQLite connectivity",
      responses: { "200": response("HealthResponse", "Database is reachable."), "500": error("Unexpected server failure.") },
    } },
    "/api/auth/register": { post: {
      tags: ["Authentication"], operationId: "register", summary: "Register a regular User",
      requestBody: requestBody("RegisterRequest", "Enter a valid email address; it is trimmed and lowercased before storage. Password must contain at least 12 characters."),
      responses: { "201": response("UserResponse", "User registered."), "403": error("Sent from another site."), "415": error("Body is not JSON."), "422": error("Invalid input or an email already in use."), "500": error("Unexpected server failure.") },
    } },
    "/api/auth/login": { post: {
      tags: ["Authentication"], operationId: "login", summary: "Start a seven-day session",
      requestBody: requestBody("LoginRequest", "Enter the registered email address and password."),
      responses: {
        "200": response("UserResponse", "Signed in. The HttpOnly gq_session cookie is set."), "401": error("Invalid credentials."),
        "403": error("Sent from another site."), "415": error("Body is not JSON."), "422": error("Malformed JSON."),
        "429": { ...error("Ten failed sign-ins for this email within fifteen minutes."), headers: { "Retry-After": { description: "Seconds to wait.", schema: { type: "integer" } } } },
        "500": error("Unexpected server failure."),
      },
    } },
    "/api/auth/logout": { post: {
      tags: ["Authentication"], operationId: "logout", summary: "Revoke the current session",
      description: "Revokes the GreenQuote session and clears its cookie. Calling without a session also succeeds. This endpoint does not end a Keycloak session; the app's own Sign out button also redirects through Keycloak's logout.",
      responses: { "200": response("OkResponse", "Signed out."), "403": error("Sent from another site."), "500": error("Unexpected server failure.") },
    } },
    "/api/auth/keycloak/start": { get: {
      tags: ["Authentication"], operationId: "startKeycloakSignIn", summary: "Start Keycloak sign-in (browser redirect)",
      description: "For browsers, not API clients. Redirects to Keycloak's login form, or its registration form with `register=1`, and sets a ten-minute HttpOnly `gq_oidc` cookie that carries the OIDC state, nonce, and PKCE verifier to the callback. When Keycloak is not configured or unreachable, redirects to `/login?error=…` instead.",
      parameters: [{ name: "register", in: "query", required: false, description: "`1` opens Keycloak's registration form.", schema: { type: "string", enum: ["1"] } }],
      responses: { "302": redirect("Redirect to Keycloak, or to `/login?error=keycloak_unavailable` or `keycloak_failed`.") },
    } },
    "/api/auth/keycloak/callback": { get: {
      tags: ["Authentication"], operationId: "completeKeycloakSignIn", summary: "Complete Keycloak sign-in (browser redirect)",
      description: "For browsers, not API clients. Keycloak redirects here with an authorization code. The server exchanges it, validates the ID token, links or creates the User by Keycloak subject, syncs name, email, and the `greenquote-admin` realm role, then starts the same seven-day `gq_session` as password login. Failures redirect to `/login?error=` with `keycloak_cancelled`, `keycloak_failed`, `keycloak_unavailable`, or `account_exists` (an unverified Keycloak email matches an existing account).",
      parameters: [
        { name: "code", in: "query", required: false, description: "Authorization code from Keycloak.", schema: { type: "string" } },
        { name: "state", in: "query", required: false, description: "Must match the state in the `gq_oidc` cookie.", schema: { type: "string" } },
        { name: "error", in: "query", required: false, description: "Set by Keycloak when sign-in did not complete.", schema: { type: "string" } },
      ],
      responses: { "302": redirect("Redirect to `/quotes/new` with a new `gq_session` cookie, or to `/login?error=…`.") },
    } },
    "/api/auth/me": { get: {
      tags: ["Authentication"], operationId: "currentUser", summary: "Read the current User", security: sessionSecurity,
      responses: { "200": response("UserResponse", "Current User."), "401": error("Missing or expired session."), "500": error("Unexpected server failure.") },
    } },
    "/api/quotes": {
      post: {
        tags: ["Quotes"], operationId: "createQuote", summary: "Calculate and save a Quote", security: sessionSecurity,
        requestBody: requestBody("QuoteRequest", "Enter a valid contact email address. Down payment defaults to zero, must have at most two decimals, and must be less than the calculated system price. System size has at most two decimals. These cross-field and precision rules are enforced by Zod refinements beyond JSON Schema's expressiveness.", {
          fullName: "Alex Rivera", email: "alex@example.com", address: "Berlin, Germany",
          monthlyConsumptionKwh: 400, systemSizeKw: 6, downPayment: 1200,
        }),
        responses: { "201": response("QuoteResponse", "Immutable Quote and its three Offers."), "401": error("Missing or expired session."), "403": error("Sent from another site."), "415": error("Body is not JSON."), "422": error("Invalid quote input."), "500": error("Unexpected server failure.") },
      },
      get: {
        tags: ["Quotes"], operationId: "listOwnQuotes", summary: "Page through the current User's Quotes", security: sessionSecurity,
        parameters: [pageParameter],
        responses: { "200": response("QuotesResponse", "Quote summaries and pagination metadata."), "401": error("Missing or expired session."), "422": error("Invalid page."), "500": error("Unexpected server failure.") },
      },
    },
    "/api/quotes/{id}": { get: {
      tags: ["Quotes"], operationId: "getQuote", summary: "Read a saved Quote", security: sessionSecurity,
      parameters: [{ name: "id", in: "path", required: true, description: "Quote ID.", schema: { type: "string" } }],
      responses: { "200": response("QuoteResponse", "Saved Quote, without recalculation."), "401": error("Missing or expired session."), "404": error("Quote missing or not owned by the current User."), "500": error("Unexpected server failure.") },
    } },
    "/api/admin/quotes": { get: {
      tags: ["Administration"], operationId: "listAdminQuotes", summary: "Page through all Quotes", security: sessionSecurity,
      description: "Admin only. Search matches the owning User's name or email as a case-insensitive literal substring, never Quote Contact.",
      parameters: [{ name: "q", in: "query", required: false, description: "Owner name or email substring.", schema: { type: "string" } }, pageParameter],
      responses: { "200": response("AdminQuotesResponse", "Quote summaries with public owner data and pagination metadata."), "401": error("Missing or expired session."), "403": error("Admin access required."), "422": error("Invalid page."), "500": error("Unexpected server failure.") },
    } },
    "/api/openapi": { get: {
      tags: ["Documentation"], operationId: "openApi", summary: "Read the generated OpenAPI document",
      responses: { "200": { description: "OpenAPI 3.1 JSON document.", headers: { "X-Request-Id": { description: "Correlation ID for the request log.", schema: { type: "string" } } }, content: { "application/json": { schema: { type: "object" } } } }, "500": error("Unexpected server failure.") },
    } },
  },
  components: {
    securitySchemes: { sessionCookie: { type: "apiKey", in: "cookie", name: "gq_session", description: "HttpOnly seven-day session cookie returned by login." } },
    schemas,
  },
} as const;
