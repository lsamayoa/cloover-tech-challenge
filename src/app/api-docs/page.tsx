import type { Metadata } from "next";
import { SiteHeader } from "@/ui/site-header";
import { Reference } from "./reference";

export const metadata: Metadata = {
  title: "GreenQuote API reference",
  description: "Explore the GreenQuote OpenAPI contract.",
};

export default function ApiDocsPage() {
  return <><SiteHeader /><main className="api-docs"><Reference /></main></>;
}
