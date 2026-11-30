import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ApplicationError } from "@/application/errors";
import { createScope } from "./composition-root";

export async function pageSession() {
  const scope = await createScope(randomUUID());
  try {
    const user = await scope.auth.currentUser((await cookies()).get("gq_session")?.value);
    return { scope, user };
  } catch (error) {
    if (error instanceof ApplicationError && error.status === 401) redirect("/login");
    throw error;
  }
}
