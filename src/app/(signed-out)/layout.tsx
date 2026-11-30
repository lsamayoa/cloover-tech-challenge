import { redirect } from "next/navigation";
import { optionalPageSession } from "@/server/page-session";
import { SiteHeader } from "@/ui/site-header";

/** Login and registration are for signed-out visitors; a signed-in User goes straight to a new quote. */
export default async function SignedOutLayout({ children }: LayoutProps<"/">) {
  const { user } = await optionalPageSession();
  if (user) redirect("/quotes/new");
  return <><SiteHeader />{children}</>;
}
