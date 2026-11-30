import { pageSession } from "@/server/page-session";
import { SiteHeader } from "@/ui/site-header";
import { QuoteForm } from "@/ui/quote-form";

export default async function NewQuotePage() {
  const { user } = await pageSession();
  return <><SiteHeader user={user} current="new" /><main className="page split"><section className="panel lead"><p className="eyebrow">Solar financing</p><h1>New quote</h1><p className="muted">Contact details are prefilled from your account. You can change them for this quote.</p><QuoteForm fullName={user.fullName} email={user.email} /></section><aside className="preview"><p className="eyebrow">Sample estimate</p><h2>Preview your system</h2><div className="stat">€7,200</div><dl className="preview-facts"><dt>System</dt><dd>6 kW</dd><dt>Down payment</dt><dd>€1,200</dd><dt>To finance</dt><dd>€6,000</dd></dl><p className="muted">Your final band and offers appear after submission.</p></aside></main></>;
}
