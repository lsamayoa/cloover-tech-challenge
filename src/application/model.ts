import type { Quote } from "@/domain/quote/model";

export type UserAccount = {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
  role: "user" | "admin";
  createdAt: Date;
};

export type SessionRecord = { id: string; userId: string; tokenHash: string; expiresAt: Date; createdAt: Date };

export interface UserRepository {
  findByEmail(email: string): Promise<UserAccount | null>;
  findById(id: string): Promise<UserAccount | null>;
  findByIds(ids: string[]): Promise<UserAccount[]>;
  findIdsMatchingOwner(query: string): Promise<string[]>;
  save(user: UserAccount): Promise<void>;
}

export interface SessionRepository {
  findByHash(hash: string): Promise<SessionRecord | null>;
  save(session: SessionRecord): Promise<void>;
  deleteByHash(hash: string): Promise<void>;
}

export interface QuoteRepository {
  save(quote: Quote): Promise<void>;
  findById(id: string): Promise<Quote | null>;
  pageByOwner(ownerId: string, page: number, pageSize: number): Promise<{ items: Quote[]; total: number }>;
  pageAll(page: number, pageSize: number, ownerIds?: string[]): Promise<{ items: Quote[]; total: number }>;
}
