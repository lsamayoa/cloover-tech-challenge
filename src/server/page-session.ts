import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { UserAccount } from "@/domain/auth/model";
import { ApplicationError } from "@/domain/shared/errors";
import { createScope, type Scope } from "./composition-root";
import { SESSION_COOKIE } from "./cookies";

/**
 * Resolves the request scope and signed-in User once per render pass. React `cache` shares the result, and its
 * forked EntityManager, between the page and any layout or component that asks for it during the same request.
 * Returns `user: null` for signed-out visitors; `forbidden.tsx` and `not-found.tsx` must not call it (they stay static).
 */
export const optionalPageSession = cache(async (): Promise<{ scope: Scope; user: UserAccount | null }> => {
  const scope = await createScope(randomUUID());
  try {
    return { scope, user: await scope.auth.currentUser((await cookies()).get(SESSION_COOKIE)?.value) };
  } catch (error) {
    if (error instanceof ApplicationError && error.status === 401) return { scope, user: null };
    throw error;
  }
});

/** Returns the signed-in User and request scope, sending signed-out visitors to the login page. */
export async function pageSession(): Promise<{ scope: Scope; user: UserAccount }> {
  const { scope, user } = await optionalPageSession();
  if (!user) redirect("/login");
  return { scope, user };
}
