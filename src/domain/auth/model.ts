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

/** An account together with its password hash; only the login and registration paths handle it. */
export type StoredUser = UserAccount & { passwordHash: string };

export function withoutCredentials({ id, fullName, email, role, createdAt }: StoredUser): UserAccount {
  return { id, fullName, email, role, createdAt };
}

export type SessionRecord = { id: string; userId: string; tokenHash: string; expiresAt: Date; createdAt: Date };

/** Raised by `UserRepository.create` when the email's unique constraint rejects the insert. */
export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export interface UserRepository {
  findById(id: string): Promise<UserAccount | null>;
  findStoredByEmail(email: string): Promise<StoredUser | null>;
  /** Inserts the account; throws `EmailAlreadyRegisteredError` when the email is taken. */
  create(user: StoredUser): Promise<void>;
}

export interface SessionRepository {
  findByHash(hash: string): Promise<SessionRecord | null>;
  save(session: SessionRecord): Promise<void>;
  deleteByHash(hash: string): Promise<void>;
  deleteExpiredForUser(userId: string, now: Date): Promise<number>;
}
