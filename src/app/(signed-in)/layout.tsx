import { pageSession } from "@/server/page-session";
import { SiteHeader } from "@/ui/site-header";

/**
 * Shared header for signed-in pages. Layouts do not re-render on every navigation, so each page still calls
 * `pageSession()` itself before reading data; React `cache` makes that the same lookup within a render.
 */
export default async function SignedInLayout({ children }: LayoutProps<"/">) {
  const { user } = await pageSession();
  return <><SiteHeader user={user} />{children}</>;
}
