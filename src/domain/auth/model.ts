export const USER_ROLES = ["user", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** An account as the rest of the application sees it. It never carries credentials. */
export type UserAccount = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  createdAt: Date;
};

/**
 * An account together with how it signs in; only the auth use cases handle it. A User may have a password,
 * a Keycloak link, or both. A Keycloak-only User has no password hash.
 */
export type StoredUser = UserAccount & { passwordHash: string | null; keycloakSubject: string | null };

export function withoutCredentials({ id, fullName, email, role, createdAt }: StoredUser): UserAccount {
  return { id, fullName, email, role, createdAt };
}

export type SessionRecord = { id: string; userId: string; tokenHash: string; expiresAt: Date; createdAt: Date };

/** `idToken` is kept only for sessions started through Keycloak, so logout can end the Keycloak session too. */
export type NewSession = SessionRecord & { idToken: string | null };

/** Raised by `UserRepository.create` and `updateProfile` when the email's unique constraint rejects the write. */
export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export type ProfileUpdate = { fullName: string; email: string; role: UserRole };

export interface UserRepository {
  findById(id: string): Promise<UserAccount | null>;
  findStoredByEmail(email: string): Promise<StoredUser | null>;
  findByKeycloakSubject(subject: string): Promise<UserAccount | null>;
  /** Inserts the account; throws `EmailAlreadyRegisteredError` when the email is taken. */
  create(user: StoredUser): Promise<void>;
  linkKeycloakSubject(userId: string, subject: string): Promise<void>;
  /** Throws `EmailAlreadyRegisteredError`, leaving the account unchanged, when another User has the email. */
  updateProfile(userId: string, profile: ProfileUpdate): Promise<UserAccount>;
}

export interface SessionRepository {
  findByHash(hash: string): Promise<SessionRecord | null>;
  save(session: NewSession): Promise<void>;
  /** Deletes the session and returns its owner and Keycloak ID token, or null when none matched. */
  deleteByHash(hash: string): Promise<{ userId: string; idToken: string | null } | null>;
  deleteExpiredForUser(userId: string, now: Date): Promise<number>;
}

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

/** The OIDC provider behind "Continue with Keycloak". The real adapter uses openid-client; tests use a stub. */
export interface IdentityProviderPort {
  startSignIn(redirectUri: string, options: { register: boolean }): Promise<{ authorizationUrl: string; transaction: SignInTransaction }>;
  /** Exchanges the callback's code and validates the ID token; throws `IdentityProviderError`. */
  completeSignIn(callbackUrl: URL, transaction: SignInTransaction): Promise<ExternalIdentity>;
  endSessionUrl(idToken: string, postLogoutRedirectUri: string): Promise<string>;
}
